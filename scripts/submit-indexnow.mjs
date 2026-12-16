import { readFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// IndexNow tells Bing (and other participating engines) which URLs changed,
// so freshly regenerated snapshots get recrawled the same day instead of
// waiting for the next scheduled crawl. Optional: failures never break CI.
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "..");
const siteHost = "aiapirank.github.io";
const key = process.env.INDEXNOW_KEY || "2021aaad96b6125b7ea29a562e6c9d8b";

const sitemap = await readFile(path.join(projectRoot, "sitemap.xml"), "utf8");
const urlList = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
if (!urlList.length || !urlList.every(url => url.startsWith(`https://${siteHost}/`))) throw new Error("sitemap.xml 中没有找到 URL");

const response = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({
    host: siteHost,
    key,
    keyLocation: `https://${siteHost}/${key}.txt`,
    urlList,
  }),
  signal: AbortSignal.timeout(30_000),
});

process.stdout.write(`IndexNow 提交 ${urlList.length} 个 URL：HTTP ${response.status}\n`);
if (!response.ok) process.exitCode = 1;
