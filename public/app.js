let selectedJobId = null;
let pollTimer = null;
let allJobs = [];

const expandedPosts = new Set();
const expandedPrompts = new Set();
const $ = (selector) => document.querySelector(selector);

function lines(value) {
  return Array.isArray(value) ? value.join("\n") : "";
}

function parseLines(value) {
  return String(value || "").split(/\r?\n/u).map((item) => item.trim()).filter(Boolean);
}

function statusBadge(status) {
  const label = {
    queued: "排队",
    running: "生成中",
    cancelling: "取消中",
    cancelled: "已取消",
    review: "待审核",
    done: "完成",
    failed: "失败"
  }[status] || status;
  return `<span class="badge ${status}">${label}</span>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (number) => String(number).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "";
  const totalSeconds = Math.max(1, Math.round(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours) return `${hours}小时${minutes}分`;
  if (minutes) return `${minutes}分${seconds}秒`;
  return `${seconds}秒`;
}

function jobDurationLabel(job) {
  const startedAt = new Date(job.startedAt || job.createdAt || "");
  if (Number.isNaN(startedAt.getTime())) return "";
  const isTerminal = ["done", "failed", "cancelled"].includes(job.status);
  const endValue = job.finishedAt || job.failedAt || job.cancelledAt || (isTerminal ? job.updatedAt : "");
  const endedAt = endValue ? new Date(endValue) : new Date();
  if (Number.isNaN(endedAt.getTime())) return "";
  return `${isTerminal ? "总耗时" : "已用"} ${formatDuration(endedAt - startedAt)}`;
}

function canCancel(job) {
  return ["queued", "running", "cancelling", "review"].includes(job.status) && !job.cancelRequested;
}

function contentModeLabel(mode) {
  if (mode === "auto") return "自动推荐";
  return mode === "experience_share" ? "亲民分享" : "运营图文";
}

function batchStrategyLabel(strategy) {
  return {
    mixed: "混合批次",
    practical: "稳妥实用",
    friendly: "亲民种草",
    trends: "热点借势"
  }[strategy] || "混合批次";
}

function canDownloadJob(job) {
  return (job.posts || []).some((post) => {
    if (post.status === "failed") return false;
    return post.body || post.images?.some((image) => image?.status === "done");
  });
}

function postKeyFor(job, post) {
  return `${job.id}:${post.id}`;
}

function ensureDefaultExpandedPost(job) {
  if (!job.posts?.length) return;
  const hasExpandedPost = job.posts.some((post) => expandedPosts.has(postKeyFor(job, post)));
  if (!hasExpandedPost) expandedPosts.add(postKeyFor(job, job.posts[0]));
}

function setOnlyExpandedPost(job, key) {
  for (const post of job.posts || []) expandedPosts.delete(postKeyFor(job, post));
  if (key) expandedPosts.add(key);
}

function focusExpandedPost(key) {
  if (!key) return;
  requestAnimationFrame(() => {
    const post = document.querySelector(`[data-post-key="${CSS.escape(key)}"]`);
    post?.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

async function api(path, options) {
  const response = await fetch(path, options);
  if (response.status === 401) {
    location.href = "/login.html";
    return;
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "请求失败");
  return data;
}

async function loadMe() {
  const data = await api("/api/me");
  $("#modelLine").textContent = `文字模型 ${data.textModel} · 生图模型 ${data.imageModel}`;
}

function renderJobs(jobs) {
  allJobs = jobs;
  const query = $("#jobSearch")?.value.trim().toLowerCase() || "";
  const status = $("#jobStatusFilter")?.value || "";
  const filteredJobs = jobs.filter((job) => {
    const matchesStatus = !status || job.status === status;
    const text = `${job.request.seed} ${job.id} ${job.stage}`.toLowerCase();
    return matchesStatus && (!query || text.includes(query));
  });
  $("#jobsList").innerHTML = filteredJobs.map((job) => `
    <article class="job-card ${job.id === selectedJobId ? "active" : ""}" data-job-id="${job.id}">
      <div class="job-title">
        <span>${escapeHtml(job.request.seed)}</span>
        ${statusBadge(job.status)}
      </div>
      <div class="meta">${formatTime(job.createdAt)} · ${job.request.region ? `${escapeHtml(job.request.region)} · ` : ""}${job.request.useTrends ? "热点 · " : ""}${contentModeLabel(job.request.contentMode)} · ${batchStrategyLabel(job.request.batchStrategy)} · ${job.request.count} 套 · 竖版 3:4 · ${escapeHtml(job.stage)}</div>
      <div class="progress"><span style="width:${Number(job.progress || 0)}%"></span></div>
    </article>
  `).join("") || `<p class="empty">没有匹配的批次</p>`;

  document.querySelectorAll(".job-card").forEach((card) => {
    card.addEventListener("click", () => {
      selectedJobId = card.dataset.jobId;
      loadJobs();
      loadJobDetail(selectedJobId);
    });
  });
}

async function loadJobs() {
  const data = await api("/api/jobs");
  renderJobs(data.jobs);
  if (!selectedJobId && data.jobs[0]) {
    selectedJobId = data.jobs[0].id;
    await loadJobDetail(selectedJobId);
  }
}

function renderLogs(job) {
  return `<div class="logs" data-logs>${(job.logs || []).map((log) => `
    <div class="log-line ${escapeHtml(log.level || "")}"><time>${formatTime(log.at)}</time>${escapeHtml(log.message)}</div>
  `).join("")}</div>`;
}

function imageUrl(jobId, post, image) {
  return `/media/${encodeURIComponent(jobId)}/${encodeURIComponent(post.id)}/${encodeURIComponent(image.fileName)}`;
}

function renderPost(job, post) {
  const images = (post.images || []).filter((image) => image?.status === "done");
  const isReview = job.status === "review";
  const titleCandidates = Array.isArray(post.titleCandidates)
    ? post.titleCandidates.map((item) => typeof item === "string" ? { title: item, score: null, reason: "" } : item)
    : [];
  const postKey = postKeyFor(job, post);
  const promptsKey = `${postKey}:prompts`;
  const isOpen = expandedPosts.has(postKey);
  const promptsOpen = expandedPrompts.has(promptsKey);
  return `
    <article class="post ${isOpen ? "active-post" : ""}" data-post-key="${escapeHtml(postKey)}">
      <button class="post-toggle" type="button" data-post-toggle="${escapeHtml(postKey)}" aria-expanded="${isOpen}">
        <span class="chevron">${isOpen ? "⌄" : "›"}</span>
        <span class="post-heading">
          <strong>${String((post.index ?? 0) + 1).padStart(2, "0")}. ${escapeHtml(post.selectedTitle || post.topic?.topic)}</strong>
          <small>${escapeHtml(post.status || "生成中")} · ${images.length}/${post.imagePlan?.length || 0} 张${post.error ? ` · ${escapeHtml(post.error)}` : ""}</small>
        </span>
      </button>
      <div class="post-body ${isOpen ? "" : "hidden"}">
        <div class="section-head">
          <span class="cover-line"><strong>封面</strong>${escapeHtml(post.coverText)}</span>
          <a class="button ghost small ${post.status?.includes("done") ? "" : "hidden"}" href="/api/jobs/${job.id}/posts/${encodeURIComponent(post.id)}/download">下载本套</a>
        </div>
        <div class="post-grid">
          <div class="post-copy">
            ${isReview ? `
              <div class="review-editor" data-review-post="${escapeHtml(post.id)}">
                <label>标题<input data-review-field="selectedTitle" value="${escapeHtml(post.selectedTitle || "")}" /></label>
                <label>封面文案<input data-review-field="coverText" value="${escapeHtml(post.coverText || "")}" /></label>
                <label>正文<textarea data-review-field="body" rows="12">${escapeHtml(post.body || "")}</textarea></label>
                <label>标签<input data-review-field="hashtags" value="${escapeHtml((post.hashtags || []).join(" "))}" /></label>
                <details>
                  <summary>图片文字和提示词</summary>
                  ${(post.imagePlan || []).map((item, index) => `
                    <div class="review-image-plan" data-review-image="${index}">
                      <label>${escapeHtml(item.slot)} 画面文字<textarea data-review-image-field="text" rows="3">${escapeHtml(item.text || "")}</textarea></label>
                      <label>${escapeHtml(item.slot)} 生图提示词<textarea data-review-image-field="prompt" rows="5">${escapeHtml(item.prompt || "")}</textarea></label>
                    </div>
                  `).join("")}
                </details>
              </div>
            ` : ""}
            ${post.visualStyle ? `
              <div class="style-note">
                <strong>${escapeHtml(post.visualStyle.styleName || post.visualStyle.templateId || "视觉风格")}</strong>
                <span>${escapeHtml([post.contentMode ? contentModeLabel(post.contentMode) : "", post.quality?.score ? `质检 ${post.quality.score} 分` : "", post.autoRewriteCount ? `自动重写 ${post.autoRewriteCount} 次` : "", post.visualStyle.whyThisStyle || post.selectedTitleReason || ""].filter(Boolean).join(" · "))}</span>
              </div>
            ` : ""}
            ${titleCandidates.length ? `
              <div class="title-scores">
                ${titleCandidates.map((item) => `
                  <div class="${item.title === post.selectedTitle ? "selected" : ""}">
                    <span>${escapeHtml(item.title)}</span>
                    ${item.score == null ? "" : `<b>${escapeHtml(item.score)}</b>`}
                    ${item.reason ? `<small>${escapeHtml(item.reason)}</small>` : ""}
                  </div>
                `).join("")}
              </div>
            ` : ""}
            <div class="copy ${isReview ? "hidden" : ""}">${escapeHtml(post.body)}</div>
            <div class="tags ${isReview ? "hidden" : ""}">${escapeHtml((post.hashtags || []).join(" "))}</div>
            <details data-prompts-key="${escapeHtml(promptsKey)}" ${promptsOpen ? "open" : ""}>
              <summary>图片提示词</summary>
              ${(post.imagePlan || []).map((item) => `<p><strong>${escapeHtml(item.slot)}</strong> ${escapeHtml(item.text)}<br>${escapeHtml(item.prompt)}</p>`).join("")}
            </details>
          </div>
          <div class="images">
            ${images.length ? images.map((image) => {
              const src = imageUrl(job.id, post, image);
              return `
                <figure class="image-frame">
                  <button class="image-zoom" type="button" data-src="${escapeHtml(src)}" data-alt="${escapeHtml(image.slot)}">
                    <img src="${src}" alt="${escapeHtml(image.slot)}" />
                  </button>
                  <figcaption>${escapeHtml(image.slot)}</figcaption>
                </figure>
              `;
            }).join("") : `<div class="image-placeholder">等待生成图片</div>`}
          </div>
        </div>
      </div>
    </article>
  `;
}

function bindDetailInteractions(job) {
  document.querySelectorAll("[data-post-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.postToggle;
      const nextKey = expandedPosts.has(key) ? null : key;
      setOnlyExpandedPost(job, nextKey);
      loadJobDetail(job.id).then(() => focusExpandedPost(nextKey));
    });
  });

  document.querySelectorAll("[data-prompts-key]").forEach((details) => {
    details.addEventListener("toggle", () => {
      if (details.open) expandedPrompts.add(details.dataset.promptsKey);
      else expandedPrompts.delete(details.dataset.promptsKey);
    });
  });

  document.querySelectorAll("[data-src]").forEach((button) => {
    button.addEventListener("click", () => openLightbox(button.dataset.src, button.dataset.alt));
  });

  $("#cancelJob")?.addEventListener("click", () => {
    cancelSelectedJob(job.id).catch((error) => alert(error.message));
  });
  $("#approveJob")?.addEventListener("click", () => {
    approveReviewedJob(job.id).catch((error) => alert(error.message));
  });
  $("#retryJob")?.addEventListener("click", () => {
    retryFailedJob(job.id).catch((error) => alert(error.message));
  });
}

async function loadJobDetail(jobId) {
  if (!jobId) return;
  const data = await api(`/api/jobs/${encodeURIComponent(jobId)}`);
  const job = data.job;
  ensureDefaultExpandedPost(job);
  const canDownload = canDownloadJob(job);
  const durationText = jobDurationLabel(job);
  $("#downloadJob").classList.toggle("hidden", !canDownload);
  $("#downloadJob").href = `/api/jobs/${job.id}/download`;
  $("#jobDetail").innerHTML = `
    <div class="stage-strip">
      <div>
        <strong>${escapeHtml(job.stage || "queued")}</strong>
        <span>${escapeHtml((job.logs || []).at(-1)?.message || "等待任务更新")}</span>
      </div>
      <div class="stage-progress"><span style="width:${Number(job.progress || 0)}%"></span></div>
    </div>
    <div class="detail-header">
      <div>
        <h3>${escapeHtml(job.request.seed)}</h3>
        <p class="meta">${formatTime(job.createdAt)} · ${durationText ? `${escapeHtml(durationText)} · ` : ""}${job.request.region ? `${escapeHtml(job.request.region)} · ` : ""}${job.request.useTrends ? "参考热点 · " : ""}${contentModeLabel(job.request.contentMode)} · ${batchStrategyLabel(job.request.batchStrategy)} · ${statusBadge(job.status)} · ${job.progress}% · ${escapeHtml(job.stage)} · 竖版 3:4</p>
        ${job.trendBrief?.items?.length ? `<p class="trend-line">已参考 ${job.trendBrief.items.length} 条近期热点素材</p>` : ""}
        ${job.trendError ? `<p class="error">热点获取失败：${escapeHtml(job.trendError)}</p>` : ""}
        ${job.error ? `<p class="error">${escapeHtml(job.error)}</p>` : ""}
      </div>
      <button id="approveJob" class="small ${job.status === "review" ? "" : "hidden"}" type="button">保存修改并生成图片</button>
      <button id="retryJob" class="small ${job.status === "failed" ? "" : "hidden"}" type="button">重试批次</button>
      <button id="cancelJob" class="ghost small danger ${canCancel(job) ? "" : "hidden"}" type="button">取消批次</button>
    </div>
    ${renderLogs(job)}
    <div class="posts-stack">${(job.posts || []).map((post) => renderPost(job, post)).join("")}</div>
  `;
  bindDetailInteractions(job);
  const logs = document.querySelector("[data-logs]");
  if (logs) logs.scrollTop = logs.scrollHeight;
}

async function cancelSelectedJob(jobId) {
  if (!window.confirm("确定取消这个批次吗？正在请求模型的步骤会在返回后停止。")) return;
  await api(`/api/jobs/${encodeURIComponent(jobId)}/cancel`, { method: "POST" });
  await tick();
}

function collectReviewEdits() {
  return [...document.querySelectorAll("[data-review-post]")].map((container) => {
    const post = { id: container.dataset.reviewPost };
    container.querySelectorAll("[data-review-field]").forEach((field) => {
      post[field.dataset.reviewField] = field.value;
    });
    post.imagePlan = [...container.querySelectorAll("[data-review-image]")].map((imageBox) => {
      const item = {};
      imageBox.querySelectorAll("[data-review-image-field]").forEach((field) => {
        item[field.dataset.reviewImageField] = field.value;
      });
      return item;
    });
    return post;
  });
}

async function approveReviewedJob(jobId) {
  await api(`/api/jobs/${encodeURIComponent(jobId)}/approve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ posts: collectReviewEdits() })
  });
  await tick();
}

