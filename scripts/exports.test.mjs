import test from "node:test";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { downloadDirectory, downloadPublicDomains } from "./exports.mjs";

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

const profile = slug => `https://www.hvoyai.com/sites/${slug}/`;
const site = slug => ({ name: slug, url: profile(slug) });
const publicItem = (slug, siteDomain) => ({ detailSlug: slug, siteName: slug, siteDomain });

test("public domains come only from matching profiles, without forwarding credentials or URL metadata", async (t) => {
  const pages = [
    [publicItem("first", "HTTPS://WWW.Gateway.Example:443/a?key=hidden#b"), publicItem("ambiguous", "one.example")],
    [publicItem("second", "api.other.example"), publicItem("ambiguous", "two.example"),
      { ...publicItem("renamed", "wrong.example"), siteName: "first" }, publicItem("absent", "elsewhere.example")],
  ];
  const request = t.mock.method(globalThis, "fetch", async (url, options) => {
    const page = Number(new URL(url).searchParams.get("page"));
    return Response.json({ page, totalPages: 2, items: pages[page - 1] });
  });
  const sites = ["first", "second", "ambiguous", "renamed", "unlisted"].map(site);
  assert.deepEqual(await downloadPublicDomains(sites), new Map([
    [profile("first"), "www.gateway.example"], [profile("second"), "api.other.example"],
  ]));
  assert.equal(request.mock.callCount(), 2);
  request.mock.calls.forEach(({ arguments: [url, options] }, index) => {
    assert.equal(url, `https://www.hvoyai.com/__site-rankings?page=${index + 1}`);
    assert.deepEqual(options.headers, { Accept: "application/json" });
    assert.equal(options.redirect, "error");
  });
});

test("reject unrelated or unsafe hostnames and never infer a domain from the profile or export", async (t) => {
  const invalid = [null, "", "localhost", "https://user:pass@bad.example", "ftp://bad.example", "127.0.0.1",
    "https://www.hvoyai.com/sites/abc/", "broken host.example", "<script>bad.example", {}];
  const items = invalid.map((value, index) => publicItem(`relay${index}com`, value));
  const sites = items.map(item => ({ ...site(item.detailSlug), siteDomain: "unverified.example" }));
  t.mock.method(globalThis, "fetch", async () => Response.json({ page: 1, totalPages: 1, items }));
  assert.equal((await downloadPublicDomains(sites)).size, 0);
});

test("public lookup failures degrade without disclosing response data or following unbounded pagination", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const request = t.mock.method(globalThis, "fetch", async () => new Response("untrusted", { status: 503 }));
  assert.equal((await downloadPublicDomains([site("a")])).size, 0);
  request.mock.mockImplementation(async () => Response.json({ page: 1, totalPages: 99999, items: [] }));
  assert.equal((await downloadPublicDomains([site("a")])).size, 0);
  assert.equal(request.mock.callCount(), 2);
  assert.equal(warn.mock.callCount(), 2);
  for (const call of warn.mock.calls) assert.doesNotMatch(call.arguments.join(" "), /untrusted/);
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
  const coverage = entries.filter(site => site.domain).length;
  assert.ok(html.includes(coverage ? `域名覆盖 ${coverage} 家` : "域名暂不可用"));
  for (const site of entries) {
    if (site.domain) {
      assert.match(site.domain, /^[a-z0-9.-]+\.[a-z]{2,63}$/);
      assert.doesNotMatch(site.domain, /(^|\.)hvoyai\.com$/);
    }
    assert.deepEqual(Object.keys(site).sort(), [
      "date", ...(site.domain ? ["domain"] : []), "latencyMs", "modelCount", "models", "name", "payments", "rank",
      "ratingCount", "supportsInvoice", "supportsRefund", "uptime", "url", "userRating",
    ]);
  }
});
