"use client";

import { useTranslations } from "next-intl";
import {
  ArrowRightIcon,
  BookOpenIcon,
  BoxCubeIcon,
  ChatIcon,
  ClipboardListIcon,
  DocsIcon,
} from "@/icons";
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

export function HandoverParticipantSectionBar({
  role,
  published,
  activeSection,
  counts,
  onSelectSection,
}: {
  role: "DEPARTING" | "SUCCESSOR";
  published: boolean;
  activeSection: HandoverParticipantSection;
  counts: HandoverSectionCounts;
  onSelectSection: (section: HandoverParticipantSection) => void;
}) {
  const t = useTranslations("handover.participant");
  const isSuccessor = role === "SUCCESSOR";
  const sections = getAllowedHandoverSections(role, published);

  return (
    <nav
      aria-label={t("sectionNavAria")}
      className="min-w-0 rounded-2xl border border-gray-200/90 bg-white p-1.5 shadow-theme-xs dark:border-gray-800 dark:bg-gray-900"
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

          const Icon =
            section === "overview"
              ? BoxCubeIcon
              : section === "tasks"
                ? ClipboardListIcon
                : section === "notes"
                  ? BookOpenIcon
                  : section === "sources"
                    ? DocsIcon
                    : ChatIcon;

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
              className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
                isActive
                  ? "bg-brand-50 font-semibold text-brand-700 shadow-theme-xs ring-1 ring-brand-200/80 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-500/30"
                  : "text-gray-600 hover:bg-gray-100/80 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-200"
              }`}
            >
              <Icon
                className={`size-3.5 shrink-0 ${
                  isActive
                    ? "text-brand-600 dark:text-brand-300"
                    : "text-gray-400 dark:text-gray-500"
                }`}
                aria-hidden="true"
              />
              <span>{label}</span>
              {badgeText && (
                <span
                  className={`inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    badgeTone === "warning"
                      ? "bg-warning-100 text-warning-800 dark:bg-warning-500/20 dark:text-warning-300"
                      : isActive
                        ? "bg-brand-100 text-brand-800 dark:bg-brand-500/25 dark:text-brand-200"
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

export function HandoverQuickAccessHub({
  role,
  published,
  counts,
  onSelectSection,
}: {
  role: "DEPARTING" | "SUCCESSOR";
  published: boolean;
  counts: HandoverSectionCounts;
  onSelectSection: (section: HandoverParticipantSection) => void;
}) {
  const t = useTranslations("handover.participant");
  const isSuccessor = role === "SUCCESSOR";

  const cards = isSuccessor
    ? [
        {
          section: "tasks" as const,
          title: t("hubCardTasksTitle"),
          metric: t("successorTasksCount", { count: String(counts.tasks) }),
          hint: t("hubCardTasksHint"),
          tone: "brand" as const,
          Icon: ClipboardListIcon,
        },
        {
          section: "notes" as const,
          title: t("hubCardNotesTitle"),
          metric:
            counts.totalItems > 0
              ? `${counts.understoodItems}/${counts.totalItems}`
              : t("hubCardNotesCount", { count: String(counts.notes) }),
          hint: t("hubCardNotesHint"),
          tone:
            counts.pendingChecklist > 0
              ? ("warning" as const)
              : ("success" as const),
          Icon: BookOpenIcon,
        },
        {
          section: "sources" as const,
          title: t("hubCardSourcesTitle"),
          metric: t("readinessSourcesCount", { count: String(counts.sources) }),
          hint: t("hubCardSourcesHint"),
          tone: "neutral" as const,
          Icon: DocsIcon,
        },
        ...(published
          ? [
              {
                section: "qa" as const,
                title: t("hubCardQaTitle"),
                metric:
                  counts.openQuestions > 0
                    ? t("readinessQuestionsCount", {
                        count: String(counts.openQuestions),
                      })
                    : t("hubCardQaReady"),
                hint: t("hubCardQaHint"),
                tone:
                  counts.openQuestions > 0
                    ? ("warning" as const)
                    : ("brand" as const),
                Icon: ChatIcon,
              },
            ]
          : []),
      ]
    : [
        {
          section: "tasks" as const,
          title: t("hubCardDepartingTasksTitle"),
          metric: `${counts.notesReadyCount}/${counts.totalTasks}`,
          hint: t("hubCardDepartingTasksHint"),
          tone:
            counts.missingNotes > 0
              ? ("warning" as const)
              : ("success" as const),
          Icon: ClipboardListIcon,
        },
        {
          section: "sources" as const,
          title: t("hubCardSourcesTitle"),
          metric: t("readinessSourcesCount", { count: String(counts.sources) }),
          hint: t("hubCardDepartingSourcesHint"),
          tone: "neutral" as const,
          Icon: DocsIcon,
        },
        ...(published
          ? [
              {
                section: "qa" as const,
                title: t("hubCardDepartingQaTitle"),
                metric:
                  counts.openQuestions > 0
                    ? t("readinessQuestionsCount", {
                        count: String(counts.openQuestions),
                      })
                    : t("readinessQuestionsNone"),
                hint: t("hubCardDepartingQaHint"),
                tone:
                  counts.openQuestions > 0
                    ? ("warning" as const)
                    : ("success" as const),
                Icon: ChatIcon,
              },
            ]
          : []),
      ];

  const toneClassMap = {
    brand:
      "bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300",
    success:
      "bg-success-50 text-success-700 dark:bg-success-500/15 dark:text-success-300",
    warning:
      "bg-warning-50 text-warning-700 dark:bg-warning-500/15 dark:text-warning-300",
    neutral: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  };

  return (
    <section
      aria-label={t(isSuccessor ? "hubAriaSuccessor" : "hubAriaDeparting")}
      className={`grid min-w-0 gap-3 ${
        cards.length === 4
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          : cards.length === 3
            ? "grid-cols-1 sm:grid-cols-3"
            : "grid-cols-1 sm:grid-cols-2"
      }`}
    >
      {cards.map((card) => {
        const CardIcon = card.Icon;
        return (
          <button
            key={card.section}
            type="button"
            onClick={() => onSelectSection(card.section)}
            className="group flex min-w-0 cursor-pointer flex-col justify-between gap-2.5 rounded-2xl border border-gray-200/90 bg-white p-4 text-start shadow-theme-xs transition-all hover:border-brand-300 hover:shadow-theme-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:border-gray-800 dark:bg-gray-900 dark:hover:border-brand-500/40"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                aria-hidden="true"
                className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${toneClassMap[card.tone]}`}
              >
                <CardIcon className="size-4" />
              </span>
              <ArrowRightIcon
                className="size-3.5 shrink-0 text-gray-300 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand-600 dark:text-gray-600 dark:group-hover:text-brand-400 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                aria-hidden="true"
              />
            </div>

            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-xs font-medium text-gray-500 dark:text-gray-400">
                {card.title}
              </p>
              <p className="text-lg font-bold tracking-tight tabular-nums text-gray-900 dark:text-white">
                {card.metric}
              </p>
              <p className="line-clamp-1 text-[11px] text-gray-500 dark:text-gray-400">
                {card.hint}
              </p>
            </div>
          </button>
        );
      })}
    </section>
  );
}
