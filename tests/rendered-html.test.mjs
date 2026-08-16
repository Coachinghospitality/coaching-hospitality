import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost:3000/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders Coaching Hospitality launch metadata", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Coaching Hospitality \| Team Development<\/title>/i);
  assert.match(html, /property="og:title" content="Coaching Hospitality"/i);
  assert.match(html, /property="og:image" content="http:\/\/localhost:3000\/og\.png"/i);
  assert.match(html, /name="twitter:card" content="summary_large_image"/i);
  assert.doesNotMatch(html, /vinext-starter|Starter Project/i);
});

test("release source contains the V1 product safeguards", async () => {
  const [page, layout, hosting] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../.openai/hosting.json", import.meta.url), "utf8"),
  ]);

  assert.match(page, /Coaching Hospitality/);
  assert.match(page, /Include Hospitality & Guest Experience/);
  assert.match(page, /Include Kitchen & Cooking Skills/);
  assert.match(page, /This employee&apos;s superpower/);
  assert.match(page, /localStorage\.setItem/);
  assert.match(page, /Download CSV report/);
  assert.match(page, /Download complete backup/);
  assert.match(page, /Restore a backup/);
  assert.match(layout, /summary_large_image/);
  assert.match(hosting, /"project_id"/);
  await access(new URL("../public/og.png", import.meta.url));
});
