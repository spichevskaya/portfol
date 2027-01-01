import { useLayoutEffect, type RefObject } from "react";

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(n, max));

// Keep a docked position through route changes without recording pointer data.
export function useDock(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const bar = ref.current!;
    let side: "left" | "right" = "right",
      fraction: number | undefined;
    let drag:
      | {
          pointer: number;
          x: number;
          y: number;
          left: number;
          top: number;
          moved: boolean;
        }
      | undefined;
    let suppress = false,
      animation: Animation | undefined;
    function bounds() {
      const css = getComputedStyle(bar);
      const inset = (s: string) =>
        parseFloat(css.getPropertyValue("--safe-" + s)) || 0;
      const left = inset("left"),
        top = inset("top");
      return {
        left,
        top,
        right: Math.max(
          left,
          document.documentElement.clientWidth -
            bar.offsetWidth -
            inset("right"),
        ),
        bottom: Math.max(top, innerHeight - bar.offsetHeight - inset("bottom")),
      };
    }
    function place(x: number, y: number) {
      bar.style.left = x + "px";
      bar.style.top = y + "px";
      bar.style.setProperty("--exit-right", "calc(100vw - " + x + "px)");
      bar.style.right = "auto";
    }
    function dock(animate = false) {
      if (fraction === undefined) return;
      const old = bar.getBoundingClientRect();
      animation?.cancel();
      const b = bounds();
      const x = b[side],
        y = b.top + fraction * (b.bottom - b.top);
      place(x, y);
      if (animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        animation = bar.animate(
          [
            {
              transform:
                "translate(" + (old.left - x) + "px," + (old.top - y) + "px)",
            },
            { transform: "translate(0,0)" },
          ],
          { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" },
        );
      }
    }
    function down(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0 || drag) return;
      suppress = false;
      const r = bar.getBoundingClientRect();
      drag = {
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        left: r.left,
        top: r.top,
        moved: false,
      };
      // Capture on the original node so a short click still activates its link.
      (e.target as Element).setPointerCapture(e.pointerId);
    }
    function move(e: PointerEvent) {
      if (!drag || drag.pointer !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 6) return;
      drag.moved = true;
      animation?.cancel();
      const b = bounds();
      place(
        clamp(drag.left + dx, b.left, b.right),
        clamp(drag.top + dy, b.top, b.bottom),
      );
    }
    function finish(e?: PointerEvent) {
      if (!drag || (e && drag.pointer !== e.pointerId)) return;
      const moved = drag.moved;
      drag = undefined;
      if (!moved) {
        // After a drag some touch browsers omit the next synthesized click.
        // Activate once on release and consume any subsequent native click.
        if (e?.type === "pointerup" && e.pointerType === "touch") {
          const link = (e.target as Element).closest("a");
          if (link) {
            link.click();
            suppress = true;
          }
        }
        return;
      }
      suppress = true;
      const b = bounds(),
        r = bar.getBoundingClientRect();
      side = r.left < (b.left + b.right) / 2 ? "left" : "right";
      fraction = clamp((r.top - b.top) / Math.max(1, b.bottom - b.top), 0, 1);
      dock(true);
    }
    function click(e: MouseEvent) {
      if (suppress && e.detail !== 0) {
        e.preventDefault();
        e.stopPropagation();
      }
      suppress = false;
    }
    function cancel() {
      finish();
    }
    function resize() {
      if (drag) finish();
      dock();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(bar);
    window.addEventListener("resize", resize);
    window.addEventListener("blur", cancel);
    bar.addEventListener("pointerdown", down);
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", finish);
    bar.addEventListener("lostpointercapture", finish);
    bar.addEventListener("click", click, true);
    return () => {
      observer.disconnect();
      animation?.cancel();
      window.removeEventListener("resize", resize);
      window.removeEventListener("blur", cancel);
      bar.removeEventListener("pointerdown", down);
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", finish);
      bar.removeEventListener("lostpointercapture", finish);
      bar.removeEventListener("click", click, true);
    };
  }, [ref]);
}
