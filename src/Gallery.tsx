import { useEffect, useRef, useState } from "react";
import { isVideo, type Media } from "./model";
export function Asset({
  m,
  base,
  active = true,
  eager = false,
  loop = false,
}: {
  m: Media;
  base: string;
  active?: boolean;
  eager?: boolean;
  loop?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (!active) {
      v.pause();
      return;
    }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) v.pause();
      else if (loop && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        v.play().catch(() => {});
    });
    io.observe(v);
    return () => io.disconnect();
  }, [active, loop, m.src]);
  const width = /^art\/work[0-9]+\.webp$/.test(m.src)
    ? 1526
    : /^art\/f(21|33|45|57|70|96|116|191|193|197|207|227|247)\.webp$/.test(
          m.src,
        )
      ? 1698
      : (
          {
            "art/photo.webp": 2100,
            "art/horn.webp": 1458,
            "art/mess.webp": 1080,
          } as Record<string, number>
        )[m.src];
  return isVideo(m.src) ? (
    <video
      ref={ref}
      poster={m.poster ? base + m.poster : undefined}
      controls={!loop}
      muted={loop}
      loop={loop}
      playsInline
      aria-label={m.alt}
      preload="metadata"
      src={base + m.src}
    />
  ) : (
    <img
      src={base + m.src}
      srcSet={
        m.small
          ? base + m.small + " 800w, " + base + m.src + " 1800w"
          : width
            ? base +
              m.src.replace(".webp", "-sm.webp") +
              " 800w, " +
              base +
              m.src +
              " " +
              width +
              "w"
            : undefined
      }
      sizes={
        width === 1526
          ? "(max-width:800px) 96vw, 88.31vw"
          : width === 1698
            ? "100vw"
            : width
              ? m.src === "art/photo.webp"
                ? "(max-width:800px) 193vw, 90vw"
                : "(max-width:800px) 100vw, 44vw"
              : undefined
      }
      alt={m.alt}
      style={{ objectPosition: "50% " + (m.focus ?? 50) + "%" }}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  );
}
export function Gallery({
  items,
  base,
  info,
  rd = false,
  label,
}: {
  items: Media[];
  base: string;
  info?: string;
  rd?: boolean;
  label: string;
}) {
  const [pos, set] = useState(0),
    [direction, dir] = useState(1),
    [open, show] = useState(false);
  const stage = useRef<HTMLDivElement>(null),
    modal = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null),
    blockClick = useRef(0);
  const n = items.length,
    idx = ((pos % n) + n) % n;
  function move(by: number) {
    if (n < 2 || open) return;
    dir(Math.sign(by));
    set((p) => p + by);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        !["ArrowLeft", "ArrowRight"].includes(e.key) ||
        open ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as Element)?.closest(
          "input,textarea,video,[contenteditable]",
        ) ||
        window.getSelection()?.toString()
      )
        return;
      const closest = Array.from(
        document.querySelectorAll<HTMLElement>("[data-gallery]"),
      ).filter((a) => {
        let b = a.getBoundingClientRect();
        return b.top < innerHeight && b.bottom > 0;
      });
      const selected =
        closest.find((a) => a.contains(document.activeElement)) ||
        closest.sort((a, b) => {
          let gap = (el: HTMLElement) =>
            Math.abs(
              el.getBoundingClientRect().top +
                el.offsetHeight / 2 -
                innerHeight / 2,
            );
          return gap(a) - gap(b);
        })[0];
      if (selected === stage.current) {
        e.preventDefault();
        move(e.key === "ArrowRight" ? 1 : -1);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [n, open]);
  if (!n) return null;
  const media = (j: number) => items[(j + n) % n];
  const hit = (t: EventTarget) =>
    !(t as Element).closest("button,a,dialog,video[controls],input");
  return (
    <div
      className={"gallery " + (rd ? "studies" : "")}
      role="region"
      aria-label={label}
      aria-roledescription="carousel"
    >
      <div
        className="stage"
        data-gallery
        ref={stage}
        tabIndex={n > 1 ? 0 : undefined}
        onPointerDown={(e) => {
          touch.current =
            hit(e.target) && e.isPrimary
              ? { x: e.clientX, y: e.clientY }
              : null;
          blockClick.current = 0;
        }}
        onPointerCancel={() => {
          touch.current = null;
          blockClick.current = Date.now() + 500;
        }}
        onPointerUp={(e) => {
          let p = touch.current;
          touch.current = null;
          if (!p) return;
          let dx = e.clientX - p.x,
            dy = e.clientY - p.y;
          if (Math.hypot(dx, dy) > 9) {
            blockClick.current = Date.now() + 500;
            if (
              e.pointerType !== "mouse" &&
              Math.abs(dx) > Math.max(35, 1.35 * Math.abs(dy)) &&
              hit(e.target)
            )
              move(-Math.sign(dx));
          }
        }}
        onClick={(e) => {
          if (
            Date.now() < blockClick.current ||
            !hit(e.target) ||
            window.getSelection()?.toString()
          )
            return;
          let rect = e.currentTarget.getBoundingClientRect();
          move(e.clientX - rect.left > rect.width / 2 ? 1 : -1);
        }}
      >
        {rd ? (
          <div className="strip" key={idx}>
            {(n === 1 ? [0] : [-1, 0, 1]).map((j) => (
              <div key={j} className="study" aria-hidden={j !== 0}>
                <Asset
                  m={media(idx + j)}
                  base={base}
                  loop
                  active={j === 0}
                  eager
                />
              </div>
            ))}
          </div>
        ) : (
          items.map((m, i) => {
            let active = idx === i,
              dist = Math.abs(i - idx);
            return (
              <div
                className={
                  "slide " +
                  (active ? "current " : "") +
                  (direction < 0 ? "back " : "") +
                  (m.src === "art/horn.webp" ? "horn" : "")
                }
                key={i}
                aria-hidden={!active}
                inert={!active}
              >
                {(dist <= 1 || dist === n - 1) && (
                  <Asset base={base} m={m} active={active} eager />
                )}
              </div>
            );
          })
        )}
        {info && (
          <>
            <button
              className="query"
              aria-label="Project information"
              onClick={() => {
                show(true);
                modal.current?.showModal();
              }}
            >
              ?
            </button>
            <dialog
              ref={modal}
              aria-label="Project information"
              onClose={() => show(false)}
              onClick={(e) => {
                e.stopPropagation();
                modal.current?.close();
              }}
            >
              {info.split("\n\n").map((s, i) => {
                let [head, ...lines] = s.split("\n");
                return (
                  <p key={i}>
                    {lines.length ? (
                      <>
                        <span>{head}</span>
                        {lines.join("\n")}
                      </>
                    ) : (
                      s
                    )}
                  </p>
                );
              })}
            </dialog>
          </>
        )}
      </div>
      {n > 1 && (
        <div className="dots">
          {items.map((_, i) => (
            <button
              key={i}
              aria-label={"Slide " + (i + 1)}
              aria-current={i === idx ? "true" : undefined}
              onClick={() => move(i - idx)}
            />
          ))}
        </div>
      )}
      <div className="caption" aria-live="polite">
        {media(idx).caption}
      </div>
    </div>
  );
}
