export const RANK_LIMIT = 500;

function normalizeBoolean(value) {
  if (value === true || value === "yes" || value === 1) return true;
  if (value === false || value === "no" || value === 0) return false;
  return null;
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === "") return NaN;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
}

function normalizeSite(site) {
  const models = Array.isArray(site.models) ? site.models.filter(Boolean).map(String) : [];
  const paymentMethods = Array.isArray(site.paymentMethods)
    ? site.paymentMethods.filter(Boolean).map(String)
    : [];
  const modelCount = Number(site.modelCount ?? models.length);

  return {
    rank: Number(site.rank),
    name: String(site.name || "未命名站点"),
    url: String(site.url || "#"),
    establishedDate: String(site.establishedDate || "").trim(),
    models,
    modelCount: Number.isFinite(modelCount) ? modelCount : models.length,
    uptime: toFiniteNumber(site.uptime),
    latencyMs: toFiniteNumber(site.latencyMs),
    userRating: toFiniteNumber(site.userRating),
    ratingCount: toFiniteNumber(site.ratingCount),
    paymentMethods,
    supportsRefund: normalizeBoolean(site.supportsRefund),
    supportsInvoice: normalizeBoolean(site.supportsInvoice),
  };
}

function score(site, sourceRank) {
  // 原榜名次翻倍约扣 10 分，避免目录规模或尾部增删影响头部得分。
  const base = -10 * Math.log2(sourceRank + 9);
  // 在线率按 0.5 个百分点、延迟按 500 ms 分档。缺测不给加分，实测低在线率扣分。
  const uptime = Number.isFinite(site.uptime) && site.uptime >= 0 && site.uptime <= 100
    ? Math.max(-30, Math.round(site.uptime * 2) / 2 - 88) : 0;
  const speed = Number.isFinite(site.latencyMs) && site.latencyMs > 0
    ? Math.max(0, Math.min(6, 8.5 - Math.round(site.latencyMs / 500) / 2)) : 0;
  const coverage = Math.min(4, Math.floor(Math.max(0, site.modelCount) / 15));
  return base + uptime + speed + coverage + (site.supportsInvoice ? 1 : 0) + (site.supportsRefund ? 1 : 0);
}

export function rankSites(sites) {
  return sites.map(raw => {
    const site = normalizeSite(raw);
    const sourceRank = Number.isSafeInteger(site.rank) && site.rank > 0 ? site.rank : Number.MAX_SAFE_INTEGER;
    return { site, sourceRank, score: score(site, sourceRank) };
  })
    .sort((a, b) => b.score - a.score || a.sourceRank - b.sourceRank
      || (a.site.url < b.site.url ? -1 : a.site.url > b.site.url ? 1 : 0))
    .slice(0, RANK_LIMIT)
    .map(({ site }, index) => ({ ...site, rank: index + 1 }));
}
