import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";

// Production build must render the original single-link tool and include the batch PWA.
test("renders homepage and ships batch PWA assets", async () => {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  const response = await worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html=await response.text();
  assert.match(html,/HERACLES VIDEO DOWNLOADER V3\.0/);
  assert.match(html,/href="\/batch\/index\.html"/);
  assert.match(html,/id="ig-url"/);
  const batch=await readFile(new URL("../dist/client/batch/index.html",import.meta.url),"utf8");
  assert.match(batch,/处理链接/);
  assert.match(batch,/打包 ZIP/);
  assert.match(batch,/导入官方保存的 MP4/);
  await Promise.all(["app.mjs","core.mjs","sw.js","style.css","manifest.webmanifest","icon.png"].map(file=>readFile(new URL("../dist/client/batch/"+file,import.meta.url))));
});

