import { useEffect } from "react";
import Lenis from "lenis";

export function firstWork() {
  const first = document.getElementById("work");
  return first ? first.getBoundingClientRect().top + scrollY : 0;
}
export function useScreens(path: string) {
  useEffect(() => {
    const bar = document.querySelector("header")!;
    const motion = matchMedia(
      "(prefers-reduced-motion:no-preference) and (pointer:fine)",
    );
    let lenis: Lenis | undefined;
    function setup() {
      lenis?.destroy();
      if (motion.matches)
        lenis = new Lenis({
          autoRaf: true,
          lerp: 0.11,
          smoothWheel: true,
          wheelMultiplier: 0.95,
          syncTouch: false,
          prevent: (node) => node.matches("header,dialog,textarea,select"),
        });
    }
    let prev = scrollY;
    function scroll() {
      const y = Math.max(
        0,
        Math.min(scrollY, document.documentElement.scrollHeight - innerHeight),
      );
      if (y > 0 && Math.abs(y - prev) < 5) return;
      bar.classList.toggle(
        "away",
        y > 12 && y > prev && !bar.matches(":active"),
      );
      prev = y;
    }
    bar.classList.remove("away");
    setup();
    motion.addEventListener("change", setup);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", scroll);
      motion.removeEventListener("change", setup);
      lenis?.destroy();
    };
  }, [path]);
}
