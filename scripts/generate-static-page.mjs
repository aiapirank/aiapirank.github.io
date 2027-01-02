import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { API_GUIDES, renderApiGuidePage } from "./api-guides.mjs";
import { rankSites } from "./ranking.mjs";
import { downloadDirectory, downloadPublicDomains, downloadSiteDetails } from "./exports.mjs";
import { renderGemini } from "./gemini.mjs";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "..");
const dataPath = path.join(projectRoot, "data.json");
const indexPath = path.join(projectRoot, "index.html");
const sitemapPath = path.join(projectRoot, "sitemap.xml");
const llmsPath = path.join(projectRoot, "llms.txt");
const vendorDirectory = path.join(projectRoot, "vendor");
const siteOrigin = "https://aiapirank.github.io";
// 首页静态 HTML 只预渲染前 50 名，把单页体积从 ~2MB 压到 <180KB 以保住 Core Web Vitals；
// 其余站点在用户点击“展开更多”或搜索/筛选时由 app.js 按需从页内索引渲染。
const HOME_INITIAL_ROWS = 50;
const BAIDU_TONGJI_SCRIPT = [
  "<script>",
  "var _hmt = _hmt || [];",
  "(function() {",
  "  var hm = document.createElement(\"script\");",
  "  hm.src = \"https://hm.baidu.com/hm.js?9d81e528d59ddfaa2cb20f123ad302ed\";",
  "  var s = document.getElementsByTagName(\"script\")[0];",
  "  s.parentNode.insertBefore(hm, s);",
  "})();",
  "</script>",
].join("\n");
const homeYear = "2027";
const shouldSync = process.argv.includes("--sync");

// Slug and display copy for each model vendor that gets its own landing page.
// `intro` is hand-written per vendor so the pages don't read as one template
// with a word swapped — near-duplicate landing pages get filtered by search engines.
// Vendors absent from this map are still shown in the table but get no subpage.
const VENDOR_PAGES = [
  {
    key: "Anthropic",
    slug: "claude-code",
    label: "Claude / Claude Code",
    keyword: "Claude Code 中转站",
    quote: {
      model: "Claude Opus 5.6", board: "opus56", date: "2026-12-23", samples: 26,
      low: 1.4, median: 5, high: 13.4, official: "https://claude.com/pricing#api",
      note: "Claude Code 是客户端。选用 Opus 5.6 时，另核对长会话的缓存写入、读取和输出费用，并用一次工具调用测试兼容性。",
    },
    intro: "Claude Code 是目前使用中转站最集中的场景之一。它按 token 计费且上下文窗口大，长时间编码会话的消耗远高于普通对话，"
      + "因此单次请求的稳定性比峰值速度更重要——一次中断可能让整段会话的上下文重来。选站时优先看在线率而非延迟排名，"
      + "并确认站点是否支持 Anthropic 官方的流式响应和工具调用，这两项缺失会直接影响 Claude Code 的可用性。",
    tip: "注意区分「支持 Claude 模型」和「支持 Claude Code」：部分中转站只转发对话接口，不支持 Claude Code 需要的工具调用能力。",
  },
  {
    key: "OpenAI",
    slug: "openai-gpt",
    label: "GPT / ChatGPT",
    keyword: "GPT 中转站",
    titleKeyword: "GPT中转站",
    titleMiddle: "ChatGPT/OpenAI",
    intro: "OpenAI 接口是中转站覆盖最广的一类，几乎所有站点都以 OpenAI 兼容格式作为统一入口，很多第三方工具也默认走这个协议。"
      + "覆盖广意味着可选项多，但也意味着质量参差：同样标称支持 GPT，实际可能是官方通道、企业渠道或再次转售的二手额度，"
      + "响应质量和限流策略差别很大。建议用相同 prompt 在几家之间横向对比后再决定。",
    tip: "OpenAI 兼容格式已成为事实标准，选支持该格式的站点可以最大限度降低后续更换服务商的迁移成本。",
    sections: [
      {
        heading: "GPT 中转站和 ChatGPT 中转站是同一类服务吗？",
        paragraphs: [
          "搜索「GPT中转站」和「ChatGPT中转站」找的通常是同一样东西：能用国内支付方式调用 OpenAI 模型的第三方接口。"
            + "区别只在于用途——GPT 一般指模型本身（gpt 系列，通过 API 调用），ChatGPT 指官方对话产品；"
            + "中转站能提供的是兼容 OpenAI 协议的 API 通道，不能替代 ChatGPT 网页版账号本身。",
          "所以判断一个站点靠不靠谱，别看它写的是「GPT」还是「ChatGPT」，而要看三件事："
            + "模型列表里有没有明确写出具体的 gpt 型号（而不是只写「GPT-4 级别」）、是否支持流式输出和工具调用、"
            + "以及同价位下的实际响应质量。把同一个 prompt 发给两三家对比是最省事的验证办法。",
        ],
      },
    ],
    extraFaq: [
      {
        question: "GPT中转站和 ChatGPT 中转站有什么区别？",
        answer: "两者通常指向同一类服务：以 OpenAI 兼容格式提供 gpt 系列模型 API 的第三方接口。GPT 指模型，ChatGPT 指官方对话产品；"
          + "中转站提供的是 API 通道，不能替代 ChatGPT 网页账号。挑选时应核对站点是否明确列出具体模型型号、是否支持流式输出与工具调用。",
      },
    ],
  },
  {
    key: "Google",
    slug: "gemini",
    label: "Google Gemini",
    keyword: "Gemini API 中转站",
    tip: "Gemini 的多模态请求体积较大，测试时建议直接用实际会用到的图片尺寸和文档长度，短请求测不出问题。",
    extraFaq: [
      {
        question: "Gemini API 官方怎么开通？为什么很多人用中转站？",
        answer: "官方渠道是 Google AI Studio（个人/原型，直接生成 API Key）和 Google Cloud Vertex AI（企业，带配额与结算体系）。"
          + "官方接口通常需要可访问 Google 服务的网络环境和支持境外扣款的支付方式，国内使用门槛较高，因此不少开发者改用支持国内支付的中转站。"
          + "中转站的请求会经过第三方，敏感数据建议走官方。",
      },
      {
        question: "中转站的 Gemini 和官方 Gemini 有区别吗？",
        answer: "底层模型通常相同，差别在转发实现与配额：部分站点只做 OpenAI 兼容格式的文本转发，"
          + "对图片、长上下文和工具调用的支持不完整；高峰期限流策略也由站点自己决定。"
          + "涉及多模态或超长文档时，务必用接近真实负载的请求实测。",
      },
    ],
  },
  {
    key: "DeepSeek",
    slug: "deepseek",
    label: "DeepSeek",
    keyword: "DeepSeek API 中转站",
    intro: "DeepSeek 官方 API 本身价格低且支持国内支付，所以走中转站的核心理由通常不是绕过支付门槛，"
      + "而是想用一个 Key 同时调用 DeepSeek 和其他厂商模型，或是官方接口在高峰期限流时需要备用通道。"
      + "如果你只用 DeepSeek 单一模型，直接使用官方 API 往往更划算也更稳定。",
    tip: "只用 DeepSeek 的话官方 API 通常是更好的选择；中转站的价值主要在多模型统一接入。",
    sections: [
      {
        heading: "DeepSeek API 开放平台怎么充值？和中转站差在哪",
        paragraphs: [
          "DeepSeek 的官方入口是开放平台 platform.deepseek.com：用国内手机号即可注册，充值支持国内常见支付方式，"
            + "企业可以申请发票，不需要海外信用卡，也不需要额外网络条件。也就是说，如果你只用 DeepSeek 一家模型，"
            + "直接去官方开放平台创建 API Key 是最省事、最便宜、也最稳的路径——这一点和其他厂商很不相同。",
          "真正需要中转站的场景是另外几种：想用一个 Key 同时调用 DeepSeek、Claude、GPT、Gemini 等多家模型；"
            + "现有工具只支持配置一个 OpenAI 兼容的 Base URL；或者官方接口在高峰期需要一条备用通道。"
            + "如果你是在搜「DeepSeek API 购买」，先确认自己属于哪种情况，再决定要不要走中转。",
        ],
      },
    ],
    extraFaq: [
      {
        question: "DeepSeek API 开放平台怎么注册和充值？",
        answer: "官方开放平台 platform.deepseek.com 支持国内手机号注册，充值使用国内常见支付方式，企业用户可申请发票，"
          + "不需要海外信用卡。只用 DeepSeek 单一模型时，直接使用官方 API 通常比中转站更便宜也更稳定。",
      },
      {
        question: "只用 DeepSeek，还有必要用中转站吗？",
        answer: "一般没有必要。中转站的价值在于多模型统一接入、单一 Key 管理，以及在官方接口限流时提供备用通道。"
          + "如果你只用 DeepSeek 一家、且官方接口可用，直接使用官方 API 是更优选择。",
      },
    ],
  },
  {
    key: "智谱",
    slug: "zhipu-glm",
    label: "智谱 GLM",
    keyword: "GLM API 中转站",
    intro: "智谱 GLM 在国内合规场景中使用较多，企业采购时对发票和对公转账的要求通常是硬性的。"
      + "相比在线率的细微差别，能否提供合规票据、签订服务协议往往才是决定性因素。"
      + "本页的服务政策列可以直接用来筛掉不支持开票的站点。",
    tip: "企业采购 GLM 通道时，建议先确认发票类型（普票／专票）和开票主体，再评估技术指标。",
  },
  {
    key: "月之暗面",
    slug: "kimi",
    label: "月之暗面 Kimi",
    keyword: "Kimi API 中转站",
    intro: "Kimi 的强项是超长上下文处理，常见用途是长文档分析和资料整理。这类请求单次 token 消耗大、处理时间长，"
      + "对中转站的超时配置比较敏感——有些站点的网关超时设置偏短，长文档请求还没处理完就被切断。"
      + "选站时建议直接用一份真实长度的文档测试，而不是看平均延迟指标。",
    tip: "长上下文请求容易触发中转层的网关超时，实测时请用你实际会处理的文档长度。",
  },
  {
    key: "xAI",
    slug: "xai-grok",
    label: "xAI Grok",
    keyword: "Grok API 中转站",
    quote: {
      model: "Grok 4.7", board: "grok47", date: "2026-12-23", samples: 28,
      low: 0.03, median: 0.47, high: 19, official: "https://docs.x.ai/developers/models",
      note: "Grok 4.7 不同线路的报价差距很大。先用中位价估算预算，再确认所选分组、输出和搜索工具是否另行收费。",
    },
    intro: "Grok 的中转覆盖率明显低于 OpenAI 和 Anthropic，可选站点数量有限，因此挑选空间较小。"
      + "在可选项本就不多的情况下，建议优先考虑同时接入多家厂商的综合型站点，"
      + "这样即使 Grok 通道出现问题也有替代方案，而不必重新找服务商。",
    tip: "Grok 通道的可选站点较少，建议选综合型站点以便在通道异常时快速切换到其他模型。",
  },
  {
    key: "MiniMax",
    slug: "minimax",
    label: "MiniMax",
    keyword: "MiniMax API 中转站",
    intro: "MiniMax 的语音和多模态能力是差异化卖点，但并非所有中转站都完整转发这些非文本接口——"
      + "很多站点只支持标准的文本对话补全。如果你需要的是语音合成或多模态能力，"
      + "接入前必须逐项确认接口支持范围，仅看「支持 MiniMax」的标注是不够的。",
    tip: "中转站标注支持 MiniMax 通常只覆盖文本接口，语音和多模态能力需要单独确认。",
  },
  {
    key: "阿里云",
    slug: "alibaba-qwen",
    label: "阿里云通义",
    keyword: "通义千问 API 中转站",
    intro: "通义千问系列在国内生态中集成度较高，官方渠道本身就支持国内支付和开票，"
      + "所以选择中转站的主要动机通常是多模型统一接入，而非解决支付问题。"
      + "如果业务已经在阿里云体系内，直接使用官方接口在合规和稳定性上都更有优势。",
    tip: "已在阿里云体系内的业务，官方接口在合规与稳定性上通常优于中转；中转适合跨厂商统一调用。",
  },
  {
    key: "小米",
    slug: "xiaomi",
    label: "小米 MiMo",
    keyword: "小米 AI API 中转站",
    intro: "小米 MiMo 属于榜单中覆盖较窄的厂商，接入的中转站数量很少，样本量小意味着榜单指标的参考价值也相对有限。"
      + "在这种情况下，站点自身的综合可靠性——整体在线率、其他通道的表现、是否支持退款——"
      + "比单看该厂商的覆盖情况更值得参考。",
    tip: "该厂商接入站点较少，建议主要参考站点的整体可靠性指标，而非单一通道的覆盖情况。",
  },
  {
    key: "ByteDance",
    slug: "bytedance-doubao",
    label: "字节豆包",
    keyword: "豆包 API 中转站",
    intro: "豆包在第三方中转站中的覆盖非常有限，目前可选站点极少。",
    tip: "可选站点极少，建议优先考虑官方渠道。",
  },
];

const numberFormatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function validateData(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.sites) || !data.sites.length) {
    throw new Error("目录中缺少非空 sites 数组");
  }

  for (const [index, site] of data.sites.entries()) {
    if (!site || typeof site !== "object" || !site.name) {
      throw new Error(`目录第 ${index + 1} 条站点缺少 name`);
    }
  }
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "#";
  } catch {
    return "#";
  }
}

// 仅序列化公开展示字段；转义 <，避免站点名中的 </script> 提前结束数据块。
function renderSearchIndex(sites, domains) {
  const rows = sites.map((site) => JSON.stringify({
    rank: site.rank, name: site.name, url: safeUrl(site.url), date: site.establishedDate,
    domain: domains.get(site.url),
    models: site.models, modelCount: site.modelCount, uptime: site.uptime, latencyMs: site.latencyMs,
    userRating: site.userRating, ratingCount: site.ratingCount, payments: site.paymentMethods,
    supportsRefund: site.supportsRefund, supportsInvoice: site.supportsInvoice,
  }));
  return `<script type="application/json" id="ranking-index">[\n${rows.join(",\n").replaceAll("<", "\\u003c")}\n]</script>`;
}

function formatPercent(value) {
  return Number.isFinite(value) ? `${numberFormatter.format(value)}%` : "--";
}

function formatLatency(value) {
  if (!Number.isFinite(value)) return "--";
  if (value >= 1000) return `${numberFormatter.format(value / 1000)} s`;
  return `${Math.round(value)} ms`;
}

function formatEstablishedDate(value) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.replaceAll("-", ".");

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date).replaceAll("/", ".");
}

function renderEstablishedDate(site) {
  if (!site.establishedDate) return "";
  return `<span class="site-established-date">创建于 <time datetime="${escapeHtml(site.establishedDate)}">${escapeHtml(formatEstablishedDate(site.establishedDate))}</time></span>`;
}

function qualityClass(type, value) {
  if (!Number.isFinite(value)) return "medium";
  if (type === "uptime") {
    if (value >= 99.5) return "good";
    if (value >= 97.5) return "medium";
    return "poor";
  }
  if (value <= 5000) return "good";
  if (value <= 7500) return "medium";
  return "poor";
}

function policyStatus(value) {
  if (value === true) return '<span class="policy-status policy-status--yes">支持</span>';
  if (value === false) return '<span class="policy-status policy-status--no">不支持</span>';
  return '<span class="policy-status policy-status--unknown">待确认</span>';
}

function renderModelTags(models) {
  if (!models.length) return '<span class="tag">暂无明细</span>';
  const visible = models.slice(0, 3).map((model) => `<span class="tag">${escapeHtml(model)}</span>`);
  if (models.length > 3) visible.push(`<span class="tag tag--more">+${models.length - 3}</span>`);
  return visible.join("");
}

