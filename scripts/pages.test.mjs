import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");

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
    assert.doesNotMatch(title, /\d+\s*家|DeepSeek API 开放平台/, path);
    assert.ok(html.includes(`property="og:title" content="${title}"`), path);
    assert.ok(html.includes(`name="twitter:title" content="${title}"`), path);
    if (path === "/deepseek-api/") {
      assert.match(html, /class="primary-action" href="\.\.\/vendor\/deepseek\/"/);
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
