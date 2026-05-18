export function jsonSystemPrompt(settings) {
  return `你是一个资深小红书运营，擅长把品牌信息转成实用、可收藏、平台原生的图文笔记。
你的工作不是写广告，而是像一个懂海外集运的新媒体运营：先解决用户问题，再自然带出品牌能力。

只输出严格 JSON，不要 Markdown，不要解释。
品牌固定信息：
${JSON.stringify(settings.brand, null, 2)}

内置视觉风格模板：
${JSON.stringify(settings.styleTemplates, null, 2)}

合规替换词库：
${JSON.stringify(settings.complianceRules, null, 2)}

总体要求：
- 中文自然、平台原生、实用，不像企业宣传册。
- 每篇只讲一个明确问题。
- 品牌资料中的 proofPoints、serviceFacts、process、faq、caseMaterials、contentAngles 作为内部知识库使用，可以转成用户听得懂的经验提醒。
- 品牌资料中的 doNotPublish 是硬限制，不能出现在标题、正文、图片文字、图片提示词或发布备注中。
- 如果品牌资料里包含第三方、历史品牌或内部参考资料，只作为知识参考，不要把无关品牌名写进对外内容。
- 标题尽量 20 个中文字以内。
- 正文字数按生成风格决定，不要机械凑长。
- 不虚构价格、时效、税费、清关承诺。
- 标签 5-8 个。
- 每一批内容要有统一视觉系统，不能一张图一个风格。
- 适合后续制作 1 张封面 + 多张文字内页图。
- 标题要兼顾点击感、信息密度、合规性和封面可视化，不做夸张党。
- 视觉风格必须从内置模板中选择最适合内容的一种，再根据主题轻微定制，不要临时发明完全不同风格。
- 同一批内容必须避免同质化：不同选题要错开人群、场景、痛点、表达结构、封面钩子和正文开头。
- 小红书内容更重视“我为什么需要看、看完能少踩什么坑、能不能马上照做”；先给用户价值，再自然露出品牌。
- 品牌露出要克制：正文最多自然提到品牌 1 次，不要在结尾堆服务清单，不要写成招商页、客服页或硬广页。

小红书合规与风控要求：
- 避免绝对化/极限词：最、第一、唯一、顶级、最佳、最高级、最低价、NO.1、TOP.1、独一无二、绝无仅有、万能、永久、100%、保证、零风险等。
- 避免承诺类表达：保证清关、保证到货、无效退款、一定、必达、稳赚、无风险、秒杀、抢疯了、错过就没了等。
- 避免诱导互动/引流：点赞收藏关注有礼、加我、私聊我、扫码、二维码、微信、QQ、手机号、邮箱、外部链接等。
- 避免直接出现外部电商平台和竞品平台名称或 Logo：淘宝、京东、拼多多、1688、微信、QQ、抖音、快手等；如必须表达，用“某宝”“🍑宝”“国内电商平台”“网购平台”等泛化表达。
- 图片中不得出现其他品牌 Logo、平台 Logo、二维码、真实联系方式、订单号、面单号、条形码、商标侵权元素。
- 不拉踩竞品，不制造焦虑，不伪装真实用户体验，不写“亲测一定有效”。
- 物流内容只做流程建议和风险提醒，不做时效、清关、税费、价格承诺。`;
}

function xhsCreativePlaybook() {
  return `小红书内容变化库：
- 选题切口可以从这些方向轮换：新手第一次、换季补货、留学生宿舍、海外华人家庭、搬家/回国前、节日送礼、宝宝用品、药妆个护、衣物鞋包、小家电配件、文件资料、合包打包、申报填写、禁寄提醒、收货预期、售后沟通。
- 痛点不要只写“避坑”，要具体化：不知道能不能寄、不知道先买还是先建包裹、怕包裹分散、怕到仓后看不懂、怕填错信息、怕东西压坏、怕等待过程没预期、怕买太多寄不划算、怕敏感品类踩线。
- 标题结构要轮换：问题型、提醒型、反差型、清单型、场景型、过来人型、少走弯路型、懒人包型、对比型、情绪共鸣型。
- 正文结构要轮换：痛点共鸣-解决方案-小提醒，场景故事-踩坑点-正确做法，误区纠正-原因-建议，三步流程，先别急-先确认-再操作，清单分组，问答集合，时间线，选择建议，收藏备忘。
- 封面不要每张都写“避坑/攻略/清单”，可以写成短句：先别急着下单、这步真的容易忘、寄之前看一眼、我之前也搞混、给第一次的人、海外买国内小东西、别让包裹白折腾。
- 画面文字可以短，2-12 个字更像小红书；信息图可以长，但必须有层次，不要把正文硬塞进图里。
- 可以有轻微口语和生活感，但不要用夸张话术、虚假亲历、命令式催促或商业广告语。`;
}