function renderPaymentTags(paymentMethods) {
  if (!paymentMethods.length) return '<span class="payment-tag">未注明</span>';
  return paymentMethods.map((method) => `<span class="payment-tag">${escapeHtml(method)}</span>`).join("");
}

function renderRating(site) {
  if (!Number.isFinite(site.userRating)) {
    return '<div class="rating-score"><strong>--</strong><span>★</span></div><span class="rating-caption">暂无评分</span>';
  }
  const count = Number.isFinite(site.ratingCount)
    ? `${numberFormatter.format(site.ratingCount)} 条评价`
    : "评分人数未知";
  return `<div class="rating-score"><strong>${site.userRating.toFixed(1)}</strong><span>★</span></div><span class="rating-caption">${escapeHtml(count)}</span>`;
}

function renderSite(site) {
  const uptimeClass = qualityClass("uptime", site.uptime);
  const latencyClass = qualityClass("latency", site.latencyMs);
  const url = safeUrl(site.url);
  const initial = Array.from(site.name.trim())[0] || "A";
  const rankClass = site.rank <= 3 ? ` rank-number--${site.rank}` : "";
  const uptimeWidth = Number.isFinite(site.uptime) ? Math.max(0, Math.min(100, site.uptime)) : 0;

  return `                <tr>
                  <td class="rank-cell"><span class="rank-number${rankClass}" aria-label="第 ${site.rank} 名">${site.rank}</span></td>
                  <th class="site-cell" scope="row">
                    <a class="site-link" href="${escapeHtml(url)}" target="_blank" rel="nofollow noopener" referrerpolicy="strict-origin-when-cross-origin">
                      <span class="site-avatar">${escapeHtml(initial)}</span>
                      <span class="site-copy">
                        <span class="site-name">${escapeHtml(site.name)}<span class="site-arrow" aria-hidden="true"></span></span>${renderEstablishedDate(site)}
                      </span>
                    </a>
                  </th>
                  <td class="quality-cell">
                    <div class="quality-grid">
                      <div class="quality-item"><span>在线率</span><strong class="${uptimeClass}">${formatPercent(site.uptime)}</strong><span class="uptime-track ${uptimeClass}" aria-hidden="true"><i style="width:${uptimeWidth}%"></i></span></div>
                      <div class="quality-item"><span>平均延迟</span><strong class="${latencyClass}">${formatLatency(site.latencyMs)}</strong></div>
                    </div>
                  </td>
                  <td class="models-cell"><div class="model-headline"><strong>${numberFormatter.format(site.modelCount)}</strong><span>个模型</span></div><div class="tag-list">${renderModelTags(site.models)}</div></td>
                  <td class="rating-cell">${renderRating(site)}</td>
                  <td class="payment-cell"><div class="payment-list">${renderPaymentTags(site.paymentMethods)}</div></td>
                  <td class="policy-cell"><div class="policy-list"><div class="policy-item"><span class="policy-label">退款</span>${policyStatus(site.supportsRefund)}</div><div class="policy-item"><span class="policy-label">发票</span>${policyStatus(site.supportsInvoice)}</div></div></td>
                </tr>`;
}

function renderSeoSummary(sites, updatedDate, vendorCounts = new Map()) {
  const topThree = sites.slice(0, 3);
  const rest = sites.slice(3, 15).map((site) => escapeHtml(site.name)).join("、");
  const monthText = /^\d{4}-\d{2}/.test(updatedDate || "")
    ? `${updatedDate.slice(0, 4)} 年 ${Number(updatedDate.slice(5, 7))} 月`
    : "近期";
  const details = topThree.map((site) => {
    const url = escapeHtml(safeUrl(site.url));
    return `<a href="${url}" rel="nofollow noopener" referrerpolicy="strict-origin-when-cross-origin">${escapeHtml(site.name)}</a> 排名第 ${site.rank}，在线率 ${formatPercent(site.uptime)}、平均延迟 ${formatLatency(site.latencyMs)}，覆盖 ${site.modelCount} 个模型`;
  }).join("；");
  const vendorLinks = VENDOR_PAGES
    .filter((vendor) => (vendorCounts.get(vendor.key) || 0) >= 5)
    .slice(0, 6)
    .map((vendor) => `<a href="./vendor/${vendor.slug}/">${escapeHtml(vendor.keyword)}</a>（${vendorCounts.get(vendor.key)} 家）`)
    .join("、");

  return `        <div class="seo-ranking-summary">
          <h3>${monthText} AI 中转站推荐排行榜摘要</h3>
          <p>本期榜单收录 ${sites.length} 家 AI API 中转站。${details}。</p>
          <p>榜单前十五名还包括${rest}，覆盖 Claude Code、OpenAI GPT、Grok、Gemini、GLM、Kimi、DeepSeek 等主流模型及开发工具。</p>
          <p>按厂商筛选：${vendorLinks}。每个站点的实时在线率曲线、价格倍率与评价原文，可以在 <a href="https://www.hvoyai.com/?utm_source=aiapirank&amp;utm_medium=referral&amp;utm_campaign=summary" target="_blank" rel="noopener">禾维 AI 的站点档案</a> 里查看。</p>
        </div>`;
}

function buildCoverage(sites) {
  const measured = (key) => sites.filter((site) => Number.isFinite(site[key])).length;
  const uptimes = sites.map((site) => site.uptime).filter(Number.isFinite);
  const latencies = sites.map((site) => site.latencyMs).filter(Number.isFinite).sort((a, b) => a - b);

  return {
    total: sites.length,
    uptimeMeasured: measured("uptime"),
    latencyMeasured: measured("latencyMs"),
    ratingMeasured: measured("userRating"),
    highUptime: uptimes.filter((value) => value >= 99.5).length,
    medianLatency: latencies.length ? latencies[Math.floor(latencies.length / 2)] : NaN,
    refundYes: sites.filter((site) => site.supportsRefund === true).length,
    invoiceYes: sites.filter((site) => site.supportsInvoice === true).length,
    wellReviewed: sites.filter((site) => site.ratingCount >= 5).length,
  };
}

