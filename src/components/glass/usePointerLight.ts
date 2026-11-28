import { useEffect, type RefObject } from "react";

/**
 * One set of listeners for a whole page.
 *
 * Hover: whichever `.lg-react` surface the mouse is over gets --lx/--ly set
 * to the pointer's position inside it, and the glass CSS paints a soft light
 * there. Mouse only, at most once per frame.
 *
 * Touch: pressing on `.lg` glass (finger, pen or mouse) sets --tx/--ty to the
 * spot and marks it `data-touch`, so it lights up from under the finger and
 * the glow spreads, then fades once the finger lifts.
 */
export function usePointerLight(root: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let frame = 0;
    let last: PointerEvent | null = null;
    let touched: HTMLElement | null = null;

    const apply = () => {
      frame = 0;
      const e = last;
      if (!e) return;
      const target = (e.target as Element | null)?.closest?.(".lg-react") as HTMLElement | null;
      if (!target) return;
      const r = target.getBoundingClientRect();
      target.style.setProperty("--lx", `${e.clientX - r.left}px`);
      target.style.setProperty("--ly", `${e.clientY - r.top}px`);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      last = e;
      if (!frame) frame = requestAnimationFrame(apply);
    };

    const release = () => {
      if (touched) delete touched.dataset.touch;
      touched = null;
    };

    const onDown = (e: PointerEvent) => {
      const glass = (e.target as Element | null)?.closest?.(".lg") as HTMLElement | null;
      if (!glass) return;
      release();
      const r = glass.getBoundingClientRect();
      glass.style.setProperty("--tx", `${e.clientX - r.left}px`);
      glass.style.setProperty("--ty", `${e.clientY - r.top}px`);
      glass.dataset.touch = "";
      touched = glass;
    };

    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", release, { passive: true });
    window.addEventListener("pointercancel", release, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      cancelAnimationFrame(frame);
      release();
    };
  }, [root]);
}
