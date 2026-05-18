import fs from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import { generateImage, generateJson } from "./model.js";
import { jsonSystemPrompt, postPrompt, qualityPrompt, rewritePostPrompt, topicsPrompt } from "./prompts.js";
import { getSettings } from "./settings.js";
import { jobDir, postDir, readJob, writeJob, writeJson } from "./storage.js";
import { fetchTrendBrief } from "./trends.js";
import { zipJob, zipPost } from "./zip.js";

const queue = [];
let running = false;
const controllers = new Map();

class CancelledJobError extends Error {
  constructor() {
    super("用户已取消任务");
    this.name = "CancelledJobError";
  }
}

function now() {
  return new Date().toISOString();
}

const imageRetryDelaysMs = [60_000];
const maxQualityRewriteAttempts = 2;

function isTimeoutLike(error) {
  return /timeout|timed out|aborted due to timeout/iu.test(`${error.name || ""} ${error.message || ""}`);
}

function isTransientImageError(error) {
  return isTimeoutLike(error) || /HTTP (502|503|504)|upstream|temporar/iu.test(error.message || "");
}

async function waitBeforeRetry(job, ms) {
  const signal = controllers.get(job.id)?.signal;
  if (signal?.aborted) throw new CancelledJobError();
  await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new CancelledJobError());
    }, { once: true });
  });
  await throwIfCancelled(job);
}

function logLevel(message) {
  return /失败|错误|异常|超时|重试|取消|未通过|HTTP|error|failed|timeout/iu.test(message) ? "error" : "info";
}

function pushLog(job, message, level = logLevel(message)) {
  job.logs ||= [];
  job.logs.push({ at: now(), message, level });
  job.logs = job.logs.slice(-300);
}

async function updateJob(job, patch = {}, logMessage) {
  const current = await readJob(job.id).catch(() => null);
  const cancelRequested = current?.cancelRequested || job.cancelRequested;
  Object.assign(job, patch);
  if (cancelRequested) {
    job.cancelRequested = true;
    if (!["done", "failed", "cancelled"].includes(job.status)) {
      job.status = "cancelling";
    }
  }
  if (logMessage) pushLog(job, logMessage);
  await writeJob(job);
}

async function throwIfCancelled(job) {
  const current = await readJob(job.id).catch(() => null);
  if (job.cancelRequested || current?.cancelRequested) {
    job.cancelRequested = true;
    throw new CancelledJobError();
  }
}

function safeName(value) {
  return String(value || "")
    .replace(/[\\/:*?"<>|#%&{}$!'@+`=]/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 80) || "post";
}

const bannedReplacements = [
  [/淘宝/g, "某宝"],
  [/天猫/g, "某猫"],
  [/京东/g, "某东"],
  [/拼多多/g, "某多多"],
  [/1688/g, "国内批发平台"],
  [/阿里巴巴/g, "国内批发平台"],
  [/闲鱼/g, "二手平台"],
  [/微信/g, "社交软件"],
  [/Wechat/gi, "社交软件"],
  [/QQ/g, "社交软件"],
  [/抖音/g, "短视频平台"],
  [/快手/g, "短视频平台"],
  [/扫码/g, "查看"],
  [/扫二维码/g, "查看说明"],
  [/加我/g, "可留意主页说明"],
  [/私聊我/g, "按需咨询"],
  [/手机号/g, "联系方式"],
  [/邮箱/g, "联系方式"],
  [/最低价/g, "价格更友好"],
  [/最高级/g, "高规格"],
  [/最佳/g, "更合适"],
  [/最好/g, "更合适"],
  [/最划算/g, "更省心"],
  [/最便宜/g, "更省预算"],
  [/唯一/g, "主要"],
  [/顶级/g, "高品质"],
  [/100%/g, "尽量"],
  [/百分百/g, "尽量"],
  [/保证/g, "尽量"],
  [/一定/g, "建议"],
  [/必达/g, "尽量送达"],
  [/零风险/g, "降低风险"],
  [/无风险/g, "降低风险"],
  [/永久/g, "长期"],
  [/秒杀/g, "限时"],
  [/抢疯了/g, "关注度较高"],
  [/错过就没了/g, "需要可提前留意"]
];

function sanitizeText(value, rules = []) {
  if (typeof value !== "string") return value;
  const dynamicRules = rules.map((rule) => [new RegExp(rule.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), rule.to]);
  return [...dynamicRules, ...bannedReplacements].reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), value);
}