async function retryFailedJob(jobId) {
  await api(`/api/jobs/${encodeURIComponent(jobId)}/retry`, { method: "POST" });
  await tick();
}

function openLightbox(src, alt) {
  $("#lightboxImage").src = src;
  $("#lightboxImage").alt = alt || "preview";
  $("#lightboxCaption").textContent = alt || "";
  $("#lightbox").classList.remove("hidden");
  document.body.classList.add("modal-open");
}

function closeLightbox() {
  $("#lightbox").classList.add("hidden");
  $("#lightboxImage").removeAttribute("src");
  document.body.classList.remove("modal-open");
}

function rulesToText(rules = []) {
  return rules.map((rule) => `${rule.from} => ${rule.to}`).join("\n");
}

function textToRules(value) {
  return String(value || "").split(/\r?\n/u).map((line) => {
    const [from, ...rest] = line.split("=>");
    return { from: from?.trim(), to: rest.join("=>").trim() };
  }).filter((rule) => rule.from);
}

function fillSettings(settings) {
  $("#brandName").value = settings.brand?.name || "";
  $("#brandAudience").value = settings.brand?.audience || "";
  $("#brandBusiness").value = settings.brand?.business || "";
  $("#brandMarkets").value = lines(settings.brand?.markets);
  $("#brandServices").value = lines(settings.brand?.services);
  $("#brandConstraints").value = lines(settings.brand?.constraints);
  $("#brandPillars").value = lines(settings.brand?.pillars);
  $("#brandProofPoints").value = lines(settings.brand?.proofPoints);
  $("#brandServiceFacts").value = lines(settings.brand?.serviceFacts);
  $("#brandProcess").value = lines(settings.brand?.process);
  $("#brandFaq").value = lines(settings.brand?.faq);
  $("#brandCaseMaterials").value = lines(settings.brand?.caseMaterials);
  $("#brandContentAngles").value = lines(settings.brand?.contentAngles);
  $("#brandDoNotPublish").value = lines(settings.brand?.doNotPublish);
  $("#complianceRules").value = rulesToText(settings.complianceRules);
  $("#styleTemplates").value = JSON.stringify(settings.styleTemplates || [], null, 2);
}

