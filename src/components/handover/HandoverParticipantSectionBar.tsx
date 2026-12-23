"use client";

import { useTranslations } from "next-intl";
import {
  getAllowedHandoverSections,
  type HandoverParticipantSection,
} from "./handover-section-nav";

export interface HandoverSectionCounts {
  tasks: number;
  notes: number;
  pendingChecklist: number;
  missingNotes: number;
  sources: number;
  openQuestions: number;
  understoodItems: number;
  totalItems: number;
  notesReadyCount: number;
  totalTasks: number;
}

/**
 * Compact mobile/tablet section bar (hidden on xl+ desktop where AppSidebar
 * already displays the expanded "Bàn giao ⌄" dropdown tree).
 */
export function HandoverParticipantSectionBar({
  role,
  published,
  showCopilot = false,
  activeSection,
  counts,
  onSelectSection,
}: {
  role: "DEPARTING" | "SUCCESSOR";
  published: boolean;
  showCopilot?: boolean;
  activeSection: HandoverParticipantSection;
  counts: HandoverSectionCounts;
  onSelectSection: (section: HandoverParticipantSection) => void;
}) {
  const t = useTranslations("handover.participant");
  const tCopilot = useTranslations("handoverCopilot");
  const isSuccessor = role === "SUCCESSOR";
  const sections = getAllowedHandoverSections(role, published, showCopilot);

  return (
    <nav
      aria-label={t("sectionNavAria")}
      className="min-w-0 rounded-xl border border-gray-200/90 bg-white p-1 shadow-theme-xs xl:hidden dark:border-gray-800 dark:bg-gray-900"
    >
      <div
        role="tablist"
        aria-label={t("sectionNavAria")}
        className="no-scrollbar flex items-center gap-1 overflow-x-auto"
      >
        {sections.map((section) => {
          const isActive = activeSection === section;
          const label =
            section === "overview"
              ? t("sectionTabs.overview")
              : section === "copilot"
                ? tCopilot("workspaceTab.label")
                : section === "tasks"
                  ? t(
                      isSuccessor
                        ? "sectionTabs.tasksSuccessor"
                        : "sectionTabs.tasksDeparting",
                    )
                  : section === "notes"
                    ? t("sectionTabs.notes")
                    : section === "sources"
                      ? t(
                          isSuccessor
                            ? "sectionTabs.sourcesSuccessor"
                            : "sectionTabs.sourcesDeparting",
                        )
                      : t(
                          isSuccessor
                            ? "sectionTabs.qaSuccessor"
                            : "sectionTabs.qaDeparting",
                        );

          let badgeText: string | null = null;
          let badgeTone: "neutral" | "warning" = "neutral";

          if (section === "tasks") {
            if (!isSuccessor && counts.missingNotes > 0) {
              badgeText = String(counts.missingNotes);
              badgeTone = "warning";
            } else if (counts.tasks > 0) {
              badgeText = String(counts.tasks);
            }
          } else if (section === "notes") {
            if (counts.pendingChecklist > 0) {
              badgeText = String(counts.pendingChecklist);
              badgeTone = "warning";
            } else if (counts.notes > 0) {
              badgeText = String(counts.notes);
            }
          } else if (section === "sources" && counts.sources > 0) {
            badgeText = String(counts.sources);
          } else if (section === "qa" && counts.openQuestions > 0) {
            badgeText = String(counts.openQuestions);
            badgeTone = "warning";
          }

          return (
            <button
              key={section}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectSection(section)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
                isActive
                  ? "bg-gray-900 font-semibold text-white dark:bg-white dark:text-gray-950"
                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100"
              }`}
            >
              <span>{label}</span>
              {badgeText && (
                <span
                  className={`inline-flex min-w-[1.2rem] items-center justify-center rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                    badgeTone === "warning"
                      ? "bg-warning-100 text-warning-800 dark:bg-warning-500/20 dark:text-warning-300"
                      : isActive
                        ? "bg-white/15 text-white dark:bg-gray-900/15 dark:text-gray-900"
                        : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300"
                  }`}
                >
                  {badgeText}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Icon-free, tech-minimalist metric entry grid (Linear / Vercel aesthetic).
 * Clicking any card jumps directly to its focused sub-page.
 */
export function HandoverQuickAccessHub({
  role,
  published,
  showCopilot = false,
  counts,
  onSelectSection,
}: {
  role: "DEPARTING" | "SUCCESSOR";
  published: boolean;
  showCopilot?: boolean;
  counts: HandoverSectionCounts;
  onSelectSection: (section: HandoverParticipantSection) => void;
}) {
  const t = useTranslations("handover.participant");
  const tCopilot = useTranslations("handoverCopilot");
  const isSuccessor = role === "SUCCESSOR";

  type TechStatCard = {
    code: string;
    section: HandoverParticipantSection;
    title: string;
    value: string;
    unit: string;
    hint: string;
    attention: boolean;
  };

  const copilotCard: TechStatCard | null = showCopilot
    ? {
        code: "AI",
        section: "copilot",
        title: tCopilot("workspaceTab.label"),
        value: "AI",
        unit: tCopilot("badgeAdvisory"),
        hint: tCopilot("workspaceTab.hubHint"),
        attention: false,
      }
    : null;

  const cards: TechStatCard[] = [
    ...(copilotCard ? [copilotCard] : []),
    ...(isSuccessor
      ? [
          {
            code: "01",
            section: "tasks" as const,
            title: t("hubCardTasksTitle"),
            value: String(counts.tasks),
            unit: t("overviewUnitTasks"),
            hint: t("hubCardTasksHint"),
            attention: false,
          },
          {
            code: "02",
            section: "notes" as const,
            title: t("hubCardNotesTitle"),
            value:
              counts.totalItems > 0
                ? `${counts.understoodItems}/${counts.totalItems}`
                : String(counts.notes),
            unit:
              counts.totalItems > 0
                ? t("overviewUnitUnderstood")
                : t("overviewUnitNotes"),
            hint: t("hubCardNotesHint"),
            attention: counts.pendingChecklist > 0,
          },
          {
            code: "03",
            section: "sources" as const,
            title: t("hubCardSourcesTitle"),
            value: String(counts.sources),
            unit: t("overviewUnitSources"),
            hint: t("hubCardSourcesHint"),
            attention: false,
          },
          ...(published
            ? [
                {
                  code: "04",
                  section: "qa" as const,
                  title: t("hubCardQaTitle"),
                  value: String(counts.openQuestions),
                  unit: t("overviewUnitOpenQuestions"),
                  hint: t("hubCardQaHint"),
                  attention: counts.openQuestions > 0,
                },
              ]
            : []),
        ]
      : [
          {
            code: "01",
            section: "tasks" as const,
            title: t("hubCardDepartingTasksTitle"),
            value: `${counts.notesReadyCount}/${counts.totalTasks}`,
            unit: t("overviewUnitNoted"),
            hint: t("hubCardDepartingTasksHint"),
            attention: counts.missingNotes > 0,
          },
          {
            code: "02",
            section: "sources" as const,
            title: t("hubCardSourcesTitle"),
            value: String(counts.sources),
            unit: t("overviewUnitSources"),
            hint: t("hubCardDepartingSourcesHint"),
            attention: false,
          },
          ...(published
            ? [
                {
                  code: "03",
                  section: "qa" as const,
                  title: t("hubCardDepartingQaTitle"),
                  value: String(counts.openQuestions),
                  unit: t("overviewUnitOpenQuestions"),
                  hint: t("hubCardDepartingQaHint"),
                  attention: counts.openQuestions > 0,
                },
              ]
            : []),
        ]),
  ];

  return (
    <section
      aria-label={t(isSuccessor ? "hubAriaSuccessor" : "hubAriaDeparting")}
      className={`grid min-w-0 gap-3.5 ${
        cards.length >= 5
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
          : cards.length === 4
            ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
            : cards.length === 3
              ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
              : "grid-cols-1 sm:grid-cols-2"
      }`}
    >
      {cards.map((card) => (
        <button
          key={card.section}
          type="button"
          onClick={() => onSelectSection(card.section)}
          className="group relative flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-gray-200/90 bg-white p-5 text-start shadow-theme-xs transition-all duration-150 hover:border-brand-300/90 hover:bg-gray-50/40 hover:shadow-theme-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40 dark:hover:bg-gray-800/40"
        >
          {/* Subtle top hover hairline */}
          <span
            aria-hidden="true"
            className={`absolute inset-x-0 top-0 h-[2px] transition-opacity duration-150 ${
              card.attention
                ? "bg-warning-500 opacity-100"
                : "bg-brand-500 opacity-0 group-hover:opacity-100"
            }`}
          />

          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-gray-500 dark:text-gray-400">
              {card.code} · {card.title}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {card.attention && (
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-warning-500"
                />
              )}
              <span
                aria-hidden="true"
                className="font-mono text-xs text-gray-300 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand-600 dark:text-gray-600 dark:group-hover:text-brand-400"
              >
                →
              </span>
            </span>
          </div>

          <div className="mt-5 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tracking-tight tabular-nums text-gray-950 dark:text-white">
              {card.value}
            </span>
            <span className="truncate text-xs font-medium text-gray-500 dark:text-gray-400">
              {card.unit}
            </span>
          </div>

          <p className="mt-3 line-clamp-1 text-xs text-gray-500 dark:text-gray-400">
            {card.hint}
          </p>
        </button>
      ))}
    </section>
  );
}
