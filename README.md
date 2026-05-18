# XHS Workbench

一个本地优先的小红书图文批量生产工作台。它可以根据品牌资料、主题关键词、地区热点和内容风格，批量生成选题、标题、正文、标签、封面文案、图片分镜，并调用 OpenAI 兼容接口生成 3:4 图文图片，最后打包成 ZIP。

> 本项目不内置任何 API Key、真实品牌资料或生成历史。请通过环境变量和网页配置填入你自己的模型渠道与品牌信息。

## Features

- 本地 / 局域网 Web 工作台
- 登录保护
- 批量生成小红书图文选题
- 支持运营图文风、亲民分享风和自动推荐
- 支持地区热点辅助选题
- 自动生成标题候选、正文、标签、封面文案和图片计划
- 自动质检与重写，降低商业感、错别字和同质化
- 调用 OpenAI 兼容 Chat Completions / Responses 接口生成 JSON 内容
- 调用 OpenAI 兼容 Images API 生成配图
- 单套图文和整批内容 ZIP 下载
- 前端可维护品牌资料、合规替换词和视觉风格模板

## Requirements

- Node.js 20+
- 一个 OpenAI 兼容文本模型接口
- 一个 OpenAI 兼容图片生成接口

## Quick Start

```bash
npm install
cp .env.example .env
```

编辑 `.env`：

```bash
XHS_WORKBENCH_PASSWORD=your-strong-password

XHS_TEXT_BASE_URL=https://api.openai.com/v1
XHS_TEXT_API_KEY=your-text-model-api-key
XHS_TEXT_MODEL=gpt-4.1

XHS_IMAGE_BASE_URL=https://api.openai.com/v1
XHS_IMAGE_API_KEY=your-image-model-api-key
XHS_IMAGE_MODEL=gpt-image-1
```

启动：

```bash
npm start
```

访问：

```text
http://127.0.0.1:18777
```

默认账号：

```text
admin
```

默认密码来自 `XHS_WORKBENCH_PASSWORD`。如果没有设置，开发环境会使用 `change-me`，公开部署前必须修改。

## Environment Variables

| Name | Default | Description |
| --- | --- | --- |
| `XHS_WORKBENCH_HOST` | `0.0.0.0` | HTTP 服务监听地址 |
| `XHS_WORKBENCH_PORT` | `18777` | HTTP 服务端口 |
| `XHS_WORKBENCH_USER` | `admin` | 登录账号 |
| `XHS_WORKBENCH_PASSWORD` | `change-me` | 登录密码 |
| `XHS_TEXT_BASE_URL` | `https://api.openai.com/v1` | 文本模型 OpenAI 兼容接口地址 |
| `XHS_TEXT_API_KEY` | empty | 文本模型 API Key |
| `XHS_TEXT_MODEL` | `gpt-4.1` | 文本模型名 |
| `XHS_IMAGE_BASE_URL` | `https://api.openai.com/v1` | 图片模型 OpenAI 兼容接口地址 |
| `XHS_IMAGE_API_KEY` | empty | 图片模型 API Key |
| `XHS_IMAGE_MODEL` | `gpt-image-1` | 图片模型名 |

## Data Layout

生成结果保存在 `data/jobs`：

```text
data/jobs/<job-id>/
  job.json
  topics.json
  posts/
    <post-id>/
      meta.json
      post.md
      publish.txt
      images/
      <post-id>.zip
  <job-id>.zip
```

`data/settings.json` 保存网页中维护的品牌资料和模板配置。

这些文件默认被 `.gitignore` 忽略，不建议提交到公开仓库。

## Open Source Safety

公开仓库前请确认：

- 不提交 `.env`
- 不提交 `data/settings.json`
- 不提交 `data/jobs`
- 不提交 `logs`
- 不提交 `tmp_extract`
- 不提交真实品牌资料、客户资料、联系方式、仓库地址或生成历史
- 不在代码中硬编码 API Key、模型渠道密钥或登录密码

如果你曾经把 API Key 提交到 Git 历史，请立即在供应商后台吊销并重新生成密钥。

## Deployment Notes

这个项目默认适合本地或局域网使用。如果要公网访问，建议使用：

- Cloudflare Tunnel + Cloudflare Access
- Tailscale / ZeroTier 私有网络
- VPS + HTTPS + 反向代理

不要把没有强密码和额外访问控制的实例直接暴露到公网。

## License

MIT