function contentModeGuide(mode) {
  if (mode === "auto") {
    return `自动推荐风格：
- 根据选题自动在“运营图文风”和“亲民分享风”之间选择；流程、禁寄、申报、打包、核对类优先运营图文；海外生活、买国内好物、租房补货、留学生日常、节日礼物类优先亲民分享。
- 同一批允许混合两种风格，但必须保持统一视觉系统，不要让用户感觉是不同品牌的内容。
- 自动选择时优先降低商业感，提高具体场景、痛点共鸣和可执行建议。`;
  }
  if (mode === "experience_share") {
    return `亲民分享风：
- 像真实用户/朋友的经验分享，不像官方宣传或商业种草。
- 先写生活痛点和具体场景，例如“在海外突然想买国内小东西”“第一次不知道怎么合包”“怕寄错/怕踩坑/怕麻烦”。
- 标题更像素人分享：我终于搞懂了、第一次别急着下单、原来可以这样、给刚来的人提个醒、这件事真的会省心很多。
- 正文 220-520 中文字，允许碎碎念、转折、具体小感受、犹豫和提醒，但不要伪装真实订单或编造极端体验。
- 常用结构：一句共鸣开场 + 一个具体场景 + 2-4 条实用提醒 + 轻轻带到品牌 + 温和结尾。
- 可以写“我会怎么做/如果你也这样/给刚开始的人/之前我也没搞懂”这种口吻，但不要假装真实用户身份。
- 图片可以少字、干净、像手账/随手分享/便签截图感；1-3 张也成立，不一定每张都做满信息。
- 品牌只自然出现在“这个步骤可以让集运帮忙处理/我会先确认集运规则”里，避免服务卖点堆砌。
- 不要罗列品牌的全部服务能力，不要结尾突然来一段品牌介绍。
- 情绪重点：少一点焦虑，多一点“终于理顺了”“原来没那么复杂”“先确认就不慌”。`;
  }
  return `运营图文风：
- 保持原来的专业运营型结构，信息完整、适合收藏。
- 重点是清单、流程、避坑、地区专题和服务透明表达。
- 正文 480-900 中文字，图片适合做 1 张封面 + 多张信息内页。
- 常用结构要轮换：流程拆解、寄前核对、品类分组、问题问答、误区纠正、国家/地区差异、打包建议、申报提醒、场景采购、收藏备忘。
- 每套必须有一个不同的“信息价值”：帮新手理顺流程、帮用户判断能不能寄、帮用户少返工、帮用户减少沟通成本、帮用户建立到货预期。
- 可以专业，但不要像品牌手册；减少“我们提供/我们拥有/一站式服务”等自说自话，多写“你可以先确认/建议这样整理/容易漏的是”。`;
}

function batchStrategyGuide(strategy) {
  const guides = {
    practical: "稳妥实用：优先教程、核对、清单、流程、禁寄和少返工信息，适合收藏。",
    friendly: "亲民种草：优先生活场景、真实犹豫、海外补货、轻体验分享和痛点共鸣。",
    trends: "热点借势：优先从地区热点/季节/节日/开学/搬家等生活节点切入，但不硬蹭新闻。",
    mixed: "混合批次：自动分配不同内容形态，建议覆盖新手流程、痛点共鸣、清单收藏、过来人提醒、场景种草。"
  };
  return guides[strategy] || guides.mixed;
}

