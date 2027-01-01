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
          return { bounds: [l / w, r / w, t / h, b / h], w, h, a };
        });
        const field = document.querySelector(".bounce").getBoundingClientRect();
        const lines = [];
        for (const node of document.querySelectorAll(".hello h1,.hello p")) {
          const range = document.createRange();
          range.selectNodeContents(node);
          lines.push(...range.getClientRects());
        }
        // Verify contact using actual decoded pixels in a 1px strip around each obstacle.
        function sample() {
          const i = imgs.findIndex((el) => el.style.visibility === "visible");
          const {
            bounds: [l, r, t, b],
            w,
            h,
            a,
          } = areas[i];
          const e = imgs[i].getBoundingClientRect();
          function touches(rect) {
            const x1 = Math.max(
              0,
              Math.floor(((rect.left - 1 - e.left) * w) / e.width),
            );
            const x2 = Math.min(
              w,
              Math.ceil(((rect.right + 1 - e.left) * w) / e.width),
            );
            const y1 = Math.max(
              0,
              Math.floor(((rect.top - 1 - e.top) * h) / e.height),
            );
            const y2 = Math.min(
              h,
              Math.ceil(((rect.bottom + 1 - e.top) * h) / e.height),
            );
            for (let y = y1; y < y2; y++)
              for (let x = x1; x < x2; x++)
                if (a[(y * w + x) * 4 + 3] >= 64) return true;
            return false;
          }
          const wall = Math.min(
            e.left + l * e.width - field.left,
            field.right - e.left - r * e.width,
            e.top + t * e.height - field.top,
            field.bottom - e.top - b * e.height,
          );
          if (wall < -0.1) throw Error("Escaped field");
          const contact = touches(
            document.querySelector("header").getBoundingClientRect(),
          )
            ? "header"
            : lines.some(touches)
              ? "text"
              : wall < 0.1
                ? "edge"
                : "none";
          if (window.edges.at(-1)?.[0] !== i)
            window.edges.push([i, window.previous || contact]);
          window.previous = contact;
        }
        sample();
        // Advance the frame clock in fixed increments without changing the app.
        window.framesToRun = [];
        window.requestAnimationFrame = (fn) => window.framesToRun.push(fn);
        window.advance = (start, n) => {
          for (let j = start; j < start + n; j++) {
            window.framesToRun.splice(0).forEach((fn) => fn(j * 32));
            sample();
          }
        };
      });
      await p.emulateMedia({ reducedMotion: "no-preference" });
      await p.waitForTimeout(120);
      const data = await p.evaluate(() => {
        window.advance(1, 1300);
        return window.edges;
      });
      console.log(width, data.slice(0, 10));
      assert.deepEqual(
        data.slice(0, 7).map((a) => a[0]),
        [0, 1, 2, 3, 4, 5, 0],
      );
      assert(data.every((a) => a[1] !== "none"));
      assert(data.some((a) => a[1] === "text"));
      assert(data.some((a) => a[1] === "edge"));
      if (width === 1440) {
        const header = await p.locator("header").boundingBox();
        await p.mouse.move(header.x + 15, header.y + 10);
        await p.mouse.down();
        await p.mouse.move(header.x + 15, 420, { steps: 10 });
        await p.mouse.up();
        await p.waitForTimeout(400);
        assert((await p.locator("header").boundingBox()).y > 350);
        const hits = await p.evaluate(() => {
          const n = window.edges.length;
          window.advance(1301, 1800);
          return window.edges.slice(n).filter((a) => a[1] === "header").length;
        });
        console.log("Moved header contacts", hits);
        assert(hits > 0);
      }
    }),
  );
} finally {
  await b.close();
}
