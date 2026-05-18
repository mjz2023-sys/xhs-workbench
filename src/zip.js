import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import archiver from "archiver";
import { jobDir, postDir, readJob } from "./storage.js";

function publishText(post) {
  return `标题：${post.selectedTitle || ""}

封面文案：${post.coverText || ""}

正文：
${post.body || ""}

标签：
${(post.hashtags || []).join(" ")}

发布备注：
${post.publishNote || ""}`;
}

function generationNote(post) {
  const doneImages = (post.images || []).filter((image) => image?.status === "done").length;
  const plannedImages = (post.imagePlan || []).length;
  const lines = [
    `状态：${post.status || "unknown"}`,
    `图片：${doneImages}/${plannedImages}`,
    post.error ? `失败原因：${post.error}` : "",
    post.quality?.score ? `质检分：${post.quality.score}` : "",
    post.autoRewriteCount ? `自动重写：${post.autoRewriteCount} 次` : ""
  ].filter(Boolean);
  return `${lines.join("\n")}\n`;
}

function addPostFiles(archive, source, post, prefix = "") {
  if (post?.status === "failed" && !post.body && !post.images?.some((image) => image?.status === "done")) return;
  const base = prefix ? `${prefix}/` : "";
  archive.append(publishText(post), { name: `${base}文案.txt` });
  if (post.status === "failed" || post.error || post.autoRewriteCount || post.quality?.score) {
    archive.append(generationNote(post), { name: `${base}生成说明.txt` });
  }
  for (const image of post.images || []) {
    if (image?.status !== "done" || !image.fileName) continue;
    const ext = path.extname(image.fileName) || ".png";
    const slot = image.slot || path.basename(image.fileName, ext);
    archive.file(path.join(source, "images", image.fileName), {
      name: `${base}${slot}${ext}`
    });
  }
}

export async function zipPost(jobId, postId) {
  const job = await readJob(jobId);
  const post = (job.posts || []).find((item) => item.id === postId);
  if (!post) throw new Error(`找不到图文：${postId}`);
  const source = postDir(jobId, postId);
  const target = path.join(source, `${postId}.zip`);
  await fsp.mkdir(source, { recursive: true });
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(target);
    const archive = archiver("zip", { zlib: { level: 9 } });
    output.on("close", resolve);
    archive.on("error", reject);
    archive.pipe(output);
    addPostFiles(archive, source, post);
    archive.finalize();
  });
  return target;
}

export async function zipJob(jobId) {
  const job = await readJob(jobId);
  const source = jobDir(jobId);
  const target = path.join(source, `${jobId}.zip`);
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(target);
    const archive = archiver("zip", { zlib: { level: 9 } });
    output.on("close", resolve);
    archive.on("error", reject);
    archive.pipe(output);
    for (const post of job.posts || []) {
      addPostFiles(archive, postDir(jobId, post.id), post, `${String((post.index ?? 0) + 1).padStart(2, "0")}-${post.selectedTitle || post.id}`);
    }
    archive.finalize();
  });
  job.zipPath = target;
  return target;
}
