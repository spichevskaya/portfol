import { useLayoutEffect, useRef, useState } from "react";
import { Asset } from "./Gallery";
import type { Media } from "./model";

const wrap = (x: number, n: number) => ((x % n) + n) % n;
const nearest = (x: number, n: number) => wrap(x + n / 2, n) - n / 2;

export function Reel({ items, base }: { items: Media[]; base: string }) {
  const count = items.length;
  const stage = useRef<HTMLDivElement>(null);
  const choose = useRef((_: number) => {});
  const [selected, select] = useState(0);
  // Extra copies keep the track filled on very wide screens and short CMS lists.
  const total = count < 2 ? count : count * Math.ceil(7 / count);
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el || count < 2) return;
    const strip = el.querySelector<HTMLElement>(".strip")!;
    const cards = Array.from(strip.children) as HTMLElement[];
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let at = 0,
      aim = 0,
      step = 1,
      frame = 0,
      delay = 0,
      speed = 0,
      blur = 0;
    let gesture: "idle" | "press" | "drag" | "spin" = "idle";
    let pointer = -1,
      startX = 0,
      startY = 0,
      origin = 0,
      previous = 0,
      when = 0,
      velocity = 0;
    function draw(value: number, smear = 0) {
      at = value;
      cards.forEach((card, i) => {
        const dx = nearest(i - at, total) * step;
        card.style.transform = "translate3d(" + dx + "px,0,0) translateX(-50%)";
      });
      const level = Math.min(4, Math.floor(smear / 3));
      if (level !== blur) {
        blur = level;
        strip.style.filter = level ? "url(#speed-" + level + ")" : "none";
      }
    }
    function resize() {
      step =
        cards[0].getBoundingClientRect().width +
        parseFloat(getComputedStyle(strip).columnGap);
      draw(at, speed);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    const stop = () => {
      cancelAnimationFrame(frame);
      clearTimeout(delay);
    };
    function settle(target: number, coast = false) {
      stop();
      gesture = "idle";
      aim = target;
      const from = at,
        dist = target - from,
        begin = performance.now(),
        initial = speed;
      speed = 0;
      const duration = coast
        ? Math.min(1900, (Math.abs(dist) * 3000) / Math.max(initial, 4))
        : 480;
      const finish = () => {
        aim = wrap(target, count);
        draw(aim);
        select(aim);
      };
      if (motion.matches || Math.abs(dist) < 0.001) {
        finish();
        return;
      }
      function tick(now: number) {
        const t = Math.max(0, (now - begin) / duration);
        if (t >= 1) {
          finish();
          return;
        }
        draw(
          from + dist * (1 - (1 - t) ** 3),
          coast ? initial * (1 - t) ** 2 : 0,
        );
        frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    function spin() {
      if (gesture !== "press") return;
      gesture = "spin";
      let last = performance.now();
      const start = at;
      let rightward = 0;
      function advance(now: number) {
        const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
        last = now;
        speed = Math.min(19, speed + dt * 34);
        // Keep the travel below half a card per frame. Otherwise repeated
        // edges appear to run backwards on slower screens.
        rightward += Math.min(0.38, speed * dt);
        if (!motion.matches) draw(start - rightward, speed);
        frame = requestAnimationFrame(advance);
      }
      frame = requestAnimationFrame(advance);
    }
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0 || gesture !== "idle") return;
      stop();
      draw(at);
      gesture = "press";
      pointer = e.pointerId;
      el!.setPointerCapture(pointer);
      startX = previous = e.clientX;
      startY = e.clientY;
      when = e.timeStamp;
      origin = at;
      velocity = 0;
      delay = window.setTimeout(spin, 350);
    }
    function move(e: PointerEvent) {
      if (e.pointerId !== pointer || gesture === "spin") return;
      const dx = e.clientX - startX;
      if (gesture === "press") {
        if (Math.hypot(dx, e.clientY - startY) < 6) return;
        clearTimeout(delay);
        gesture = "drag";
      }
      if (gesture !== "drag") return;
      velocity =
        (previous - e.clientX) / Math.max(8, e.timeStamp - when) / step;
      previous = e.clientX;
      when = e.timeStamp;
      draw(origin - dx / step);
    }
    function up(e: PointerEvent) {
      if (pointer !== e.pointerId) return;
      pointer = -1;
      if (gesture === "spin") {
        // Travel forwards through the seam to a uniformly chosen stopping slot.
        const winner = Math.floor(Math.random() * count);
        const end = Math.floor(at - Math.max(1, speed * 0.32));
        settle(end - wrap(end - winner, count), true);
      } else if (gesture === "drag") {
        const delta = at - origin;
        const flick =
          e.timeStamp - when < 90
            ? Math.max(-1, Math.min(1, velocity * 140))
            : 0;
        const target = Math.round(at + flick);
        settle(
          target === Math.round(origin) && Math.abs(delta) > 0.09
            ? Math.round(origin) + Math.sign(delta)
            : target,
        );
      } else if (gesture === "press") {
        const rect = el!.getBoundingClientRect();
        settle(
          Math.round(at) + (e.clientX - rect.left > rect.width / 2 ? 1 : -1),
        );
      }
    }
    function cancel() {
      if (pointer === -1) return;
      pointer = -1;
      settle(Math.round(at));
    }
    choose.current = (i) => {
      if (gesture === "idle") settle(aim + nearest(i - aim, count));
    };
    function key(e: KeyboardEvent) {
      if (
        gesture !== "idle" ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        !["ArrowLeft", "ArrowRight"].includes(e.key)
      )
        return;
      e.preventDefault();
      settle(aim + (e.key === "ArrowLeft" ? -1 : 1));
    }
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("lostpointercapture", cancel);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", key);
    return () => {
      stop();
      observer.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("lostpointercapture", cancel);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", key);
    };
  }, [count, total]);
  if (!count) return null;
  return (
    <div
      className="gallery studies"
      aria-label="R&D"
      role="region"
      aria-roledescription="carousel"
    >
      <svg className="reel-filters" width="0" height="0" aria-hidden="true">
        <defs>
          {[8, 20, 42, 76].map((x, i) => (
            <filter
              key={i}
              id={"speed-" + (i + 1)}
              colorInterpolationFilters="sRGB"
              x="-10%"
              width="120%"
            >
              <feGaussianBlur stdDeviation={x + " 0"} edgeMode="duplicate" />
            </filter>
          ))}
        </defs>
      </svg>
      <div
        ref={stage}
        className="stage"
        data-gallery
        tabIndex={0}
        aria-label="Drag or use arrow keys. Hold and release for a random slide."
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="strip">
          {Array.from({ length: total }, (_, i) => {
            const index = i % count,
              m = items[index],
              number = String(index + 1).padStart(2, "0");
            return (
              <div
                className="study"
                key={i}
                aria-hidden={i !== selected}
                style={{
                  transform: `translateX(calc(-50% + ${nearest(i, total)} * (100% + var(--spacing))))`,
                }}
              >
                {m.src !== "art/gray-rd.svg" && (
                  <Asset
                    m={m}
                    base={base}
                    loop
                    active={index === selected}
                    eager
                  />
                )}
                <span className="study-number">{number}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="dots">
        {items.map((_, i) => (
          <button
            key={i}
            aria-label={"Slide " + (i + 1)}
            aria-current={selected === i ? "true" : undefined}
            onClick={() => choose.current(i)}
          />
        ))}
      </div>
      <div className="sr" aria-live="polite">
        {selected + 1} of {count}. {items[selected]?.alt}
      </div>
      {items[selected]?.caption && (
        <div className="caption">{items[selected].caption}</div>
      )}
    </div>
  );
}
