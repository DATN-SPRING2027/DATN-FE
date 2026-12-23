import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import KnowledgeGapWorkspace from "@/components/knowledge-gap/KnowledgeGapWorkspace";
import { formatAppTitle } from "@/lib/page-titles";
import { resolveMetadataLocale } from "@/lib/page-titles.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const resolvedLocale = resolveMetadataLocale(locale);
  const t = await getTranslations({
    locale: resolvedLocale,
    namespace: "knowledgeGap",
  });
  return {
    title: {
      absolute: formatAppTitle(t("pageTitle")),
    },
  };
}

export default async function ProjectKnowledgeGapsPage({
  params,
}: {
  params: Promise<{ locale: string; projectId: string }>;
}) {
  const { locale, projectId } = await params;
  setRequestLocale(locale);
  return <KnowledgeGapWorkspace key={projectId} projectId={projectId} />;
}
