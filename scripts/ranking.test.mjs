import assert from "node:assert/strict";
import test from "node:test";
import { rankSites } from "./ranking.mjs";

const site = (rank, fields = {}) => ({ rank, url: `https://s${rank}.example/`, ...fields });

test("全量评分后取 500 家并连续编号，输入顺序不影响结果", () => {
  const sites = Array.from({ length: 501 }, (_, i) => site(i + 1));
  sites[500].supportsInvoice = true;
  const top = rankSites(sites);
  assert.deepEqual(top, rankSites(sites.toReversed()));
  assert.deepEqual(top.map(s => s.rank), Array.from({ length: 500 }, (_, i) => i + 1));
  assert.ok(top.some(s => s.url === sites[500].url));
  assert.ok(!top.some(s => s.url === sites[499].url));
});

test("优先高在线率与低延迟，缺测不当成极速，档内波动不改变名次", () => {
  const sites = [site(1, { uptime: 99 }), site(2, { uptime: 99, latencyMs: 3000 }), site(3, { uptime: 0, latencyMs: 100 })];
  const urls = ranking => rankSites(ranking).map(s => s.url);
  assert.deepEqual(urls(sites), [sites[1].url, sites[0].url, sites[2].url]);
  assert.deepEqual(urls(sites), urls([sites[0], { ...sites[1], uptime: 98.9, latencyMs: 3200 }, sites[2]]));
});

test("来源同名次按链接排序，来源名次缺失不因输入位置置顶", () => {
  const sites = [site(null), site(1, { url: 'https://b.example/' }), site(1, { url: 'https://a.example/' })];
  assert.deepEqual(rankSites(sites).map(s => s.url), sites.toReversed().map(s => s.url));
});
