import { setRequestLocale } from "next-intl/server";
import ProjectDocumentsWorkspace from "@/components/work-notes/ProjectDocumentsWorkspace";

import type { Metadata } from "next";
import { buildAppPageMetadata } from "@/lib/page-titles.server";

export function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  return buildAppPageMetadata(params, "projectDocuments");
}

export default async function ProjectDocumentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; projectId: string }>;
  searchParams?: Promise<{
    documentId?: string | string[];
    version?: string | string[];
    returnUrl?: string | string[];
  }>;
}) {
  const { locale, projectId } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const rawDocId = resolvedSearchParams?.documentId;
  const initialDocumentId = Array.isArray(rawDocId) ? rawDocId[0] : rawDocId;
  const rawVersion = resolvedSearchParams?.version;
  const versionStr = Array.isArray(rawVersion) ? rawVersion[0] : rawVersion;
  const parsedVersion = versionStr ? Number(versionStr) : Number.NaN;
  const initialVersion =
    Number.isInteger(parsedVersion) && parsedVersion >= 1
      ? parsedVersion
      : undefined;
  const rawReturnUrl = resolvedSearchParams?.returnUrl;
  const returnUrl = Array.isArray(rawReturnUrl)
    ? rawReturnUrl[0]
    : rawReturnUrl;
  setRequestLocale(locale);
  return (
    <ProjectDocumentsWorkspace
      key={`${projectId}:${initialDocumentId ?? ""}:${initialVersion ?? ""}`}
      projectId={projectId}
      initialDocumentId={initialDocumentId}
      initialVersion={initialVersion}
      returnUrl={returnUrl}
    />
  );
}
