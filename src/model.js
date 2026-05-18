import { config } from "./config.js";

function stripCodeFence(text) {
  return String(text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

export function parseJsonFromText(text) {
  const cleaned = stripCodeFence(text);
  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first >= 0 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new Error("模型没有返回可解析的 JSON");
  }
}

async function requestJson(url, apiKey, body, { timeoutMs = 180000, signal } = {}) {
  if (!apiKey) {
    throw new Error("缺少模型 API Key，请设置 XHS_TEXT_API_KEY 和 XHS_IMAGE_API_KEY 环境变量");
  }
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signals = signal ? [signal, timeoutSignal] : [timeoutSignal];
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.any(signals)
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`模型请求失败 HTTP ${response.status}: ${text.slice(0, 1000)}`);
  }
  return JSON.parse(text);
}

function readChatCompletion(payload) {
  return payload?.choices?.[0]?.message?.content;
}

function readResponsesText(payload) {
  if (typeof payload?.output_text === "string") return payload.output_text;
  const chunks = [];
  for (const item of payload?.output || []) {
    for (const content of item?.content || []) {
      if (typeof content?.text === "string") chunks.push(content.text);
    }
  }
  return chunks.join("\n");
}

export async function generateJson({ system, user, temperature = 0.8, signal }) {
  const chatUrl = `${config.textModel.baseURL.replace(/\/+$/u, "")}/chat/completions`;
  const messages = [
    { role: "system", content: system },
    { role: "user", content: user }
  ];
  try {
    const payload = await requestJson(chatUrl, config.textModel.apiKey, {
      model: config.textModel.model,
      messages,
      temperature,
      response_format: { type: "json_object" }
    }, { signal });
    return parseJsonFromText(readChatCompletion(payload));
  } catch (error) {
    if (error.name === "AbortError" || signal?.aborted) throw error;
    const responsesUrl = `${config.textModel.baseURL.replace(/\/+$/u, "")}/responses`;
    const payload = await requestJson(responsesUrl, config.textModel.apiKey, {
      model: config.textModel.model,
      input: [
        { role: "system", content: system },
        { role: "user", content: user }
      ],
      temperature,
      text: { format: { type: "json_object" } }
    }, { signal });
    return parseJsonFromText(readResponsesText(payload));
  }
}

function imageExtension(mimeType) {
  if (mimeType?.includes("jpeg") || mimeType?.includes("jpg")) return "jpg";
  if (mimeType?.includes("webp")) return "webp";
  return "png";
}

function parseImagePayload(payload, index) {
  const entry = payload?.data?.[0];
  if (!entry) throw new Error("生图接口没有返回图片数据");
  if (entry.b64_json) {
    const mimeType = entry.mime_type || "image/png";
    return {
      bytes: Buffer.from(entry.b64_json, "base64"),
      mimeType,
      ext: imageExtension(mimeType)
    };
  }
  throw new Error(`暂不支持非 base64 图片返回，第 ${index + 1} 张没有 b64_json`);
}

export async function generateImage({ prompt, signal }) {
  const url = `${config.imageModel.baseURL.replace(/\/+$/u, "")}/images/generations`;
  const payload = await requestJson(url, config.imageModel.apiKey, {
    model: config.imageModel.model,
    prompt,
    n: 1,
    response_format: "b64_json"
  }, { timeoutMs: 240000, signal });
  return parseImagePayload(payload, 0);
}
