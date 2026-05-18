import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/u);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const separator = trimmed.indexOf("=");
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    const rawValue = trimmed.slice(separator + 1).trim();
    const value = rawValue.replace(/^(['"])(.*)\1$/u, "$2");
    if (!process.env[key]) process.env[key] = value;
  }
}

loadDotEnv(path.join(rootDir, ".env"));

export const config = {
  rootDir,
  publicDir: path.join(rootDir, "public"),
  dataDir: path.join(rootDir, "data"),
  jobsDir: path.join(rootDir, "data", "jobs"),
  port: Number(process.env.XHS_WORKBENCH_PORT || 18777),
  host: process.env.XHS_WORKBENCH_HOST || "0.0.0.0",
  auth: {
    username: process.env.XHS_WORKBENCH_USER || "admin",
    password: process.env.XHS_WORKBENCH_PASSWORD || "change-me",
    cookieName: "xhs_workbench_session"
  },
  textModel: {
    baseURL: process.env.XHS_TEXT_BASE_URL || "https://api.openai.com/v1",
    apiKey: process.env.XHS_TEXT_API_KEY || "",
    model: process.env.XHS_TEXT_MODEL || "gpt-4.1"
  },
  imageModel: {
    baseURL: process.env.XHS_IMAGE_BASE_URL || "https://api.openai.com/v1",
    apiKey: process.env.XHS_IMAGE_API_KEY || "",
    model: process.env.XHS_IMAGE_MODEL || "gpt-image-1"
  },
  brand: {
    name: "示例品牌",
    business: "为目标用户提供跨境购物、内容种草或本地生活相关服务",
    audience: "目标用户、潜在客户、内容平台读者",
    markets: ["中国", "香港", "新加坡", "英国", "加拿大", "澳大利亚"],
    services: [
      "咨询",
      "方案规划",
      "资料整理",
      "流程提醒",
      "售前答疑",
      "售后协助"
    ],
    constraints: [
      "不要保证结果",
      "不要保证具体时效，除非用户明确给出",
      "不要虚构价格、税费、路线、折扣",
      "不要使用绝对化宣传",
      "不确定的信息要用保守表达"
    ],
    pillars: [
      "新手入门",
      "避坑科普",
      "国家/地区专题",
      "场景清单",
      "服务透明",
      "真实体验分享",
      "痛点共鸣",
      "好物补货",
      "品类测评",
      "合集盘点",
      "问答答疑",
      "季节/节日节点",
      "收纳打包",
      "到仓核对",
      "售后处理",
      "成本意识",
      "留学/海外生活方式"
    ],
    proofPoints: [
      "这里填写品牌背书、服务优势、案例沉淀或用户口碑。",
      "公开内容要把品牌优势转成用户能理解的实用提醒，不要写成夸张宣传。",
      "涉及数字、覆盖范围、时效、价格等信息时，除非经过确认，否则不要写成硬承诺。"
    ],
    serviceFacts: [
      "这里填写可公开复用的服务事实。",
      "服务事实应尽量具体，但不要包含私密地址、联系方式、内部报价或未确认承诺。",
      "每条事实最好能转成一个用户问题、操作提醒或场景清单。"
    ],
    process: [
      "第一步：用户提出需求或输入主题。",
      "第二步：整理资料、确认限制和注意事项。",
      "第三步：输出可执行清单或内容方案。",
      "第四步：根据反馈调整并归档。"
    ],
    faq: [
      "常见问题可以写在这里，生成内容时会作为内部知识库参考。",
      "FAQ 适合沉淀用户反复问的问题、容易误解的概念和操作注意事项。",
      "不要把私人联系方式、内部系统地址或敏感报价放进开源默认配置。"
    ],
    caseMaterials: [
      "案例素材可以写用户场景、问题、解决方式和可转化的内容角度。",
      "案例要脱敏，不要包含真实姓名、联系方式、订单号、地址和未经授权的截图。"
    ],
    contentAngles: [
      "第一次使用：先看流程，再按步骤操作。",
      "避坑提醒：容易漏掉的 3 个细节。",
      "清单收藏：准备前先核对这些信息。",
      "真实体验：把复杂流程讲成用户能照做的步骤。",
      "问答答疑：把高频问题转成一页一问。"
    ],
    doNotPublish: [
      "不要公开详细地址、收件人、手机号、邮箱、社交账号、二维码、小程序码或客服链接。",
      "不要公开内部报价、案例金额、赔付承诺、固定时效、成功率等硬承诺。",
      "不要写“保证”“一定”“全网最低”“官方第一”等绝对化表达。",
      "不要在图片里出现其他品牌、电商平台、真实 App 界面、真实面单、条形码、订单号或聊天截图。"
    ]
  }
};
