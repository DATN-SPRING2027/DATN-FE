"use client";

import { Link } from "@/i18n/navigation";
import { tr } from "@/i18n/tr";
import { ChevronRightIcon } from "@/icons";
import { useTranslations } from "next-intl";

interface BreadcrumbProps {
  pageTitle: string;
  homeLabel?: string;
  items?: readonly { label: string; href?: string }[];
  showTitle?: boolean;
  breadcrumbLabel?: string;
}

const PageBreadcrumb: React.FC<BreadcrumbProps> = ({
  pageTitle,
  homeLabel,
  items = [],
  showTitle = true,
  breadcrumbLabel,
}) => {
  const tCommon = useTranslations("common");
  const resolvedHomeLabel = homeLabel ?? tr(tCommon, "home", "Home");

  return (
    <div className={`flex flex-wrap items-center gap-3 ${showTitle ? "mb-6 justify-between" : "mb-2 justify-end"}`}>
      {showTitle && (
        <h2 className="text-xl font-semibold text-gray-800 dark:text-white/90">
          {pageTitle}
        </h2>
      )}
      <nav aria-label={breadcrumbLabel}>
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link
              className="inline-flex items-center gap-1.5 text-sm text-gray-500 transition-colors hover:text-brand-600 dark:text-gray-400 dark:hover:text-brand-400"
              href="/"
            >
              {resolvedHomeLabel}
              <ChevronRightIcon
                aria-hidden="true"
                className="size-4 shrink-0 rtl:rotate-180"
              />
            </Link>
          </li>
          {items.map((item, index) => (
            <li
              key={`${item.href ?? "current"}:${item.label}:${index}`}
              className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400"
            >
              {item.href ? (
                <Link href={item.href} className="transition-colors hover:text-brand-600 dark:hover:text-brand-400">
                  {item.label}
                </Link>
              ) : (
                <span>{item.label}</span>
              )}
              <ChevronRightIcon
                aria-hidden="true"
                className="size-4 shrink-0 rtl:rotate-180"
              />
            </li>
          ))}
          <li
            aria-current="page"
            className="text-sm font-medium text-gray-800 dark:text-white/90"
          >
            {pageTitle}
          </li>
        </ol>
      </nav>
    </div>
  );
};

export default PageBreadcrumb;
