"use client";

import { useEffect, useRef } from "react";
import ReferenceImage from "./ReferenceImage";
import styles from "./scotch.module.css";

function lerp(start: number, end: number, t: number): number {
  return start + (end - start) * t;
}

export default function HeroDecorations() {
  const containerRef = useRef<HTMLDivElement>(null);
  const leftRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const preference =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    let rafId = 0;
    let isReduced = Boolean(preference?.matches);
    let isInView = true;
    let targetProgress = 0;
    let currentProgress = 0;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let currentMouseX = 0;
    let currentMouseY = 0;

    const resetTransforms = () => {
      if (leftRef.current) leftRef.current.style.transform = "";
      if (rightRef.current) rightRef.current.style.transform = "";
    };

    const applyTransforms = () => {
      if (isReduced) {
        resetTransforms();
        return;
      }
      const leftX = lerp(0, -60, currentProgress) + currentMouseX * -12;
      const leftY = lerp(0, -140, currentProgress) + currentMouseY * -10;
      const leftRotate = lerp(0, -6, currentProgress);

      const rightX = lerp(0, 70, currentProgress) + currentMouseX * 15;
      const rightY = lerp(0, -110, currentProgress) + currentMouseY * 12;
      const rightRotate = lerp(0, 5, currentProgress);

      if (leftRef.current) {
        leftRef.current.style.transform = `translate3d(${leftX.toFixed(2)}px, ${leftY.toFixed(2)}px, 0) rotate(${leftRotate.toFixed(2)}deg)`;
      }
      if (rightRef.current) {
        rightRef.current.style.transform = `translate3d(${rightX.toFixed(2)}px, ${rightY.toFixed(2)}px, 0) rotate(${rightRotate.toFixed(2)}deg)`;
      }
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
      const mxDelta = targetMouseX - currentMouseX;
      const myDelta = targetMouseY - currentMouseY;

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
      if (isReduced) return;
      const host = containerRef.current;
      if (!host || host.offsetParent === null) return;
      const container = host.closest("section") || host.parentElement || host;
      const rect = container.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 1;
      const totalDistance = Math.max(rect.height + viewportHeight * 0.5, 1);
      const rawProgress = -rect.top / totalDistance;
      targetProgress = Math.max(0, Math.min(1, rawProgress));
      scheduleFrame();
    };

    const onMouseMove = (e: MouseEvent) => {
      if (isReduced || !isInView) return;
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
      } else {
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
            { rootMargin: "150px 0px" },
          )
        : null;

    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }

    preference?.addEventListener?.("change", onPreferenceChange);
    if (!isReduced) {
      updateScrollTarget();
    }

    window.addEventListener("scroll", updateScrollTarget, { passive: true });
    window.addEventListener("resize", updateScrollTarget, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });

    return () => {
      stopLoop();
      observer?.disconnect();
      window.removeEventListener("scroll", updateScrollTarget);
      window.removeEventListener("resize", updateScrollTarget);
      window.removeEventListener("mousemove", onMouseMove);
      preference?.removeEventListener?.("change", onPreferenceChange);
    };
  }, []);

  return (
    <div ref={containerRef} className={styles.heroDecorations} aria-hidden="true">
      <div ref={leftRef} className={styles.heroDecLeft}>
        <div className={styles.heroFloatingLeft}>
          <ReferenceImage
            file="knowledge-left.svg"
            width={1306}
            height={1595}
            loading="eager"
            className={styles.heroDecImg}
          />
        </div>
      </div>
      <div ref={rightRef} className={styles.heroDecRight}>
        <div className={styles.heroFloatingRight}>
          <ReferenceImage
            file="knowledge-right.svg"
            width={1494}
            height={1844}
            loading="eager"
            className={styles.heroDecImg}
          />
        </div>
      </div>
    </div>
  );
}
