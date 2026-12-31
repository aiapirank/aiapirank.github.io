import { readFile } from "node:fs/promises";

const css = await readFile(new URL("./gemini.css", import.meta.url), "utf8");
const script = await readFile(new URL("./gemini.js", import.meta.url), "utf8");
const models = [
  { slug: "gemini4neon", name: "4 Neon", tag: "日常对话" },
  { slug: "gemini4carbon", name: "4 Carbon", tag: "复杂推理" },
  { slug: "geminihelium", name: "Helium", tag: "轻量任务" },
];
const positive = n => Number.isFinite(n) && n > 0;
const yen = n => n > 0 && n < 0.01 ? "&lt;¥0.01" : `¥${n.toFixed(2)}`;
const rate = new Intl.NumberFormat("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
const unit = value => `¥${rate.format(value)}`;
const percent = ratio => `${(ratio * 100).toFixed(1)}%`;

function median(values) {
  values.sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
}

// The export gives a price ratio per direction. Only show a common baseline
// if the samples with a ratio agree to the cent, separately for input/output.
function reference(offers, key) {
  const prices = new Set();
  for (const offer of offers) {
    const ratio = offer.ratio?.[key];
    if (positive(ratio)) prices.add(Number((offer[key] / ratio).toFixed(2)));
  }
  return prices.size === 1 ? [...prices][0] : null;
}

export function compareGemini(sites, details) {
  const stamp = Date.parse(details?.generatedAt);
  const recent = value => {
    const age = stamp - Date.parse(value);
    return age >= 0 && age <= 86_400_000;
  };
  const monitored = new Set();
  const quoted = new Set();
  const panels = models.map(model => {
    const offers = [];
    let count = 0;
    for (const site of sites) {
      const slug = site.url.match(/^https:\/\/www\.hvoyai\.com\/sites\/([a-z0-9-]+)\/$/)?.[1];
      const profile = slug && details?.sites?.[slug];
      if (!profile || profile.slug !== slug || profile.url !== site.url || profile.name !== site.name
        || !Array.isArray(profile.models)) continue;
      const channels = profile.models.filter(row => row?.modelSlug === model.slug && recent(row.lastTestedAt));
      if (!channels.length) continue;
      monitored.add(site.url);
      count++;
      // Don't pick an arbitrary channel if a site has more than one.
      if (channels.length !== 1) continue;
      const { billingUnit, currency, price, officialPriceRatio } = channels[0];
      if (billingUnit !== "per_1m_tokens" || currency !== "CNY" || price?.currency !== "CNY"
        || price.perTokens !== 1_000_000 || !recent(price.observedAt)
        || !positive(price.input) || !positive(price.output)) continue;
      quoted.add(site.url);
      offers.push({ site, input: price.input, output: price.output, ratio: officialPriceRatio });
    }
    if (!offers.length) return null;
    const input = median(offers.map(o => o.input));
    const output = median(offers.map(o => o.output));
    const offIn = reference(offers, "input");
    const offOut = reference(offers, "output");
    return { ...model, count, offers, input, output, offIn, offOut, comparable: positive(offIn) && positive(offOut) };
  }).filter(Boolean);
  return { monitored, quoted, panels };
}

function modelCard(model) {
  const { slug, name, tag, input, output, offIn, offOut, comparable, count, offers } = model;
  return `<a class="model-card" href="#${slug}" aria-controls="${slug}">
    <span class="mc-top"><span class="mc-name"><span>Gemini</span> ${name}</span><span class="mc-tag">${tag}</span></span>
    <span class="mc-price"><strong data-label="入">${unit(input)}</strong><span class="mc-sep">/</span><strong data-label="出">${unit(output)}</strong><span class="mc-unit">中位 · 元/百万 Token</span></span>
    ${comparable ? `<span class="mc-ratio"><span>输入约官价 <b>${percent(input / offIn)}</b></span><span class="mc-off">参考 ${yen(offIn)} / ${yen(offOut)}</span></span>` : ""}
    <span class="mc-foot"><span>${count} 站有监测</span><span class="mc-sep-dot">·</span><span><b>${offers.length} 家</b>可比报价</span></span>
  </a>`;
}

const toolbar = `<div class="toolbar" hidden>
  <div class="calc-row">
    <div class="calc-inputs">
      <span class="calc-label">按用量试算</span>
      <label class="num-field"><span>输入</span><input id="in-tok" type="number" inputmode="decimal" min="0" max="1000000" step="any" value="100" required><span>万</span></label>
      <label class="num-field"><span>输出</span><input id="out-tok" type="number" inputmode="decimal" min="0" max="1000000" step="any" value="20" required><span>万</span></label>
      <div class="presets" role="group" aria-label="常用用量（万 Token）">
        <button class="preset-btn" data-in="10" data-out="5">轻度 10/5</button>
        <button class="preset-btn" data-in="100" data-out="20">日常 100/20</button>
        <button class="preset-btn" data-in="500" data-out="50">长文档 500/50</button>
      </div>
    </div>
    <output class="calc-anchor" id="calc-anchor" for="in-tok out-tok"></output>
  </div>
  <div id="calc-err" role="status" hidden>请输入 0 至 1,000,000 之间的用量，单位为万 Token。</div>
  <div class="filter-row">
    <div class="sort-group" role="group" aria-label="排序方式">
      <button class="sort-btn" data-sort="rank">综合推荐</button>
      <button class="sort-btn" data-sort="price">预估费最低</button>
      <button class="sort-btn" data-sort="uptime">在线率最高</button>
    </div>
    <div class="chip-group" role="group" aria-label="快速筛选">
      <button class="filter-chip" data-filter="up95">在线率≥95%</button>
      <button class="filter-chip" data-filter="cnpay">微信/支付宝</button>
      <button class="filter-chip" data-filter="refund">可退款</button>
      <button class="filter-chip" data-filter="invoice">可开票</button>
      <span class="filter-count" id="match-count" role="status"></span>
    </div>
  </div>
</div>`;

function policy(label, value) {
  const [type, text] = value === true ? ["ok", "支持"] : value === false ? ["no", "不支持"] : ["unk", "待确认"];
  return `<span class="pill pill--${type}">${label}：${text}</span>`;
}

export function renderGemini(sites, details, updateLabel, helpers) {
  const { escapeHtml, safeUrl, formatPercent, formatLatency, qualityClass } = helpers;
  const { monitored, quoted, panels } = compareGemini(sites, details);
  const date = Number.isFinite(Date.parse(details?.generatedAt))
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date(details.generatedAt)) : "";
  const link = site => `<a class="site-a" href="${escapeHtml(safeUrl(site.url))}" target="_blank" rel="nofollow noopener" referrerpolicy="strict-origin-when-cross-origin">${escapeHtml(site.name)}</a>`;
  const quality = site => `<span class="q-up q--${qualityClass("uptime", site.uptime)}">${formatPercent(site.uptime)}</span> <span class="q-lat">${formatLatency(site.latencyMs)}</span>`;
  const payment = site => escapeHtml(site.paymentMethods.join(" · ") || "待确认");
  const policies = site => `${policy("退", site.supportsRefund)} ${policy("票", site.supportsInvoice)}`;
  const rating = site => positive(site.ratingCount) && Number.isFinite(site.userRating) ? `${site.userRating.toFixed(1)}★ (${site.ratingCount})` : "暂无评分";

  function row({ site, input, output }, model) {
    const ratio = model.comparable ? input / model.offIn : null;
    const flags = [site.uptime >= 95 && "up95", site.paymentMethods.some(m => /微信|支付宝/.test(m)) && "cnpay",
      site.supportsRefund && "refund", site.supportsInvoice && "invoice"].filter(Boolean).join(" ");
    const established = /^\d{4}-\d{2}/.exec(site.establishedDate)?.[0];
    return `<tr class="offer-row" data-rank="${site.rank}" data-in="${input}" data-out="${output}" data-up="${Number.isFinite(site.uptime) ? site.uptime : -1}" data-flags="${flags}">
      <td class="col-site"><div class="site-head"><span class="rank-chip">#${site.rank}</span>${link(site)}${ratio && ratio < 0.05 ? '<span class="badge-low">极低价</span>' : ""}</div>
        <div class="site-sub"><span class="meta-rating">${rating(site)}</span>${established ? ` · 建于 ${established}` : ""}</div></td>
      <td class="col-unit"><div class="num-main">${unit(input)} / ${unit(output)}</div><div class="num-sub">输入 / 输出 · 每百万 Token</div></td>
      <td class="col-ratio">${ratio ? `<span class="ratio-pill">输入约官价 ${percent(ratio)}</span><div class="num-sub">约 ${yen(ratio * 6.7)}/刀</div>` : "—"}</td>
      <td class="col-est"><div class="est-val">${yen(input + output * 0.2)}</div><div class="num-sub est-save">100 万入 / 20 万出</div></td>
      <td class="col-qual"><div class="qual-pair">${quality(site)}</div><div class="num-sub">全站在线率 · 延迟</div></td>
      <td class="col-policy"><div class="pay-line">${payment(site)}</div><div class="pol-pills">${policies(site)}</div></td>
    </tr>`;
  }

  function panel(model) {
    const { name, slug, offers, count, offIn, offOut, comparable } = model;
    return `<section class="offer-panel" id="${slug}" data-off-in="${comparable ? offIn : ""}" data-off-out="${comparable ? offOut : ""}">
      <div class="panel-head"><div><h2>Gemini ${name} 逐站报价（${offers.length} 家）</h2>
        <p class="panel-sub">${comparable ? `官价参考 ${yen(offIn)} / ${yen(offOut)}。` : ""}${count - offers.length} 家监测站暂无可比价。</p></div>
        <a class="panel-ext" href="https://www.hvoyai.com/leaderboard/${slug}/" target="_blank" rel="nofollow noopener">型号榜 ↗</a>
      </div>
      <table class="offer-table" aria-label="Gemini ${name} 报价对比">
        <thead><tr><th>站点（综合榜名次）</th><th>输入 / 输出价</th><th>折合官价</th><th>预估费用</th><th>站点整体质量</th><th>支付与售后</th></tr></thead>
        <tbody>${offers.map(o => row(o, model)).join("\n")}</tbody>
      </table>
      <div class="empty-filter" hidden>没有符合这些条件的站点，请减少筛选条件。</div>
    </section>`;
  }

  function directory(site) {
    const hasPrice = quoted.has(site.url);
    return `<tr class="dir-row" data-quoted="${Number(hasPrice)}" data-search="${escapeHtml([site.name, ...site.paymentMethods].join(" ").toLowerCase())}">
      <td class="dir-rank">#${site.rank}</td>
      <td class="dir-site">${link(site)}${hasPrice ? '<span class="badge-quoted">有报价</span>' : ""}<div class="dir-meta">${site.modelCount} 个模型 · ${rating(site)}</div></td>
      <td class="dir-qual">${quality(site)}</td><td class="dir-pay">${payment(site)}</td><td class="dir-pol">${policies(site)}</td>
    </tr>`;
  }

  return `      <div id="gemini" class="shell">
<style>${css}</style>
<section class="gemini-hero" aria-labelledby="page-title">
  <nav class="crumb" aria-label="面包屑导航"><a href="../../">AI 中转站排行榜</a> / Google Gemini${date ? `<span class="snap"><span class="snap-label">报价快照 </span>${date}</span>` : ""}</nav>
  <div class="hero-row">
    <div><h1 id="page-title">Gemini API 中转站推荐排行榜</h1>
      <p class="hero-lead">收录 ${sites.length} 家，${panels.length ? `<b>${monitored.size} 家</b>有单型号监测，<b>${quoted.size} 家</b>有报价。价格为每百万 Token 输入 / 输出中位价，在线率和延迟为全站指标。` : "暂无同批次可比报价。可按站点整体在线率、延迟和支付方式选择候选站点。"}</p></div>
    <div class="hero-links"><a class="hero-link" href="#directory">全部 ${sites.length} 家目录 ↓</a><a class="hero-link" href="../../gemini-api/">官方开通与计费指南 →</a></div>
  </div>
</section>
<section id="model-pricing" aria-label="Gemini 型号报价与费用试算">
  ${panels.length ? `<div class="model-grid">${panels.map(modelCard).join("\n")}</div>
  <div class="workbench">${toolbar}${panels.map(panel).join("\n")}</div>` : ""}
</section>
<section id="directory" class="block" aria-labelledby="list-title">
  <div class="block-head">
    <div><h2 id="list-title">全部 ${sites.length} 家支持 Google Gemini 的中转站目录</h2>
      <p>${escapeHtml(updateLabel)}。按全站综合名次排列，未报价不代表免费或不支持。</p></div>
    <div class="dir-controls" hidden>
      <input id="dir-search" class="search-input" type="search" placeholder="搜站点名或支付方式…" aria-label="搜索站点名或支付方式">
      <button class="filter-chip" id="dir-quoted-only" ${quoted.size ? "" : "disabled"}>仅看有报价（${quoted.size}）</button>
      <span class="filter-count" id="dir-count" role="status"></span>
    </div>
  </div>
  <table class="dir-table"><thead><tr><th>全站名次</th><th>站点</th><th>全站在线率 · 延迟</th><th>支付方式</th><th>退款 / 发票</th></tr></thead>
    <tbody id="dir-tbody">${sites.map(directory).join("\n")}</tbody>
  </table>
  <div class="expand-bar" hidden><button class="expand-btn" aria-controls="dir-tbody" id="dir-expand-btn"></button></div>
</section>
<section class="block" aria-labelledby="check-title">
  <div class="block-head"><div><h2 id="check-title">选择 Gemini 中转站前，先核对这四件事</h2>
    <p>输入价按每百万输入 Token 计，输出价单独计算。${panels.length ? `报价来自禾维 AI <time datetime="${date}">${date}</time> 快照，仅收录快照前 24 小时内有检测且同一渠道同时提供人民币输入、输出价的站点。` : ""}</p></div></div>
  <div class="faq-grid">
    <article class="check-item"><h3>1. 每百万 Token 和「元/刀」怎么换算？</h3><p>卡片比例按输入价计算。输入单价除以该型号的官方输入参考价，再乘以示例汇率 6.70，即每 1 美元输入额度对应的人民币费用。官价由快照中的报价与官价比例折算，实际以 <a href="https://ai.google.dev/gemini-api/docs/pricing" rel="nofollow noopener" target="_blank">Google 定价</a>为准。</p></article>
    <article class="check-item"><h3>2. 极低价适合直接接入生产吗？</h3><p>「极低价」只表示输入报价不足参考价的 5%。先小额充值，用同一请求核对实际扣费、限流和高峰超时。站点在线率不是某个 Gemini 型号的成功率。</p></article>
    <article class="check-item"><h3>3. 图片和长文档怎么测？</h3><p>先确认是否支持 Gemini 原生协议，再用脱敏的图片、长文档和工具调用测试返回内容。试算只算文本输入和输出，不含缓存、图片和长上下文分档加价。</p></article>
    <article class="check-item"><h3>4. 官方接口还是中转站？</h3><p>敏感数据优先走 Google AI Studio 或 Vertex AI。需要国内支付或统一接入多个厂商时，再对比中转站的数据留存和退款政策。<a href="../../gemini-api/">查看官方开通指南 →</a></p></article>
  </div>
</section>
<script>${script}</script>
      </div>`;
}
