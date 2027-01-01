import { chromium, webkit, firefox } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const base = process.argv[2] || "http://127.0.0.1:3010",
  out = process.env.REPORTS || "reports";
mkdirSync(out, { recursive: true });
const checks = [],
  metrics = [],
  errors = [];
const sizes = [
  [1920, 1080],
  [1728, 1117],
  [1512, 982],
  [1440, 900],
  [1280, 720],
  [1024, 768],
  [768, 1024],
  [430, 932],
  [390, 844],
  [375, 812],
  [320, 568],
];
async function test(engine) {
  const name = engine.name(),
    chrome = engine === chromium;
  const b = await engine.launch(
    chrome
      ? { executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] }
      : {},
  );
  try {
    const p = await b.newPage({ reducedMotion: "reduce" });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push([r.status(), r.url()]);
    });
    if (chrome)
      await p.addInitScript(() => {
        window.perf = { lcp: 0, cls: 0 };
        new PerformanceObserver((l) =>
          l.getEntries().forEach((e) => {
            if (!e.hadRecentInput) window.perf.cls += e.value;
          }),
        ).observe({ type: "layout-shift", buffered: true });
        new PerformanceObserver(
          (l) => (window.perf.lcp = l.getEntries().at(-1).startTime),
        ).observe({ type: "largest-contentful-paint", buffered: true });
      });
    for (const [width, height] of chrome
      ? sizes
      : [
          [1440, 900],
          [390, 844],
        ]) {
      await p.setViewportSize({ width, height });
      await p.goto(base + "/");
      await p.waitForSelector("#work a");
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(300);
      if (chrome) metrics.push([width, await p.evaluate(() => window.perf)]);
      const check = async (route) => {
        await p.waitForTimeout(60);
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          [name, width, route].join("/"),
        );
        if (chrome && [390, 1440, 1728].includes(width))
          await p.screenshot({
            path: out + "/" + width + "-" + route + ".png",
          });
        checks.push([name, width, route]);
      };
      await check("home");
      await p.locator('header a[href="/#work"]').click();
      await p.waitForFunction(() => scrollY > 0);
      await check("work");
      assert.equal(await p.locator("#work a").count(), 10);
      for (let i of width === 1440
        ? Array.from({ length: 10 }, (_, i) => i)
        : [0, 9]) {
        await p.locator("#work a").nth(i).click();
        await p.waitForSelector(".case");
        assert.equal(await p.locator(".piece").count(), 10);
        assert.equal(await p.locator(".piece img").count(), 13);
        if (i)
          assert.equal(await p.locator('.piece img[src*="gray"]').count(), 13);
        await check("project" + i);
        await p.locator(".case h1 a").click();
        await p.waitForSelector("#work");
      }
      await p.evaluate(() => scrollTo(0, 0));
      await p.locator('header a[href="/rd"]').click();
      await p.waitForSelector(".studies");
      await check("rd");
      await p.keyboard.press("ArrowRight");
      await p.waitForSelector('[aria-current][aria-label="Slide 2"]');
      await p.locator('header a[href="/about"]').click();
      await p.waitForSelector(".about");
      await check("about");
      await p.locator(".cv").click();
      await p.waitForSelector(".notice");
    }
    await p.goto(base + "/admin");
    await p.locator("input[name=email]").waitFor({ timeout: 8000 });
    console.log(name, checks.filter((c) => c[0] === name).length);
  } finally {
    await b.close();
  }
}
for (const engine of base.startsWith("https")
  ? [chromium]
  : [chromium, webkit, firefox])
  try {
    if (
      !process.env.ENGINES ||
      process.env.ENGINES.split(",").includes(engine.name())
    )
      await test(engine);
  } catch (e) {
    console.error(engine.name(), e);
    process.exitCode = 1;
  }
writeFileSync(
  out + "/results.json",
  JSON.stringify({ checks, errors, metrics }, null, 2),
);
console.log(errors.slice(0, 8), metrics);
if (errors.length) process.exitCode = 1;
