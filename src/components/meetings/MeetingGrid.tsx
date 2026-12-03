"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeftIcon, ChevronRightIcon } from "@/icons";
import MeetingPresentation from "./MeetingPresentation";
import {
  meetingGridCapacity,
  meetingPage,
  planMeetingGrid,
} from "./grid-layout";

export function useMeetingGrid(
  total: number,
  focused: boolean,
  presentation = false,
) {
  const ref = useRef<HTMLDivElement>(null);
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [requestedPage, setPage] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = (width: number, height: number) =>
      setBounds((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      );
    const rect = element.getBoundingClientRect();
    update(rect.width, rect.height);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) update(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // The pager has a fixed row so page counts cannot create a resize feedback loop.
  const gridHeight = Math.max(0, bounds.height - 48);
  const thumbnailHeight = Math.min(
    presentation ? 88 : 112,
    Math.max(56, gridHeight * 0.23),
    gridHeight * 0.4,
  );
  // Decide from the original thumbnail: 60px caption + 64px dock controls + 20px spacing.
  // The resulting name-row geometry must not toggle camera mode on the next render.
  const namesOnly = presentation && bounds.height < thumbnailHeight + 144;
  const availableWidth = Math.max(
    0,
    // The name dock leaves 60px at the start for a 44px fullscreen control.
    bounds.width - (presentation ? (namesOnly ? 88 : 40) : 0),
  );
  const capacity = focused
    ? Math.max(
        1,
        Math.min(
          6,
          Math.floor(
            (availableWidth + 12) /
              ((presentation && availableWidth < 600 ? 140 : 160) + 12),
          ),
        ),
      )
    : meetingGridCapacity(bounds.width, gridHeight);
  const pagination = meetingPage(total, capacity, requestedPage);
  // Persist a clamp, so a departing final page cannot reappear after someone joins.
  if (requestedPage !== pagination.page) setPage(pagination.page);
  const count = pagination.end - pagination.start;
  const nameWidth = Math.max(
    0,
    (availableWidth - 12 * (capacity - 1)) / capacity,
  );
  const plan = namesOnly
    ? {
        tiles: Array.from({ length: count }, (_, index) => ({
          x: index * (nameWidth + 12),
          y: 0,
          width: nameWidth,
          height: 20,
        })),
        rows: count ? 1 : 0,
        columns: count ? capacity : 0,
        rowSizes: count ? [count] : [],
      }
    : planMeetingGrid(
        count,
        availableWidth,
        focused ? thumbnailHeight : gridHeight,
        12,
        total > capacity ? capacity : undefined,
      );
  return {
    ref,
    bounds,
    gridHeight,
    thumbnailHeight,
    namesOnly,
    plan,
    total,
    ...pagination,
    setPage,
  };
}

export type MeetingGridModel = ReturnType<typeof useMeetingGrid>;

export default function MeetingGrid({
  model,
  identities,
  renderTile,
  focus,
  presentation = false,
  presentationKey,
  onMembersVisibilityChange,
}: {
  model: MeetingGridModel;
  identities: string[];
  renderTile: (identity: string) => ReactNode;
  focus?: ReactNode;
  presentation?: boolean;
  presentationKey?: string;
  onMembersVisibilityChange?: (visible: boolean) => void;
}) {
  const t = useTranslations("meetings");
  const { ref, plan, page, pages, start, end, setPage, thumbnailHeight } =
    model;
  const insetX =
    presentation && plan.tiles.length
      ? Math.min(...plan.tiles.map((tile) => tile.x))
      : 0;
  const insetY =
    presentation && plan.tiles.length
      ? Math.min(...plan.tiles.map((tile) => tile.y))
      : 0;
  const membersWidth = presentation
    ? Math.max(0, ...plan.tiles.map((tile) => tile.x + tile.width - insetX))
    : model.bounds.width;
  const membersHeight = presentation
    ? Math.max(0, ...plan.tiles.map((tile) => tile.y + tile.height - insetY))
    : thumbnailHeight;
  const members = (
    <div
      className={`relative mx-auto min-h-0 w-full ${focus ? "shrink-0" : "flex-1"}`}
      style={
        focus
          ? {
              height: model.total ? membersHeight : 0,
              ...(presentation ? { width: membersWidth } : {}),
            }
          : undefined
      }
      data-grid-rows={plan.rows}
      data-grid-columns={plan.columns}
    >
      {identities.map((identity, index) => {
        const tile = plan.tiles[index];
        return (
          tile && (
            <div
              key={identity}
              data-grid-tile={identity}
              className="absolute"
              style={{
                insetInlineStart: tile.x - insetX,
                top: tile.y - insetY,
                width: tile.width,
                height: tile.height,
              }}
            >
              {renderTile(identity)}
            </div>
          )
        );
      })}
      {!identities.length && !focus && (
        <p
          role="status"
          className="flex h-full items-center justify-center text-sm text-gray-500 dark:text-gray-400"
        >
          {t("connecting")}
        </p>
      )}
    </div>
  );
  const navigation = (!focus || model.total > 0) && (
    <nav
      aria-label={t("gridPagination")}
      className={`flex items-center justify-between gap-2 text-xs text-gray-600 dark:text-gray-300 ${presentation ? "h-11 min-w-0 flex-1" : "h-12 shrink-0"}`}
    >
      <span
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={presentation ? "sr-only" : undefined}
      >
        {t("gridRange", {
          start: end ? start + 1 : 0,
          end,
          total: model.total,
        })}
      </span>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label={t("gridPrevious")}
          disabled={page === 0}
          onClick={() => setPage(page - 1)}
          className="flex size-11 items-center justify-center rounded-lg hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-30 dark:hover:bg-gray-800"
        >
          <ChevronLeftIcon className="size-4 rtl:rotate-180" />
        </button>
        <span className="min-w-10 text-center tabular-nums">
          {t("gridPage", { page: page + 1, pages })}
        </span>
        <button
          type="button"
          aria-label={t("gridNext")}
          disabled={page + 1 >= pages}
          onClick={() => setPage(page + 1)}
          className="flex size-11 items-center justify-center rounded-lg hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-30 dark:hover:bg-gray-800"
        >
          <ChevronRightIcon className="size-4 rtl:rotate-180" />
        </button>
      </div>
    </nav>
  );
  return (
    <div
      ref={ref}
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
      data-meeting-grid
    >
      {presentation && focus ? (
        <MeetingPresentation
          key={presentationKey}
          containerRef={ref}
          count={model.total}
          members={members}
          membersWidth={membersWidth}
          membersHeight={membersHeight}
          stageWidth={model.bounds.width}
          stageHeight={model.bounds.height}
          namesOnly={model.namesOnly}
          navigation={pages > 1 ? navigation : undefined}
          onMembersVisibilityChange={onMembersVisibilityChange}
        >
          {focus}
        </MeetingPresentation>
      ) : (
        <>
          {focus && (
            <div className="flex min-h-0 flex-1 items-center justify-center pb-3">
              {focus}
            </div>
          )}
          {members}
          {navigation}
        </>
      )}
    </div>
  );
}
