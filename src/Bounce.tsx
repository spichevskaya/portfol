import { useEffect, useRef } from "react";

export function Bounce({ files, base }: { files: string[]; base: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current!;
    const images = Array.from(box.querySelectorAll("img"));
    if (!images.length) return;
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
    const paint = () =>
      (images[index].style.transform =
        "translate3d(" + x + "px," + y + "px,0)");
    function measure() {
      const img = images[index];
      const width = box.clientWidth,
        height = box.clientHeight;
      speed = Math.min(172, Math.max(70, width * 0.095));
      const ratio = img.naturalWidth / img.naturalHeight || 1.85;
      const w = Math.min(
        width * (width <= 650 ? 0.52 : 0.234),
        height * 0.52 * ratio,
      );
      img.style.width = w + "px";
      img.style.height = w / ratio + "px";
      const nx = width - w,
        ny = height - w / ratio;
      x = maxX ? (x / maxX) * nx : 0;
      y = maxY ? (y / maxY) * ny : ny;
      maxX = nx;
      maxY = ny;
      paint();
    }
    function tick(time: number) {
      const dt = last ? Math.min(time - last, 48) / 1000 : 0;
      last = time;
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
        for (let i = 1; i < images.length; i++) {
          const next = (index + i) % images.length;
          if (!images[next].naturalWidth) continue;
          images[index].style.visibility = "hidden";
          const cx = x - maxX / 2,
            cy = y - maxY / 2;
          index = next;
          measure();
          if (!hitX) x = Math.min(maxX, Math.max(0, cx + maxX / 2));
          if (!hitY) y = Math.min(maxY, Math.max(0, cy + maxY / 2));
          images[index].style.visibility = "visible";
          break;
        }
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
    images.forEach((i) => i.addEventListener("load", measure));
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
      images.forEach((i) => i.removeEventListener("load", measure));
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
          style={{ visibility: i ? "hidden" : "visible" }}
        />
      ))}
    </div>
  );
}
