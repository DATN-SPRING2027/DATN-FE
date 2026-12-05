"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import useAmbientMotion from "../rylo/useAmbientMotion";
import styles from "./scotch.module.css";

export default function ProductVideo() {
  const t = useTranslations("landingScotch");
  const container = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { playing } = useAmbientMotion(container);
  const [shouldLoad, setShouldLoad] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (shouldLoad || typeof IntersectionObserver === "undefined") return;
    const element = container.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [shouldLoad]);

  const sourceReady = shouldLoad || playing;

  useEffect(() => {
    const element = video.current;
    if (!element || !sourceReady) return;
    if (playing && !failed) {
      if (element.readyState === 0) {
        element.load();
      }
      void element.play().catch(() => {});
    } else {
      element.pause();
    }
    return () => element.pause();
  }, [playing, failed, sourceReady]);

  return (
    <div ref={container} className={styles.videoFrame}>
      <video
        ref={video}
        width={1280}
        height={720}
        muted
        loop
        playsInline
        preload="none"
        poster="/videos/landing/developer-coding-poster.jpg"
        aria-label={t("videoAlt")}
        onError={() => setFailed(true)}
      >
        {sourceReady && (
          <source
            src="/videos/landing/developer-coding.mp4"
            type="video/mp4"
            onError={() => setFailed(true)}
          />
        )}
      </video>
      <span className={styles.footageCaption}>{t("footageLabel")}</span>
      {failed && (
        <div className={styles.videoError} role="status">
          <p>{t("videoError")}</p>
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setShouldLoad(true);
              video.current?.load();
            }}
          >
            {t("retry")}
          </button>
        </div>
      )}
    </div>
  );
}
