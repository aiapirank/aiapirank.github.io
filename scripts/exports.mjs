async function readBoundedText(response, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function downloadExport(key, name) {
  key = key?.trim();
  if (!key) throw new Error("Missing EXPORT_DATA_API_KEY");
  let status;
  try {
    const response = await fetch(`https://www.hvoyai.com/api/exports/v1/${name}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    status = response.status;
    if (status !== 200 || !response.body) throw new Error();
    const text = await readBoundedText(response, 16_000_000);
    if (text.includes(key)) throw new Error();
    const data = JSON.parse(text);
    if (!Number.isFinite(Date.parse(data.generatedAt))) throw new Error();
    if (name === "relay-sites" && !/^\d{4}-\d{2}-\d{2}$/.test(data.updatedDate)) throw new Error();
    return data;
  } catch {
    // Request and JSON parser errors can include private data.
    throw new Error(`${name === "relay-sites" ? "Directory" : "Details"} export failed${status ? ` (HTTP ${status})` : ""}`);
  }
}

export const downloadDirectory = (key) => downloadExport(key, "relay-sites");
export const downloadSiteDetails = (key) => downloadExport(key, "relay-site-details");

function publicHostname(value) {
  if (typeof value !== "string") return;
  const input = value.trim();
  if (!input || /[\s\\]/.test(input)) return;
  try {
    const url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    const host = url.hostname.replace(/\.$/, "");
    if (url.username || url.password || /(^|\.)hvoyai\.com$/.test(host)) return;
    if (host.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) return;
    return host;
  } catch {
    return;
  }
}

// The export URL is a profile, not the relay's domain. Join on that exact
// profile and name; only the separate public directory supplies a hostname.
export async function downloadPublicDomains(sites) {
  const names = new Map();
  for (const { url, name } of sites) names.set(url, names.has(url) ? null : name);
  const domains = new Map();
  const signal = AbortSignal.timeout(20_000);
  let totalPages = 1;
  try {
    for (let page = 1; page <= totalPages; page++) {
      const response = await fetch(`https://www.hvoyai.com/__site-rankings?page=${page}`, {
        headers: { Accept: "application/json" }, redirect: "error", signal,
      });
      if (response.status !== 200) throw new Error();
      const data = JSON.parse(await readBoundedText(response, 2_000_000));
      if (data.page !== page || !Array.isArray(data.items) || !Number.isInteger(data.totalPages)
        || data.totalPages < 1 || data.totalPages > 25) throw new Error();
      totalPages = data.totalPages;
      for (const item of data.items) {
        if (typeof item?.detailSlug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.detailSlug)) continue;
        const url = `https://www.hvoyai.com/sites/${item.detailSlug}/`;
        const name = names.get(url);
        names.delete(url); // A second match makes this profile ambiguous.
        if (!name || name !== item.siteName) {
          domains.delete(url);
          continue;
        }
        const host = publicHostname(item.siteDomain);
        if (host) domains.set(url, host);
      }
    }
  } catch {
    // Optional enrichment must not prevent ranking updates or log response data.
    console.warn("公开域名目录读取不完整，仅索引已核对的域名。");
  }
  return domains;
}
