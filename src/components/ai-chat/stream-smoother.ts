/**
 * Adaptive 60fps token stream smoother for AI Chat.
 *
 * Prevents jarring multi-line pops when upstream SSE/TCP packets arrive in bursts,
 * while staying tightly caught up to live token arrival and never splitting
 * UTF-16 surrogate pairs or inline citation brackets like `[12]` / `[R1]`.
 *
 * Background browser tab resilience: browsers throttle/pause `requestAnimationFrame`
 * whenever `document.hidden === true`. In hidden tabs (or when transitioning from
 * visible -> hidden mid-buffer), queued deltas emit immediately instead of stalling.
 */

export interface SmoothDeltaQueue {
  enqueue: (text: string) => void;
  flushNow: () => void;
  cancel: () => void;
}

export interface SmoothDeltaQueueOptions {
  onEmit: (chunk: string) => void;
  shouldContinue?: () => boolean;
  onRafHandleChange?: (rafId: number | null) => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isDocumentHidden(): boolean {
  return typeof document !== "undefined" && document.hidden === true;
}

/**
 * Compute a visually smooth slice boundary from `pending` that:
 * 1. Drains small buffers at a fluent reading pace (6-10 chars/frame @ 60fps).
 * 2. Scales proportionally on larger bursts (`ceil(len / 5)`) so UI catches up
 *    rapidly without a sudden full-paragraph pop.
 * 3. Never splits a UTF-16 surrogate pair or an inline citation `[12]`/`[R1]`.
 */
export function computeSmoothSliceEnd(pending: string): number {
  const total = pending.length;
  if (total <= 6) return total;

  let end = total <= 24 ? 6 : Math.max(8, Math.ceil(total / 5));
  if (end >= total) return total;

  // Never split a UTF-16 high surrogate from its low surrogate
  const lastCode = pending.charCodeAt(end - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff && end < total) {
    end += 1;
  }

  // Avoid cutting right inside a short inline citation token like `[12]` or `[R1]`
  const openBracket = pending.lastIndexOf("[", end - 1);
  if (openBracket !== -1 && end - openBracket <= 8) {
    const closeBracket = pending.indexOf("]", openBracket);
    if (
      closeBracket !== -1 &&
      closeBracket >= end &&
      closeBracket - openBracket <= 8
    ) {
      end = closeBracket + 1;
    }
  }

  // Prefer snapping forward up to +4 chars to a whitespace boundary for crisp word cadence
  if (end < total) {
    const maxLook = Math.min(total, end + 4);
    for (let i = end; i < maxLook; i += 1) {
      const ch = pending[i];
      if (ch === " " || ch === "\n") {
        end = i + 1;
        break;
      }
    }
  }

  return Math.min(total, Math.max(1, end));
}

export function createSmoothDeltaQueue(
  options: SmoothDeltaQueueOptions,
): SmoothDeltaQueue {
  const { onEmit, shouldContinue, onRafHandleChange } = options;
  let pending = "";
  let rafId: number | null = null;
  let visibilityListenerAttached = false;

  const setRaf = (next: number | null) => {
    rafId = next;
    onRafHandleChange?.(next);
  };

  const flushImmediate = () => {
    if (!pending) return;
    const all = pending;
    pending = "";
    if (!shouldContinue || shouldContinue()) {
      onEmit(all);
    }
  };

  const handleVisibilityChange = () => {
    if (!isDocumentHidden()) return;
    cancelFrame();
    flushImmediate();
  };

  const attachVisibilityListener = () => {
    if (visibilityListenerAttached || typeof document === "undefined") return;
    document.addEventListener("visibilitychange", handleVisibilityChange);
    visibilityListenerAttached = true;
  };

  const detachVisibilityListener = () => {
    if (!visibilityListenerAttached || typeof document === "undefined") return;
    document.removeEventListener("visibilitychange", handleVisibilityChange);
    visibilityListenerAttached = false;
  };

  const cancelFrame = () => {
    if (rafId !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafId);
      setRaf(null);
    }
    detachVisibilityListener();
  };

  const scheduleTick = () => {
    if (rafId !== null || !pending) return;
    if (
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function" ||
      prefersReducedMotion() ||
      isDocumentHidden()
    ) {
      flushImmediate();
      return;
    }

    attachVisibilityListener();
    const handle = window.requestAnimationFrame(() => {
      setRaf(null);
      if (shouldContinue && !shouldContinue()) {
        pending = "";
        detachVisibilityListener();
        return;
      }
      if (!pending) {
        detachVisibilityListener();
        return;
      }
      const sliceEnd = computeSmoothSliceEnd(pending);
      const chunk = pending.slice(0, sliceEnd);
      pending = pending.slice(sliceEnd);
      onEmit(chunk);
      if (pending) {
        scheduleTick();
      } else {
        detachVisibilityListener();
      }
    });
    setRaf(handle);
  };

  return {
    enqueue(text: string) {
      if (!text) return;
      pending += text;
      scheduleTick();
    },
    flushNow() {
      cancelFrame();
      flushImmediate();
    },
    cancel() {
      cancelFrame();
      pending = "";
    },
  };
}
