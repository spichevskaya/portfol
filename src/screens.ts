import { useEffect, useRef } from "react";
import Lenis from "lenis";

export function firstWork() {
  const first = document.getElementById("work");
  return first ? first.getBoundingClientRect().top + scrollY : 0;
}
export function useScreens(path: string) {
  const navigating = useRef(true);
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
    // Ignore link jumps, including smooth Work navigation, until user input.
    // Lenis can emit a separate scrollend for every small trackpad step.
    const listeners = new AbortController();
    const options = { passive: true, capture: true, signal: listeners.signal };
    function start() {
      if (navigating.current) prev = scrollY;
      navigating.current = false;
    }
    window.addEventListener(
      "wheel",
      (e) => {
        if (e.deltaY && !e.ctrlKey && !e.shiftKey) start();
      },
      options,
    );
    window.addEventListener("touchmove", start, options);
    window.addEventListener(
      "keydown",
      (e) => {
        if (/^(ArrowDown|ArrowUp|PageDown|PageUp|Home|End| )$/.test(e.key))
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
    bar.addEventListener(
      "focusin",
      () => bar.classList.remove("away"),
      options,
    );
    function scroll() {
      const y = Math.max(
        0,
        Math.min(scrollY, document.documentElement.scrollHeight - innerHeight),
      );
      if (navigating.current || y <= 8) {
        bar.classList.remove("away");
      } else {
        if (Math.abs(y - prev) < 3) return;
        bar.classList.toggle("away", y > prev);
      }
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
    navigating.current = true;
    document.querySelector("header")?.classList.remove("away");
  };
}
