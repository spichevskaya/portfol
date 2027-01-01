import { useEffect, useRef } from "react";
import Lenis from "lenis";

export function firstWork() {
  const first = document.getElementById("work");
  return first ? first.getBoundingClientRect().top + scrollY : 0;
}
export function useScreens(path: string) {
  const manual = useRef(false);
  useEffect(() => {
    manual.current = false;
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
    // Navigation, history and layout shifts also fire scroll events.
    const listeners = new AbortController();
    const options = { passive: true, capture: true, signal: listeners.signal };
    function start() {
      if (!manual.current) prev = scrollY;
      manual.current = true;
    }
    window.addEventListener(
      "wheel",
      (e) => {
        if (e.deltaY && !e.ctrlKey && !e.shiftKey) start();
      },
      options,
    );
    window.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 1) start();
      },
      options,
    );
    window.addEventListener(
      "keydown",
      (e) => {
        if (
          [
            "ArrowDown",
            "ArrowUp",
            "PageDown",
            "PageUp",
            "Home",
            "End",
            " ",
          ].includes(e.key)
        )
          start();
      },
      options,
    );
    window.addEventListener(
      "pointerdown",
      (e) => {
        if (e.clientX >= document.documentElement.clientWidth || e.button === 1)
          start();
      },
      options,
    );
    window.addEventListener(
      "scrollend",
      () => {
        manual.current = false;
      },
      options,
    );
    function scroll() {
      const y = Math.max(
        0,
        Math.min(scrollY, document.documentElement.scrollHeight - innerHeight),
      );
      if (!manual.current) {
        prev = y;
        return;
      }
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
      listeners.abort();
      window.removeEventListener("scroll", scroll);
      motion.removeEventListener("change", setup);
      lenis?.destroy();
    };
  }, [path]);
  return function beginNavigation() {
    manual.current = false;
    document.querySelector("header")?.classList.remove("away");
  };
}
