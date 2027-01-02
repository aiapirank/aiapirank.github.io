import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");

test("四份 API 指南的首屏与接入步骤分别归因到对应的禾维型号榜", async () => {
  const boards = { "deepseek-api": "deepseekv41flash", "gemini-api": "gemini4carbon", "gpt-api": "gpt63astra", "grok-api": "grok47" };
  for (const [slug, board] of Object.entries(boards)) {
    const html = await read(`${slug}/index.html`);
    for (const [section, placement] of [["hero-actions", "hero"], ["funnel-cta", "quickstart"]]) {
      const block = html.split(`<div class="${section}">`)[1].split("</section>")[0];
      const link = block.match(/<a [^>]*href="(https:\/\/www\.hvoyai\.com\/[^" ]+)"[^>]*>/);
      assert.ok(link, `${slug}: ${section}`);
      const url = new URL(link[1].replaceAll("&amp;", "&"));
      assert.equal(url.pathname, `/leaderboard/${board}/`);
      assert.equal(url.searchParams.get("utm_source"), "aiapirank");
      assert.equal(url.searchParams.get("utm_medium"), "referral");
      assert.equal(url.searchParams.get("utm_campaign"), slug);
      assert.equal(url.searchParams.get("utm_content"), placement);
      assert.doesNotMatch(link[0], /noreferrer/);
    }
  }
});

test("站点地图区分榜单与指南，旧地址只做 noindex 跳转", async () => {
  const sitemap = await read("sitemap.xml");
  assert.doesNotMatch(sitemap, /spacexai/);
  const redirect = await read("vendor/spacexai/index.html");
  assert.match(redirect, /name="robots" content="noindex"/);
  assert.match(redirect, /http-equiv="refresh" content="0; url=\/"/);
  const routes = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, block]) => {
    const path = new URL(block.match(/<loc>(.*?)<\/loc>/)[1]).pathname;
    const priority = block.match(/<priority>(.*?)<\/priority>/)[1];
    assert.equal(priority, path === "/" ? "1.0" : path.startsWith("/vendor/") ? "0.9" : "0.6", path);
    return path;
  });
  assert.equal(routes.filter((path) => path.endsWith("-api/")).length, 4);
  for (const path of routes) {
    const html = await read(`${path.slice(1)}index.html`);
    const title = html.match(/<title>(.*?)<\/title>/)[1];
    assert.doesNotMatch(title, /\d+\s*家/, path);
    if (path !== "/deepseek-api/") assert.doesNotMatch(title, /DeepSeek API 开放平台/, path);
    assert.ok(html.includes(`property="og:title" content="${title}"`), path);
    assert.ok(html.includes(`name="twitter:title" content="${title}"`), path);
    if (path === "/") {
      assert.match(title, /排行榜2027/);
      assert.match(html, /<h1 id="page-title">AI 中转站推荐排行榜 2027<\/h1>/);
      assert.match(html, /<h2 id="ranking-title">2027 AI API 中转站排行榜<\/h2>/);
    }
    if (path === "/deepseek-api/") {
      assert.match(title, /^DeepSeek API 开放平台.*购买.*充值/);
      assert.match(html, /class="primary-action" href="https:\/\/platform\.deepseek\.com\/"/);
      assert.ok(html.includes('href="../vendor/deepseek/"'));
    }
    if (path === "/vendor/gemini/") {
      assert.equal(title, "Gemini API 中转站推荐排行榜2026｜在线率与延迟实测");
      assert.ok(html.includes('<link rel="canonical" href="https://aiapirank.github.io/vendor/gemini/"'));
      if (html.includes('id="gemini"')) {
        const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])["@graph"];
        const list = graph.find(node => node["@type"] === "ItemList");
        assert.equal([...html.matchAll(/<tr class="dir-row"/g)].length, list.numberOfItems);
        assert.match(html, /<tr class="offer-row"|暂无同批次可比报价/);
      }
    } else {
      assert.doesNotMatch(html, /id="gemini"|class="offer-panel"/, path);
    }
    if (["/vendor/gemini/", "/vendor/claude-code/", "/vendor/xai-grok/"].includes(path)) {
      if (path !== "/vendor/gemini/" || !html.includes("暂无同批次可比报价")) {
        assert.match(html, /id="model-pricing"[\s\S]*?每百万输入 Token[\s\S]*?<time datetime="\d{4}-\d{2}-\d{2}">/);
      }
      assert.match(html, /在线率与延迟实测：\d{4}年\d+月\d+日快照/);
    }
  }
});