function sanitizeDeep(value, rules = []) {
  if (Array.isArray(value)) return value.map((item) => sanitizeDeep(item, rules));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, sanitizeDeep(item, rules)]));
  }
  return sanitizeText(value, rules);
}

function normalizeTitleCandidates(value, rules = []) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    if (typeof item === "string") return { title: item, score: null, reason: "" };
    return {
      title: sanitizeText(item?.title || "", rules),
      score: Number.isFinite(Number(item?.score)) ? Number(item.score) : null,
      reason: sanitizeText(item?.reason || "", rules)
    };
  }).filter((item) => item.title);
}

function postMarkdown(post) {
  return `# ${post.selectedTitle}

## 封面文案
${post.coverText}

## 正文
${post.body}

## 标签
${(post.hashtags || []).join(" ")}

## 发布备注
${post.publishNote || ""}
`;
}

function publishText(post) {
  return `${post.selectedTitle}

${post.body}

${(post.hashtags || []).join(" ")}`;
}

function parseTags(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  return String(value || "").split(/[\s,，]+/u).map((item) => item.trim()).filter(Boolean);
}

function markPostFailed(job, post, error) {
  post.status = "failed";
  post.error = error.message || String(error);
  post.failedAt = now();
  pushLog(job, `跳过失败图文：${post.selectedTitle || post.topic?.topic || post.id}，原因：${post.error}`);
}

function hasUsablePost(post) {
  if (!post || post.status === "failed") return false;
  if (post.body) return true;
  return post.images?.some((image) => image?.status === "done" && image.fileName) || false;
}

function postSummary(post) {
  const bodyOpening = String(post.body || "").split(/\n+/u).find(Boolean) || "";
  return {
    title: post.selectedTitle || "",
    coverText: post.coverText || "",
    topic: post.topic?.topic || "",
    bodyOpening: bodyOpening.slice(0, 90),
    visualTemplate: post.visualStyle?.templateId || post.visualStyle?.styleName || "",
    imageSlots: (post.imagePlan || []).map((item) => item.type || item.slot).slice(0, 6)
  };
}

function effectiveContentMode(job, topic) {
  if (job.request.contentMode !== "auto") return job.request.contentMode || "operational";
  return topic?.suggestedMode === "experience_share" ? "experience_share" : "operational";
}

function normalizeQualityResult(value = {}) {
  const numberField = (key, fallback = 0) => {
    const number = Number(value[key]);
    return Number.isFinite(number) ? Math.max(0, Math.min(100, Math.round(number))) : fallback;
  };
  const score = numberField("score", 0);
  const commercialScore = numberField("commercialScore", 0);
  const duplicationRisk = numberField("duplicationRisk", 0);
  const complianceRisk = numberField("complianceRisk", 0);
  const typoRisk = numberField("typoRisk", 0);
  const highEnough = score >= 82
    && commercialScore <= 35
    && duplicationRisk <= 35
    && complianceRisk <= 20
    && typoRisk <= 25;
  const shouldRewrite = !highEnough && (value.action === "rewrite"
    || score < 78
    || commercialScore > 55
    || duplicationRisk > 62
    || complianceRisk > 35
    || typoRisk > 45);
  return {
    score,
    xhsNativeScore: numberField("xhsNativeScore", 0),
    empathyScore: numberField("empathyScore", 0),
    commercialScore,
    duplicationRisk,
    complianceRisk,
    typoRisk,
    issues: Array.isArray(value.issues) ? value.issues.map(String).slice(0, 8) : [],
    action: shouldRewrite ? "rewrite" : "pass",
    rewriteBrief: String(value.rewriteBrief || "").trim()
  };
}