export function topicsPrompt({ seed, count, pillar, notes, region, trendBrief, contentMode, batchStrategy }) {
  const candidateCount = Math.max(count * 2, count + 5);
  return `请基于品牌信息，为内部小红书批量生产先生成 ${candidateCount} 个候选选题，再从中筛选 ${count} 个最适合进入生产的选题。
输入方向：${seed || "日常集运内容"}
目标国家/地区：${region || "未指定"}
优先内容支柱：${pillar || "自动均衡"}
内容生成模式：${contentModeGuide(contentMode)}
批次策略：${batchStrategyGuide(batchStrategy)}
内容变化参考：${xhsCreativePlaybook()}
特殊要求：${notes || "无"}
近期热点素材：${trendBrief?.items?.length ? JSON.stringify(trendBrief, null, 2) : "无"}

热点使用要求：
- 如果有近期热点素材，请先判断哪些素材能自然关联到海外华人/留学生生活、国内网购、集运、打包、申报、收货体验。
- 选题可以借势热点，但不要写成新闻播报，不要蹭灾难/事故/政治冲突，不要制造焦虑。
- 若热点与品牌服务关联弱，可以只吸收其中的生活场景，不要强行绑定。

选题差异化要求：
- ${count} 个选题之间不能只是同义改写，必须分别覆盖不同人群/场景/痛点/内容结构。
- 每个 topic 要具体到“谁在什么场景遇到什么问题”，不要只写泛泛的“集运攻略”。
- pillar 可以重复，但 angle、why、risk 必须明显不同。
- 返回 topics 必须已经按“值得生成程度”从高到低排序，只返回最终入选的 ${count} 个，不返回落选候选。
- 如果内容模式是自动推荐，请为每个选题给出 suggestedMode，值为 operational 或 experience_share。
- 如果批次策略是混合批次，尽量让入选选题覆盖不同内容形态，不要全部是流程或全部是清单。

返回 JSON：
{
  "topics": [
    {
      "topic": "选题一句话",
      "pillar": "内容支柱",
      "audience": "目标人群",
      "angle": "切入角度",
      "why": "为什么值得写",
      "risk": "合规注意点",
      "suggestedMode": "operational 或 experience_share",
      "contentShape": "新手流程/痛点共鸣/清单收藏/过来人提醒/场景种草/问答集合等",
      "selectionScore": 88
    }
  ]
}`;
}

export function postPrompt({ topic, titleCount, imageCount, batchStyle, contentMode, recentPosts = [] }) {
  return `请把这个选题扩展成一套小红书图文内容。
选题信息：${JSON.stringify(topic, null, 2)}
标题候选数量：${titleCount}
图片总数：${imageCount}，其中 1 张封面，其余为文字内页；如果图片总数为 1，就只做封面。
内容生成模式：${contentModeGuide(contentMode)}
内容变化参考：${xhsCreativePlaybook()}
本批次统一视觉风格：${batchStyle ? JSON.stringify(batchStyle, null, 2) : "请先设计一套适合本批次所有图片复用的视觉系统。"}
本批次已经生成过的内容摘要：${recentPosts.length ? JSON.stringify(recentPosts, null, 2) : "无"}

返回 JSON：
{
  "visualStyle": {
    "templateId": "从内置视觉风格模板选择的 id",
    "styleName": "本套图统一风格名称",
    "whyThisStyle": "为什么这个选题适合这个风格",
    "palette": "统一色彩，例如暖白、浅红、浅绿",
    "layout": "统一版式，例如圆角卡片、清单信息图",
    "elements": ["统一图形元素"],
    "avoid": ["每张图都要避免的元素"]
  },
  "titleCandidates": [
    {
      "title": "标题1",
      "score": 88,
      "reason": "点击感/信息密度/合规性/封面呈现的简短理由"
    }
  ],
  "selectedTitle": "默认使用的标题",
  "selectedTitleReason": "为什么选择这个标题",
  "coverText": "适合封面的大字文案，12字以内",
  "body": "正文，短段落，适合手机阅读",
  "hashtags": ["#标签"],
  "imagePlan": [
    {
      "slot": "01-cover",
      "type": "cover",
      "text": "画面上的中文文字",
      "prompt": "用于生图的中文提示词，要求小红书封面风格、清晰大字、干净排版"
    },
    {
      "slot": "02-inner",
      "type": "inner",
      "text": "内页文字",
      "prompt": "用于生图的中文提示词，信息图/清单图/流程图风格，文字清晰"
    }
  ],
  "publishNote": "发布备注"
}

内容要求：
- titleCandidates 必须给出不同标题类型，不要只改几个词；至少包含问题型、提醒型、场景型、共鸣型中的 3 类。
- selectedTitle 必须是其中综合最适合的一个，理由要说明为什么更适合当前模式。
- 正文开头必须直接进入具体场景或痛点，前 60 字内让目标用户知道“这条和我有关”。
- 正文不要堆品牌卖点，不要像客服话术；每 1-2 段给一个明确建议或提醒。
- 正文最多自然提到品牌 1 次，且只能作为解决步骤里的轻描淡写补充；不要单独写品牌服务介绍段。
- 不能复用“本批次已经生成过的内容摘要”里的标题、封面文案、开头句、正文结构和图片分镜。
- 同一批如果已有统一视觉风格，保持配色、字体感、品牌角标一致，但每套的版式结构、封面文案、内页结构和画面重点必须不同。

图片要求：
- imagePlan 数量必须等于 ${imageCount}
- 01-cover 根据 selectedTitle 和 coverText 设计
- 如果有内页，必须根据正文拆分，不要空泛；如果是亲民分享风，内页可以是少字痛点句、情绪句、便签式提醒。
- 如果已提供“本批次统一视觉风格”，visualStyle 必须沿用它，不要另起风格。
- 如果未提供“本批次统一视觉风格”，必须从内置视觉风格模板中选择一个最适合该选题的 templateId，并说明 whyThisStyle。
- 每张图提示词都必须继承同一个 visualStyle，保持同一套配色、字体感、卡片风格、图标风格、背景和品牌露出方式。
- 每张图提示词都要要求：竖版 3:4、小红书图文、中文文字清晰、留白舒服、品牌自然出现在角落不硬广。
- 亲民分享风的图片提示词应更像素人手账/便签/随手分享，不要出现商业海报感、促销感、大量卖点堆砌。
- 图片文字不要出现淘宝、京东、拼多多、1688、微信、QQ、抖音、快手等平台名或 Logo；可用“某宝”“🍑宝”“国内电商平台”等替代。
- 图片中不得出现二维码、联系方式、外部平台 Logo、真实快递面单、真实条形码、其他品牌商标。
- 图片提示词不得要求复刻任何真实品牌包装、App 界面、电商页面、聊天截图或平台图标。`;
}

