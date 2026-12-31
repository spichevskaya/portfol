import { useEffect, useRef } from "react";
export function Cursor() {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const el = ref.current!,
      html = document.documentElement,
      q = matchMedia("(pointer:fine) and (hover:hover)");
    const hide = () => {
      el.style.visibility = "hidden";
      html.classList.remove("custom");
      el.classList.remove("pressed");
    };
    function move(e: PointerEvent) {
      const t = e.target as Element;
      if (
        !q.matches ||
        e.pointerType !== "mouse" ||
        !CSS.supports("mix-blend-mode", "difference") ||
        t.closest("input,textarea,[contenteditable],video[controls]")
      )
        return hide();
      el.style.transform =
        "translate3d(" + (e.clientX - 9) + "px," + (e.clientY - 9) + "px,0)";
      el.classList.toggle(
        "over",
        !!t.closest("a,button,[data-gallery],dialog"),
      );
      el.style.visibility = "visible";
      html.classList.add("custom");
    }
    const down = () => el.classList.add("pressed"),
      up = () => el.classList.remove("pressed");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointerup", up);
    window.addEventListener("blur", hide);
    html.addEventListener("pointerleave", hide);
    q.addEventListener("change", hide);
    return () => {
      hide();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("blur", hide);
      html.removeEventListener("pointerleave", hide);
      q.removeEventListener("change", hide);
    };
  }, []);
  return (
    <svg ref={ref} className="cursor" aria-hidden="true" width="18" height="18">
      <rect width="18" height="18" rx="6.5" fill="white" />
    </svg>
  );
}
