import { useEffect, useRef, useState } from "react";

/**
 * Smooths a loading flag so indicators do not flicker: it turns on only after
 * `delay` ms of continuous activity, then stays on for at least `minVisible` ms.
 */
export function useSteadyFlag(
  active: boolean,
  { delay = 400, minVisible = 400 }: { delay?: number; minVisible?: number } = {},
) {
  const [visible, setVisible] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    if (active === visible) return;
    const wait = active
      ? delay
      : Math.max(0, minVisible - (Date.now() - shownAt.current));
    const timer = window.setTimeout(() => {
      if (active) shownAt.current = Date.now();
      setVisible(active);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [active, delay, minVisible, visible]);

  return visible;
}
