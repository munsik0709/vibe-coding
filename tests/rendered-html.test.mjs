import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the complete focus timer", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="ko">/);
  assert.match(html, /<title>한 가지 · 집중 타이머<\/title>/);
  assert.match(html, /25:00/);
  assert.match(html, /할 일/);
  assert.match(html, /긴 휴식/);
  assert.match(html, /짧은 휴식/);
  assert.match(html, /aria-label="타이머 종류 선택"/);
  assert.match(html, /오늘의 집중/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("includes timer controls, persistence, alerts, and responsive styles", async () => {
  const [page, css, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(page, /minutes: 25/);
  assert.match(page, /minutes: 10/);
  assert.match(page, /minutes: 5/);
  assert.match(page, /Math\.max\(0,/);
  assert.match(page, /localStorage\.setItem/);
  assert.match(page, /AudioContext/);
  assert.match(page, /role="alertdialog"/);
  assert.match(page, /event\.code === "Space"/);
  assert.match(page, /event\.key\.toLowerCase\(\) === "r"/);
  assert.match(css, /@media \(max-width: 640px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(layout, /<html lang="ko">/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
  await assert.rejects(access(new URL("../app/_sites-preview/SkeletonPreview.tsx", import.meta.url)));
});
