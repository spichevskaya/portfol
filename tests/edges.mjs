import { chromium } from "playwright";
import assert from "node:assert/strict";
const root = process.argv[2] || "http://127.0.0.1:3050";
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--no-sandbox"],
  proxy: root.startsWith("https")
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
      await p.goto(root);
      await p.evaluate(async () =>
        Promise.all(
          Array.from(document.querySelectorAll(".bounce img"), (i) =>
            i.decode(),
          ),
        ),
      );
      await p.waitForTimeout(300);

      await p.evaluate(() => {
        const imgs = [...document.querySelectorAll(".bounce img")];
        window.edges = [];
        const areas = imgs.map((i) => {
          const c = document.createElement("canvas");
          const w = (c.width = i.naturalWidth),
            h = (c.height = i.naturalHeight);
          const ctx = c.getContext("2d");
          ctx.drawImage(i, 0, 0);
          const a = ctx.getImageData(0, 0, w, h).data;
          let l = w,
            r = 0,
            t = h,
            b = 0;
          for (let k = 3; k < a.length; k += 4) {
            if (a[k] < 64) continue;
            const n = (k - 3) / 4,
              x = n % w,
              y = Math.floor(n / w);
            l = Math.min(l, x);
            r = Math.max(r, x + 1);
            t = Math.min(t, y);
            b = Math.max(b, y + 1);
          }
          return [l / w, r / w, t / h, b / h];
        });
        function sample() {
          let i = imgs.findIndex((el) => el.style.visibility === "visible");
          if (i < 0) return;
          {
            const box = {
              left: 0,
              top: 0,
              right: innerWidth,
              bottom: innerHeight,
            };
            const e = imgs[i].getBoundingClientRect();
            const [l, r, t, b] = areas[i];
            const d = [
              e.left + l * e.width - box.left,
              box.right - e.left - r * e.width,
              e.top + t * e.height - box.top,
              box.bottom - e.top - b * e.height,
            ];
            if (window.edges.at(-1)?.[0] !== i)
              window.edges.push([i, Math.min(...d), window.previous ?? 0]);
            window.previous = Math.min(...d);
          }
        }
        sample();
        new MutationObserver(sample).observe(
          document.querySelector(".bounce"),
          { attributes: true, subtree: true },
        );
      });
      await p.emulateMedia({ reducedMotion: "no-preference" });
      await p.waitForFunction(() => window.edges.length >= 7, null, {
        timeout: 65000,
      });
      const data = await p.evaluate(() => window.edges);
      console.log(width, data);
      assert.deepEqual(
        data.slice(0, 7).map((a) => a[0]),
        [0, 1, 2, 3, 4, 5, 0],
      );
      assert(data.every((a) => Math.abs(a[1]) < 0.1 && Math.abs(a[2]) < 0.1));
    }),
  );
} finally {
  await b.close();
}
