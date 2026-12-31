import assert from "node:assert/strict";
import test from "node:test";
import { compareGemini } from "./gemini.mjs";
import { downloadSiteDetails } from "./exports.mjs";

const generatedAt = "2026-12-31T00:10:00Z";
const site = slug => ({ name: slug, url: `https://www.hvoyai.com/sites/${slug}/` });
const channel = (input, modelSlug = "gemini4neon") => ({
  modelSlug, currency: "CNY", billingUnit: "per_1m_tokens", lastTestedAt: generatedAt,
  price: { currency: "CNY", perTokens: 1_000_000, observedAt: generatedAt, input, output: input * 5 },
  officialPriceRatio: { input: input / 20, output: input / 20 },
});
const profile = (slug, ...models) => ({ ...site(slug), slug, models });

test("Gemini uses matching profiles, per-model medians and unique site counts without reordering the directory", () => {
  const sites = [site("b"), site("a"), site("c")];
  const details = { generatedAt, sites: {
    a: profile("a", channel(1), channel(2, "geminihelium")),
    b: profile("b", channel(4)), c: profile("c", { ...channel(1), price: null }),
    outside: profile("outside", channel(100)),
  } };
  const { monitored, quoted, panels } = compareGemini(sites, details);
  assert.equal(monitored.size, 3);
  assert.equal(quoted.size, 2);
  assert.deepEqual(panels.map(p => [p.name, p.count, p.input, p.output]), [["4 Neon", 3, 2.5, 12.5], ["Helium", 1, 2, 10]]);
  assert.deepEqual(panels[0].offers.map(o => o.site.name), ["b", "a"]);
  assert.equal(panels[0].offIn, 20);
  assert.equal(panels[0].offOut, 100);
  details.sites.b.models[0].officialPriceRatio.input = 0.1;
  assert.equal(compareGemini(sites, details).panels[0].comparable, false);
});

test("missing, ambiguous, stale and invalid quotes never become free offers", () => {
  const offer = channel(1);
  const expired = "2026-12-30T00:09:59Z";
  for (const a of [
    undefined, profile("a", offer, offer), { ...profile("a", offer), name: "renamed" },
    { ...profile("a", offer), url: site("other").url },
    profile("a", { ...offer, lastTestedAt: expired }), profile("a", { ...offer, currency: "USD" }),
    profile("a", { ...offer, billingUnit: "per_image" }),
    ...[{ observedAt: expired }, { observedAt: "2027-01-01" }, { currency: "USD" }, { perTokens: 1000 },
      { input: 0 }, { input: "1" }, { output: null }, { output: Infinity }].map(change =>
      profile("a", { ...offer, price: { ...offer.price, ...change } })),
  ]) {
    const result = compareGemini([site("a")], { generatedAt, sites: { a } });
    assert.equal(result.quoted.size, 0);
    assert.equal(result.panels.length, 0);
  }
  assert.equal(compareGemini([site("a")], null).panels.length, 0);
});

test("Gemini details use the fixed export URL and reject reflected keys", async t => {
  const request = t.mock.method(globalThis, "fetch", async () => Response.json({ generatedAt, secret: "test-key" }));
  await assert.rejects(downloadSiteDetails("test-key"), { message: "Details export failed (HTTP 200)" });
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, "https://www.hvoyai.com/api/exports/v1/relay-site-details");
  assert.equal(options.redirect, "error");
});