function collectSettings() {
  return {
    brand: {
      name: $("#brandName").value,
      audience: $("#brandAudience").value,
      business: $("#brandBusiness").value,
      markets: parseLines($("#brandMarkets").value),
      services: parseLines($("#brandServices").value),
      constraints: parseLines($("#brandConstraints").value),
      pillars: parseLines($("#brandPillars").value),
      proofPoints: parseLines($("#brandProofPoints").value),
      serviceFacts: parseLines($("#brandServiceFacts").value),
      process: parseLines($("#brandProcess").value),
      faq: parseLines($("#brandFaq").value),
      caseMaterials: parseLines($("#brandCaseMaterials").value),
      contentAngles: parseLines($("#brandContentAngles").value),
      doNotPublish: parseLines($("#brandDoNotPublish").value)
    },
    complianceRules: textToRules($("#complianceRules").value),
    styleTemplates: JSON.parse($("#styleTemplates").value || "[]")
  };
}

async function openSettings() {
  const data = await api("/api/settings");
  fillSettings(data.settings);
  $("#settingsModal").classList.remove("hidden");
  document.body.classList.add("modal-open");
}

function closeSettings() {
  $("#settingsModal").classList.add("hidden");
  document.body.classList.remove("modal-open");
}

async function saveWorkbenchSettings() {
  const payload = collectSettings();
  const data = await api("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  fillSettings(data.settings);
  alert("配置已保存，下一批生成会使用新配置。");
}

async function resetWorkbenchSettings() {
  if (!window.confirm("确定恢复默认配置吗？")) return;
  const data = await api("/api/settings/reset", { method: "POST" });
  fillSettings(data.settings);
}

async function createJob(event) {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const payload = Object.fromEntries(form);
  payload.count = Number(payload.count);
  payload.imageCount = Number(payload.imageCount);
  payload.titleCount = Number(payload.titleCount);
  payload.generateImages = form.has("generateImages");
  payload.useTrends = form.has("useTrends");
  payload.reviewBeforeImages = form.has("reviewBeforeImages");
  const data = await api("/api/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  selectedJobId = data.job.id;
  formElement.reset();
  formElement.count.value = 3;
  formElement.imageCount.value = 4;
  formElement.titleCount.value = 4;
  formElement.contentMode.value = "auto";
  formElement.batchStrategy.value = "mixed";
  formElement.region.value = "";
  formElement.useTrends.checked = false;
  formElement.reviewBeforeImages.checked = false;
  formElement.generateImages.checked = true;
  await loadJobs();
  await loadJobDetail(selectedJobId);
}

async function tick() {
  await loadJobs();
  if (selectedJobId) await loadJobDetail(selectedJobId);
}

$("#jobForm").addEventListener("submit", (event) => {
  createJob(event).catch((error) => alert(error.message));
});

$("#refreshBtn").addEventListener("click", () => tick().catch((error) => alert(error.message)));
$("#jobSearch").addEventListener("input", () => renderJobs(allJobs));
$("#jobStatusFilter").addEventListener("change", () => renderJobs(allJobs));
$("#settingsBtn").addEventListener("click", () => openSettings().catch((error) => alert(error.message)));
$("#settingsClose").addEventListener("click", closeSettings);
$("#settingsSave").addEventListener("click", () => saveWorkbenchSettings().catch((error) => alert(error.message)));
$("#settingsReset").addEventListener("click", () => resetWorkbenchSettings().catch((error) => alert(error.message)));
$("#logoutBtn").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  location.href = "/login.html";
});
$("#lightboxClose").addEventListener("click", closeLightbox);
$("#lightbox").addEventListener("click", (event) => {
  if (event.target.id === "lightbox") closeLightbox();
});
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeLightbox();
    closeSettings();
  }
});

loadMe().then(loadJobs).catch(() => location.href = "/login.html");
pollTimer = setInterval(() => tick().catch(() => {}), 4000);