function applyPostRewrite(post, rewrite, { batchStyle, imageCount }) {
  const allowed = {
    visualStyle: batchStyle || rewrite.visualStyle || post.visualStyle,
    titleCandidates: rewrite.titleCandidates,
    selectedTitle: rewrite.selectedTitle,
    selectedTitleReason: rewrite.selectedTitleReason,
    coverText: rewrite.coverText,
    body: rewrite.body,
    hashtags: rewrite.hashtags,
    imagePlan: Array.isArray(rewrite.imagePlan) ? rewrite.imagePlan.slice(0, imageCount) : post.imagePlan,
    publishNote: rewrite.publishNote
  };
  for (const [key, value] of Object.entries(allowed)) {
    if (value !== undefined) post[key] = value;
  }
}

async function runPostQualityLoop({ job, post, topic, settings, systemPrompt, batchStyle, contentMode, contentHistory, controller }) {
  post.qualityChecks ||= [];
  for (let attempt = 0; attempt <= maxQualityRewriteAttempts; attempt += 1) {
    await throwIfCancelled(job);
    const quality = normalizeQualityResult(await generateJson({
      system: systemPrompt,
      user: qualityPrompt({
        post,
        topic,
        contentMode,
        imageCount: job.request.imageCount || 4,
        recentPosts: contentHistory
      }),
      temperature: 0.3,
      signal: controller.signal
    }));
    post.qualityChecks.push({ ...quality, checkedAt: now(), attempt });
    post.quality = quality;
    if (quality.action === "pass" || attempt >= maxQualityRewriteAttempts) {
      return post;
    }
    pushLog(job, `第 ${post.index + 1} 套质检未通过，自动重写 ${attempt + 1}/${maxQualityRewriteAttempts}：${quality.issues[0] || quality.rewriteBrief || "内容质量需优化"}`);
    const rewritten = await generateJson({
      system: systemPrompt,
      user: rewritePostPrompt({
        post,
        topic,
        quality,
        titleCount: job.request.titleCount || 4,
        imageCount: job.request.imageCount || 4,
        batchStyle,
        contentMode,
        recentPosts: contentHistory
      }),
      temperature: 0.72,
      signal: controller.signal
    });
    const cleanRewrite = sanitizeDeep(rewritten, settings.complianceRules);
    cleanRewrite.titleCandidates = normalizeTitleCandidates(cleanRewrite.titleCandidates, settings.complianceRules);
    applyPostRewrite(post, cleanRewrite, {
      batchStyle,
      imageCount: job.request.imageCount || 4
    });
    if (!post.imagePlan?.length) throw new Error(`第 ${post.index + 1} 套自动重写后没有图片计划`);
    post.autoRewriteCount = (post.autoRewriteCount || 0) + 1;
    await writePostFiles(job, post);
    await writeJob(job);
  }
  return post;
}

function applyReviewEdits(job, edits = []) {
  const byId = new Map((Array.isArray(edits) ? edits : []).map((edit) => [edit.id, edit]));
  for (const post of job.posts || []) {
    const edit = byId.get(post.id);
    if (!edit) continue;
    for (const field of ["selectedTitle", "coverText", "body", "publishNote"]) {
      if (typeof edit[field] === "string") post[field] = edit[field].trim();
    }
    if (typeof edit.hashtags === "string" || Array.isArray(edit.hashtags)) {
      post.hashtags = parseTags(edit.hashtags);
    }
    if (Array.isArray(edit.imagePlan)) {
      for (let i = 0; i < edit.imagePlan.length; i += 1) {
        if (!post.imagePlan?.[i]) continue;
        if (typeof edit.imagePlan[i]?.text === "string") post.imagePlan[i].text = edit.imagePlan[i].text.trim();
        if (typeof edit.imagePlan[i]?.prompt === "string") post.imagePlan[i].prompt = edit.imagePlan[i].prompt.trim();
      }
    }
  }
}

async function writePostFiles(job, post) {
  const dir = postDir(job.id, post.id);
  await fs.mkdir(path.join(dir, "images"), { recursive: true });
  await writeJson(path.join(dir, "meta.json"), post);
  await fs.writeFile(path.join(dir, "post.md"), postMarkdown(post), "utf8");
  await fs.writeFile(path.join(dir, "publish.txt"), publishText(post), "utf8");
}

