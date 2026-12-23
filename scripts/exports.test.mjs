import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { downloadDirectory } from "./exports.mjs";

const directory = { updatedDate: "2026-01-01", generatedAt: "2026-01-01T00:00:00Z", sites: [{ name: "Example" }] };

test("only fetch the fixed directory with a bearer token and no redirects", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => Response.json(directory));
  await assert.rejects(downloadDirectory(" "), /EXPORT_DATA_API_KEY/);
  assert.equal(request.mock.callCount(), 0);
  const data = await downloadDirectory("test-key");
  assert.deepEqual(data, directory);
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, "https://www.hvoyai.com/api/exports/v1/relay-sites");
  assert.equal(options.headers.Authorization, "Bearer test-key");
  assert.equal(options.headers.Accept, "application/json");
  assert.equal(options.redirect, "error");
});

test("reject authentication errors, malformed JSON and reflected credentials without leaking them", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => new Response("private", { status: 401 }));
  await assert.rejects(downloadDirectory("test-key"), { message: "Directory export failed (HTTP 401)" });
  for (const body of ["private", JSON.stringify({ ...directory, note: "test-key" })]) {
    request.mock.mockImplementation(async () => new Response(body));
    await assert.rejects(downloadDirectory("test-key"), { message: "Directory export failed (HTTP 200)" });
  }
});

test("the public search index covers the complete ranking without an export file", async () => {
  const read = (name) => readFile(new URL(`../${name}`, import.meta.url), "utf8");
  const [html, app, llms] = await Promise.all(["index.html", "app.js", "llms.txt"].map(read));
  assert.doesNotMatch(html + app + llms, /(?:data|prices)\.json|DataDownload/);
  const total = Number(html.match(/id="hero-site-count">(\d+)/)?.[1]);
  const index = html.match(/<script type="application\/json" id="ranking-index">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(total && index);
  assert.doesNotMatch(html, /<template id="ranking-index"|1095 家|每天同步两次|每日更新两次/);
  assert.doesNotMatch(index, /</);
  const entries = JSON.parse(index);
  assert.ok(total <= 500);
  assert.deepEqual(entries.map((site) => site.rank), Array.from({ length: total }, (_, i) => i + 1));
  assert.equal(html.match(/id="footer-site-count">(\d+)/)?.[1], String(total));
  for (const site of entries) {
    assert.deepEqual(Object.keys(site).sort(), [
      "date", "latencyMs", "modelCount", "models", "name", "payments", "rank",
      "ratingCount", "supportsInvoice", "supportsRefund", "uptime", "url", "userRating",
    ]);
  }
});
