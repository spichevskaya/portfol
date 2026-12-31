import { useEffect } from "react";

function center(node: Element) {
  const box = node.getBoundingClientRect();
  return Math.max(0, scrollY + box.top - (innerHeight - box.height) / 2);
}
export function firstWork() {
  const first = document.querySelector("#work article");
  return first ? center(first) : 0;
}

// Remeasure after layout changes, including media loads and device rotation.
function nextStop(dir: number) {
  const height = innerHeight,
    position = scrollY;
  const end = Math.max(0, document.documentElement.scrollHeight - height);
  const stops = [0];
  for (const node of document.querySelectorAll(
    "#work article,.case>.piece,.case>p",
  )) {
    const box = node.getBoundingClientRect();
    if (box.height > height) {
      const top = position + box.top;
      if (!node.matches(".case>h1+.piece")) stops.push(top);
      stops.push(top + box.height - height);
    } else stops.push(center(node));
  }
  stops.push(end);
  const target = (dir > 0 ? stops : stops.reverse()).find(
    (y) => (y - position) * dir > 2,
  );
  if (target === undefined) return;
  return Math.max(
    0,
    Math.min(
      end,
      position + dir * Math.min(Math.abs(target - position), height * 1.1),
    ),
  );
}

export function useScreens(path: string) {
  useEffect(() => {
    if (!document.querySelector("#work,.case")) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let last = 0,
      amount = 0,
      direction = 0,
      started = -Infinity;
    function reset() {
      direction = 0;
      started = -Infinity;
      amount = 0;
    }
    function wheel(e: WheelEvent) {
      if (
        reduce.matches ||
        !e.cancelable ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.metaKey ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY)
      )
        return;
      const target = e.target;
      if (target instanceof Element) {
        if (
          target.closest("dialog,input,textarea,select,[contenteditable=true]")
        )
          return;
        const menu = target.closest("header nav");
        if (menu && menu.scrollHeight > menu.clientHeight + 1) return;
      }
      const dir = Math.sign(e.deltaY),
        time = performance.now();
      const delta = Math.abs(e.deltaY) * (e.deltaMode === 0 ? 1 : 40);
      const gap = time - last;
      if (direction !== dir || gap > 165) reset();
      direction = dir;
      last = time;
      e.preventDefault();
      // Ignore momentum, but don't lock continuous wheel input until it stops.
      const elapsed = time - started;
      if (elapsed < 530 || (elapsed < 850 && delta < 10)) return;
      amount += delta;
      if (amount < 4) return;
      amount = 0;
      const top = nextStop(dir);
      if (top === undefined) {
        // A reversal before the first animation frame must stop the previous move.
        window.scrollTo({ top: scrollY, behavior: "instant" });
        return;
      }
      started = time;
      window.scrollTo({ top, behavior: "smooth" });
    }
    window.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("resize", reset);
    window.addEventListener("pointerdown", reset);
    return () => {
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("resize", reset);
      window.removeEventListener("pointerdown", reset);
    };
  }, [path]);
}
