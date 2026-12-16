export async function downloadDirectory(key) {
  key = key?.trim();
  if (!key) throw new Error("Missing EXPORT_DATA_API_KEY");
  let status;
  try {
    const response = await fetch("https://www.hvoyai.com/api/exports/v1/relay-sites", {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    status = response.status;
    if (status !== 200 || !response.body) throw new Error();
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 16_000_000) throw new Error();
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString("utf8");
    if (text.includes(key)) throw new Error();
    const data = JSON.parse(text);
    if (!Number.isFinite(Date.parse(data.generatedAt)) || !/^\d{4}-\d{2}-\d{2}$/.test(data.updatedDate)) throw new Error();
    return data;
  } catch {
    // Request and JSON parser errors can include private data.
    throw new Error(`Directory export failed${status ? ` (HTTP ${status})` : ""}`);
  }
}
