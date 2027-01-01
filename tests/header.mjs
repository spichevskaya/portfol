import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = process.argv[2] || "http://127.0.0.1:3035";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
  proxy:
    url.startsWith("https") && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
});
try {
  for (const mobile of [false, true]) {
    const width = mobile ? 390 : 1440;
    const page = await b.newPage({
      viewport: { width, height: mobile ? 844 : 900 },
      hasTouch: mobile,
      isMobile: mobile,
      ignoreHTTPSErrors: true,
    });
    await page.goto(url);
    const bar = page.locator("header");
    const work = bar.locator('a[href="/#work"]');
    const initial = await bar.boundingBox();
    await page.evaluate(() => {
      window.positions = [];
      window.track = setInterval(() => {
        const r = document.querySelector("header").getBoundingClientRect();
        window.positions.push([r.x, r.y]);
      }, 16);
    });
    if (mobile) await work.tap();
    else await work.click();
    await page.waitForTimeout(1000);
    const samples = await page.evaluate(() => {
      clearInterval(window.track);
      return window.positions;
    });
    assert(await page.evaluate(() => scrollY > 100));
    assert(
      samples.every(([x, y]) => x === initial.x && y === initial.y),
      "header moved after Work",
    );
    const cdp = await page.context().newCDPSession(page);
    async function manual(sign) {
      if (!mobile) await page.mouse.wheel(0, sign * 250);
      else {
        const touch = (type, y) =>
          cdp.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: y ? [{ x: 170, y }] : [],
          });
        await touch("touchStart", 430);
        for (let i = 1; i <= 8; i++) {
          await touch("touchMove", 430 - sign * i * 22);
          await page.waitForTimeout(32);
        }
        await touch("touchEnd");
      }
      await page.waitForTimeout(800);
    }
    if (!mobile) {
      await page.mouse.move(400, 400);
      for (const sign of [1, -1]) {
        for (let i = 0; i < 12; i++) {
          await page.mouse.wheel(0, sign * 2);
          await page.waitForTimeout(45);
        }
        await page.waitForTimeout(600);
        const box = await bar.boundingBox();
        console.log(
          "slow wheel",
          sign,
          box.x,
          await page.evaluate(() => scrollY),
        );
        assert(sign > 0 ? box.x >= width : box.x === initial.x);
      }
    }
    await manual(1);
    const hidden = await bar.boundingBox();
    assert(hidden.x >= width && hidden.y === initial.y, JSON.stringify(hidden));
    await manual(-1);
    assert.deepEqual(await bar.boundingBox(), initial);
    console.log(
      width,
      "Work stationary, exit right and return OK",
      initial.x,
      hidden.x,
    );
    await page.close();
  }
} finally {
  await b.close();
}
