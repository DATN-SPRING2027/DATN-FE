import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeSmoothSliceEnd,
  createSmoothDeltaQueue,
} from "./stream-smoother";

describe("AI Chat 60fps stream smoother", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("paces a bursty 200-char chunk smoothly across multiple frames instead of dumping in 1 pop", () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const emitted: string[] = [];
    const queue = createSmoothDeltaQueue({
      onEmit: (chunk) => emitted.push(chunk),
    });

    const burst =
      "Theo quyết định kiến trúc hiện hành ADR-003, khóa idempotency được lưu tối thiểu 72 giờ trong PostgreSQL [1] và trả về HTTP 409 khi payload khác nhau [2].";
    queue.enqueue(burst);

    // Must not dump entire 156-char burst in a single frame
    let frames = 0;
    while (rafCallbacks.length > 0 && frames < 30) {
      const next = rafCallbacks.shift()!;
      next(frames * 16.6);
      frames += 1;
    }

    expect(emitted.length).toBeGreaterThanOrEqual(5);
    expect(emitted[0].length).toBeLessThan(burst.length);
    expect(emitted.join("")).toBe(burst);
  });

  it("never splits an inline citation bracket token like [12] or [R1]", () => {
    const sample = "Hạn trả hàng [12] áp dụng cho Meridian.";
    const end = computeSmoothSliceEnd(sample);
    const left = sample.slice(0, end);
    // Should never leave an unbalanced `[` at the end of a slice
    const openCount = (left.match(/\[/g) ?? []).length;
    const closeCount = (left.match(/\]/g) ?? []).length;
    expect(openCount).toBe(closeCount);
  });

  it("flushes immediately on flushNow() and stops cleanly on cancel()", () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    const emitted: string[] = [];
    const queue = createSmoothDeltaQueue({
      onEmit: (chunk) => emitted.push(chunk),
    });
    queue.enqueue("Đoạn văn bản hoàn chỉnh [1].");
    queue.flushNow();
    expect(emitted.join("")).toBe("Đoạn văn bản hoàn chỉnh [1].");

    queue.enqueue("Không được hiển thị sau cancel");
    queue.cancel();
    while (rafCallbacks.length > 0) {
      rafCallbacks.shift()!(0);
    }
    expect(emitted.join("")).toBe("Đoạn văn bản hoàn chỉnh [1].");
  });

  it("emits immediately instead of stalling on paused requestAnimationFrame when browser tab is hidden", () => {
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 1);
    const hiddenDescriptor = Object.getOwnPropertyDescriptor(
      Document.prototype,
      "hidden",
    );
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });

    try {
      const emitted: string[] = [];
      const queue = createSmoothDeltaQueue({
        onEmit: (chunk) => emitted.push(chunk),
      });

      queue.enqueue("Background tab delta arrives smoothly.");
      expect(emitted.join("")).toBe("Background tab delta arrives smoothly.");
      expect(rafSpy).not.toHaveBeenCalled();
    } finally {
      if (hiddenDescriptor) {
        Object.defineProperty(document, "hidden", hiddenDescriptor);
      } else {
        delete (document as { hidden?: boolean }).hidden;
      }
    }
  });

  it("drains a pending rAF buffer immediately when switching to a hidden browser tab and resumes 60fps when visible again", () => {
    let hidden = false;
    const hiddenDescriptor = Object.getOwnPropertyDescriptor(
      Document.prototype,
      "hidden",
    );
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });

    const rafCallbacks: FrameRequestCallback[] = [];
    const cancelSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation(() => {});
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    try {
      const emitted: string[] = [];
      const queue = createSmoothDeltaQueue({
        onEmit: (chunk) => emitted.push(chunk),
      });

      // Tab is visible: schedules rAF
      queue.enqueue("Queued chunk before switching browser tab.");
      expect(emitted).toHaveLength(0);
      expect(rafCallbacks).toHaveLength(1);

      // User switches to another browser tab -> visibilitychange fires with hidden=true
      hidden = true;
      document.dispatchEvent(new Event("visibilitychange"));

      expect(cancelSpy).toHaveBeenCalledWith(1);
      expect(emitted.join("")).toBe("Queued chunk before switching browser tab.");

      // User returns to the browser tab -> resumes normal 60fps rAF pacing
      hidden = false;
      document.dispatchEvent(new Event("visibilitychange"));
      queue.enqueue("New chunk after returning to visible tab.");
      expect(rafCallbacks).toHaveLength(2);
    } finally {
      if (hiddenDescriptor) {
        Object.defineProperty(document, "hidden", hiddenDescriptor);
      } else {
        delete (document as { hidden?: boolean }).hidden;
      }
    }
  });
});