function buildFaq(coverage, updatedDate) {
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(updatedDate) ? updatedDate : "最近一次同步";
  return [
    {
      question: "这份 AI 中转站排行榜的数据是怎么来的？",
      answer: `榜单收录 ${coverage.total} 家 AI API 中转站，数据来自禾维 AI 的公开监测，每天同步一次，当前快照日期为 ${dateText}。榜单不接受赞助，排名不出售。需要说明的是，并非所有站点都有完整监测数据：${coverage.total} 家中有 ${coverage.uptimeMeasured} 家有在线率数据、${coverage.latencyMeasured} 家有延迟数据、${coverage.ratingMeasured} 家有用户评分，其余站点仅收录基础信息，指标显示为“--”。`,
    },
    {
      question: "在线率和延迟数据可信吗？",
      answer: `这些数据来自第三方探测节点的周期性采样，反映的是探测点到中转站的网络状况，不等于你本地的实际体验。在线率和延迟会随时间、地区、运营商和网络环境显著波动。当前有数据的站点中位延迟约 ${formatLatency(coverage.medianLatency)}，仅 ${coverage.highUptime} 家在线率达到 99.5% 以上。正式接入前建议自行小额充值实测。`,
    },
    {
      question: "AI 中转站和官方 API 该怎么选？",
      answer: "对数据隐私、长期稳定性要求高，且具备海外支付方式和网络条件的，优先选官方 API，请求直达厂商。需要低门槛接入、用一个 Key 调用多家厂商模型、或没有海外支付条件的，中转站更方便。中转站的请求会经过第三方系统，不建议传输敏感数据。",
    },
    {
      question: "选择中转站时应该重点看哪些指标？",
      answer: `建议按这个顺序看：一是在线率，低于 97.5% 的站点在生产环境容易出问题；二是延迟，超过 7.5 秒的体感明显；三是服务政策，榜单中有 ${coverage.refundYes} 家明确支持退款、${coverage.invoiceYes} 家支持开发票，企业采购尤其需要确认；四是用户评分，但要留意评价数量，只有 ${coverage.wellReviewed} 家的评价数达到 5 条以上，样本太小的评分参考价值有限。`,
    },
    {
      question: "中转站支持哪些支付方式？",
      answer: "榜单收录的站点中，支付宝和微信是最普遍的支付方式，部分站点还支持对公转账、信用卡和 USDT。对公转账和发票支持通常是企业采购的硬性要求，可以用榜单的“服务能力”筛选器快速过滤。",
    },
    {
      question: "排名靠前就一定更好吗？",
      answer: "不一定。选站时，更重要的是看服务是否适合你的使用场景。比如你只用 Claude Code，那么一个模型覆盖少但 Anthropic 通道稳定的站点可能比综合排名更高的站点更适合。建议用筛选和排序功能，按自己关心的维度重新排列，而不是直接取榜首。",
    },
    {
      question: "中转站会跑路吗？一次充多少钱比较合适？",
      answer: "中转站属于第三方服务，停运、调价、更换上游都是现实存在的风险，历史上也出现过突然关停的情况。可控的做法是：按用量小额充值，不囤大额余额和长期套餐；优先选创建时间较长、在线率稳定、明确支持退款的站点；重要调用同时准备两家备用；把关键配置和 Key 单独记录，避免被单一平台绑定。榜单里的创建时间和退款政策两列就是用来做这个初筛的。",
    },
    {
      question: "AI 中转站的价格和官方 API 差多少？",
      answer: "中转站通常按「官方价格 × 倍率」计费，不同站点倍率差异明显，还会有充值档位、缓存计价、失败请求是否计费、模型映射等区别，所以只看宣传的倍率数字不足以判断真实成本。建议用同一段固定请求分别在两家跑一次，对比账单里的输入、输出和缓存 token 明细，再看有没有最低充值门槛。低价往往对应号池或降级，稳定性风险更高。",
    },
    {
      question: "Gemini API 国内怎么用？一定要走中转站吗？",
      answer: "Gemini API 的官方入口是 Google AI Studio 和 Google Cloud Vertex AI，官方接口需要可访问 Google 服务的网络环境和支持境外扣款的支付方式。有这两项条件、且数据敏感时，直接用官方更稳妥；没有的话，支持国内支付的中转站是常见替代方案，但请求会经过第三方，图片和超长文档这类大请求要先用真实负载实测。",
    },
    {
      question: "DeepSeek API 用官方开放平台还是中转站？",
      answer: "只用 DeepSeek 一家模型时，建议直接用官方开放平台 platform.deepseek.com：国内手机号可注册、支持国内支付、企业可开票，不需要中转层。中转站更适合「一个 Key 调用多家模型」或需要备用通道的场景。如果你的目标是多模型统一接入，可以看榜单里的 DeepSeek 分类页。",
    },
    {
      question: "Claude Code 用哪个中转站比较稳？",
      answer: "Claude Code 长会话消耗大、对中断敏感，选站应优先看在线率而不是延迟排名，并确认站点支持 Anthropic 的流式响应和工具调用——只转发对话接口的站点无法支撑 Claude Code。Claude Code 分类页列出了支持该工具的站点，可以先按在线率和退款政策筛一遍，再小额实测。",
    },
  ];
}

function renderContentSection(coverage, faq, updatedDate, vendorCounts) {
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(updatedDate) ? updatedDate.replaceAll("-", ".") : "最近一次同步";
  const faqItems = faq.map((item) => `            <details class="faq-item">
              <summary>${escapeHtml(item.question)}</summary>
              <p>${escapeHtml(item.answer)}</p>
            </details>`).join("\n");
  const vendorLinks = VENDOR_PAGES
    .filter((vendor) => (vendorCounts.get(vendor.key) || 0) >= 5)
    .map((vendor) => `            <a href="./vendor/${vendor.slug}/">${escapeHtml(vendor.keyword)} <span>${vendorCounts.get(vendor.key)}</span></a>`)
    .join("\n");

  const guideLinks = API_GUIDES
    .map((guide) => `            <a href="./${guide.slug}/">${escapeHtml(guide.name)} 开通与计费指南</a>`)
    .join("\n");

  return `      <section class="guide-section shell" aria-labelledby="guide-title">
        <div class="section-heading">
          <div>
            <p class="section-index">04 / 使用说明</p>
            <h2 id="guide-title">怎样读这份榜单</h2>
          </div>
        </div>

        <div class="guide-grid">
          <article class="guide-card">
            <h3>数据从哪里来</h3>
            <p>站点资料和监测数据来自禾维 AI，数据日期为 ${escapeHtml(dateText)}。榜单不接受赞助投放，排名不出售。</p>
          </article>

          <article class="guide-card">
            <h3>数据覆盖率</h3>
            <p>并非所有收录站点都有完整监测数据。当前 ${coverage.total} 家中，${coverage.uptimeMeasured} 家有在线率数据，${coverage.latencyMeasured} 家有延迟数据，${coverage.ratingMeasured} 家有用户评分。缺失指标显示为“--”。</p>
          </article>

          <article class="guide-card">
            <h3>指标怎么读</h3>
            <p>在线率 ≥99.5% 记为良好，97.5%–99.5% 为中等；延迟 ≤5 秒为良好，5–7.5 秒为中等。当前有数据的站点中位延迟约 ${formatLatency(coverage.medianLatency)}，达到 99.5% 在线率的仅 ${coverage.highUptime} 家。这些数字来自第三方探测节点，不等于你本地的真实体验。</p>
          </article>

          <article class="guide-card">
            <h3>已知局限</h3>
            <p>监测是周期性采样而非连续观测，短时故障可能被漏掉。延迟受探测点地理位置影响，与你所在网络环境的结果会有差异。评分样本普遍偏小，仅 ${coverage.wellReviewed} 家评价数达到 5 条以上。榜单仅供选型参考，不构成服务背书。</p>
          </article>
        </div>

        <div class="faq-block">
          <h3 id="faq-title">常见问题</h3>
          <div class="faq-list">
${faqItems}
          </div>
        </div>

        <div class="vendor-links" id="vendors">
          <h3>按模型厂商查看中转站</h3>
          <p>只关心某一家模型？下面的分类页只列出支持该厂商的中转站，指标同步自总榜。</p>
          <div class="vendor-link-list">
${vendorLinks}
          </div>
        </div>

        <div class="vendor-links" id="api-guides">
          <h3>主流官方 API 开通与价格指南</h3>
          <p>还没决定走官方还是中转？先看清官方入口、计费结构与国内接入条件。</p>
          <div class="vendor-link-list">
${guideLinks}
          </div>
          <p>核对官方 API 计费：<a href="https://api-docs.deepseek.com/zh-cn/quick_start/pricing/">DeepSeek</a> · <a href="https://openai.com/api/pricing/">OpenAI</a> · <a href="https://claude.com/pricing#api">Claude</a></p>
        </div>
      </section>`;
}

function renderVendorRow(site, position) {
  const url = safeUrl(site.url);
  const uptimeClass = qualityClass("uptime", site.uptime);
  const latencyClass = qualityClass("latency", site.latencyMs);
  const otherModels = site.models.filter((model) => model !== site.__vendorKey);

  return `            <tr>
              <td class="rank-cell"><span class="rank-number${position <= 3 ? ` rank-number--${position}` : ""}">${position}</span></td>
              <th class="site-cell" scope="row">
                <a class="site-link" href="${escapeHtml(url)}" target="_blank" rel="nofollow noopener" referrerpolicy="strict-origin-when-cross-origin">
                  <span class="site-avatar">${escapeHtml(Array.from(site.name.trim())[0] || "A")}</span>
                  <span class="site-copy">
                    <span class="site-name">${escapeHtml(site.name)}</span>${renderEstablishedDate(site)}
                  </span>
                </a>
              </th>
              <td class="quality-cell">
                <div class="quality-grid">
                  <div class="quality-item"><span>在线率</span><strong class="${uptimeClass}">${formatPercent(site.uptime)}</strong></div>
                  <div class="quality-item"><span>平均延迟</span><strong class="${latencyClass}">${formatLatency(site.latencyMs)}</strong></div>
                </div>
              </td>
              <td class="models-cell"><div class="model-headline"><strong>${numberFormatter.format(site.modelCount)}</strong><span>个模型</span></div><div class="tag-list">${renderModelTags(otherModels)}</div></td>
              <td class="rating-cell">${renderRating(site)}</td>
              <td class="payment-cell"><div class="payment-list">${renderPaymentTags(site.paymentMethods)}</div></td>
              <td class="policy-cell"><div class="policy-list"><div class="policy-item"><span class="policy-label">退款</span>${policyStatus(site.supportsRefund)}</div><div class="policy-item"><span class="policy-label">发票</span>${policyStatus(site.supportsInvoice)}</div></div></td>
            </tr>`;
}

