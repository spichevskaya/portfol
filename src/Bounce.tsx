import { useEffect, useRef } from "react";

// Fractions of the original file occupied by the visible artwork.
// Scan only once per image, never during the animation loop.
function artworkBounds(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(
    1,
    2048 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const w = (canvas.width = Math.max(
    1,
    Math.round(image.naturalWidth * scale),
  ));
  const h = (canvas.height = Math.max(
    1,
    Math.round(image.naturalHeight * scale),
  ));
  const full = { left: 0, top: 0, width: 1, height: 1 };
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) return full;
    ctx.drawImage(image, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    let left = w,
      right = -1,
      top = h,
      bottom = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0, i = y * w * 4 + 3; x < w; x++, i += 4) {
        if (pixels[i] < 64) continue;
        left = Math.min(x, left);
        right = Math.max(x, right);
        top = Math.min(y, top);
        bottom = y;
      }
    }
    return right < 0
      ? full
      : {
          left: left / w,
          top: top / h,
          width: (right + 1 - left) / w,
          height: (bottom + 1 - top) / h,
        };
  } catch {
    return full;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function Bounce({ files, base }: { files: string[]; base: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current!;
    const images = Array.from(box.querySelectorAll("img"));
    if (!images.length) return;
    const bounds = new Map<
      HTMLImageElement,
      ReturnType<typeof artworkBounds>
    >();
    let offsetX = 0,
      offsetY = 0;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let speed = 0,
      index = 0,
      x = 0,
      y = 0,
      maxX = 0,
      maxY = 0,
      dx = 1,
      dy = -1,
      last = 0,
      raf = 0,
      visible = false;
    let contact: { hitX: boolean; hitY: boolean } | null = null;
    const paint = () =>
      (images[index].style.transform =
        "translate3d(" + (x - offsetX) + "px," + (y - offsetY) + "px,0)");
    function measure() {
      const img = images[index];
      const { width, height } = box.getBoundingClientRect();
      speed = Math.min(172, Math.max(70, width * 0.095));
      const area = bounds.get(img);
      if (!area) return;
      const ratio =
        (img.naturalWidth * area.width) / (img.naturalHeight * area.height);
      const w = Math.min(
        width * (width <= 650 ? 0.52 : 0.234),
        Math.min(
          height * 0.52,
          width <= 650 ? 210 : Math.max(145, width * 0.145),
        ) * ratio,
      );
      const fileWidth = w / area.width,
        fileHeight = w / ratio / area.height;
      img.style.width = fileWidth + "px";
      img.style.height = fileHeight + "px";
      offsetX = fileWidth * area.left;
      offsetY = fileHeight * area.top;
      const nx = width - w,
        ny = height - w / ratio;
      x = maxX ? (x / maxX) * nx : 0;
      y = maxY ? (y / maxY) * ny : ny;
      maxX = nx;
      maxY = ny;
      paint();
    }
    function tick(time: number) {
      if (!bounds.has(images[index])) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = last ? Math.min(time - last, 48) / 1000 : 0;
      last = time;
      if (contact) {
        const { hitX, hitY } = contact;
        contact = null;
        for (let i = 1; i < images.length; i++) {
          const next = (index + i) % images.length;
          if (!bounds.has(images[next])) continue;
          images[index].style.visibility = "hidden";
          const cx = x - maxX / 2,
            cy = y - maxY / 2;
          index = next;
          measure();
          if (!hitX) x = Math.min(maxX, Math.max(0, cx + maxX / 2));
          if (!hitY) y = Math.min(maxY, Math.max(0, cy + maxY / 2));
          // A wider replacement can also touch the adjacent edge at a corner.
          if (x === 0) dx = 1;
          if (x === maxX) dx = -1;
          if (y === 0) dy = 1;
          if (y === maxY) dy = -1;
          images[index].style.visibility = "visible";
          break;
        }
        paint();
        raf = requestAnimationFrame(tick);
        return;
      }
      const step = dt * speed;
      x += dx * step;
      y += dy * step * 0.66;
      const hitX = x < 0 || x > maxX,
        hitY = y < 0 || y > maxY;
      if (hitX || hitY) {
        if (hitX) {
          dx *= -1;
          x = dx === 1 ? 0 : maxX;
        }
        if (hitY) {
          dy *= -1;
          y = dy === 1 ? 0 : maxY;
        }
        // Paint the outgoing silhouette flush to the edge for one frame.
        contact = { hitX, hitY };
      }
      paint();
      raf = requestAnimationFrame(tick);
    }
    function play() {
      cancelAnimationFrame(raf);
      last = 0;
      if (visible && !reduce.matches && !document.hidden)
        raf = requestAnimationFrame(tick);
    }
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      play();
    });
    const ro = new ResizeObserver(measure);
    function ready(img: HTMLImageElement) {
      if (!img.complete || !img.naturalWidth || bounds.has(img)) return;
      bounds.set(img, artworkBounds(img));
      if (img === images[index]) {
        measure();
        img.style.visibility = "visible";
      }
    }
    function loaded(e: Event) {
      ready(e.currentTarget as HTMLImageElement);
    }
    images.forEach((i) => {
      i.addEventListener("load", loaded);
      ready(i);
    });
    measure();
    ro.observe(box);
    io.observe(box);
    document.addEventListener("visibilitychange", play);
    reduce.addEventListener("change", play);
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", play);
      reduce.removeEventListener("change", play);
      images.forEach((i) => i.removeEventListener("load", loaded));
    };
  }, [files, base]);
  return (
    <div ref={ref} className="bounce" aria-hidden>
      {files.map((src, i) => (
        <img
          key={i + src}
          alt=""
          src={base + src}
          fetchPriority={i ? "low" : "high"}
          style={{ visibility: "hidden" }}
        />
      ))}
    </div>
  );
}
