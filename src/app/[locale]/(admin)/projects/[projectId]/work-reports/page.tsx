import { setRequestLocale } from "next-intl/server";
import ProjectWorkReportsWorkspace from "@/components/work-notes/ProjectWorkReportsWorkspace";

import type { Metadata } from "next";
import { buildAppPageMetadata } from "@/lib/page-titles.server";

export function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  return buildAppPageMetadata(params, "projectWorkReports");
}

export default async function ProjectWorkReportsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; projectId: string }>;
  searchParams?: Promise<{
    reportId?: string | string[];
    returnUrl?: string | string[];
  }>;
}) {
  const { locale, projectId } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const rawReportId = resolvedSearchParams?.reportId;
  const initialReportId = Array.isArray(rawReportId)
    ? rawReportId[0]
    : rawReportId;
  const rawReturnUrl = resolvedSearchParams?.returnUrl;
  const returnUrl = Array.isArray(rawReturnUrl)
    ? rawReturnUrl[0]
    : rawReturnUrl;
  setRequestLocale(locale);
  return (
    <ProjectWorkReportsWorkspace
      key={`${projectId}:${initialReportId ?? ""}`}
      projectId={projectId}
      initialReportId={initialReportId}
      returnUrl={returnUrl}
    />
  );
}
