"use client";

import { useEffect, useRef } from "react";
import ReferenceImage from "./ReferenceImage";
import styles from "./scotch.module.css";

// Scotch motion choreography
const DESKTOP_CONFIGS = [
  { file: "scattered-note.svg", width: 496, height: 552, x: [0, -250], y: [0, -150], rotate: [4, 50], scale: [1, 0.85] },
  { file: "scattered-message.svg", width: 397, height: 250, x: [0, -190], y: [0, -100], rotate: [0, -10], scale: [1, 1.15] },
  { file: "scattered-checklist.svg", width: 499, height: 545, x: [0, -255], y: [0, -150], rotate: [1.85, -40], scale: [1, 0.9] },
  { file: "scattered-right.svg", width: 855, height: 1744, x: [0, 350], y: [0, -40], rotate: [0, 20], scale: [1, 0.75] },
] as const;

const MOBILE_CONFIGS = [
  { file: "scattered-left.svg", width: 375, height: 911, x: [0, -60], y: [0, -35], rotate: [0, -6] },
  { file: "scattered-right.svg", width: 462, height: 1122, x: [0, 60], y: [0, -25], rotate: [0, 6] },
] as const;

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

export default function OldWayDecorations({
  variant = "desktop",
}: {
  variant?: "desktop" | "mobile";
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const preference =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    let rafId = 0;
    let isReduced = Boolean(preference?.matches);
    let isInView = false;
    let targetProgress = 0;
    let currentProgress = 0;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let currentMouseX = 0;
    let currentMouseY = 0;

    const resetTransforms = () => {
      for (const el of cardRefs.current) {
        if (el) el.style.transform = "";
      }
    };

    const applyTransforms = () => {
      if (isReduced) {
        resetTransforms();
        return;
      }

      if (variant === "mobile") {
        MOBILE_CONFIGS.forEach((item, index) => {
          const el = cardRefs.current[index];
          if (!el) return;
          const x = lerp(item.x[0], item.x[1], currentProgress);
          const y = lerp(item.y[0], item.y[1], currentProgress);
          const rot = lerp(item.rotate[0], item.rotate[1], currentProgress);
          el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
        });
        return;
      }

      DESKTOP_CONFIGS.forEach((item, index) => {
        const el = cardRefs.current[index];
        if (!el) return;
        const mouseMultiplier = (index % 2 === 0 ? 1 : -1) * (10 + index * 4);
        const x = lerp(item.x[0], item.x[1], currentProgress) + currentMouseX * mouseMultiplier;
        const y = lerp(item.y[0], item.y[1], currentProgress) + currentMouseY * mouseMultiplier;
        const rot = lerp(item.rotate[0], item.rotate[1], currentProgress);
        const scale = lerp(item.scale[0], item.scale[1], currentProgress);
        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
      });
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const step = () => {
      rafId = 0;
      if (isReduced || !isInView) return;

      const pDelta = targetProgress - currentProgress;
      const mxDelta = variant === "desktop" ? targetMouseX - currentMouseX : 0;
      const myDelta = variant === "desktop" ? targetMouseY - currentMouseY : 0;

      const settled =
        Math.abs(pDelta) <= 0.0005 &&
        Math.abs(mxDelta) <= 0.001 &&
        Math.abs(myDelta) <= 0.001;

      if (settled) {
        currentProgress = targetProgress;
        currentMouseX = targetMouseX;
        currentMouseY = targetMouseY;
        applyTransforms();
        return;
      }

      currentProgress += pDelta * 0.14;
      currentMouseX += mxDelta * 0.16;
      currentMouseY += myDelta * 0.16;
      applyTransforms();
      rafId = requestAnimationFrame(step);
    };

    const scheduleFrame = () => {
      if (isReduced || !isInView || rafId !== 0) return;
      rafId = requestAnimationFrame(step);
    };

    const updateScrollTarget = () => {
      if (isReduced || !isInView) return;
      const host = containerRef.current;
      if (!host || host.offsetParent === null) return;
      const container = host.closest("section") || host.parentElement || host;
      const rect = container.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 1;
      const start = viewportHeight * 0.75;
      const totalDistance = Math.max(rect.height + start, 1);
      const rawProgress = (start - rect.top) / totalDistance;
      targetProgress = Math.max(0, Math.min(1, rawProgress));
      scheduleFrame();
    };

    const onMouseMove = (e: MouseEvent) => {
      if (variant !== "desktop" || isReduced || !isInView) return;
      const host = containerRef.current;
      if (!host || host.offsetParent === null) return;
      const cx = Math.max(window.innerWidth / 2, 1);
      const cy = Math.max(window.innerHeight / 2, 1);
      targetMouseX = (e.clientX - cx) / cx;
      targetMouseY = (e.clientY - cy) / cy;
      scheduleFrame();
    };

    const onPreferenceChange = (e: MediaQueryListEvent) => {
      isReduced = e.matches;
      if (isReduced) {
        stopLoop();
        resetTransforms();
      } else if (isInView) {
        updateScrollTarget();
      }
    };

    const observer =
      typeof IntersectionObserver !== "undefined" && containerRef.current
        ? new IntersectionObserver(
            ([entry]) => {
              isInView = entry.isIntersecting;
              if (!isInView) {
                stopLoop();
              } else {
                updateScrollTarget();
              }
            },
            { rootMargin: "200px 0px" },
          )
        : null;

    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }

    preference?.addEventListener?.("change", onPreferenceChange);
    window.addEventListener("scroll", updateScrollTarget, { passive: true });
    window.addEventListener("resize", updateScrollTarget, { passive: true });
    if (variant === "desktop") {
      window.addEventListener("mousemove", onMouseMove, { passive: true });
    }

    return () => {
      stopLoop();
      observer?.disconnect();
      window.removeEventListener("scroll", updateScrollTarget);
      window.removeEventListener("resize", updateScrollTarget);
      if (variant === "desktop") {
        window.removeEventListener("mousemove", onMouseMove);
      }
      preference?.removeEventListener?.("change", onPreferenceChange);
    };
  }, [variant]);

  if (variant === "mobile") {
    return (
      <div
        ref={containerRef}
        className={styles.mobileOldArt}
        aria-hidden="true"
      >
        {MOBILE_CONFIGS.map((item, index) => (
          <div
            key={item.file}
            ref={(el) => {
              cardRefs.current[index] = el;
            }}
            className={`${styles.mobileArtCard} ${styles[`mobileArtCard${index}`]}`}
          >
            <div className={styles[`floatingInner${index}`]}>
              <ReferenceImage
                file={item.file}
                width={item.width}
                height={item.height}
                className={styles.mobileArtImg}
              />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={styles.oldDecorations}
      aria-hidden="true"
    >
      {DESKTOP_CONFIGS.map((item, index) => (
        <div
          key={item.file}
          ref={(el) => {
            cardRefs.current[index] = el;
          }}
          className={`${styles.decorationCard} ${styles[`decorationCard${index}`]}`}
        >
          <div className={styles[`floatingInner${index}`]}>
            <ReferenceImage
              file={item.file}
              width={item.width}
              height={item.height}
              className={styles.decorationImg}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
