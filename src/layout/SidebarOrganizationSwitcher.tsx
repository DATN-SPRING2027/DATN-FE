"use client";

import type {
  OrganizationOption,
  SelectOrganizationResponse,
} from "@/lib/queries/auth/useAccountOnboarding";
import { useSelectOrganizationMutation } from "@/lib/queries/auth/useAccountOnboarding";
import OrganizationTransition from "@/components/auth/OrganizationTransition";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { CheckCircleIcon, ChevronDownIcon } from "@/icons/index";
import { motion } from "motion/react";
import { useHydratedReducedMotion } from "@/components/ui/button/buttonMotion";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/utils";

export function resolveSwitchDestination(
  pathname: string | undefined,
  user?: SelectOrganizationResponse["user"],
): string {
  if (!pathname || pathname === "/") return "/dashboard";
  if (pathname === "/projects" || pathname.startsWith("/projects/")) {
    return "/projects";
  }
  if (
    pathname === "/organization/members" ||
    pathname === "/organization/settings"
  ) {
    if (Array.isArray(user?.roles) && !user.roles.includes("ADMIN")) {
      return "/dashboard";
    }
    return pathname;
  }
  if (
    pathname === "/dashboard" ||
    pathname === "/profile" ||
    pathname === "/organization/integrations" ||
    pathname === "/notifications" ||
    pathname === "/chat" ||
    pathname === "/ai-chat" ||
    pathname === "/knowledge" ||
    pathname === "/workspace"
  ) {
    return pathname;
  }
  return "/dashboard";
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0]?.toLocaleUpperCase() ?? "")
    .join("");
}