async function finishJobFromPosts(job) {
  if (job.request.generateImages !== false) {
    for (const post of job.posts) {
      await throwIfCancelled(job);
      if (post.status === "failed") continue;
      try {
        post.status = "images_running";
        await updateJob(job, {}, `开始生成第 ${post.index + 1} 套图片（共 ${post.imagePlan?.length || 0} 张）`);
        await generatePostImages(job, post);
        post.status = "images_done";
        await zipPost(job.id, post.id);
        await writePostFiles(job, post);
        await updateJob(job, {}, `第 ${post.index + 1} 套图片已完成`);
      } catch (error) {
        if (error instanceof CancelledJobError || error.name === "AbortError") throw error;
        markPostFailed(job, post, error);
        await writePostFiles(job, post);
        await writeJob(job);
      }
    }
  }

  await updateJob(job, { stage: "zip", progress: 95 }, "打包批次 ZIP");
  await throwIfCancelled(job);
  await zipJob(job.id);
  const failedCount = (job.posts || []).filter((post) => post.status === "failed").length;
  const successCount = (job.posts || []).filter(hasUsablePost).length;
  await updateJob(job, {
    status: "done",
    stage: "done",
    progress: 100,
    finishedAt: now(),
    error: failedCount ? `${failedCount} 套生成失败，已打包 ${successCount} 套可用内容` : ""
  }, failedCount ? `任务完成，${failedCount} 套失败，已打包成功内容` : "任务完成");
}

async function generatePostImages(job, post) {
  const dir = postDir(job.id, post.id);
  const imagesDir = path.join(dir, "images");
  await fs.mkdir(imagesDir, { recursive: true });
  post.images ||= [];
  for (let i = 0; i < post.imagePlan.length; i += 1) {
    await throwIfCancelled(job);
    const item = post.imagePlan[i];
    if (post.images[i]?.status === "done") continue;
    item.status = "running";
    await writePostFiles(job, post);
    const prompt = `${item.prompt}\n\n画面文字：${item.text}\n画面必须为竖版 3:4 小红书图文比例。不要出现错误字、乱码、英文水印。不要出现其他品牌 Logo、电商平台 Logo、二维码、联系方式、真实面单、条形码、订单号。整批图片保持同一套视觉风格。`;
    let result = null;
    let lastError = null;
    for (let attempt = 0; attempt <= imageRetryDelaysMs.length; attempt += 1) {
      try {
        result = await generateImage({ prompt, signal: controllers.get(job.id)?.signal });
        break;
      } catch (error) {
        if (error.name === "AbortError" && controllers.get(job.id)?.signal.aborted) throw error;
        lastError = error;
        const canRetry = isTransientImageError(error) && attempt < imageRetryDelaysMs.length;
        if (canRetry) {
          const delay = imageRetryDelaysMs[attempt];
          await updateJob(job, {}, `第 ${post.index + 1} 套第 ${i + 1} 张图片生成异常，${Math.round(delay / 1000)} 秒后重试：${item.slot}`);
          await waitBeforeRetry(job, delay);
          continue;
        }
        break;
      }
    }
    if (!result) {
      const error = lastError || new Error("生图失败");
      pushLog(job, `第 ${post.index + 1} 套第 ${i + 1} 张图片生成失败：${error.message}`);
      throw error;
    }
    await throwIfCancelled(job);
    const fileName = `${item.slot}.${result.ext}`;
    const filePath = path.join(imagesDir, fileName);
    await fs.writeFile(filePath, result.bytes);
    post.images[i] = {
      slot: item.slot,
      fileName,
      mimeType: result.mimeType,
      status: "done"
    };
    item.status = "done";
    await writePostFiles(job, post);
  }
}

