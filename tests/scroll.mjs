import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const base = process.argv[2] || "http://127.0.0.1:3030";
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch
        ? { width: 390, height: 844 }
        : { width: 1728, height: 1117 },
      hasTouch: touch,
      isMobile: touch,
    });
    await page.goto(base, { waitUntil: "networkidle" });
    const centered = async (i) => {
      await page.waitForFunction(
        (i) => {
          const r = document
            .querySelectorAll("#work article")
            [i].getBoundingClientRect();
          return Math.abs(r.top + r.height / 2 - innerHeight / 2) < 2;
        },
        i,
        { timeout: 4000 },
      );
      await page.waitForTimeout(240);
    };
    if (touch) {
      const client = await page.context().newCDPSession(page);
      for (let i = 0; i <= 9; i++) {
        await client.send("Input.dispatchTouchEvent", {
          type: !i ? "touchStart" : i === 9 ? "touchEnd" : "touchMove",
          touchPoints: i === 9 ? [] : [{ x: 160, y: 650 - i * 46 }],
        });
        await page.waitForTimeout(18);
      }
    } else {
      for (const dy of [5, 13, 66, 100, 70, 42, 18, 8, 2])
        await page.mouse.wheel(0, dy);
    }
    await centered(0);
    if (!touch) {
      await page.mouse.wheel(0, 100);
      await centered(1);
      await page.mouse.wheel(0, -100);
      await centered(0);
    }
    await page.locator("#work a").first().click();
    await page.waitForSelector(".case");
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(800);
    const y = await page.evaluate(() => scrollY);
    if (!touch) assert(y > 150, "first spread must not stop at title");
    await page.goBack();
    await centered(0);
    console.log(touch ? "Touch" : "Wheel", "cover, case and history OK", y);
    await page.close();
  }
} finally {
  await browser.close();
}
