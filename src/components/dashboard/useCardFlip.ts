import { useRef, useState } from "react";
import { flushSync } from "react-dom";

const FLIP_MS = 200;   // each half of the turn

/**
 * Turns a two-sided dashboard card over. Put `turnRef` on a wrapper inside an
 * element with `perspective`, render the back face when `back` is true.
 *
 * Turn edge-on, swap faces, then come in from the other side. (Turning one
 * element avoids backface-visibility, which breaks with backdrop blur.) The
 * rotation runs on the compositor (Web Animations), so it stays smooth while
 * React swaps the faces; heavy work on the new face can wait until `flipping`
 * is false. `flipped` turns true after the first turn, so faces can skip their
 * intro animation from then on.
 */
export function useCardFlip(initialBack = false) {
  const [back, setBack] = useState(initialBack);
  const [flipping, setFlipping] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const turnRef = useRef<HTMLDivElement>(null);
  const turning = useRef(false);

  const flip = async () => {
    if (turning.current) return;
    const el = turnRef.current;
    if (!el?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setFlipped(true);
      setBack((b) => !b);
      return;
    }
    turning.current = true;
    setFlipping(true);
    try {
      const out = el.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(90deg)" }],
        { duration: FLIP_MS, easing: "cubic-bezier(0.55, 0, 1, 0.45)", fill: "forwards" });
      await out.finished;
      flushSync(() => { setFlipped(true); setBack((b) => !b); });
      const backIn = el.animate([{ transform: "rotateY(-90deg)" }, { transform: "rotateY(0deg)" }],
        { duration: FLIP_MS, easing: "cubic-bezier(0, 0.55, 0.45, 1)" });
      out.cancel();
      await backIn.finished;
    } catch {
      /* cancelled: the card unmounted mid-turn */
    } finally {
      turning.current = false;
      setFlipping(false);
    }
  };

  return { back, flipping, flipped, flip, turnRef };
}