async function runJob(jobId) {
  const job = await readJob(jobId);
  const settings = await getSettings();
  const systemPrompt = jsonSystemPrompt(settings);
  const controller = new AbortController();
  controllers.set(jobId, controller);
  await updateJob(job, { status: "running", startedAt: now(), progress: 1 }, "任务开始");

  try {
    if (job.stage === "images_queued" && Array.isArray(job.posts) && job.posts.length) {
      await updateJob(job, { stage: "images", progress: Math.max(50, job.progress || 50) }, "审核通过，继续生成图片");
      await finishJobFromPosts(job);
      return;
    }

    await throwIfCancelled(job);
    if (job.request.useTrends && job.request.region) {
      await updateJob(job, { stage: "trends", progress: 3 }, `抓取 ${job.request.region} 近期热点`);
      try {
        job.trendBrief = await fetchTrendBrief({
          region: job.request.region,
          seed: job.request.seed
        });
        await writeJson(path.join(jobDir(job.id), "trends.json"), job.trendBrief);
        await updateJob(job, { progress: 4 }, `已获取 ${job.trendBrief.items.length} 条热点素材`);
      } catch (error) {
        job.trendError = error.message;
        await updateJob(job, { progress: 4 }, `热点获取失败，改用常规选题：${error.message}`);
      }
    }
    await updateJob(job, { stage: "topics", progress: 5 }, "生成选题");
    const topicsResult = await generateJson({
      system: systemPrompt,
      user: topicsPrompt({
        seed: job.request.seed,
        count: job.request.count,
        pillar: job.request.pillar,
        notes: job.request.notes,
        region: job.request.region,
        trendBrief: job.trendBrief,
        contentMode: job.request.contentMode,
        batchStrategy: job.request.batchStrategy
      }),
      signal: controller.signal
    });
    await throwIfCancelled(job);
    job.topics = Array.isArray(topicsResult.topics) ? sanitizeDeep(topicsResult.topics, settings.complianceRules) : [];
    if (job.topics.length === 0) throw new Error("没有生成选题");
    await writeJson(path.join(jobDir(job.id), "topics.json"), job.topics);
    await updateJob(job, { progress: 15 }, `已生成 ${job.topics.length} 个选题`);

    job.posts = [];
    let batchStyle = null;
    const contentHistory = [];
    const count = Math.min(job.request.count, job.topics.length);
    for (let index = 0; index < count; index += 1) {
      await throwIfCancelled(job);
      const topic = job.topics[index];
      await updateJob(job, {
        stage: "copy",
        progress: 15 + Math.round((index / count) * 35)
      }, `生成第 ${index + 1} 套文案`);
      try {
        const contentMode = effectiveContentMode(job, topic);
        const postResult = await generateJson({
          system: systemPrompt,
          user: postPrompt({
            topic,
            titleCount: job.request.titleCount || 4,
            imageCount: job.request.imageCount || 4,
            batchStyle,
            contentMode,
            recentPosts: contentHistory
          }),
          signal: controller.signal
        });
        await throwIfCancelled(job);
        const cleanPostResult = sanitizeDeep(postResult, settings.complianceRules);
        cleanPostResult.titleCandidates = normalizeTitleCandidates(cleanPostResult.titleCandidates, settings.complianceRules);
        batchStyle ||= cleanPostResult.visualStyle || null;
        const post = {
          id: `${String(index + 1).padStart(2, "0")}-${safeName(cleanPostResult.selectedTitle || topic.topic)}`,
          index,
          topic,
          status: "copy_done",
          ...cleanPostResult,
          contentMode,
          visualStyle: batchStyle || cleanPostResult.visualStyle,
          createdAt: now()
        };
        post.imagePlan = Array.isArray(post.imagePlan) ? post.imagePlan.slice(0, job.request.imageCount || 4) : [];
        if (post.imagePlan.length === 0) throw new Error(`第 ${index + 1} 套没有图片计划`);
        await updateJob(job, {}, `质检第 ${index + 1} 套文案`);
        await runPostQualityLoop({
          job,
          post,
          topic,
          settings,
          systemPrompt,
          batchStyle,
          contentMode,
          contentHistory,
          controller
        });
        job.posts.push(post);
        contentHistory.push(postSummary(post));
        await writePostFiles(job, post);
        await writeJob(job);
      } catch (error) {
        if (error instanceof CancelledJobError || error.name === "AbortError") throw error;
        const failedPost = {
          id: `${String(index + 1).padStart(2, "0")}-${safeName(topic.topic || "failed")}`,
          index,
          topic,
          status: "failed",
          selectedTitle: topic.topic || `第 ${index + 1} 套生成失败`,
          coverText: "",
          body: "",
          hashtags: [],
          imagePlan: [],
          images: [],
          error: error.message,
          failedAt: now(),
          createdAt: now()
        };
        job.posts.push(failedPost);
        await writePostFiles(job, failedPost);
        await updateJob(job, {}, `第 ${index + 1} 套文案失败，已跳过：${error.message}`);
      }
    }

    if (job.request.reviewBeforeImages) {
      await updateJob(job, {
        status: "review",
        stage: "review",
        progress: 50
      }, "文案已生成，等待审核");
      return;
    }

    await finishJobFromPosts(job);
  } catch (error) {
    if (error instanceof CancelledJobError || error.name === "AbortError") {
      await updateJob(job, {
        status: "cancelled",
        stage: "cancelled",
        cancelRequested: true,
        cancelledAt: now()
      }, "任务已取消");
      return;
    }
    await updateJob(job, {
      status: "failed",
      error: error.message,
      failedAt: now()
    }, `任务失败：${error.message}`);
  } finally {
    controllers.delete(jobId);
  }
}

