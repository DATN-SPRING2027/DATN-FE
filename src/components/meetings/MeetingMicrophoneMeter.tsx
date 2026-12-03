"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

export default function MeetingMicrophoneMeter({
  track,
  enabled,
}: {
  track: MediaStreamTrack | null;
  enabled: boolean;
}) {
  const t = useTranslations("meetings");
  const meter = useRef<HTMLMeterElement>(null);
  const status = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = meter.current;
    const label = status.current;
    if (!element || !label) return;
    element.value = 0;
    if (!enabled || !track) {
      label.textContent = t("microphoneOff");
      return;
    }
    if (typeof AudioContext === "undefined") {
      label.textContent = t("meterUnavailable");
      return;
    }
    let context: AudioContext | undefined;
    let input: MediaStreamAudioSourceNode | undefined;
    let analyser: AnalyserNode | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    try {
      context = new AudioContext();
      analyser = context.createAnalyser();
      analyser.fftSize = 256;
      input = context.createMediaStreamSource(new MediaStream([track]));
      input.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      label.textContent = t("speakToTest");
      const measure = () => {
        analyser!.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(
          samples.reduce((sum, value) => sum + value * value, 0) /
            samples.length,
        );
        element.value = Math.min(1, rms * 5);
      };
      timer = setInterval(measure, 120);
      void context.resume().catch(() => {
        label.textContent = t("meterUnavailable");
      });
    } catch {
      label.textContent = t("meterUnavailable");
    }
    return () => {
      if (timer) clearInterval(timer);
      input?.disconnect();
      analyser?.disconnect();
      if (context && context.state !== "closed") void context.close();
      element.value = 0;
    };
  }, [track, enabled, t]);

  return (
    <div className="mt-3 flex items-center gap-3">
      <meter
        ref={meter}
        min={0}
        max={1}
        value={0}
        aria-label={t("inputLevel")}
        className="h-2 w-28 shrink-0 overflow-hidden rounded-full accent-brand-600 [&::-webkit-meter-bar]:rounded-full [&::-webkit-meter-bar]:border-0 [&::-webkit-meter-bar]:bg-gray-200 dark:[&::-webkit-meter-bar]:bg-gray-700 [&::-webkit-meter-optimum-value]:bg-brand-600 dark:[&::-webkit-meter-optimum-value]:bg-brand-300"
      />
      <span
        ref={status}
        className="text-xs leading-5 text-gray-500 dark:text-gray-400"
      >
        {t(enabled ? "speakToTest" : "microphoneOff")}
      </span>
    </div>
  );
}
