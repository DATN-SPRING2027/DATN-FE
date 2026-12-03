"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import Button from "@/components/ui/button/Button";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import Input from "@/components/form/input/InputField";
import Label from "@/components/form/Label";
import { Modal } from "@/components/ui/modal";
import { useModal } from "@/hooks/useModal";
import { CopyIcon, MeetingCameraIcon, PlusIcon, RefreshIcon } from "@/icons";
import { isAccessOrResourceUnavailableError } from "@/lib/api-client";
import {
  useMeetingActions,
  useMeetings,
} from "@/lib/queries/meetings/useMeetings";
import type { Meeting } from "@/lib/queries/meetings/meeting-data";
import MeetingState from "./MeetingState";

export default function MeetingList({
  organizationId,
  projectId,
  projectName,
}: {
  organizationId: string;
  projectId: string;
  projectName?: string;
}) {
  const t = useTranslations("meetings");
  const common = useTranslations("common");
  const format = useFormatter();
  const router = useRouter();
  const [filter, setFilter] = useState<"ALL" | Meeting["status"]>("ALL");
  const query = useMeetings(organizationId, projectId, filter);
  const { create } = useMeetingActions(organizationId, projectId);
  const modal = useModal();
  const [title, setTitle] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const meetings = query.data?.pages.flatMap((page) => page.data) ?? [];
  const visible = meetings;
  const lostAccess = isAccessOrResourceUnavailableError(query.error);

  const copyLink = async (meeting: Meeting) => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/projects/${projectId}/meetings/${meeting.id}`,
      );
      setAnnouncement(t("linkCopied"));
    } catch {
      setAnnouncement(t("copyMeetingFailed"));
    }
  };

  return (
    <section className="flex w-full flex-col">
      <PageBreadcrumb
        pageTitle={t("title")}
        homeLabel={common("home")}
        items={[
          {
            label: projectName || t("backToProject"),
            href: `/projects/${projectId}/overview`,
          },
        ]}
      />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-xl text-sm leading-6 text-gray-500 dark:text-gray-400">
          {t("listDescription")}
        </p>
        <Button
          startIcon={<PlusIcon className="size-4" />}
          onClick={() => {
            setTitle("");
            create.reset();
            modal.openModal();
          }}
        >
          {t("create")}
        </Button>
      </div>
      <div className="flex items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800">
        <div
          className="flex gap-6"
          role="group"
          aria-label={t("filterMeetings")}
        >
          {(["ALL", "OPEN", "ENDED"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`min-h-12 border-b-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brand-500 ${filter === value ? "border-brand-500 text-brand-600 dark:text-brand-300" : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100"}`}
            >
              {t(`filters.${value}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          title={t("refresh")}
          aria-label={t("refresh")}
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
          className="flex size-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-brand-500 disabled:opacity-40 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          <RefreshIcon
            className={`size-4 ${query.isFetching ? "animate-spin motion-reduce:animate-none" : ""}`}
          />
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        className="min-h-8 pt-2 text-xs text-gray-500 dark:text-gray-400"
      >
        {announcement ||
          (query.isRefetchError && !lostAccess ? t("refreshFailed") : "")}
      </p>
      {query.isPending ? (
        <MeetingState />
      ) : query.isError && (!query.data || lostAccess) ? (
        <MeetingState
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          {!visible.length ? (
            <div className="flex min-h-80 flex-col items-center justify-center gap-4 py-12 text-center">
              <MeetingCameraIcon
                strokeWidth={1.25}
                className="size-10 text-gray-400 dark:text-gray-500"
              />
              <h2 className="text-lg font-medium text-gray-800 dark:text-gray-100">
                {t(filter === "ALL" ? "emptyTitle" : "emptyFilter")}
              </h2>
              <p className="max-w-sm text-sm leading-6 text-gray-500 dark:text-gray-400">
                {t(
                  filter === "ALL"
                    ? "emptyDescription"
                    : "emptyFilterDescription",
                )}
              </p>
              {filter === "ALL" && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setTitle("");
                    create.reset();
                    modal.openModal();
                  }}
                >
                  {t("createFirst")}
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {visible.map((meeting) => (
                <article
                  key={meeting.id}
                  className="flex flex-wrap items-center gap-4 py-6 sm:flex-nowrap sm:gap-5"
                >
                  <span
                    className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${meeting.status === "OPEN" ? "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300" : "bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-500"}`}
                  >
                    <MeetingCameraIcon className="size-5" strokeWidth={1.5} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-medium text-gray-900 dark:text-gray-100">
                      <Link
                        href={`/projects/${projectId}/meetings/${meeting.id}`}
                        className="rounded hover:text-brand-600 focus-visible:outline-2 focus-visible:outline-brand-500 dark:hover:text-brand-300"
                      >
                        {meeting.title}
                      </Link>
                    </h2>
                    <p className="mt-1 flex flex-wrap gap-x-2 text-xs leading-5 text-gray-500 dark:text-gray-400">
                      <span>{meeting.createdByName}</span>
                      <span aria-hidden="true">·</span>
                      <time dateTime={meeting.createdAt}>
                        {format.dateTime(new Date(meeting.createdAt), {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </time>
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-2 text-xs font-medium ${meeting.status === "OPEN" ? "text-success-700 dark:text-success-300" : "text-gray-500 dark:text-gray-400"}`}
                  >
                    <span
                      className={`size-1.5 rounded-full ${meeting.status === "OPEN" ? "bg-success-500" : "bg-gray-400"}`}
                    />
                    {t(`status.${meeting.status}`)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={t("copyMeetingLink", {
                        title: meeting.title,
                      })}
                      title={t("copyLink")}
                      onClick={() => void copyLink(meeting)}
                      className="flex size-11 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-brand-500 dark:text-gray-400 dark:hover:bg-gray-800"
                    >
                      <CopyIcon className="size-4" />
                    </button>
                    <Link
                      href={`/projects/${projectId}/meetings/${meeting.id}`}
                      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-gray-200 px-4 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-brand-500 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                    >
                      {t(meeting.status === "OPEN" ? "join" : "view")}
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
          {query.hasNextPage && (
            <div className="py-6 text-center">
              <Button
                variant="outline"
                disabled={query.isFetchingNextPage}
                isLoading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {t("loadMore")}
              </Button>
            </div>
          )}
        </>
      )}
      <Modal
        isOpen={modal.isOpen}
        onClose={() => {
          if (!create.isPending) modal.closeModal();
        }}
        className="max-w-lg rounded-2xl p-6 sm:p-8"
        ariaLabelledBy="create-meeting-title"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!title.trim() || create.isPending) return;
            create.mutate(title, {
              onSuccess: (meeting) => {
                modal.closeModal();
                router.push(`/projects/${projectId}/meetings/${meeting.id}`);
              },
            });
          }}
        >
          <h2
            id="create-meeting-title"
            className="pe-8 text-xl font-semibold text-gray-900 dark:text-white"
          >
            {t("create")}
          </h2>
          <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
            {t("createDescription")}
          </p>
          <Label htmlFor="meeting-title" className="mt-6">
            {t("meetingTitle")}
          </Label>
          <Input
            id="meeting-title"
            required
            maxLength={120}
            value={title}
            disabled={create.isPending}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("titlePlaceholder")}
          />
          <p className="mt-2 text-end text-xs text-gray-500 dark:text-gray-400">
            {title.length}/120
          </p>
          {create.isError && (
            <p
              role="alert"
              className="mt-3 text-sm text-error-700 dark:text-error-300"
            >
              {t("errors.create")}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <Button
              variant="ghost"
              disabled={create.isPending}
              onClick={modal.closeModal}
            >
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              disabled={!title.trim() || create.isPending}
              isLoading={create.isPending}
            >
              {t("createAndContinue")}
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