async function pump() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const jobId = queue.shift();
      await runJob(jobId);
    }
  } finally {
    running = false;
  }
}

export async function enqueueJob(request) {
  const job = {
    id: `${new Date().toISOString().slice(0, 10)}-${nanoid(8)}`,
    request,
    status: "queued",
    stage: "queued",
    progress: 0,
    createdAt: now(),
    updatedAt: now(),
    logs: []
  };
  await writeJob(job);
  queue.push(job.id);
  pump().catch(() => {});
  return job;
}

export async function cancelJob(jobId) {
  const job = await readJob(jobId);
  if (!job) return null;
  const queueIndex = queue.indexOf(jobId);
  if (queueIndex >= 0) queue.splice(queueIndex, 1);
  if (["done", "failed", "cancelled"].includes(job.status)) return job;
  controllers.get(jobId)?.abort();
  job.cancelRequested = true;
  job.status = queueIndex >= 0 || ["queued", "review"].includes(job.status) ? "cancelled" : "cancelling";
  job.stage = job.status === "cancelled" ? "cancelled" : job.stage;
  if (job.status === "cancelled") job.cancelledAt = now();
  pushLog(job, job.status === "cancelled" ? "任务已取消" : "正在取消，当前模型请求结束后停止");
  await writeJob(job);
  return job;
}

export async function approveJob(jobId, edits = []) {
  const job = await readJob(jobId);
  if (!job) return null;
  if (job.status !== "review") throw new Error("当前批次不在审核状态");
  applyReviewEdits(job, edits);
  for (const post of job.posts || []) await writePostFiles(job, post);
  job.status = "queued";
  job.stage = "images_queued";
  job.progress = 50;
  job.reviewedAt = now();
  pushLog(job, "文案审核通过，加入生图队列");
  await writeJob(job);
  queue.push(job.id);
  pump().catch(() => {});
  return job;
}

export async function retryJob(jobId) {
  const job = await readJob(jobId);
  if (!job) return null;
  if (job.status !== "failed") throw new Error("只有失败的批次可以重试");
  job.error = "";
  job.failedAt = null;
  job.cancelRequested = false;
  job.status = "queued";
  job.stage = Array.isArray(job.posts) && job.posts.length ? "images_queued" : "queued";
  job.progress = Array.isArray(job.posts) && job.posts.length ? Math.max(50, job.progress || 50) : 0;
  for (const post of job.posts || []) {
    if (post.status === "images_running") post.status = "copy_done";
    for (const item of post.imagePlan || []) {
      if (item.status === "running") delete item.status;
    }
  }
  pushLog(job, "失败批次已重新加入队列");
  await writeJob(job);
  queue.push(job.id);
  pump().catch(() => {});
  return job;
}

export function queueState() {
  return { running, queued: [...queue] };
}
