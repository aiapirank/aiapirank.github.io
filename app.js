const PAGE_STEP = 100;
const state = {
  sites: [],
  query: "",
  vendor: "all",
  service: "all",
  sortBy: "rank",
  limit: 50,
};

const elements = {
  resultSummary: document.querySelector("#result-summary"),
  searchInput: document.querySelector("#search-input"),
  vendorFilter: document.querySelector("#vendor-filter"),
  serviceFilter: document.querySelector("#service-filter"),
  sortSelect: document.querySelector("#sort-select"),
  resetButton: document.querySelector("#reset-button"),
  retryButton: document.querySelector("#retry-button"),
  rankingBody: document.querySelector("#ranking-body"),
  loadingState: document.querySelector("#loading-state"),
  errorState: document.querySelector("#error-state"),
  errorMessage: document.querySelector("#error-message"),
  emptyState: document.querySelector("#empty-state"),
  tableContainer: document.querySelector("#table-container"),
  loadMoreWrap: document.querySelector("#load-more-wrap"),
  loadMoreButton: document.querySelector("#load-more-button"),
};

const numberFormatter = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === "") return NaN;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}

function readSite(entry) {
  const d = entry.dataset;
  const list = (value) => value ? value.split("|").map(decodeURIComponent) : [];
  const policy = (value) => value ? value === "yes" : null;
  return {
    rank: Number(d.rank), name: entry.textContent, url: entry.getAttribute("href"),
    establishedDate: d.date, models: list(d.vendors), modelCount: Number(d.count),
    uptime: toFiniteNumber(d.uptime), latencyMs: toFiniteNumber(d.latency),
    userRating: toFiniteNumber(d.rating), ratingCount: toFiniteNumber(d.votes),
    paymentMethods: list(d.payment), supportsRefund: policy(d.refund), supportsInvoice: policy(d.invoice),
  };
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "#";
  } catch {
    return "#";
  }
}

function getDomain(value) {
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return "链接未配置";
  }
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
    return `
      <div class="rating-score"><strong>--</strong><span>★</span></div>
      <span class="rating-caption">暂无评分</span>
    `;
  }

  const count = Number.isFinite(site.ratingCount) ? `${numberFormatter.format(site.ratingCount)} 条评价` : "评分人数未知";
  return `
    <div class="rating-score"><strong>${site.userRating.toFixed(1)}</strong><span>★</span></div>
    <span class="rating-caption">${escapeHtml(count)}</span>
  `;
}

function renderSite(site) {
  const uptimeClass = qualityClass("uptime", site.uptime);
  const latencyClass = qualityClass("latency", site.latencyMs);
  const url = safeUrl(site.url);
  const initial = Array.from(site.name.trim())[0] || "A";
  const rankClass = site.rank <= 3 ? ` rank-number--${site.rank}` : "";
  const uptimeWidth = Number.isFinite(site.uptime) ? Math.max(0, Math.min(100, site.uptime)) : 0;

  return `
    <tr>
      <td class="rank-cell">
        <span class="rank-number${rankClass}" aria-label="第 ${site.rank} 名">${site.rank}</span>
      </td>
      <th class="site-cell" scope="row">
        <a class="site-link" href="${escapeHtml(url)}" target="_blank" rel="nofollow noopener" referrerpolicy="strict-origin-when-cross-origin">
          <span class="site-avatar">${escapeHtml(initial)}</span>
          <span class="site-copy">
            <span class="site-name">
              ${escapeHtml(site.name)}
              <span class="site-arrow" aria-hidden="true"></span>
            </span>${renderEstablishedDate(site)}
          </span>
        </a>
      </th>
      <td class="quality-cell">
        <div class="quality-grid">
          <div class="quality-item">
            <span>在线率</span>
            <strong class="${uptimeClass}">${formatPercent(site.uptime)}</strong>
            <span class="uptime-track ${uptimeClass}" aria-hidden="true"><i style="width:${uptimeWidth}%"></i></span>
          </div>
          <div class="quality-item">
            <span>平均延迟</span>
            <strong class="${latencyClass}">${formatLatency(site.latencyMs)}</strong>
          </div>
        </div>
      </td>
      <td class="models-cell">
        <div class="model-headline"><strong>${numberFormatter.format(site.modelCount)}</strong><span>个模型</span></div>
        <div class="tag-list">${renderModelTags(site.models)}</div>
      </td>
      <td class="rating-cell">${renderRating(site)}</td>
      <td class="payment-cell"><div class="payment-list">${renderPaymentTags(site.paymentMethods)}</div></td>
      <td class="policy-cell">
        <div class="policy-list">
          <div class="policy-item"><span class="policy-label">退款</span>${policyStatus(site.supportsRefund)}</div>
          <div class="policy-item"><span class="policy-label">发票</span>${policyStatus(site.supportsInvoice)}</div>
        </div>
      </td>
    </tr>
  `;
}

