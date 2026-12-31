import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const base = process.argv[2] || "http://127.0.0.1:3000";
const out = process.env.REPORTS || "reports";
mkdirSync(out, { recursive: true });
const publicTest = base.startsWith("https:");
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
  proxy:
    publicTest && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
});
const errors = [],
  checks = [],
  metrics = [];
function trace(p) {
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 320));
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()]);
  });
}
const dim = [
  [1920, 1080],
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
async function matrix(sizes) {
  const p = await b.newPage({
    reducedMotion: "reduce",
    hasTouch: sizes[0][0] <= 768,
  });
  trace(p);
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
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    const check = async (name) => {
      await p.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.images]
            .filter((el) => el.getBoundingClientRect().top < innerHeight)
            .map((el) => el.decode()),
        );
      });
      await p.waitForTimeout(100);
      const m = await p.evaluate(() => {
        let rect = (s) => document.querySelector(s)?.getBoundingClientRect(),
          h = rect("header"),
          g = rect(".stage");
        return {
          overflow: document.documentElement.scrollWidth > innerWidth + 1,
          clash:
            g &&
            g.top < innerHeight &&
            g.right > h.left &&
            g.left < h.right &&
            g.top < h.bottom &&
            g.bottom > h.top,
          nav: document.querySelector("header [aria-current]")?.innerText,
          off: scrollY,
          metrics: window.perf,
        };
      });
      if (m.overflow || m.clash)
        throw Error(JSON.stringify({ name, width, m }));
      if (name === "home") metrics.push([width, m.metrics]);
      if (name === "work") assert.equal(m.nav, "work");
      checks.push([width, height, name]);
      if (name === "home" || name === "about" || name === "rd") {
        const target = name === "home" ? ".down" : ".email";
        const covered = await p.locator(target).evaluate((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return (
            y + height <= innerHeight &&
            [0.2, 0.5, 0.85].some(
              (f) =>
                !el.contains(
                  document.elementFromPoint(x + width * f, y + height / 2),
                ),
            )
          );
        });
        assert(!covered, "overlap: " + name + " " + width);
      }
      await p.mouse.move(-5, -5);
      if ([390, 1440, 320, 1728].includes(width))
        await p.screenshot({ path: out + "/" + width + "-" + name + ".png" });
    };
    await p.goto(base + "/", { waitUntil: "networkidle" });
    await check("home");
    await p.locator(".down").click();
    await p.waitForFunction(() => scrollY > 0);
    await check("work");
    await p.locator(".selector a").last().click();
    await p.waitForURL("**/work/trumpet");
    await check("trumpet");
    await p.locator('header a[href="/rd"]').click();
    await p.waitForSelector(".studies");
    await check("rd");
    await p.locator('header a[href="/about"]').click();
    await p.waitForSelector(".about");
    await check("about");
  }
  await p.close();
}
async function actions() {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  trace(p);
  await p.goto(base + "/", { waitUntil: "networkidle" });
  await p.mouse.move(530, 250);
  await p.waitForTimeout(170);
  assert.deepEqual(
    await p
      .locator(".cursor")
      .evaluate((e) => [
        e.getBoundingClientRect().x,
        getComputedStyle(e).mixBlendMode,
        getComputedStyle(e).visibility,
      ]),
    [521, "difference", "visible"],
  );
  await p.mouse.wheel(0, 690);
  await p.waitForTimeout(800);
  const y = await p.evaluate(() => scrollY);
  assert(y > 500);
  await p.locator(".selector a").first().click();
  await p.waitForURL("**/work/fotodepartament");
  await p.waitForTimeout(650);
  const dot = async (n) =>
    assert.equal(
      await p.locator(".dots [aria-current]").getAttribute("aria-label"),
      "Slide " + n,
    );
  const stage = p.locator(".stage");
  const box = await stage.boundingBox();
  await stage.click({ position: { x: 40, y: 150 } });
  await dot(3);
  await stage.click({ position: { x: box.width - 40, y: 150 } });
  await dot(1);
  await p.keyboard.press("ArrowRight");
  await dot(2);
  await p.keyboard.press("ArrowLeft");
  await dot(1);
  await p.getByRole("button", { name: "Slide 2" }).click();
  await dot(2);
  await p.locator(".query").click();
  assert(await p.locator("dialog").isVisible());
  await p.keyboard.press("Escape");
  await p.goBack();
  await p.waitForTimeout(700);
  assert(
    Math.abs((await p.evaluate(() => scrollY)) - y) < 3,
    "scroll restoration",
  );
  await p.goForward();
  await p.waitForTimeout(700);
  await p.locator(".brand").click();
  await p.waitForTimeout(800);
  assert.equal(await p.evaluate(() => scrollY), 0);
  await p.close();
  const m = await b.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  trace(m);
  await m.goto(base + "/work/fotodepartament", { waitUntil: "networkidle" });
  const cdp = await m.context().newCDPSession(m);
  async function swipe(dx, dy) {
    for (let i = 0; i < 9; i++)
      await cdp.send("Input.dispatchTouchEvent", {
        type: i === 0 ? "touchStart" : i === 8 ? "touchEnd" : "touchMove",
        touchPoints:
          i === 8 ? [] : [{ x: 190 + (dx * i) / 7, y: 530 + (dy * i) / 7 }],
      });
    await m.waitForTimeout(350);
  }
  await swipe(-135, 3);
  assert.equal(
    await m.locator(".dots [aria-current]").getAttribute("aria-label"),
    "Slide 2",
  );
  await swipe(0, -90);
  assert.equal(
    await m.locator(".dots [aria-current]").getAttribute("aria-label"),
    "Slide 2",
  );
  await m.touchscreen.tap(60, 490);
  assert.equal(
    await m.locator(".dots [aria-current]").getAttribute("aria-label"),
    "Slide 1",
  );
  assert.equal(
    await m.locator(".cursor").evaluate((e) => getComputedStyle(e).visibility),
    "hidden",
  );
  await m.close();
  console.log("Keyboard, clicks, navigation, cursor, scroll, touch OK");
}
try {
  const results = await Promise.allSettled([
    matrix(dim.slice(0, 5)),
    matrix(dim.slice(5)),
    actions(),
  ]);
  for (const r of results)
    if (r.status === "rejected") {
      console.log(r.reason);
      process.exitCode = 1;
    }
  const report = { base, checks, metrics, errors: [...new Set(errors)] };
  writeFileSync(out + "/results.json", JSON.stringify(report, null, 2));
  console.log(
    "checks",
    checks.length,
    "metrics",
    metrics,
    "errors",
    report.errors.slice(0, 4),
  );
  if (errors.length) process.exitCode = 1;
} finally {
  await b.close();
}
