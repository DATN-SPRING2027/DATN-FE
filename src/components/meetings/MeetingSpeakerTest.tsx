"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { VolumeUpIcon } from "@/icons";

export default function MeetingSpeakerTest({
  deviceId = "",
  disabled = false,
}: {
  deviceId?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("meetings");
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef<{
    context: AudioContext;
    audio: HTMLAudioElement;
    oscillator: OscillatorNode;
    gain: GainNode;
    destination: MediaStreamAudioDestinationNode;
    started: boolean;
  } | null>(null);
  const generation = useRef(0);

  const stop = useCallback(() => {
    generation.current += 1;
    const current = active.current;
    active.current = null;
    if (!current) return;
    current.oscillator.onended = null;
    if (current.started) current.oscillator.stop();
    current.oscillator.disconnect();
    current.gain.disconnect();
    current.destination.disconnect();
    current.destination.stream.getTracks().forEach((track) => track.stop());
    current.audio.pause();
    current.audio.srcObject = null;
    if (current.context.state !== "closed") void current.context.close();
  }, []);
  useEffect(() => () => stop(), [stop]);

  const play = async () => {
    if (playing || disabled) return;
    stop();
    const currentGeneration = generation.current;
    setPlaying(true);
    setFailed(false);
    try {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const destination = context.createMediaStreamDestination();
      const audio = new Audio();
      active.current = {
        context,
        oscillator,
        gain,
        destination,
        audio,
        started: false,
      };
      oscillator.connect(gain);
      gain.connect(destination);
      oscillator.frequency.value = 440;
      gain.gain.setValueAtTime(0.12, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.65);
      audio.srcObject = destination.stream;
      if (deviceId && "setSinkId" in audio) await audio.setSinkId(deviceId);
      if (generation.current !== currentGeneration) return;
      await context.resume();
      if (generation.current !== currentGeneration) return;
      await audio.play();
      if (generation.current !== currentGeneration) return;
      oscillator.onended = () => {
        stop();
        setPlaying(false);
      };
      oscillator.start();
      if (active.current) active.current.started = true;
      oscillator.stop(context.currentTime + 0.7);
    } catch {
      if (generation.current === currentGeneration) {
        stop();
        setPlaying(false);
        setFailed(true);
      }
    }
  };

  return (
    <div className="mt-1">
      <button
        type="button"
        disabled={disabled || playing}
        onClick={() => void play()}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg px-1 text-sm font-medium text-brand-600 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-50 dark:text-brand-300 dark:hover:bg-brand-500/10 [@media(pointer:coarse)]:min-h-11"
      >
        <VolumeUpIcon className="size-4" />
        {t(playing ? "testingSpeaker" : "testSpeaker")}
      </button>
      {failed && (
        <p
          role="alert"
          className="mt-1 text-xs leading-5 text-error-700 dark:text-error-300"
        >
          {t("speakerTestFailed")}
        </p>
      )}
    </div>
  );
}
