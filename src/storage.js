import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";

export async function ensureStorage() {
  await fs.mkdir(config.jobsDir, { recursive: true });
}

export function settingsPath() {
  return path.join(config.dataDir, "settings.json");
}

export function jobDir(jobId) {
  return path.join(config.jobsDir, jobId);
}

export function postDir(jobId, postId) {
  return path.join(jobDir(jobId), "posts", postId);
}

export async function readJson(filePath, fallback = null) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
}

export async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fs.rename(tmpPath, filePath);
}

export async function readSettings() {
  return readJson(settingsPath(), null);
}

export async function writeSettings(settings) {
  await writeJson(settingsPath(), settings);
}

export async function readJob(jobId) {
  return readJson(path.join(jobDir(jobId), "job.json"));
}

export async function writeJob(job) {
  job.updatedAt = new Date().toISOString();
  await writeJson(path.join(jobDir(job.id), "job.json"), job);
}

export async function listJobs() {
  await ensureStorage();
  const entries = await fs.readdir(config.jobsDir, { withFileTypes: true });
  const jobs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const job = await readJob(entry.name).catch(() => null);
    if (job) jobs.push(job);
  }
  return jobs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
