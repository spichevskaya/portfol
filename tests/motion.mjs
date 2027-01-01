import { chromium } from "playwright";
import assert from "node:assert/strict";
const root = process.argv[2] || "http://127.0.0.1:3040";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
  proxy:
    root.startsWith("https") && process.env.HTTPS_PROXY
      ? { server: process.env.HTTPS_PROXY }
      : undefined,
});
try {
  const p = await b.newPage({
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 800 },
  });
  await p.goto(root + "/rd");
  await p.waitForTimeout(500);
  await p.mouse.move(560, 320);
  await p.evaluate(() => {
    const card = document.querySelector(".study");
    window.deltas = [];
    let before = card.getBoundingClientRect().left;
    function frame() {
      const x = card.getBoundingClientRect().left;
      const change = x - before;
      if (Math.abs(change) > 0.01 && Math.abs(change) < card.offsetWidth * 3)
        window.deltas.push(change);
      before = x;
      requestAnimationFrame(frame);
    }
    frame();
  });
  await p.mouse.down();
  await p.waitForTimeout(1100);
  const spin = await p.evaluate(() => window.deltas.splice(0));
  await p.mouse.up();
  await p.waitForTimeout(2100);
  const coast = await p.evaluate(() => window.deltas);
  console.log("Spin and coast", spin.length, coast.length);
  for (const a of [spin, coast]) assert(a.length > 2 && a.every((d) => d < 0));
  if (!root.startsWith("https")) {
    const png = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 400;
      c.height = 200;
      c.getContext("2d").fillRect(60, 40, 240, 100);
      return c.toDataURL().split(",")[1];
    });
    await p.route("**/art/*", (r) =>
      r.request().url().endsWith(".svg")
        ? r.continue()
        : r.fulfill({
            contentType: "image/png",
            body: Buffer.from(png, "base64"),
          }),
    );
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.goto(root);
    await p.waitForTimeout(400);
    const position = await p.evaluate(() => {
      const r = document.querySelector(".bounce img").getBoundingClientRect();
      const box = document.querySelector(".bounce").getBoundingClientRect();
      return [
        r.left + 0.15 * r.width - box.left,
        r.top + 0.7 * r.height - box.bottom,
      ];
    });
    console.log("Visible edge offsets", position);
    assert(position.every((n) => Math.abs(n) < 0.1));
  }
} finally {
  await b.close();
}