function buildVendorStats(matches) {
  const uptimes = matches.map((site) => site.uptime).filter(Number.isFinite);
  const latencies = matches.map((site) => site.latencyMs).filter(Number.isFinite).sort((a, b) => a - b);
  const companions = new Map();
  for (const site of matches) {
    for (const model of site.models) {
      if (model === site.__vendorKey) continue;
      companions.set(model, (companions.get(model) || 0) + 1);
    }
  }

  return {
    count: matches.length,
    highUptime: uptimes.filter((value) => value >= 99.5).length,
    averageUptime: uptimes.length ? uptimes.reduce((sum, value) => sum + value, 0) / uptimes.length : NaN,
    medianLatency: latencies.length ? latencies[Math.floor(latencies.length / 2)] : NaN,
    fastest: latencies.length ? latencies[0] : NaN,
    refundYes: matches.filter((site) => site.supportsRefund === true).length,
    invoiceYes: matches.filter((site) => site.supportsInvoice === true).length,
    topCompanions: [...companions.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4),
  };
}

// 报价是独立核对的历史样本，不能用每日目录的更新时间替换报价日期。
function renderQuote(quote) {
  if (!quote) return "";
  const { model, board, date, samples, low, median, high, official, note } = quote;
  const relative = (price) => (price / median).toFixed(2);
  return `
        <div class="seo-ranking-summary" id="model-pricing">
          <h3>${model} 输入价格参考</h3>
          <p>每百万输入 Token <strong>¥${low}–¥${high}</strong>，中位价 <strong>¥${median}</strong>。以样本中位价为 1 倍，报价为 ${relative(low)}–${relative(high)} 倍，不代表平台的计费倍率。</p>
          <p>${note}</p>
          <p><a href="https://www.hvoyai.com/leaderboard/${board}/" rel="nofollow">禾维型号榜</a> · <time datetime="${date}">${date}</time> 采集，${samples} 家有效报价，仅供参考，不代表下表全部站点。<a href="${official}">核对厂商官方价格 ↗</a></p>
        </div>
`;
}

