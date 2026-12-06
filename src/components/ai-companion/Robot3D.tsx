"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";

export type RobotStatus = "idle" | "thinking" | "speaking" | "happy";

const Robot3DCanvas = dynamic(() => import("./Robot3DCanvas"), {
  ssr: false,
  loading: () => null,
});

export default function Robot3D({
  status = "idle",
  modelPath = "/models/robot.glb",
  interactiveMouse = true,
  activate3D = false,
  className = "",
}: {
  status?: RobotStatus;
  modelPath?: string;
  interactiveMouse?: boolean;
  activate3D?: boolean;
  className?: string;
}) {
  const [webglFailed, setWebglFailed] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const handleLoaded = useCallback(() => {
    setIsLoaded(true);
  }, []);

  const handleFailed = useCallback(() => {
    setWebglFailed(true);
  }, []);

  const shouldMountCanvas = activate3D && !webglFailed;

  return (
    <div
      data-testid="robot-3d-stage"
      data-status={status}
      className={`relative h-full w-full select-none ${className}`}
    >
      {shouldMountCanvas && (
        <Robot3DCanvas
          status={status}
          modelPath={modelPath}
          interactiveMouse={interactiveMouse}
          onLoaded={handleLoaded}
          onFailed={handleFailed}
        />
      )}

      {(!shouldMountCanvas || webglFailed || !isLoaded) && (
        <div
          data-testid="robot-3d-fallback"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
        >
          <div
            className={`relative flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-200/80 bg-gradient-to-b from-white to-brand-50/80 shadow-md transition-transform duration-300 sm:h-14 sm:w-14 dark:border-brand-500/30 dark:from-gray-800 dark:to-gray-900 ${
              status === "happy"
                ? "-translate-y-1.5 scale-105"
                : status === "thinking"
                  ? "animate-pulse"
                  : ""
            }`}
          >
            <div className="flex h-7 w-9 flex-col items-center justify-center rounded-lg bg-gray-900 px-1.5 sm:h-8 sm:w-10">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8] sm:h-2 sm:w-2" />
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8] sm:h-2 sm:w-2" />
              </div>
              <span
                className={`mt-1.5 rounded-full bg-sky-400 transition-all ${
                  status === "speaking"
                    ? "h-1.5 w-4"
                    : status === "happy"
                      ? "h-1 w-5"
                      : "h-0.5 w-3"
                }`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
