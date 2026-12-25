"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import {
  hasBackgroundActivity,
  subscribeToBackgroundActivity,
} from "./backgroundActivity";
import { useSteadyFlag } from "./useSteadyFlag";

/** One thin bar for every background refresh. Fixed, so it never shifts layout. */
export default function TopActivityBar() {
  const t = useTranslations("common");
  const active = useSyncExternalStore(
    subscribeToBackgroundActivity,
    hasBackgroundActivity,
    () => false,
  );
  const visible = useSteadyFlag(active);

  return (
    <div
      role="status"
      data-slot="top-activity-bar"
      data-visible={visible}
      className={`pointer-events-none fixed inset-x-0 top-0 z-999999 h-0.5 overflow-hidden transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
    >
      {visible && (
        <>
          <span className="sr-only">{t("updating")}</span>
          <span
            aria-hidden="true"
            className="continuum-activity-bar block h-full w-full bg-brand-500 dark:bg-brand-400"
          />
        </>
      )}
    </div>
  );
}