function renderVendorPage(vendor, matches, updatedDate, totalSites, geminiDetails) {
  const stats = buildVendorStats(matches);
  const canonical = `${siteOrigin}/vendor/${vendor.slug}/`;
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(updatedDate) ? updatedDate : "";
  const displayDate = dateText ? dateText.replaceAll("-", ".") : "最近一次同步";
  const updateLabel = (vendor.quote || vendor.slug === "gemini") && dateText
    ? `在线率与延迟实测：${dateText.slice(0, 4)}年${Number(dateText.slice(5, 7))}月${Number(dateText.slice(8))}日快照`
    : `数据更新于 ${displayDate}`;
  const titleKeyword = vendor.titleKeyword || vendor.keyword;
  const title = `${titleKeyword}推荐排行榜2026｜${vendor.titleMiddle || ""}在线率与延迟实测`;
  const description = `${stats.count}家支持${vendor.label}的AI中转站实测排名（${displayDate}更新）：`
    + `平均在线率${formatPercent(stats.averageUptime)}、中位延迟${formatLatency(stats.medianLatency)}，`
    + `${stats.highUptime}家在线率达99.5%以上，含退款、发票与支付方式对比。无赞助，不卖排名。`;
  const top = matches.slice(0, 3);
  const topText = top.map((site) => `${site.name}（在线率 ${formatPercent(site.uptime)}、延迟 ${formatLatency(site.latencyMs)}）`).join("、");
  const companionText = stats.topCompanions.length
    ? stats.topCompanions.map(([model, count]) => `${model}（${count} 家）`).join("、")
    : "暂无其他厂商数据";

  const faq = [
    {
      question: `哪些 AI 中转站支持 ${vendor.label}？`,
      answer: `当前榜单收录的 ${totalSites} 家中转站中，有 ${stats.count} 家提供 ${vendor.label} 通道。`
        + `按综合排名靠前的包括 ${topText}。完整列表见本页表格，每天同步一次。`,
    },
    {
      question: `${vendor.label} 中转站的稳定性如何？`,
      answer: `这 ${stats.count} 家的平均在线率为 ${formatPercent(stats.averageUptime)}，其中 ${stats.highUptime} 家达到 99.5% 以上；`
        + `中位延迟约 ${formatLatency(stats.medianLatency)}，最快的一家约 ${formatLatency(stats.fastest)}。`
        + `数据来自第三方探测节点的周期性采样，会随地区和网络环境波动，正式接入前建议小额实测。`,
    },
    {
      question: `选 ${vendor.label} 中转站要注意什么？`,
      answer: `${vendor.tip} 此外建议确认服务政策：这 ${stats.count} 家中有 ${stats.refundYes} 家明确支持退款、${stats.invoiceYes} 家支持开发票，`
        + `企业采购需要重点核对。中转站的请求会经过第三方系统，涉及敏感数据的场景建议直接使用官方 API。`,
    },
    ...(vendor.extraFaq || []),
  ];

  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${canonical}#webpage`,
        url: canonical,
        name: title,
        description,
        inLanguage: "zh-CN",
        ...(dateText ? { dateModified: dateText } : {}),
        isPartOf: { "@id": `${siteOrigin}/#website` },
        breadcrumb: { "@id": `${canonical}#breadcrumb` },
        mainEntity: { "@id": `${canonical}#list` },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "AI 中转站排行榜", item: `${siteOrigin}/` },
          { "@type": "ListItem", position: 2, name: `${vendor.label} 中转站`, item: canonical },
        ],
      },
      {
        "@type": "ItemList",
        "@id": `${canonical}#list`,
        name: `支持 ${vendor.label} 的 AI 中转站排行榜`,
        numberOfItems: matches.length,
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        itemListElement: matches.map((site, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: site.name,
          url: safeUrl(site.url),
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${canonical}#faq`,
        inLanguage: "zh-CN",
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };

  const jsonLd = JSON.stringify(structuredData, null, 2).replaceAll("<", "\\u003c");
  const otherVendorLinks = VENDOR_PAGES
    .filter((item) => item.slug !== vendor.slug)
    .map((item) => `<a href="../${item.slug}/">${escapeHtml(item.keyword)}</a>`)
    .join("\n            ");
  const vendorSections = (vendor.sections || []).map((section) => `        <div class="vendor-intro vendor-intro--detail">
          <h3>${escapeHtml(section.heading)}</h3>
${section.paragraphs.map((paragraph) => `          <p>${escapeHtml(paragraph)}</p>`).join("\n")}
        </div>`).join("\n\n");

  const relatedApiGuide = API_GUIDES.find((guide) => guide.vendorSlug === vendor.slug);

  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="content-language" content="zh-CN" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
    <meta name="theme-color" content="#0b1020" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:site_name" content="AI API Rank" />
    <meta property="og:locale" content="zh_CN" />
    <meta property="og:image" content="${siteOrigin}/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${siteOrigin}/og-image.png" />
    <link rel="canonical" href="${canonical}" />
    <link rel="alternate" hreflang="zh-CN" href="${canonical}" />
    <link rel="alternate" hreflang="x-default" href="${canonical}" />
    <link rel="icon" href="../../favicon.svg" type="image/svg+xml" />
    <link rel="stylesheet" href="../../styles.css?v=20261211-1" />
    <script type="application/ld+json">
${jsonLd.split("\n").map((line) => `      ${line}`).join("\n")}
    </script>
    ${BAIDU_TONGJI_SCRIPT}
  </head>
  <body>
    <header class="site-header">
      <div class="shell header-inner">
        <a class="brand" href="../../" aria-label="AI API Rank 首页">
          <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
          <span><strong>AI API</strong><small>RANK / 2026</small></span>
        </a>
        <nav class="site-nav" aria-label="主要导航">
          <a href="../../">完整榜单</a>
          <a href="../../#faq-title">常见问题</a>
        </nav>
      </div>
    </header>

    <main>
${vendor.slug === "gemini" ? renderGemini(matches, geminiDetails, updateLabel, {
  escapeHtml, safeUrl, formatPercent, formatLatency, qualityClass,
}) : `      <section class="hero shell vendor-hero" aria-labelledby="page-title">
        <div class="hero-copy">
          <nav class="breadcrumb" aria-label="面包屑导航">
            <a href="../../">AI 中转站排行榜</a> <span aria-hidden="true">/</span> <span>${escapeHtml(vendor.label)}</span>
          </nav>
          <h1 id="page-title">${escapeHtml(vendor.keyword)}推荐排行榜</h1>
          <p class="hero-description">在 ${totalSites} 家中转站中筛选出 ${stats.count} 家支持 ${escapeHtml(vendor.label)} 的服务。${escapeHtml(updateLabel)}。${vendor.quote ? `<a href="#model-pricing">查看 ${vendor.quote.model} 价格区间 ↓</a>` : ""}</p>
${relatedApiGuide ? `          <div class="hero-actions"><a class="ghost-action" href="../../${relatedApiGuide.slug}/">${escapeHtml(relatedApiGuide.name)} 官方开通与计费指南 →</a></div>` : ""}
        </div>
        <aside class="snapshot-card" aria-label="榜单概览">
          <dl class="snapshot-grid">
            <div><dt>支持站点</dt><dd>${stats.count}</dd></div>
            <div><dt>平均在线率</dt><dd>${formatPercent(stats.averageUptime)}</dd></div>
            <div><dt>中位延迟</dt><dd>${formatLatency(stats.medianLatency)}</dd></div>
            <div><dt>高可用站点</dt><dd>${stats.highUptime}</dd></div>
          </dl>
          <div class="snapshot-card__footer"><span>更新于</span><strong>${escapeHtml(displayDate)}</strong></div>
        </aside>
      </section>

      <section class="ranking-section shell" aria-labelledby="list-title">
        <div class="section-heading">
          <div>
            <p class="section-index">01 / ${escapeHtml(vendor.slug.toUpperCase())}</p>
            <h2 id="list-title">支持 ${escapeHtml(vendor.label)} 的中转站列表</h2>
          </div>
          <p>${stats.count} 家</p>
        </div>

        <div class="seo-ranking-summary">
          <h3>${escapeHtml(vendor.label)} 中转站概况</h3>
          <p>当前有 ${stats.count} 家中转站提供 ${escapeHtml(vendor.label)} 通道，平均在线率 ${formatPercent(stats.averageUptime)}，中位延迟 ${formatLatency(stats.medianLatency)}，其中 ${stats.highUptime} 家在线率达到 99.5% 以上。综合排名靠前的是 ${escapeHtml(topText)}。</p>
          <p>这些站点通常还同时接入 ${escapeHtml(companionText)}，适合需要一个 Key 调用多家模型的场景。服务政策方面，${stats.refundYes} 家支持退款，${stats.invoiceYes} 家可开发票。</p>
        </div>
${renderQuote(vendor.quote)}
        <div class="vendor-intro">
          <h3>选择 ${escapeHtml(vendor.label)} 中转站前值得知道的</h3>
          <p>${escapeHtml(vendor.intro)}</p>
          <p class="vendor-tip"><strong>提示</strong>${escapeHtml(vendor.tip)}</p>
        </div>

${vendorSections}

        <div class="table-shell">
          <div class="table-scroll">
            <table>
              <thead>
                <tr>
                  <th class="rank-column" scope="col">排名</th>
                  <th class="site-column" scope="col">站点</th>
                  <th scope="col">运行质量</th>
                  <th scope="col">其他模型</th>
                  <th scope="col">用户口碑</th>
                  <th scope="col">支付方式</th>
                  <th scope="col">服务政策</th>
                </tr>
              </thead>
              <tbody>
${matches.map((site, index) => renderVendorRow(site, index + 1)).join("\n")}
              </tbody>
            </table>
          </div>
        </div>

        <p class="data-note">在线率与延迟为第三方探测采样，接入前请自行小额测试。</p>

        <div class="funnel-cta">
          <div class="funnel-cta__copy">
            <h3>想先看某家的完整档案？</h3>
            <p>每个站点在禾维 AI 都有独立档案：实时在线率曲线、价格与倍率、用户评价原文、退款与发票说明。</p>
          </div>
          <a class="primary-action" href="https://www.hvoyai.com/?utm_source=aiapirank&amp;utm_medium=referral&amp;utm_campaign=vendor_${escapeHtml(vendor.slug)}" target="_blank" rel="noopener">
            打开禾维 AI 中转站库 <span aria-hidden="true">→</span>
          </a>
        </div>
      </section>`}

      <section class="guide-section shell" aria-labelledby="faq-title">
        <div class="section-heading">
          <div>
            <p class="section-index">02 / FAQ</p>
            <h2 id="faq-title">关于 ${escapeHtml(vendor.label)} 中转站</h2>
          </div>
        </div>
        <div class="faq-block">
          <div class="faq-list">
${faq.map((item) => `            <details class="faq-item">
              <summary>${escapeHtml(item.question)}</summary>
              <p>${escapeHtml(item.answer)}</p>
            </details>`).join("\n")}
          </div>
        </div>

        <div class="vendor-links">
          <h3>按模型厂商浏览</h3>
          <div class="vendor-link-list">
            <a href="../../">全部 ${totalSites} 家</a>
            ${otherVendorLinks}
          </div>
        </div>
      </section>
    </main>

    <footer class="site-footer">
      <div class="shell footer-inner">
        <div>
          <a class="brand brand--footer" href="../../">
            <span class="brand-mark" aria-hidden="true"><span></span><span></span><span></span></span>
            <span><strong>AI API</strong><small>RANK / 2026</small></span>
          </a>
          <p>先比较，再小额测试；重要调用保留备用方案。</p>
        </div>
        <div class="footer-meta">
          <p>数据来源：<a href="https://www.hvoyai.com" target="_blank" rel="noreferrer">禾维 AI</a></p>
          <p>仅供选择参考，不构成服务背书或购买建议。</p>
        </div>
      </div>
    </footer>
  </body>
</html>
`;
}

async function generateVendorPages(sites, updatedDate, geminiDetails) {
  const generated = [];
  await mkdir(vendorDirectory, { recursive: true });

  for (const vendor of VENDOR_PAGES) {
    const matches = sites
      .filter((site) => site.models.includes(vendor.key))
      .map((site) => ({ ...site, __vendorKey: vendor.key }));

    // Too few sites would make a thin page that dilutes the whole domain.
    if (matches.length < 5) {
      process.stdout.write(`跳过 ${vendor.slug}：仅 ${matches.length} 家，内容过薄\n`);
      continue;
    }

    const directory = path.join(vendorDirectory, vendor.slug);
    await mkdir(directory, { recursive: true });
    await writeAtomically(
      path.join(directory, "index.html"),
      renderVendorPage(vendor, matches, updatedDate, sites.length, geminiDetails),
    );
    generated.push({ slug: vendor.slug, count: matches.length });
  }

  // Remove pages that no longer qualify (e.g. a vendor dropped below the 5-site
  // threshold). Leaving them behind creates stale, orphaned URLs that still get
  // crawled and compete with the pages we actually maintain.
  const generatedSlugs = new Set(generated.map((page) => page.slug));
  const existing = await readdir(vendorDirectory, { withFileTypes: true });
  for (const entry of existing) {
    if (!entry.isDirectory() || entry.name === "spacexai" || generatedSlugs.has(entry.name)) continue;
    await rm(path.join(vendorDirectory, entry.name), { recursive: true, force: true });
    process.stdout.write(`清理过期厂商页：${entry.name}\n`);
  }

  return generated;
}

async function generateApiGuides(sites, updatedDate) {
  const generated = [];
  for (const guide of API_GUIDES) {
    const vendorSiteCount = sites.filter((site) => site.models.includes(guide.vendorKey)).length;
    const directory = path.join(projectRoot, guide.slug);
    await mkdir(directory, { recursive: true });
    await writeAtomically(
      path.join(directory, "index.html"),
      renderApiGuidePage({
        guide,
        vendorSiteCount,
        totalSites: sites.length,
        updatedDate,
        siteOrigin,
        baiduScript: BAIDU_TONGJI_SCRIPT,
      }),
    );
    generated.push({ slug: guide.slug, count: vendorSiteCount });
  }
  return generated;
}

function buildLlmsTxt(sites, vendorPages, guidePages, updatedDate) {
  const dateText = /^\d{4}-\d{2}-\d{2}$/.test(updatedDate) ? updatedDate : "最近更新";
  const topFive = sites.slice(0, 5)
    .map((site) => `- ${site.name}（第 ${site.rank} 名）：在线率 ${formatPercent(site.uptime)}，延迟 ${formatLatency(site.latencyMs)}，覆盖 ${site.modelCount} 个模型`)
    .join("\n");
  const vendorLines = vendorPages
    .map((page) => {
      const cfg = VENDOR_PAGES.find((v) => v.slug === page.slug);
      return `- [${cfg ? cfg.keyword : page.slug}](${siteOrigin}/vendor/${page.slug}/): ${page.count} 家实测对比`;
    })
    .join("\n");
  const guideLines = guidePages
    .map((page) => {
      const cfg = API_GUIDES.find((g) => g.slug === page.slug);
      return `- [${cfg ? cfg.name : page.slug} 开通与计费指南](${siteOrigin}/${page.slug}/): ${cfg ? cfg.lead : ""}`;
    })
    .join("\n");
  return `# AI API Rank（AI中转站推荐排行榜）

> AI API Rank（${siteOrigin}）收录 ${sites.length} 家 AI API 中转站的实测在线率、延迟、模型覆盖、支付方式与退款/发票政策，每日更新，不接受赞助、不卖排名。当前数据日期：${dateText}。

## 核心榜单
- [AI 中转站推荐排行榜首页](${siteOrigin}/): ${sites.length} 家实测总榜、筛选与选型问答

## 厂商分类实测榜
${vendorLines}

## 官方 API 开通与计费指南
${guideLines}

## 当前综合前五名
${topFive}
`;
}

function buildSitemap(vendorPages, guidePages, updatedDate) {
  const lastmod = /^\d{4}-\d{2}-\d{2}$/.test(updatedDate) ? updatedDate : "";
  const entry = (loc, priority, changefreq) => [
    "  <url>",
    `    <loc>${loc}</loc>`,
    ...(lastmod ? [`    <lastmod>${lastmod}</lastmod>`] : []),
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    "  </url>",
  ].join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entry(`${siteOrigin}/`, "1.0", "daily"),
    ...guidePages.map((page) => entry(`${siteOrigin}/${page.slug}/`, "0.6", "daily")),
    ...vendorPages.map((page) => entry(`${siteOrigin}/vendor/${page.slug}/`, "0.9", "daily")),
    "</urlset>",
    "",
  ].join("\n");
}

function buildStructuredData(data, sites, homeSites, faq) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": "https://aiapirank.github.io/#website",
        url: "https://aiapirank.github.io/",
        name: `AI中转站推荐排行榜${homeYear}`,
        alternateName: "AI API Rank",
        description: `${homeYear} AI 中转站真实体验与无赞助排行榜，对比 Claude Code、GPT、Grok、Gemini、GLM、Kimi 等模型中转站。`,
        inLanguage: "zh-CN",
        publisher: { "@id": "https://aiapirank.github.io/#organization" },
      },
      {
        "@type": "Organization",
        "@id": "https://aiapirank.github.io/#organization",
        name: "AI API Rank",
        url: "https://aiapirank.github.io/",
        description: "AI API 中转站实测排行与选型参考站点。",
      },
      {
        "@type": "BreadcrumbList",
        "@id": "https://aiapirank.github.io/#breadcrumb",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "AI 中转站排行榜", item: "https://aiapirank.github.io/" },
        ],
      },
      {
        "@type": "CollectionPage",
        "@id": "https://aiapirank.github.io/#webpage",
        url: "https://aiapirank.github.io/",
        name: `AI中转站推荐排行榜${homeYear}`,
        isPartOf: { "@id": "https://aiapirank.github.io/#website" },
        dateModified: data.updatedDate || data.generatedAt,
        description: `基于真实体验和公开监测数据，对 ${sites.length} 家 AI API 中转站的在线率、延迟、模型数量、用户评分、支付方式、退款和发票服务进行对比。`,
        mainEntity: { "@id": "https://aiapirank.github.io/#ranking-list" },
        inLanguage: "zh-CN",
      },
      {
        "@type": "ItemList",
        "@id": "https://aiapirank.github.io/#ranking-list",
        name: `${homeYear} AI API 中转站排行榜前 50 名`,
        numberOfItems: homeSites.length,
        itemListOrder: "https://schema.org/ItemListOrderAscending",
        itemListElement: homeSites.map((site) => ({
          "@type": "ListItem",
          position: site.rank,
          name: site.name,
          url: safeUrl(site.url),
        })),
      },
      {
        "@type": "FAQPage",
        "@id": "https://aiapirank.github.io/#faq",
        isPartOf: { "@id": "https://aiapirank.github.io/#webpage" },
        inLanguage: "zh-CN",
        mainEntity: faq.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
    ],
  };
}

function generatedBlock(name, content) {
  return `<!-- GENERATED_${name}_START -->\n${content}\n<!-- GENERATED_${name}_END -->`;
}

function replaceGeneratedBlock(html, name, content, legacyPattern) {
  const start = `<!-- GENERATED_${name}_START -->`;
  const end = `<!-- GENERATED_${name}_END -->`;
  const markedPattern = new RegExp(`${start}[\\s\\S]*?${end}`);
  const replacement = generatedBlock(name, content);
  if (markedPattern.test(html)) return html.replace(markedPattern, () => replacement);
  if (legacyPattern?.test(html)) return html.replace(legacyPattern, () => replacement);
  throw new Error(`index.html 中找不到 ${name} 生成区域`);
}

function replaceElementText(html, id, value) {
  const pattern = new RegExp(`(<[^>]+id="${id}"[^>]*>)[\\s\\S]*?(</[^>]+>)`);
  if (!pattern.test(html)) throw new Error(`index.html 中找不到 #${id}`);
  return html.replace(pattern, `$1${escapeHtml(value)}$2`);
}

function replaceMetaDescription(html, description) {
  const pattern = /(<meta\s+name="description"\s+content=")[^"]*("\s*\/?>)/s;
  if (!pattern.test(html)) throw new Error("index.html 中找不到 description meta");
  return html.replace(pattern, `$1${escapeHtml(description)}$2`);
}

function replaceTitle(html, title) {
  const pattern = /<title>[^<]*<\/title>/;
  if (!pattern.test(html)) throw new Error("index.html 中找不到 title");
  return html.replace(pattern, `<title>${escapeHtml(title)}</title>`);
}

function replaceSocialDescription(html, attribute, name, description) {
  const pattern = new RegExp(`(<meta\\s+${attribute}="${name}"\\s+content=")[^"]*("\\s*/?>)`, "s");
  if (!pattern.test(html)) throw new Error(`index.html 中找不到 ${name} meta`);
  return html.replace(pattern, `$1${escapeHtml(description)}$2`);
}

async function writeAtomically(targetPath, content) {
  const temporaryPath = `${targetPath}.tmp`;
  await writeFile(temporaryPath, content, "utf8");
  await rename(temporaryPath, targetPath);
}

async function generatePage() {
  const data = shouldSync
    ? await downloadDirectory(process.env.EXPORT_DATA_API_KEY)
    : JSON.parse(await readFile(dataPath, "utf8"));
  validateData(data);
  const sites = rankSites(data.sites);
  const uptimes = sites.map((site) => site.uptime).filter(Number.isFinite);
  const latencies = sites.map((site) => site.latencyMs).filter(Number.isFinite);
  const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const vendorCount = new Set(sites.flatMap((site) => site.models)).size;
  const vendorCounts = new Map();
  for (const site of sites) {
    for (const model of site.models) vendorCounts.set(model, (vendorCounts.get(model) || 0) + 1);
  }
  const updatedDate = data.updatedDate || data.generatedAt || "";
  const updatedDisplay = /^\d{4}-\d{2}-\d{2}$/.test(updatedDate)
    ? updatedDate.replaceAll("-", ".")
    : updatedDate;

  let html = await readFile(indexPath, "utf8");
  const previousDate = html.match(/"dateModified":\s*"(\d{4}-\d{2}-\d{2})/)?.[1];
  if (shouldSync && updatedDate < previousDate) throw new Error("拒绝旧目录快照");
  const homeSites = sites.slice(0, HOME_INITIAL_ROWS);
  const coverage = buildCoverage(sites);
  const faq = buildFaq(coverage, updatedDate);
  const structuredData = JSON.stringify(buildStructuredData(data, sites, homeSites, faq), null, 2).replaceAll("<", "\\u003c");
  const jsonLd = `    <script type="application/ld+json">\n${structuredData.split("\n").map((line) => `      ${line}`).join("\n")}\n    </script>`;
  // 首屏只静态输出前 50 名，压低首包 HTML 体积与 DOM 节点数；其余由 app.js 按需加载。
  const rows = `              <tbody id="ranking-body">\n${homeSites.map((site) => renderSite(site).replace(/\n\s*/g, "")).join("\n")}\n              </tbody>`;
  const summary = renderSeoSummary(sites, updatedDate, vendorCounts);
  const domains = shouldSync ? await downloadPublicDomains(sites) : new Map();
  const coverageLabel = domains.size ? `域名覆盖 ${domains.size} 家` : "域名暂不可用";
  html = replaceElementText(html, "search-label", `搜索 · 模型按厂商匹配 · ${coverageLabel}`);
  const searchIndex = renderSearchIndex(sites, domains);
  const loadMoreBlock = sites.length > homeSites.length
    ? `        <div class="hero-actions" id="load-more-wrap" style="margin-top:20px;justify-content:center;">\n          <button class="ghost-action" id="load-more-button" type="button">展开更多站点（当前前 ${homeSites.length} / 共 ${sites.length} 家）</button>\n        </div>`
    : "";

  html = replaceGeneratedBlock(html, "JSON_LD", jsonLd, /    <script type="application\/ld\+json">[\s\S]*?<\/script>/);
  html = replaceGeneratedBlock(html, "SEO_SUMMARY", summary, /        <div class="seo-ranking-summary">[\s\S]*?<\/div>/);
  html = replaceGeneratedBlock(html, "RANKING_ROWS", rows, /              <tbody id="ranking-body">[\s\S]*?<\/tbody>/);
  html = replaceGeneratedBlock(html, "LOAD_MORE", `${loadMoreBlock}\n${searchIndex}`, /        <div class="hero-actions" id="load-more-wrap"[\s\S]*?<\/div>/);
  html = replaceGeneratedBlock(html, "GUIDE", renderContentSection(coverage, faq, updatedDate, vendorCounts));
  html = html.replace('<div class="table-state" id="loading-state" role="status">', '<div class="table-state" id="loading-state" role="status" hidden>');
  html = html.replace('<div class="table-scroll" id="table-container" hidden>', '<div class="table-scroll" id="table-container">');
  html = replaceElementText(html, "site-count", numberFormatter.format(sites.length));
  html = replaceElementText(html, "average-uptime", formatPercent(average(uptimes)));
  html = replaceElementText(html, "average-latency", formatLatency(average(latencies)));
  html = replaceElementText(html, "vendor-count", numberFormatter.format(vendorCount));
  html = replaceElementText(html, "updated-at", updatedDisplay || "时间未知");
  html = replaceElementText(html, "result-summary", `显示前 ${homeSites.length} / ${sites.length} 个站点（搜索或点击下方可查看全部）`);
  const vendorOptions = [...vendorCounts.keys()]
    .sort((a, b) => a.localeCompare(b, "zh-CN"))
    .map((vendor) => `              <option value="${escapeHtml(vendor)}">${escapeHtml(vendor)}</option>`)
    .join("\n");
  html = html.replace(
    /(<select id="vendor-filter">)[\s\S]*?(<\/select>)/,
    `$1\n              <option value="all">全部厂商</option>\n${vendorOptions}\n            $2`,
  );
  html = replaceElementText(html, "hero-site-count", sites.length);
  html = replaceElementText(html, "footer-site-count", sites.length);
  html = replaceMetaDescription(
    html,
    `AI中转站推荐排行榜：${sites.length} 家 API 中转站实测排名，每日更新。在线率、延迟、模型覆盖、支付方式、退款与发票横向对比，`
      + `可按 Claude Code、GPT、Gemini、DeepSeek、Grok 等厂商筛选；无赞助，不卖排名。`,
  );
  const socialDescription = `真实体验无赞助：${sites.length} 家 AI 中转站每日实测排名，在线率、延迟、模型覆盖与退款开票政策横向对比，`
    + "按 Claude Code、GPT、Gemini、DeepSeek、Grok 等厂商筛选。";
  html = replaceSocialDescription(html, "property", "og:description", socialDescription);
  html = replaceSocialDescription(html, "name", "twitter:description", socialDescription);

  const pageTitle = `AI中转站推荐排行榜${homeYear}｜API中转站在线率与延迟实测`;
  html = replaceTitle(html, pageTitle);
  const heading = `AI 中转站推荐排行榜 ${homeYear}`;
  html = replaceElementText(html, "page-title", heading);
  html = replaceElementText(html, "ranking-title", `${homeYear} AI API 中转站排行榜`);
  html = html.replaceAll(/<small>RANK \/ \d{4}<\/small>/g, `<small>RANK / ${homeYear}</small>`);
  html = replaceSocialDescription(html, "property", "og:image:alt", heading);
  html = replaceSocialDescription(html, "property", "og:title", pageTitle);
  html = replaceSocialDescription(html, "name", "twitter:title", pageTitle);

  await writeAtomically(indexPath, html);

  // Never combine different export batches or block the other vendors on optional prices.
  const details = shouldSync
    ? await downloadSiteDetails(process.env.EXPORT_DATA_API_KEY).catch(() => null)
    : data.geminiDetails;
  const geminiDetails = details?.schemaVersion === 1 && details.generatedAt === data.generatedAt ? details : null;
  if (!geminiDetails) console.warn("缺少同批次的型号报价，Gemini 仅展示站点目录。");
  const vendorPages = await generateVendorPages(sites, updatedDate.slice(0, 10), geminiDetails);
  const guidePages = await generateApiGuides(sites, updatedDate.slice(0, 10));
  await writeAtomically(sitemapPath, buildSitemap(vendorPages, guidePages, updatedDate.slice(0, 10)));
  await writeAtomically(llmsPath, buildLlmsTxt(sites, vendorPages, guidePages, updatedDate.slice(0, 10)));

  process.stdout.write(`已生成 index.html：首屏 ${homeSites.length} 行 / 共 ${sites.length} 家站点，数据日期 ${updatedDate || "未知"}\n`);
  process.stdout.write(`已生成 ${vendorPages.length} 个厂商页、${guidePages.length} 个官方 API 指南页与 llms.txt\n`);
}

await generatePage();
