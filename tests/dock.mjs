import { chromium, webkit, firefox } from "playwright";
import assert from "node:assert/strict";
const url = process.argv[2] || "http://127.0.0.1:3070";
for (const engine of url.startsWith("https")
  ? [chromium]
  : [chromium, webkit, firefox]) {
  const b = await engine.launch(
    engine === chromium
      ? { executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] }
      : {},
  );
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(String(e)));
    p.setDefaultTimeout(6000);
    const header = p.locator("header");
    const drag = async (selector, x, y) => {
      const r = await p.locator(selector).boundingBox();
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await p.mouse.down();
      await p.mouse.move(x, y, { steps: 10 });
      await p.mouse.up();
      await p.waitForTimeout(360);
    };
    const check = async (left) => {
      const r = await header.boundingBox();
      const { width, height } = p.viewportSize();
      assert(
        Math.abs(r.x - (left ? 0 : width - r.width)) < 1,
        JSON.stringify(r),
      );
      assert(r.y >= 0 && r.y + r.height <= height + 1);
    };
    await p.goto(url + "/rd", { waitUntil: "networkidle" });
    await drag("header .brand img", 248, 345);
    await check(true);
    assert(p.url().endsWith("/rd"));
    await p.locator("header a[href='/about']").click();
    await p.waitForSelector(".about");
    await check(true);
    await drag("header a[href='/rd']", 1060, 730);
    await check(false);
    assert(p.url().endsWith("/about"));
    await p.setViewportSize({ width: 390, height: 660 });
    await p.waitForTimeout(150);
    await check(false);
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.waitForTimeout(150);
    await check(false);
    await p.locator("header a[href='/rd']").click();
    await p.waitForSelector(".study");
    await p.mouse.move(400, 370);
    await p.mouse.down();
    await p.waitForTimeout(550);
    const dx = await p.evaluate(async () => {
      const n = document.querySelector(".study");
      const frames = [];
      for (let i = 0; i < 14; i++) {
        await new Promise(requestAnimationFrame);
        frames.push(n.getBoundingClientRect().x);
      }
      return frames.slice(1).map((v, i) => v - frames[i]);
    });
    await p.mouse.up();
    assert(
      dx.filter((x) => x > 0).length >= 9 &&
        dx.every((x) => x >= 0 || x < -1000),
      JSON.stringify(dx),
    );
    for (const sel of [".stage", "header a", "button", ".brand img"])
      assert(
        !["grab", "grabbing", "pointer"].includes(
          await p
            .locator(sel)
            .first()
            .evaluate((e) => getComputedStyle(e).cursor),
        ),
      );
    await p.locator("header a[href='/#work']").click();
    await p.waitForSelector("#work");
    await p.waitForTimeout(350);
    assert(await p.evaluate(() => scrollY > 0));
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      "docking, navigation, cursor and rightward movement OK",
    );
    if (engine === chromium) {
      const m = await b.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      await m.goto(url + "/rd", { waitUntil: "networkidle" });
      const client = await m.context().newCDPSession(m);
      for (let i = 0; i <= 10; i++)
        await client.send("Input.dispatchTouchEvent", {
          type: !i ? "touchStart" : i === 10 ? "touchEnd" : "touchMove",
          touchPoints: i === 10 ? [] : [{ x: 210 - i * 20, y: 20 + i * 41 }],
        });
      await m.waitForTimeout(450);
      const r = await m.locator("header").boundingBox();
      assert(
        r.x === 0 && r.y > 300 && m.url().endsWith("/rd"),
        JSON.stringify(r),
      );
      await m.locator("header a[href='/about']").tap();
      await m.waitForSelector(".about");
      console.log("Touch docking OK");
    }
  } finally {
    await b.close();
  }
}
