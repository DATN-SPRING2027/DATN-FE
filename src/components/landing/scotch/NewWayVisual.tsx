"use client";

import { useEffect, useRef } from "react";
import ReferenceImage from "./ReferenceImage";
import styles from "./scotch.module.css";

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

interface NewWayVisualProps {
  alt: string;
}

export default function NewWayVisual({ alt }: NewWayVisualProps) {
  const containerRef = useRef<HTMLDivElement>(null);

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

    const applyTransform = () => {
      const el = containerRef.current;
      if (!el) return;
      if (isReduced) {
        el.style.transform = "";
        el.style.opacity = "";
        return;
      }
      const normalizedP = Math.min(1, currentProgress * 2);
      const translateX = lerp(120, 0, normalizedP);
      const scale = lerp(0.94, 1.0, normalizedP);
      const opacity = lerp(0.85, 1.0, normalizedP);
      el.style.transform = `translate3d(${translateX.toFixed(2)}px, 0, 0) scale(${scale.toFixed(3)})`;
      el.style.opacity = opacity.toFixed(2);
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
      const delta = targetProgress - currentProgress;
      if (Math.abs(delta) <= 0.0005) {
        currentProgress = targetProgress;
        applyTransform();
        return;
      }
      currentProgress += delta * 0.14;
      applyTransform();
      rafId = requestAnimationFrame(step);
    };

    const scheduleFrame = () => {
      if (isReduced || !isInView || rafId !== 0) return;
      rafId = requestAnimationFrame(step);
    };

    const updateScrollTarget = () => {
      if (isReduced || !isInView) return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 1;
      const start = viewportHeight * 0.75;
      const totalDistance = Math.max(rect.height + start, 1);
      const rawProgress = (start - rect.top) / totalDistance;
      targetProgress = Math.max(0, Math.min(1, rawProgress));
      scheduleFrame();
    };

    const onPreferenceChange = (e: MediaQueryListEvent) => {
      isReduced = e.matches;
      if (isReduced) {
        stopLoop();
        applyTransform();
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

    return () => {
      stopLoop();
      observer?.disconnect();
      window.removeEventListener("scroll", updateScrollTarget);
      window.removeEventListener("resize", updateScrollTarget);
      preference?.removeEventListener?.("change", onPreferenceChange);
    };
  }, []);

  return (
    <div ref={containerRef} className={styles.newArtWrapper}>
      <div className={styles.newArtFloating}>
        <ReferenceImage
          file="connected-workspace.svg"
          width={2661}
          height={1699}
          className={styles.newArt}
          sizes="(max-width: 1000px) 100vw, 900px"
          alt={alt}
        />
      </div>
    </div>
  );
}
