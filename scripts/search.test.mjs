import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");

// Drive the shipped script through the same events as the homepage, without browser dependencies.
function homepage(entries) {
  const nodes = {};
  const node = id => nodes[id] ??= {
    addEventListener(event, handler) { this[event] = handler; },
  };
  node("#ranking-index").textContent = JSON.stringify(entries);
  runInNewContext(app, { URL, document: { querySelector: node } });
  const ranks = () => [...node("#ranking-body").innerHTML.matchAll(/aria-label="第 (\d+) 名"/g)].map(match => Number(match[1]));
  return {
    node, ranks,
    search(value) { node("#search-input").input({ target: { value } }); return ranks(); },
    change(id, value) { node(id).change({ target: { value } }); return ranks(); },
  };
}

function row(rank, fields = {}) {
  return { rank, name: `站点 ${rank}`, url: `https://www.hvoyai.com/sites/profile${rank}com/`,
    models: [], payments: [], modelCount: 0, ...fields };
}

test("中英文厂商、模型及支付别名忽略大小写、全半角和空格，不串接不同字段", () => {
  const page = homepage([
    row(1, { name: "云 渡 AI", models: ["Anthropic", "Google", "DeepSeek"], payments: ["微信"] }),
    row(2, { models: ["OpenAI", "xAI", "月之暗面", "智谱"], payments: ["支付宝"] }),
    row(3, { models: ["阿里云", "ByteDance", "小米"], payments: ["信用卡"] }),
  ]);
  for (const query of [" 云渡 ai", "克劳德", "ClAuDe  Code", "claudecode", "Gemini", "谷歌", "深度求索", "deep seek", "微信支付", "WeChat Pay"]) {
    assert.deepEqual(page.search(query), [1], query);
  }
  for (const query of ["open AI", "ＧＰＴ", "Chat GPT", "codex", "grok", "Kimi", "Moonshot", "glm", "智 谱", "alipay"]) {
    assert.deepEqual(page.search(query), [2], query);
  }
  for (const query of ["Qwen", "通义千问", "字节", "doubao", "豆包", "mimo", "信用卡", "credit card"]) {
    assert.deepEqual(page.search(query), [3], query);
  }
  assert.deepEqual(page.search("AnthropicGoogle"), []);
  assert.deepEqual(page.search("   "), [1, 2, 3]);
});

test("只用公开主机名匹配域名和粘贴的网址，点击仍指向原详情页", () => {
  const page = homepage([row(1, { domain: "api.relay.example" }), row(2), row(3, { domain: "notrelay.example" })]);
  for (const query of ["relay.example", "API.RELAY.EXAMPLE", "https://www.relay.example:443/v1?x=2#test", "www.relay.example/"]) {
    assert.deepEqual(page.search(query), [1], query);
  }
  assert.match(page.node("#ranking-body").innerHTML, /href="https:\/\/www.hvoyai.com\/sites\/profile1com\/"/);
  assert.doesNotMatch(page.node("#ranking-body").innerHTML, /relay\.example/);
  for (const query of ["hvoyai.com", "profile2com", "profile2.com", "链接未配置"]) {
    assert.deepEqual(page.search(query), [], query);
    assert.equal(page.node("#empty-state").hidden, false);
  }
});

test("全榜搜索与厂商、服务筛选和排序叠加，重置恢复前 50 名", () => {
  const rows = Array.from({ length: 53 }, (_, i) => row(i + 1));
  rows[0] = row(1, { models: ["OpenAI"], supportsInvoice: true });
  for (const rank of [51, 52, 53]) rows[rank - 1] = row(rank, {
    models: ["OpenAI", "Google"], supportsInvoice: true, supportsRefund: rank !== 52, latencyMs: 100 - rank,
  });
  const page = homepage(rows);
  assert.deepEqual(page.search("ChatGPT"), [1, 51, 52, 53]);
  assert.deepEqual(page.change("#vendor-filter", "Google"), [51, 52, 53]);
  assert.deepEqual(page.change("#service-filter", "both"), [51, 53]);
  assert.deepEqual(page.change("#sort-select", "latency"), [53, 51]);
  assert.deepEqual(page.search("GPT"), [53, 51]);
  page.node("#reset-button").click();
  assert.deepEqual(page.ranks(), rows.slice(0, 50).map(s => s.rank));
  assert.equal(page.node("#load-more-wrap").hidden, false);
});
