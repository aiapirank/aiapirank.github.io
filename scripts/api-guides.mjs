// 官方 API 独立指南页：承接 aiapirank 在 Bing 上已有的高曝光产品词
// （gemini api 15k、deepseek api* 8.7k、gpt api 1.4k、grokapi 1k），
// 先讲清楚官方入口、计费结构与国内条件，再把对应厂商的中转站实测榜作为备选路径链接出去。

export const API_GUIDES = [
  {
    slug: "gemini-api",
    vendorKey: "Google",
    vendorSlug: "gemini",
    name: "Gemini API",
    board: "gemini4carbon",
    model: "Gemini 4 Carbon",
    comparison: "先比较同一型号的报价和延迟。要处理图片或 PDF，再用同一份样本测试，核对多模态输入的实际扣费。",
    title: "Gemini API 怎么开通与收费（2026）｜官方入口与国内接入指南",
    description:
      "2026 Gemini API 实操指南：拆解 Google AI Studio 与 Vertex AI 两大官方入口差异、Key 申请与 curl 验证、百万 token 分档计费规则，以及国内直连与中转站接入的取舍要点。",
    h1: "Gemini API 开通与计费指南",
    lead:
      "调用 Google Gemini 模型前，先选对官方入口：个人与原型验证走 Google AI Studio，企业级配额、权限与合规结算走 Vertex AI。",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/",
    authNote: "原生接口使用 x-goog-api-key；OpenAI 兼容层使用 Authorization: Bearer。",
    cards: [
      {
        title: "Google AI Studio（个人与原型）",
        body: "登录 Google 账号即可生成 API Key，附带免费测试额度，适合快速验证模型能力；缺点是免费层 RPM/RPD 限额偏紧，且缺少企业级 SLA。",
      },
      {
        title: "Vertex AI（企业与生产）",
        body: "基于 Google Cloud 项目与结算账号，支持 IAM 细粒度权限、更高并发配额、区域部署与正式账单，适合长期生产和合规团队。",
      },
      {
        title: "按上下文分档计费",
        body: "Gemini 除区分输入/输出单价外，超长上下文档位（例如超过 200K tokens）与图片/音视频多模态输入往往采用独立费率，不能只按最低起步价估算。",
      },
      {
        title: "国内接入的现实门槛",
        body: "直连官方需同时满足境外网络环境与外币扣款方式。缺少任一条件时，常见替代是支持人民币结算的中转站，但务必确认是否完整转发多模态和原生工具调用。",
      },
    ],
    steps: [
      "在 Google AI Studio 或 Google Cloud 控制台创建绑定项目的 API Key，并写入本地环境变量 GEMINI_API_KEY。",
      "先用 curl 请求模型列表接口，确认网络、Key 与项目结算状态正常，再去配置第三方客户端。",
      "若接入仅支持 OpenAI 协议的客户端，可使用官方提供的 OpenAI 兼容端点；涉及图片、PDF 长文档或函数调用时，优先用原生接口对照验证。",
      "对比成本时，用同一段长上下文样本记录输入、输出与缓存 token 明细，核对是否触发高上下文档位单价。",
    ],
    curl: `curl "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY"`,
    faq: [
      {
        question: "Gemini API 有免费额度吗？够生产用吗？",
        answer: "Google AI Studio 提供免费层用于开发与原型测试，但有严格的每分钟请求数（RPM）和每日上限，且部分高阶模型受限。正式线上业务需要开启付费结算或迁移到 Vertex AI。",
      },
      {
        question: "Gemini API 的 OpenAI 兼容地址能替代原生接口吗？",
        answer: "常规文本对话可以兼容，但多模态输入、超长文档解析、特定工具调用参数及最新实验特性往往优先在原生接口提供，复杂场景建议以原生接口为准。",
      },
      {
        question: "没有境外信用卡怎么在国内调用 Gemini API？",
        answer: "官方入口通常需要境外支付方式和可用网络环境；国内个人开发者多选择支持支付宝/微信结算的中转站。注意请求会经过第三方网关，敏感业务仍建议走官方渠道。",
      },
      {
        question: "怎样测试中转站的 Gemini 通道是不是“真多模态”？",
        answer: "不要只发纯文本问候。直接传一张高分辨率图片或一份数万字文档，观察是否超时、报错或被截断，同时核对账单里的模型名与 token 计费。",
      },
    ],
  },
  {
    slug: "deepseek-api",
    vendorKey: "DeepSeek",
    vendorSlug: "deepseek",
    name: "DeepSeek API",
    board: "deepseekv41flash",
    model: "DeepSeek V4.1 Flash",
    comparison: "先看同一型号的在线率和延迟，再用相同的提示词对比官方和中转站账单。缓存命中和未命中的输入要分开算。",
    title: "DeepSeek API 开放平台入口｜购买与充值指南、API Key 申请及价格对比",
    description:
      "DeepSeek API 在哪里购买、怎么充值？从官方开放平台 platform.deepseek.com 创建 API Key，完成首次调用，按缓存命中、输入和输出用量核对费用，再比较中转站的报价、在线率和延迟。",
    h1: "DeepSeek API 开放平台购买与充值指南",
    lead:
      "购买 DeepSeek API 用量，先登录官方开放平台，给自己的账户充值，再创建 API Key。无需购买他人的密钥。需要备用线路或用一个 Key 调用多家模型时，再比较第三方中转站。",
    officialUrl: "https://platform.deepseek.com/",
    endpoint: "https://api.deepseek.com/v1",
    authNote: "完全兼容 OpenAI 协议，请求头使用 Authorization: Bearer $DEEPSEEK_API_KEY。",
    cards: [
      {
        title: "官方入口 platform.deepseek.com",
        body: "直接用国内手机号或邮箱注册，在控制台生成 API Key 并用微信/支付宝充值，企业账户可直接申请发票，无需任何境外支付工具。",
      },
      {
        title: "把两份账单换算成人民币",
        body: "按相同模型和用量，分别计算缓存命中、未命中的输入费用和输出费用。中转站再核对分组倍率与充值汇率。例如直连花 2 元，中转实付 3 元，实际成本就是直连的 1.5 倍。这里是算例，不是报价。",
      },
      {
        title: "缓存命中显著拉低账单",
        body: "DeepSeek 对重复前缀提供上下文缓存折扣。代码助手、系统提示词较长的多轮对话场景中，缓存命中率高低往往比单价本身更能决定实际花费。",
      },
      {
        title: "分辨“DeepSeek API 购买”渠道",
        body: "搜索购买时务必核对域名是否为 platform.deepseek.com。非官方页面多为第三方聚合中转站或代充，只适合需要多模型统一 Key 或高峰备用通道的场景。",
      },
    ],
    steps: [
      "访问官方开放平台 platform.deepseek.com 注册账号，按需小额充值并在「API Keys」页面创建独立密钥。",
      "在 OpenAI 兼容客户端里将 Base URL 设为 https://api.deepseek.com（若客户端不自动补 /v1，则填 https://api.deepseek.com/v1）。",
      "用下方 curl 发送一次测试请求，确认模型 ID、流式返回与账单扣费正常。",
      "若项目需要同时调度 DeepSeek、Claude、GPT、Gemini 等多家模型，再结合本站 DeepSeek 中转站实测榜挑选高在线率聚合渠道作为统一入口或备用线路。",
    ],
    curl: `curl https://api.deepseek.com/chat/completions \\
  -H "Authorization: Bearer $DEEPSEEK_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"deepseek-chat","messages":[{"role":"user","content":"ping"}]}'`,
    faq: [
      {
        question: "DeepSeek API 开放平台支持国内支付和开发票吗？",
        answer: "支持。官方开放平台直接使用人民币充值，企业实名后可按平台流程申请发票，不需要海外信用卡或代充。",
      },
      {
        question: "只调用 DeepSeek 模型，有必要买中转站吗？",
        answer: "大多数情况下没必要。直接走官方开放平台没有中间转发层，价格透明且稳定性更好；只有需要一个 Key 混用多家模型，或在高峰期准备备用通道时才考虑中转站。",
      },
      {
        question: "DeepSeek 网页版或 App 会员能用来调 API 吗？",
        answer: "不能。网页/App 面向终端对话产品，API 属于开放平台按 token 计费的开发者接口，两者的账户余额与额度完全独立。",
      },
      {
        question: "为什么调用 DeepSeek API 偶尔遇到限流或响应变慢？",
        answer: "通常出现在工作日高峰或新模型发布期。建议在客户端设置合理超时与指数退避重试，关键业务可再配置一条高在线率的聚合中转通道作为故障兜底。",
      },
    ],
  },
  {
    slug: "gpt-api",
    vendorKey: "OpenAI",
    vendorSlug: "openai-gpt",
    name: "GPT API",
    board: "gpt63astra",
    model: "GPT-6.3 Astra",
    comparison: "按同一型号比较价格和延迟。用于编程时，再用一条带工具调用的请求验证 Responses 接口，并核对缓存费用。",
    title: "GPT API（OpenAI）开通指南 2026｜价格、限流与国内接入方式",
    description:
      "2026 GPT API（OpenAI Platform）开通与使用说明：区分 ChatGPT 订阅与按量 API、项目级 Key 与速率分级（Tier）机制、Responses/Chat 接口示例，以及国内开发者的合规替代路径。",
    h1: "GPT API 开通与接入指南",
    lead:
      "OpenAI 的 GPT API 是按 token 计费的开发者接口，和 ChatGPT Plus/Pro 网页订阅完全独立。搞清楚组织分级、接口格式与风控边界，可以少踩九成接入坑。",
    endpoint: "https://api.openai.com/v1",
    authNote: "统一使用 Authorization: Bearer $OPENAI_API_KEY，建议按项目隔离密钥并设置月预算上限。",
    cards: [
      {
        title: "API 余额与 ChatGPT 订阅分离",
        body: "ChatGPT 网页订阅额度不能拿来调 API；调用 GPT API 必须在 OpenAI Platform 单独预充值并创建项目级 API Key。",
      },
      {
        title: "速率分级（Usage Tier）决定并发",
        body: "新账号默认处于低级别 Tier，RPM/TPM 限额较低，容易触发 429 限流；随历史充值与账龄增长，限额才会自动上调。",
      },
      {
        title: "Chat Completions 与 Responses API",
        body: "传统客户端普遍走 /v1/chat/completions，新一代代理与编程工具（如 Codex）大量转向 /v1/responses，选渠道时要核对两条协议是否都兼容。",
      },
      {
        title: "国内接入的取舍与风险",
        body: "官方账号对注册环境、境外支付卡和调用来源风控较严；若改用支持国内支付的中转站，务必核对具体 GPT 模型版本、缓存计费与工具调用完整性。",
      },
    ],
    steps: [
      "在 OpenAI Platform 创建组织与项目，开启预付费余额并设置 Hard Limit 防止密钥泄露造成超额扣费。",
      "生成项目专属 API Key，存入环境变量 OPENAI_API_KEY，避免硬编码进前端或公开仓库。",
      "用 curl 测试目标模型的最小请求，核对 HTTP 状态码与 usage 字段的输入/输出 token 数。",
      "若需国内直连或一站式对比多款模型，可查看本站 GPT 中转站实测榜，先小额充值并用同一 prompt 做多站横向实测。",
    ],
    curl: `curl https://api.openai.com/v1/chat/completions \\
  -H "Authorization: Bearer $OPENAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"控制台可用 GPT 模型 ID","messages":[{"role":"user","content":"ping"}]}'`,
    faq: [
      {
        question: "买了 ChatGPT Plus 就能直接用 GPT API 吗？",
        answer: "不能。ChatGPT Plus 是网页与客户端产品订阅，不包含 OpenAI Platform 的 API 调用余额；调 API 必须在平台后台单独充值。",
      },
      {
        question: "新申请的 GPT API Key 为什么一并发就报 429？",
        answer: "通常是账号处于初始 Tier 档位，每分钟请求数（RPM）或 token 上限偏低。先降低并发并加入退避重试，同时检查后台是否已成功预充余额。",
      },
      {
        question: "中转站标称的 GPT 低倍率为什么实际账单差别很大？",
        answer: "实际花费取决于充值换算比例、模型倍率、分组倍率、缓存读写价以及失败请求是否扣费。最稳妥的办法是用同一条真实任务复算一次实际人民币账单。",
      },
      {
        question: "怎样判断一个 GPT 中转站能不能接编程或 Agent 工具？",
        answer: "除了普通聊天，必须实测流式输出（stream）、工具调用（function calling / tools）、长上下文与 Responses API 兼容性，缺一项都会导致代理工具报错。",
      },
    ],
  },
  {
    slug: "grok-api",
    vendorKey: "xAI",
    vendorSlug: "xai-grok",
    name: "Grok API",
    board: "grok47",
    model: "Grok 4.7",
    comparison: "比较同一型号的报价时，先看样本量和在线率。再用自己的请求测试流式输出，确认高峰期的等待时间能否接受。",
    title: "Grok API（xAI）怎么申请与计费（2026）｜接口兼容与国内使用",
    description:
      "2026 Grok API（xAI）申请与接入指南：整理 console.x.ai 开通流程、OpenAI 协议兼容端点、输入输出计费与生态差异，并说明支持 Grok 通道的国内中转站筛选要点。",
    h1: "Grok API 申请与使用指南",
    lead:
      "xAI 提供的 Grok API 在接口层面高度兼容 OpenAI 协议，接入改造成本极低；真正的门槛在于境外支付条件，以及第三方渠道覆盖面比 OpenAI / Anthropic 窄得多。",
    endpoint: "https://api.x.ai/v1",
    authNote: "兼容 OpenAI SDK 与客户端，使用 Authorization: Bearer $XAI_API_KEY 鉴权。",
    cards: [
      {
        title: "官方控制台 console.x.ai",
        body: "登录 xAI Console 创建 Team 与 API Key，绑定支持外币扣款的支付方式后即可按量调用，无需复杂的云平台项目配置。",
      },
      {
        title: "无缝兼容 OpenAI SDK",
        body: "只需把现有 OpenAI SDK 或聊天客户端的 Base URL 改为 https://api.x.ai/v1 并替换为 xAI Key，即可快速完成首次跑通。",
      },
      {
        title: "模型与参数细微差异",
        body: "虽然协议兼容，但 Grok 的上下文长度、工具调用字段、推理模式参数与 OpenAI 并非 100% 等价，复杂工作流切换前需逐项实测。",
      },
      {
        title: "第三方渠道较少，优先选综合站",
        body: "相比 GPT 与 Claude，支持 Grok 的中转站数量有限。如果通过中转使用，建议优先挑同时覆盖多家主流模型的综合站点，通道异常时便于立刻切换。",
      },
    ],
    steps: [
      "访问 console.x.ai 登录账号，新建 API Key 并按开发/生产环境分开管理。",
      "将 Base URL 设为 https://api.x.ai/v1，在控制台确认当前可用的 Grok 模型 ID。",
      "使用下方 curl 验证连通性与返回耗时，再接入正式应用或客户端。",
      "若没有境外支付方式，可到本站 Grok API 中转站实测榜按在线率与退款政策筛选综合型站点，先小额试跑再决定长期使用。",
    ],
    curl: `curl https://api.x.ai/v1/chat/completions \\
  -H "Authorization: Bearer $XAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"控制台可用 Grok 模型 ID","messages":[{"role":"user","content":"ping"}]}'`,
    faq: [
      {
        question: "Grok API 可以直接用 OpenAI 的 Python / Node SDK 调用吗？",
        answer: "可以。只需在初始化客户端时把 baseURL 改为 https://api.x.ai/v1 并填入 xAI 的 API Key，再指定控制台里的 Grok 模型名即可。",
      },
      {
        question: "X（Twitter）Premium 会员包含 Grok API 额度吗？",
        answer: "不包含。X 会员是在网页/App 内对话使用的消费级订阅，Grok API 需要在 console.x.ai 单独开通并按 token 计费。",
      },
      {
        question: "为什么支持 Grok 的中转站比 GPT/Claude 少很多？",
        answer: "上游供货渠道和市场需求量都相对集中，只有覆盖较全的综合型中转站会维护稳定的 Grok 线路，因此更建议看长期在线率而非低价宣传。",
      },
      {
        question: "在国内如何稳定调用 Grok API？",
        answer: "具备境外网络与外币卡时优先直连官方 console.x.ai；否则选择支持国内支付、在线率高且明确支持退款的综合中转站，并保留备用模型配置。",
      },
    ],
  },
];

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function renderApiGuidePage({ guide, vendorSiteCount, totalSites, updatedDate, siteOrigin, baiduScript }) {
  const canonical = `${siteOrigin}/${guide.slug}/`;
  const boardLink = (placement, label) => {
    const url = new URL(`/leaderboard/${guide.board}/`, "https://www.hvoyai.com");
    url.search = new URLSearchParams({
      utm_source: "aiapirank", utm_medium: "referral", utm_campaign: guide.slug, utm_content: placement,
    });
    return `<a class="${placement === "hero" ? "ghost-action" : "primary-action"}" href="${escapeHtml(url)}" target="_blank" rel="nofollow noopener">${escapeHtml(label)} <span aria-hidden="true">↗</span></a>`;
  };
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(updatedDate) ? updatedDate : "";
  const displayDate = dateText ? dateText.replaceAll("-", ".") : "最近一次同步";
  const otherGuides = API_GUIDES
    .filter((item) => item.slug !== guide.slug)
    .map((item) => `<a href="../${item.slug}/">${escapeHtml(item.name)} 开通指南</a>`)
    .join("\n            ");

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${canonical}#article`,
        headline: guide.title,
        description: guide.description,
        inLanguage: "zh-CN",
        ...(dateText ? { dateModified: dateText } : {}),
        mainEntityOfPage: canonical,
        publisher: { "@id": `${siteOrigin}/#organization` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "AI 中转站排行榜", item: `${siteOrigin}/` },
          { "@type": "ListItem", position: 2, name: `${guide.name} 指南`, item: canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        inLanguage: "zh-CN",
        mainEntity: guide.faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };

  const jsonLd = JSON.stringify(structuredData, null, 2).replaceAll("<", "\\u003c");

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="content-language" content="zh-CN" />
    <title>${escapeHtml(guide.title)}</title>
    <meta name="description" content="${escapeHtml(guide.description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <meta name="theme-color" content="#0b1020" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${escapeHtml(guide.title)}" />
    <meta property="og:description" content="${escapeHtml(guide.description)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:site_name" content="AI API Rank" />
    <meta property="og:locale" content="zh_CN" />
    <meta property="og:image" content="${siteOrigin}/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(guide.title)}" />
    <meta name="twitter:description" content="${escapeHtml(guide.description)}" />
    <meta name="twitter:image" content="${siteOrigin}/og-image.png" />
    <link rel="canonical" href="${canonical}" />
    <link rel="alternate" hreflang="zh-CN" href="${canonical}" />
    <link rel="alternate" hreflang="x-default" href="${canonical}" />
    <link rel="icon" href="../favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="../styles.css?v=20261211-1" />
    <script type="application/ld+json">
${jsonLd.split("\n").map((line) => `      ${line}`).join("\n")}
    </script>
    ${baiduScript}
  </head>
  <body>
    <header class="site-header">
      <div class="shell header-inner">
        <a class="brand" href="../" aria-label="AI API Rank 首页">
          <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
          <span><strong>AI API</strong><small>RANK / 2026</small></span>
        </a>
        <nav class="site-nav" aria-label="主要导航">
          <a href="../">完整榜单</a>
          <a href="../vendor/${guide.vendorSlug}/">${escapeHtml(guide.name)} 中转榜</a>
          <a href="#faq-title">常见问题</a>
        </nav>
      </div>
    </header>

    <main>
      <section class="hero shell vendor-hero" aria-labelledby="page-title">
        <div class="hero-copy">
          <nav class="breadcrumb" aria-label="面包屑导航">
            <a href="../">AI 中转站排行榜</a> <span aria-hidden="true">/</span> <span>${escapeHtml(guide.name)} 指南</span>
          </nav>
          <h1 id="page-title">${escapeHtml(guide.h1)}</h1>
          <p class="hero-description">${escapeHtml(guide.lead)}</p>
          <div class="hero-actions">
${guide.officialUrl ? `            <a class="primary-action" href="${escapeHtml(guide.officialUrl)}" target="_blank" rel="noopener">前往 DeepSeek 官方开放平台 <span aria-hidden="true">↗</span></a>` : `            <a class="primary-action" href="#quickstart">查看接入步骤 <span aria-hidden="true">↓</span></a>`}
            ${boardLink("hero", "禾维 AI · 中转站实测比价")}
          </div>
        </div>
        <aside class="snapshot-card" aria-label="接入概览">
          <dl class="snapshot-grid">
            <div><dt>收录支持站点</dt><dd>${vendorSiteCount}</dd></div>
            <div><dt>总榜评测家数</dt><dd>${totalSites}</dd></div>
            <div><dt>官方入口</dt><dd>按量计费</dd></div>
            <div><dt>数据状态</dt><dd>每日同步</dd></div>
          </dl>
          <div class="snapshot-card__footer"><span>更新于</span><strong>${escapeHtml(displayDate)}</strong></div>
        </aside>
      </section>

      <section class="guide-section shell" aria-labelledby="overview-title">
        <div class="section-heading">
          <div>
            <p class="section-index">01 / OFFICIAL VS RELAY</p>
            <h2 id="overview-title">${escapeHtml(guide.name)} 核心要点</h2>
          </div>
        </div>
        <div class="guide-grid">
${guide.cards.map((card) => `          <article class="guide-card">
            <h3>${escapeHtml(card.title)}</h3>
            <p>${escapeHtml(card.body)}</p>
          </article>`).join("\n")}
        </div>
      </section>

      <section class="ranking-section shell" id="quickstart" aria-labelledby="quickstart-title">
        <div class="section-heading">
          <div>
            <p class="section-index">02 / QUICKSTART</p>
            <h2 id="quickstart-title">开通与连通性验证步骤</h2>
          </div>
          <p>接口地址：<code>${escapeHtml(guide.endpoint)}</code></p>
        </div>

        <div class="vendor-intro">
          <h3>鉴权与端点说明</h3>
          <p>${escapeHtml(guide.authNote)}</p>
          <p class="vendor-tip"><strong>最小验证</strong>先跑通一条 curl 确认 Key、网络和模型 ID 正常，再去配置客户端或充值更高额度。</p>
        </div>

        <div class="vendor-intro vendor-intro--detail">
          <h3>四步上手清单</h3>
${guide.steps.map((step, index) => `          <p><strong>0${index + 1}.</strong> ${escapeHtml(step)}</p>`).join("\n")}
          <pre><code>${escapeHtml(guide.curl)}</code></pre>
        </div>

        <div class="funnel-cta">
          <div class="funnel-cta__copy">
            <h3>${escapeHtml(guide.model)} 中转站实测与比价</h3>
            <p>${escapeHtml(guide.comparison)}</p>
            <p>禾维 AI 提供第三方中转站报价，不是官方充值入口。也可查看<a href="../vendor/${guide.vendorSlug}/">本站 ${vendorSiteCount} 家支持 ${escapeHtml(guide.name)} 的中转站</a>。</p>
          </div>
          ${boardLink("quickstart", "到禾维 AI 看报价、在线率和延迟")}
        </div>
      </section>

      <section class="guide-section shell" aria-labelledby="faq-title">
        <div class="section-heading">
          <div>
            <p class="section-index">03 / FAQ</p>
            <h2 id="faq-title">关于 ${escapeHtml(guide.name)} 的常见问题</h2>
          </div>
        </div>
        <div class="faq-block">
          <div class="faq-list">
${guide.faq.map((item) => `            <details class="faq-item">
              <summary>${escapeHtml(item.question)}</summary>
              <p>${escapeHtml(item.answer)}</p>
            </details>`).join("\n")}
          </div>
        </div>

        <div class="vendor-links">
          <h3>更多官方 API 指南与榜单</h3>
          <div class="vendor-link-list">
            <a href="../">全部 ${totalSites} 家中转站总榜</a>
            <a href="../vendor/${guide.vendorSlug}/">${escapeHtml(guide.name)} 中转站榜（${vendorSiteCount} 家）</a>
            ${otherGuides}
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="shell footer-inner">
        <div>
          <a class="brand brand--footer" href="../">
            <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
            <span><strong>AI API</strong><small>RANK / 2026</small></span>
          </a>
          <p>先比较，再小额测试；重要调用保留备用方案。</p>
        </div>
        <div class="footer-meta">
          <p>官方 API 开通参考与实测榜单</p>
          <p>仅供选型参考，不构成服务背书或购买建议。</p>
        </div>
      </div>
    </footer>
  </body>
</html>
`;
}
