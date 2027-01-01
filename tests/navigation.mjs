import { chromium } from "playwright";
import assert from "node:assert/strict";
const root = process.argv[2] || "http://127.0.0.1:3050";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
  proxy:
    root.startsWith("https") && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
});
try {
  await Promise.all(
    [390, 1440].map(async (width) => {
      const p = await b.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        ignoreHTTPSErrors: true,
        reducedMotion: "reduce",
      });
      const current = async (label) => {
        const item = p.locator("nav a[aria-current] span");
        assert.equal(await item.innerText(), label);
        assert.equal(
          await item.evaluate((el) => getComputedStyle(el).textDecorationLine),
          "underline",
        );
      };
      await p.goto(root);
      await current("work");
      const hero = await p.locator(".bounce").boundingBox();
      assert.equal(hero.width, width);
      assert(Math.abs(hero.height - (p.viewportSize().height * 2) / 3) < 0.1);
      const cover = await p.locator(".tile").first().boundingBox();
      assert(cover.y >= hero.height && cover.y < p.viewportSize().height * 0.8);
      await p.locator("nav a[href='/about']").click();
      await p.waitForSelector(".about");
      await current("about");
      assert.equal(await p.locator(".about .return").count(), 0);
      await p.locator("nav a[href='/rd']").click();
      await p.waitForSelector(".rd");
      await current("r&d");
      await p.locator("nav a[href='/#work']").click();
      await p.locator(".catalog a").first().click();
      await p.waitForSelector(".case");
      await current("work");
      const h = p.locator(".case h1");
      const top = await h.boundingBox();
      assert.equal(
        await h.evaluate((el) => getComputedStyle(el).mixBlendMode),
        "difference",
      );
      for (const y of [350, 1350, 99999]) {
        await p.evaluate((y) => scrollTo(0, y), y);
        await p.waitForTimeout(300);
        assert.deepEqual(await h.boundingBox(), top);
        if (y === 350 && process.env.SHOTS)
          await p.screenshot({ path: process.env.SHOTS + width + ".jpg" });
      }
      await h.locator("a").click();
      await p.waitForSelector("#work");
      console.log(width, top, "navigation and persistent heading passed");
    }),
  );
} finally {
  await b.close();
}
