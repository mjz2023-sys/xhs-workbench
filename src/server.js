import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import express from "express";
import { config } from "./config.js";
import { defaultSettings } from "./defaults.js";
import { ensureStorage, listJobs, readJob } from "./storage.js";
import { getSettings, saveSettings } from "./settings.js";
import { approveJob, cancelJob, enqueueJob, queueState, retryJob } from "./worker.js";

const sessions = new Map();
const app = express();

app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

function createSession() {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { createdAt: Date.now() });
  return token;
}

function authRequired(req, res, next) {
  const token = req.cookies?.[config.auth.cookieName];
  if (token && sessions.has(token)) return next();
  if (req.path.startsWith("/api/")) return res.status(401).json({ error: "unauthorized" });
  return res.redirect("/login.html");
}

app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};
  if (username !== config.auth.username || password !== config.auth.password) {
    return res.status(401).json({ error: "账号或密码不正确" });
  }
  const token = createSession();
  res.cookie(config.auth.cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 1000 * 60 * 60 * 24 * 30
  });
  res.json({ ok: true });
});

app.post("/api/logout", (req, res) => {
  const token = req.cookies?.[config.auth.cookieName];
  if (token) sessions.delete(token);
  res.clearCookie(config.auth.cookieName);
  res.json({ ok: true });
});

app.get("/login.html", (req, res) => {
  res.sendFile(path.join(config.publicDir, "login.html"));
});

app.get("/styles.css", (req, res) => {
  res.sendFile(path.join(config.publicDir, "styles.css"));
});

app.use(authRequired);
app.use(express.static(config.publicDir));

app.get("/api/me", (req, res) => {
  res.json({
    username: config.auth.username,
    textModel: config.textModel.model,
    imageModel: config.imageModel.model,
    queue: queueState()
  });
});

app.get("/api/jobs", async (req, res, next) => {
  try {
    const jobs = await listJobs();
    res.json({ jobs });
  } catch (error) {
    next(error);
  }
});

app.get("/api/settings", async (req, res, next) => {
  try {
    res.json({ settings: await getSettings() });
  } catch (error) {
    next(error);
  }
});

app.put("/api/settings", async (req, res, next) => {
  try {
    res.json({ settings: await saveSettings(req.body || {}) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/settings/reset", async (req, res, next) => {
  try {
    res.json({ settings: await saveSettings(defaultSettings()) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/jobs", async (req, res, next) => {
  try {
    const request = {
      seed: String(req.body.seed || "").trim(),
      region: String(req.body.region || "").trim(),
      useTrends: req.body.useTrends === true || req.body.useTrends === "on",
      reviewBeforeImages: req.body.reviewBeforeImages === true || req.body.reviewBeforeImages === "on",
      count: Math.max(1, Math.min(30, Number(req.body.count || 3))),
      imageCount: Math.max(1, Math.min(6, Number(req.body.imageCount || 4))),
      titleCount: Math.max(2, Math.min(8, Number(req.body.titleCount || 4))),
      contentMode: ["auto", "operational", "experience_share"].includes(req.body.contentMode)
        ? req.body.contentMode
        : "auto",
      batchStrategy: ["mixed", "practical", "friendly", "trends"].includes(req.body.batchStrategy)
        ? req.body.batchStrategy
        : "mixed",
      pillar: String(req.body.pillar || "").trim(),
      notes: String(req.body.notes || "").trim(),
      generateImages: req.body.generateImages !== false
    };
    if (!request.seed) return res.status(400).json({ error: "请输入主题或关键词" });
    const job = await enqueueJob(request);
    res.json({ job });
  } catch (error) {
    next(error);
  }
});

app.get("/api/jobs/:id", async (req, res, next) => {
  try {
    const job = await readJob(req.params.id);
    if (!job) return res.status(404).json({ error: "任务不存在" });
    res.json({ job });
  } catch (error) {
    next(error);
  }
});

app.post("/api/jobs/:id/cancel", async (req, res, next) => {
  try {
    const job = await cancelJob(req.params.id);
    if (!job) return res.status(404).json({ error: "任务不存在" });
    res.json({ job });
  } catch (error) {
    next(error);
  }
});

app.post("/api/jobs/:id/approve", async (req, res, next) => {
  try {
    const job = await approveJob(req.params.id, req.body?.posts || []);
    if (!job) return res.status(404).json({ error: "任务不存在" });
    res.json({ job });
  } catch (error) {
    next(error);
  }
});

app.post("/api/jobs/:id/retry", async (req, res, next) => {
  try {
    const job = await retryJob(req.params.id);
    if (!job) return res.status(404).json({ error: "任务不存在" });
    res.json({ job });
  } catch (error) {
    next(error);
  }
});

app.get("/api/jobs/:id/download", async (req, res, next) => {
  try {
    const job = await readJob(req.params.id);
    if (!job) return res.status(404).send("任务不存在");
    const zipPath = path.join(config.jobsDir, req.params.id, `${req.params.id}.zip`);
    if (!fs.existsSync(zipPath)) {
      const { zipJob } = await import("./zip.js");
      await zipJob(req.params.id);
    }
    res.download(zipPath);
  } catch (error) {
    next(error);
  }
});

app.get("/api/jobs/:id/posts/:postId/download", async (req, res, next) => {
  try {
    const job = await readJob(req.params.id);
    if (!job) return res.status(404).send("任务不存在");
    const zipPath = path.join(config.jobsDir, req.params.id, "posts", req.params.postId, `${req.params.postId}.zip`);
    if (!fs.existsSync(zipPath)) return res.status(404).send("ZIP 尚未生成");
    res.download(zipPath);
  } catch (error) {
    next(error);
  }
});

app.get("/media/:jobId/:postId/:file", (req, res) => {
  const filePath = path.join(config.jobsDir, req.params.jobId, "posts", req.params.postId, "images", req.params.file);
  if (!filePath.startsWith(config.jobsDir) || !fs.existsSync(filePath)) return res.status(404).send("not found");
  res.sendFile(filePath);
});

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: error.message || "服务器错误" });
});

await ensureStorage();

app.listen(config.port, config.host, () => {
  console.log(`XHS Workbench listening on http://${config.host}:${config.port}`);
  console.log(`Login: ${config.auth.username} / ${config.auth.password}`);
});