type SidebarOrganizationSwitcherProps = {
  isExpandedView: boolean;
  organizationId?: string;
  organizationName?: string;
  organizations: readonly OrganizationOption[];
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export default function SidebarOrganizationSwitcher({
  isExpandedView,
  organizationId,
  organizationName,
  organizations,
  isLoading = false,
  isError = false,
  onRetry,
  isOpen: controlledOpen,
  onOpenChange,
}: SidebarOrganizationSwitcherProps) {
  const t = useTranslations("sidebar");
  const pathname = usePathname();
  const router = useRouter();
  const select = useSelectOrganizationMutation();
  const prefersReducedMotion = useHydratedReducedMotion();
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setIsOpen = useCallback(
    (nextOpen: boolean | ((prev: boolean) => boolean)) => {
      const resolved =
        typeof nextOpen === "function" ? nextOpen(isOpen) : nextOpen;
      if (onOpenChange) {
        onOpenChange(resolved);
      } else {
        setInternalOpen(resolved);
      }
    },
    [isOpen, onOpenChange],
  );
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [transitionOrg, setTransitionOrg] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [transitionReady, setTransitionReady] = useState(false);
  const pendingDestinationRef = useRef<string>("/dashboard");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const name = organizationName || t("organizationUnavailable");
  const label = `${t("organizationLabel")}: ${name}`;

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, setIsOpen]);

  const handleSelect = async (nextOrganizationId: string) => {
    if (
      nextOrganizationId === organizationId ||
      select.isPending ||
      switchingId !== null
    ) {
      setIsOpen(false);
      return;
    }

    const targetOrganization = organizations.find(
      (item) => item.id === nextOrganizationId,
    );
    select.reset();
    setSwitchingId(nextOrganizationId);
    setTransitionReady(false);
    setTransitionOrg({
      id: nextOrganizationId,
      name: targetOrganization?.name?.trim() || "Continuum AI",
    });
    try {
      const result = await select.mutateAsync(nextOrganizationId);
      const destination = resolveSwitchDestination(pathname, result?.user);
      pendingDestinationRef.current = destination;
      if ("prefetch" in router && typeof router.prefetch === "function") {
        router.prefetch(destination);
      }
      setTransitionReady(true);
    } catch {
      // Keep the menu open so the switch failure and retry choice remain visible.
      setTransitionOrg(null);
      setTransitionReady(false);
      setSwitchingId(null);
    }
  };

  const handleTransitionComplete = () => {
    const destination = pendingDestinationRef.current;
    setIsOpen(false);
    setSwitchingId(null);
    setTransitionOrg(null);
    setTransitionReady(false);
    router.replace(destination);
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t("organizationSwitcherLabel")}
        aria-expanded={isOpen}
        aria-controls={isOpen ? "sidebar-organization-options" : undefined}
        title={!isExpandedView ? label : undefined}
        onClick={() => setIsOpen((open) => !open)}
        className={cn(
          "group flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md border border-gray-200/80 bg-gray-50/60 px-2 py-1 text-start transition-[color,background-color,border-color,box-shadow,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-gray-300 hover:bg-gray-100/80 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none active:scale-[0.985] dark:border-gray-800 dark:bg-gray-800/40 dark:hover:border-gray-700 dark:hover:bg-white/[0.06]",
          isOpen &&
            "border-brand-300/80 bg-brand-50/35 ring-2 ring-brand-500/15 dark:border-brand-500/40 dark:bg-brand-500/[0.08] dark:ring-brand-400/15",
          !isExpandedView && "justify-center px-1.5",
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-[5px] bg-brand-600 text-[11px] font-bold text-white shadow-xs transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 dark:bg-brand-500">
          {getInitials(organizationName || "?") || "?"}
        </span>
        {isExpandedView && (
          <span className="min-w-0 flex-1">
            <span className="block text-[9px] leading-3 font-medium tracking-wider text-gray-400 uppercase dark:text-gray-500">
              {t("organizationLabel")}
            </span>
            <span className="block truncate text-[13px] leading-4 font-semibold text-gray-800 transition-colors group-hover:text-gray-900 dark:text-gray-100 dark:group-hover:text-white">
              {name}
            </span>
          </span>
        )}
        {isExpandedView && (
          <ChevronDownIcon
            viewBox="0 0 20 20"
            aria-hidden="true"
            className={cn(
              "size-3.5 shrink-0 text-gray-400 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-gray-600 dark:group-hover:text-gray-300",
              isOpen && "rotate-180 text-brand-600 dark:text-brand-400",
            )}
          />
        )}
      </button>

      {isOpen && (
        <motion.section
          id="sidebar-organization-options"
          aria-label={t("organizationListLabel")}
          initial={
            prefersReducedMotion
              ? false
              : { opacity: 0, y: -6, scale: 0.96, filter: "blur(4px)" }
          }
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 460, damping: 32, mass: 0.6 }
          }
          className="absolute start-0 top-[calc(100%+0.375rem)] z-[60] max-h-72 w-full min-w-52 origin-top overflow-y-auto rounded-lg border border-gray-200 bg-white/95 p-1.5 shadow-lg ring-1 ring-black/5 backdrop-blur-md dark:border-gray-700 dark:bg-gray-900/95"
        >
          {isLoading ? (
            <p
              role="status"
              className="px-2.5 py-3 text-xs text-gray-500 dark:text-gray-400"
            >
              {t("organizationLoading")}
            </p>
          ) : isError ? (
            <div className="space-y-1.5 px-2.5 py-2.5">
              <p
                role="alert"
                className="text-xs text-error-600 dark:text-error-400"
              >
                {t("organizationLoadError")}
              </p>
              <button
                type="button"
                onClick={() => onRetry?.()}
                className="text-xs font-medium text-brand-600 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-brand-400"
              >
                {t("organizationRetry")}
              </button>
            </div>
          ) : organizations.length > 0 ? (
            <>
              <ul className="space-y-0.5">
                {organizations.map((organization) => {
                  const isCurrent = organization.id === organizationId;
                  const isSwitchingTarget =
                    (select.isPending || switchingId !== null) &&
                    switchingId === organization.id;
                  return (
                    <li key={organization.id}>
                      <button
                        type="button"
                        aria-pressed={isCurrent}
                        aria-busy={isSwitchingTarget}
                        disabled={
                          select.isPending || switchingId !== null || isCurrent
                        }
                        onClick={() => void handleSelect(organization.id)}
                        className={cn(
                          "group/option flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-[5px] px-2 py-1.5 text-start transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 active:scale-[0.985] disabled:cursor-default disabled:hover:translate-x-0",
                          isCurrent
                            ? "bg-brand-50/90 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"
                            : isSwitchingTarget
                              ? "bg-brand-50/70 text-brand-600 dark:bg-brand-500/10 dark:text-brand-300"
                              : "text-gray-700 hover:bg-gray-100/80 disabled:opacity-60 dark:text-gray-200 dark:hover:bg-white/[0.06]",
                        )}
                      >
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-[4px] bg-gray-100 text-[10px] font-semibold text-gray-600 transition-transform duration-150 group-hover/option:scale-105 dark:bg-gray-800 dark:text-gray-300">
                          {getInitials(organization.name)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                          {organization.name}
                        </span>
                        {isCurrent && (
                          <CheckCircleIcon
                            viewBox="0 0 24 24"
                            aria-label={t("currentOrganization")}
                            className="size-3.5 shrink-0 text-brand-600 dark:text-brand-400"
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-1.5 flex flex-col gap-0.5 border-t border-gray-100 pt-1.5 dark:border-gray-800">
                <Link
                  href="/select-organization?mode=create"
                  onClick={() => setIsOpen(false)}
                  className="flex min-h-8 w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-xs font-semibold text-brand-600 transition-[color,background-color,transform] duration-150 hover:translate-x-0.5 hover:bg-brand-50/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 active:scale-[0.985] dark:text-brand-400 dark:hover:bg-brand-500/10"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-5 shrink-0 items-center justify-center rounded-[4px] bg-brand-50 text-sm font-bold leading-none text-brand-600 dark:bg-brand-500/20 dark:text-brand-300"
                  >
                    +
                  </span>
                  <span className="truncate">{t("createOrganization")}</span>
                </Link>
                <Link
                  href="/select-organization"
                  onClick={() => setIsOpen(false)}
                  className="flex min-h-7 w-full items-center rounded-[5px] px-2 py-1 text-[11px] font-medium text-gray-500 transition-[color,background-color,transform] duration-150 hover:translate-x-0.5 hover:bg-gray-100/80 hover:text-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 active:scale-[0.985] dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-gray-200"
                >
                  <span className="truncate">{t("manageOrganizations")}</span>
                </Link>
              </div>
            </>
          ) : (
            <div className="px-2.5 py-2.5">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {t("noOrganizations")}
              </p>
              <Link
                href="/select-organization"
                onClick={() => setIsOpen(false)}
                className="mt-1.5 inline-flex text-xs font-medium text-brand-600 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 dark:text-brand-400"
              >
                {t("manageOrganizations")}
              </Link>
            </div>
          )}
          {select.isError && (
            <p
              role="alert"
              className="mt-1.5 border-t border-gray-100 px-2.5 pt-1.5 text-xs text-error-600 dark:border-gray-800 dark:text-error-400"
            >
              {t("organizationSelectError")}
            </p>
          )}
        </motion.section>
      )}

      {transitionOrg && (
        <OrganizationTransition
          key={transitionOrg.id}
          organizationName={transitionOrg.name}
          ready={transitionReady}
          onComplete={handleTransitionComplete}
        />
      )}
    </div>
  );
}
