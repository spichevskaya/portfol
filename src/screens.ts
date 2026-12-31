import { useEffect } from "react";

function center(node: Element) {
  const box = node.getBoundingClientRect();
  return Math.max(0, scrollY + box.top - (innerHeight - box.height) / 2);
}
export function firstWork() {
  const first = document.querySelector("#work article");
  return first ? center(first) : 0;
}

// Touch and keyboard use native snap points. Group the inertial tail of a
// trackpad gesture with its first delta, so it cannot advance a second cover.
export function useScreens(path: string) {
  useEffect(() => {
    if (path !== "/" && !document.querySelector(".case")) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let last = 0,
      amount = 0,
      locked = false,
      direction = 0;
    function wheel(e: WheelEvent) {
      if (
        reduce.matches ||
        !e.cancelable ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.metaKey ||
        Math.abs(e.deltaX) >= Math.abs(e.deltaY) ||
        (e.target as Element).closest(
          "header nav:has(a:nth-child(4)),video,dialog,input,textarea,select",
        )
      )
        return;
      const dir = Math.sign(e.deltaY),
        time = performance.now();
      if (dir !== direction || time - last > 165) {
        amount = 0;
        locked = false;
      }
      direction = dir;
      last = time;
      e.preventDefault();
      if (locked) return;
      amount += Math.abs(e.deltaY) * (e.deltaMode === 0 ? 1 : 40);
      if (amount < 12) return;
      locked = true;
      const bottom = document.documentElement.scrollHeight - innerHeight;
      const stops = [0];
      const sections = document.querySelectorAll(
        "#work article,.case>.piece,.case>p",
      );
      for (const node of sections) {
        const box = node.getBoundingClientRect();
        if (box.height > innerHeight) {
          const top = scrollY + box.top;
          if (!node.matches(".case>h1+.piece")) stops.push(top);
          stops.push(top + box.height - innerHeight);
        } else stops.push(center(node));
      }
      stops.push(bottom);
      const position = scrollY;
      const target = (dir > 0 ? stops : stops.reverse()).find(
        (y) => (y - position) * dir > 4,
      );
      if (target !== undefined)
        window.scrollTo({
          top:
            position +
            dir * Math.min(Math.abs(target - position), innerHeight * 1.1),
          behavior: "smooth",
        });
    }
    window.addEventListener("wheel", wheel, { passive: false });
    return () => window.removeEventListener("wheel", wheel);
  }, [path]);
}