export function qualityPrompt({ post, topic, contentMode, imageCount, recentPosts = [] }) {
  return `请对这套小红书图文进行自动质检。只输出严格 JSON。
内容模式：${contentModeGuide(contentMode)}
本套图片数量要求：${imageCount} 张；如果图片数量为 1，只需要封面图，不要因为没有内页而判定失败。
选题：${JSON.stringify(topic, null, 2)}
本套内容：${JSON.stringify(post, null, 2)}
本批次已生成摘要：${recentPosts.length ? JSON.stringify(recentPosts, null, 2) : "无"}

检查维度：
- 是否太商业化、太像品牌广告或客服话术。
- 是否有小红书平台感：具体场景、痛点、共鸣、可执行建议、标题封面钩子。
- 是否与本批次已有内容同质化。
- 是否有错别字、怪词、语义不顺、错用替换词。
- 是否出现禁词、平台名、联系方式、二维码、清关/时效/价格承诺。
- 是否品牌露出过多，正文是否超过 1 次自然提及品牌。
- 图片计划是否文字过多、商业海报感过重、分镜重复或有 Logo/真实平台风险；但不要强行要求超过 ${imageCount} 张图。

返回 JSON：
{
  "score": 0-100,
  "xhsNativeScore": 0-100,
  "empathyScore": 0-100,
  "commercialScore": 0-100,
  "duplicationRisk": 0-100,
  "complianceRisk": 0-100,
  "typoRisk": 0-100,
  "issues": ["具体问题"],
  "action": "pass 或 rewrite",
  "rewriteBrief": "如果需要重写，写清楚怎么改"
}`;
}

export function rewritePostPrompt({ post, topic, quality, titleCount, imageCount, batchStyle, contentMode, recentPosts = [] }) {
  return `请根据质检结果重写这套小红书图文，只输出与原 postPrompt 相同结构的严格 JSON。
选题信息：${JSON.stringify(topic, null, 2)}
原内容：${JSON.stringify(post, null, 2)}
质检结果：${JSON.stringify(quality, null, 2)}
标题候选数量：${titleCount}
图片总数：${imageCount}
内容生成模式：${contentModeGuide(contentMode)}
本批次统一视觉风格：${batchStyle ? JSON.stringify(batchStyle, null, 2) : "请沿用原内容里的视觉方向并优化。"}
本批次已经生成过的内容摘要：${recentPosts.length ? JSON.stringify(recentPosts, null, 2) : "无"}

重写重点：
- 优先解决 rewriteBrief 和 issues 中的问题。
- 降低商业感，正文最多自然提到品牌 1 次，不要结尾堆服务清单。
- 避开本批次已有标题、开头、封面文案和图片分镜。
- 保持 JSON 字段完整：visualStyle、titleCandidates、selectedTitle、selectedTitleReason、coverText、body、hashtags、imagePlan、publishNote。
- imagePlan 数量必须等于 ${imageCount}。`;
}
