import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function loadWorker() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  return (await import(workerUrl.href)).default;
}

async function render() {
  const worker = await loadWorker();

  return worker.fetch(
    new Request("http://localhost:3000/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("licence endpoint accepts the owner key without exposing it", async () => {
  const worker = await loadWorker();
  const ownerKey = "OWNER-PREVIEW-1234-5678-ABCD";
  const response = await worker.fetch(
    new Request("http://localhost:3000/api/license/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ licenseKey: ownerKey }),
    }),
    { OWNER_PREVIEW_KEY: ownerKey },
    { waitUntil() {}, passThroughOnException() {} },
  );

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { valid: true });
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("licence endpoint rejects invalid and refunded purchases", async () => {
  const worker = await loadWorker();
  const malformed = await worker.fetch(
    new Request("http://localhost:3000/api/license/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
      body: JSON.stringify({ licenseKey: "not-a-key" }),
    }),
    {},
    { waitUntil() {}, passThroughOnException() {} },
  );
  assert.equal(malformed.status, 401);

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (_url, options) => {
      const form = new URLSearchParams(options.body);
      assert.equal(form.get("product_id"), "F4dMck9Z9atYkywkqi5C6g==");
      assert.equal(form.get("increment_uses_count"), "false");
      return Response.json({
        success: true,
        purchase: {
          product_id: "F4dMck9Z9atYkywkqi5C6g==",
          refunded: true,
          disputed: false,
          chargebacked: false,
        },
      });
    };

    const refunded = await worker.fetch(
      new Request("http://localhost:3000/api/license/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "http://localhost:3000" },
        body: JSON.stringify({ licenseKey: "ABCD-1234-EFGH-5678-IJKL" }),
      }),
      {},
      { waitUntil() {}, passThroughOnException() {} },
    );
    assert.equal(refunded.status, 401);
    assert.deepEqual(await refunded.json(), {
      valid: false,
      message: "This licence is no longer active.",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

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
  assert.match(page, /Unlock your team tracker/);
  assert.match(page, /\/api\/license\/verify/);
  assert.match(layout, /summary_large_image/);
  assert.match(hosting, /"project_id"/);
  await access(new URL("../public/og.png", import.meta.url));
});