function matchesService(site) {
  if (state.service === "refund") return site.supportsRefund === true;
  if (state.service === "invoice") return site.supportsInvoice === true;
  if (state.service === "both") return site.supportsRefund === true && site.supportsInvoice === true;
  return true;
}

function visibleSites() {
  const query = state.query.trim().toLocaleLowerCase("zh-CN");

  return state.sites
    .filter((site) => {
      const matchesQuery = !query || [
        site.name,
        getDomain(site.url),
        ...site.models,
        ...site.paymentMethods,
      ].join(" ").toLocaleLowerCase("zh-CN").includes(query);

      const matchesVendor = state.vendor === "all" || site.models.includes(state.vendor);
      return matchesQuery && matchesVendor && matchesService(site);
    })
    .sort((a, b) => {
      let comparison = 0;
      if (state.sortBy === "uptime") comparison = (b.uptime || 0) - (a.uptime || 0);
      else if (state.sortBy === "latency") comparison = (a.latencyMs || Infinity) - (b.latencyMs || Infinity);
      else if (state.sortBy === "models") comparison = b.modelCount - a.modelCount;
      else if (state.sortBy === "rating") comparison = (b.userRating || 0) - (a.userRating || 0);
      else comparison = a.rank - b.rank;

      return comparison || a.rank - b.rank;
    });
}

function setView(view) {
  elements.loadingState.hidden = view !== "loading";
  elements.errorState.hidden = view !== "error";
  elements.tableContainer.hidden = view !== "ready";
  elements.emptyState.hidden = view !== "empty";
}

function isFiltered() {
  return Boolean(state.query.trim()) || state.vendor !== "all" || state.service !== "all" || state.sortBy !== "rank";
}

function renderTable() {
  const sites = visibleSites();
  const limit = isFiltered() ? sites.length : Math.min(state.limit, sites.length);
  const shown = sites.slice(0, limit);
  elements.rankingBody.innerHTML = shown.map(renderSite).join("");
  elements.resultSummary.textContent = limit < sites.length
    ? `显示前 ${numberFormatter.format(limit)} / ${numberFormatter.format(sites.length)} 个站点（搜索或点击下方可查看全部）`
    : `显示 ${numberFormatter.format(sites.length)} / ${numberFormatter.format(state.sites.length)} 个站点`;
  if (elements.loadMoreWrap && elements.loadMoreButton) {
    const remaining = sites.length - limit;
    elements.loadMoreWrap.hidden = remaining <= 0;
    if (remaining > 0) {
      elements.loadMoreButton.textContent = `展开更多站点（再显示 ${Math.min(PAGE_STEP, remaining)} 家 · 剩余 ${numberFormatter.format(remaining)} 家）`;
    }
  }
  setView(sites.length ? "ready" : "empty");
}

function ensureData() {
  if (state.sites.length) return true;
  try {
    const entries = document.querySelector("#ranking-index").content.children;
    if (!entries.length) throw new Error("缺少搜索索引");
    state.sites = Array.from(entries, readSite);
    return true;
  } catch (error) {
    console.error(error);
    elements.errorState.hidden = false;
    elements.errorMessage.textContent = "筛选暂不可用，请刷新页面。";
    return false;
  }
}

function resetFilters() {
  state.query = "";
  state.vendor = "all";
  state.service = "all";
  state.sortBy = "rank";
  state.limit = 50;
  elements.searchInput.value = "";
  elements.vendorFilter.value = "all";
  elements.serviceFilter.value = "all";
  elements.sortSelect.value = "rank";
  renderTable();
}

elements.searchInput.addEventListener("input", (event) => {
  state.query = event.target.value;
  if (!ensureData()) return;
  renderTable();
});

elements.vendorFilter.addEventListener("change", (event) => {
  state.vendor = event.target.value;
  if (!ensureData()) return;
  renderTable();
});

elements.serviceFilter.addEventListener("change", (event) => {
  state.service = event.target.value;
  if (!ensureData()) return;
  renderTable();
});

elements.sortSelect.addEventListener("change", (event) => {
  state.sortBy = event.target.value;
  if (!ensureData()) return;
  renderTable();
});

elements.resetButton.addEventListener("click", () => {
  if (!ensureData()) return;
  resetFilters();
});
elements.retryButton.addEventListener("click", () => location.reload());
elements.loadMoreButton?.addEventListener("click", () => {
  if (!ensureData()) return;
  state.limit += PAGE_STEP;
  renderTable();
});
