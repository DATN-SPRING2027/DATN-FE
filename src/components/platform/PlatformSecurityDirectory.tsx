"use client";

import { UserCircleIcon } from "@/icons";
import CopyIdentifier from "./ui/CopyIdentifier";
import details from "./ui/modalDetails.module.css";
import { useRef, useState } from "react";
import PlatformRecordModal from "./ui/PlatformRecordModal";
import ConfirmActionModal from "@/components/common/ConfirmActionModal";
import Button from "@/components/ui/button/Button";
import { useTranslations } from "next-intl";
import PlatformPagination from "@/components/platform/PlatformPagination";
import EmptyState from "@/components/platform/ui/EmptyState";
import StatusBadge from "@/components/platform/ui/StatusBadge";
import { ApiError } from "@/lib/api-client";
import {
  DirectoryTable,
  formatPlatformDate,
  DirectoryToolbar,
  ErrorState,
  Loading,
  QueryRefreshStatus,
  box,
  cell,
  isReadAccessLost,
} from "./PlatformOperationsUi";
import type { PlatformOperationsViewModel } from "./usePlatformOperationsViewModel";

type PendingRevokeSession = Readonly<{
  userId: string;
  sessionId: string;
  context: string;
  expectedUpdatedAt: string;
}>;

export default function PlatformSecurityDirectory({
  model,
}: {
  model: PlatformOperationsViewModel;
}) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const t = useTranslations("platformConsole.security");
  const [pendingRevoke, setPendingRevoke] =
    useState<PendingRevokeSession | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const {
    canReadSessions,
    userSessions,
    operatorId,
    canManageSessions,
    setSelectedSessionId,
    selectedSessionId,
    revokeSession,
    setFormMessage,
    setSessionPage,
    selectedSession,
    formMessage,
  } = model;

  function resolveSafeRevokeError(error: unknown): string {
    if (error instanceof ApiError) {
      if (error.status === 401) return t("revokeErrors.unauthorized");
      if (error.status === 403) return t("revokeErrors.forbidden");
      if (error.status >= 500) return t("revokeErrors.unavailable");
    }
    return t("revokeErrors.fallback");
  }

  function handleOpenRevokeConfirm(next: PendingRevokeSession) {
    setConfirmError(null);
    setFormMessage("");
    setPendingRevoke(next);
  }

  function handleCancelRevokeConfirm() {
    if (revokeSession.isPending) return;
    setPendingRevoke(null);
    setConfirmError(null);
  }

  async function handleConfirmRevokeSession() {
    if (!pendingRevoke || revokeSession.isPending) return;
    setConfirmError(null);
    setFormMessage("");
    try {
      await revokeSession.mutateAsync({
        userId: pendingRevoke.userId,
        sessionId: pendingRevoke.sessionId,
        expectedUpdatedAt: pendingRevoke.expectedUpdatedAt,
        reasonCode: "ACCESS_REVIEW",
      });
      setPendingRevoke(null);
      setConfirmError(null);
    } catch (error) {
      const safeMessage = resolveSafeRevokeError(error);
      setConfirmError(safeMessage);
      setFormMessage(safeMessage);
    }
  }
  return (
    <div className="space-y-6">
      {!canReadSessions ? (
        <p role="status" className={`${box} p-6 text-xs text-amber-700`}>
          Your Platform session does not grant platform.sessions.session.read.
        </p>
      ) : (
        <section className={`${box} overflow-hidden`}>
          <DirectoryToolbar title={t("adminSessions")} />
          {userSessions.data !== undefined &&
            !isReadAccessLost(userSessions.error) &&
            (userSessions.isFetching || userSessions.isRefetchError) && (
              <div className="border-b border-gray-100 px-5 py-3 dark:border-gray-800">
                <QueryRefreshStatus
                  hasData
                  isFetching={userSessions.isFetching}
                  isRefetchError={userSessions.isRefetchError}
                  onRetry={() => void userSessions.refetch()}
                />
              </div>
            )}
          {userSessions.isPending && !userSessions.data ? (
            <Loading columns={5} />
          ) : userSessions.isError &&
            (!userSessions.data || isReadAccessLost(userSessions.error)) ? (
            <ErrorState retry={() => void userSessions.refetch()} />
          ) : userSessions.data?.data.length ? (
            <DirectoryTable
              headers={["Session", "Context", "Status", "Expires", "Action"]}
            >
              {userSessions.data.data.map((session) => (
                <tr key={session.id}>
                  <td className={`${cell} font-mono`}>{session.id}</td>
                  <td className={cell}>
                    {session.context}
                    {session.organizationId && (
                      <span className="font-mono mt-1 block text-[10px]">
                        {session.organizationId}
                      </span>
                    )}
                  </td>
                  <td className={cell}>
                    <StatusBadge
                      status={session.status}
                      label={session.status}
                    />
                  </td>
                  <td className={cell}>
                    {formatPlatformDate(session.expiresAt)}
                  </td>
                  <td className={cell}>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(event) => {
                          triggerRef.current = event.currentTarget;
                          setSelectedSessionId(session.id);
                        }}
                      >
                        Details
                      </Button>
                      {canManageSessions &&
                        session.status === "ACTIVE" &&
                        session.userId !== operatorId && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={revokeSession.isPending}
                            onClick={() =>
                              handleOpenRevokeConfirm({
                                userId: session.userId,
                                sessionId: session.id,
                                context: session.context,
                                expectedUpdatedAt: session.updatedAt,
                              })
                            }
                          >
                            Revoke
                          </Button>
                        )}
                    </div>
                  </td>
                </tr>
              ))}
            </DirectoryTable>
          ) : (
            <EmptyState
              title="No sessions"
              body="The Platform API returned no session records."
            />
          )}
          {userSessions.data?.pagination &&
            !isReadAccessLost(userSessions.error) && (
              <PlatformPagination
                ariaLabel={t("adminSessions")}
                page={userSessions.data.pagination.page}
                totalPages={userSessions.data.pagination.totalPages}
                totalItems={userSessions.data.pagination.totalItems}
                alwaysShow
                pageSize={userSessions.data.pagination.pageSize}
                returnedItems={userSessions.data.data.length}
                disabled={userSessions.isFetching}
                onPageChange={setSessionPage}
              />
            )}
          {selectedSessionId && !isReadAccessLost(userSessions.error) && (
            <PlatformRecordModal
              title={t("detailTitle")}
              icon={<UserCircleIcon />}
              closeLabel={t("closeDetails")}
              triggerRef={triggerRef}
              onClose={() => setSelectedSessionId("")}
            >
              <div className={details.body}>
                {selectedSession.data !== undefined &&
                  !isReadAccessLost(selectedSession.error) &&
                  (selectedSession.isFetching ||
                    selectedSession.isRefetchError) && (
                    <div className="mb-3">
                      <QueryRefreshStatus
                        hasData
                        isFetching={selectedSession.isFetching}
                        isRefetchError={selectedSession.isRefetchError}
                        onRetry={() => void selectedSession.refetch()}
                      />
                    </div>
                  )}
                {selectedSession.isPending && !selectedSession.data ? (
                  <Loading columns={3} />
                ) : !selectedSession.data ||
                  (selectedSession.isError &&
                    isReadAccessLost(selectedSession.error)) ? (
                  <ErrorState retry={() => void selectedSession.refetch()} />
                ) : (
                  <>
                    <div className={details.status}>
                      <StatusBadge status={selectedSession.data.status} />
                      <span className={details.context}>
                        {selectedSession.data.context}
                      </span>
                    </div>
                    <dl className={details.sessionId}>
                      <dt>{t("sessionId")}</dt>
                      <dd>
                        <CopyIdentifier
                          label={t("sessionId")}
                          value={selectedSession.data.id}
                        />
                      </dd>
                    </dl>
                    <dl className={details.rows}>
                      <div>
                        <dt>{t("created")}</dt>
                        <dd>
                          {formatPlatformDate(selectedSession.data.createdAt)}
                        </dd>
                      </div>
                      <div>
                        <dt>{t("updated")}</dt>
                        <dd>
                          {formatPlatformDate(selectedSession.data.updatedAt)}
                        </dd>
                      </div>
                      <div>
                        <dt>{t("expires")}</dt>
                        <dd>
                          {formatPlatformDate(selectedSession.data.expiresAt)}
                        </dd>
                      </div>
                    </dl>
                  </>
                )}
              </div>
            </PlatformRecordModal>
          )}
        </section>
      )}
      {formMessage && (
        <p role="status" className="text-xs">
          {formMessage}
        </p>
      )}
      <ConfirmActionModal
        isOpen={
          Boolean(pendingRevoke) && canReadSessions && canManageSessions
        }
        tone="danger"
        title={t("revokeConfirmTitle")}
        targetLabel={
          pendingRevoke
            ? `${pendingRevoke.context} · ${pendingRevoke.sessionId}`
            : undefined
        }
        description={
          pendingRevoke
            ? t("revokeConfirmDescription", {
                sessionId: pendingRevoke.sessionId,
              })
            : ""
        }
        consequence={t("revokeConfirmConsequence")}
        confirmLabel={t("revokeConfirmCta")}
        pendingLabel={t("revokingSession")}
        cancelLabel={t("revokeCancelCta")}
        pending={revokeSession.isPending}
        error={confirmError}
        testId="platform-session-revoke-confirm-modal"
        onConfirm={() => void handleConfirmRevokeSession()}
        onCancel={handleCancelRevokeConfirm}
      />
    </div>
  );
}
