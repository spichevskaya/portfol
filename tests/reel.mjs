import { chromium, webkit, firefox } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const url = process.argv[2] || "http://127.0.0.1:3060";
const out = process.env.REPORTS || "reports";
mkdirSync(out, { recursive: true });
for (const engine of url.startsWith("https")
  ? [chromium]
  : [chromium, webkit, firefox]) {
  const b = await engine.launch(
    engine === chromium
      ? { executablePath: "/usr/bin/chromium", args: ["--no-sandbox"] }
      : {},
  );
  try {
    const p = await b.newPage({ viewport: { width: 1728, height: 1159 } });
    p.setDefaultTimeout(5000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(url + "/rd", { waitUntil: "networkidle" });
    const cards = p.locator(".study"),
      strip = p.locator(".strip");
    assert.equal(await cards.count(), 7);
    const active = () =>
      p.locator(".dots [aria-current]").getAttribute("aria-label");
    const filter = () => strip.evaluate((el) => getComputedStyle(el).filter);
    const center = async () => {
      const r = await p.locator(".study[aria-hidden=false]").boundingBox();
      assert(Math.abs(r.x + r.width / 2 - 864) < 1);
    };
    console.log(engine.name(), await cards.first().boundingBox());
    await center();
    assert.equal(
      await p
        .locator("header")
        .evaluate((el) => getComputedStyle(el).mixBlendMode),
      "normal",
    );
    if (engine === chromium) await p.screenshot({ path: out + "/rd.png" });
    await p.mouse.click(1340, 520);
    await p.waitForTimeout(100);
    const x = (await cards.first().boundingBox()).x;
    assert(x < 528 && x > -159);
    await p.waitForTimeout(540);
    assert.equal(await active(), "Slide 2");
    await center();
    await p.mouse.move(640, 500);
    await p.mouse.down();
    await p.mouse.move(950, 500, { steps: 5 });
    await p.waitForTimeout(440);
    assert.equal(await filter(), "none");
    await p.mouse.up();
    await p.waitForTimeout(600);
    assert.equal(await active(), "Slide 1");
    await p.keyboard.press("ArrowLeft");
    await p.waitForTimeout(600);
    assert.equal(await active(), "Slide 7");
    await p.mouse.down();
    await p.waitForTimeout(1200);
    console.log(await filter());
    assert.notEqual(await filter(), "none");
    if (engine === chromium) await p.screenshot({ path: out + "/spin.png" });
    await p.mouse.up();
    await p.waitForTimeout(2200);
    assert.equal(await filter(), "none");
    await center();
    console.log("stop", await active());
    await p.locator('header a[href="/about"]').click();
    await p.waitForSelector(".about");
    await p.locator('header a[href="/#work"]').click();
    await p.waitForSelector("#work");
    assert.equal(
      await p.evaluate(
        () =>
          document.querySelector("main").getAnimations({ subtree: true })
            .length,
      ),
      0,
    );
    assert.deepEqual(errors, []);
    if (engine === chromium) {
      const m = await b.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      await m.goto(url + "/rd", { waitUntil: "networkidle" });
      await m.screenshot({ path: out + "/rd-mobile.png" });
      await m.touchscreen.tap(300, 370);
      await m.waitForTimeout(700);
      assert.equal(
        await m.locator(".dots [aria-current]").getAttribute("aria-label"),
        "Slide 2",
      );
    }
  } finally {
    await b.close();
  }
}
