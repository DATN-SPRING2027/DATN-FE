import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import HandoverDetailWorkspace from "@/components/handover/HandoverDetailWorkspace";

import type { Metadata } from "next";
import { buildAppPageMetadata } from "@/lib/page-titles.server";

export function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  return buildAppPageMetadata(params, "projectHandoverDetail");
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ProjectHandoverDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; projectId: string; handoverId: string }>;
  searchParams: Promise<{
    view?: string | string[];
    tab?: string | string[];
    section?: string | string[];
    returnUrl?: string | string[];
  }>;
}) {
  const [{ locale, projectId, handoverId }, query] = await Promise.all([
    params,
    searchParams,
  ]);
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "handover" });
  return (
    <Suspense fallback={<main role="status">{t("detail.loadingTitle")}</main>}>
      <HandoverDetailWorkspace
        key={`${projectId}:${handoverId}`}
        projectId={projectId}
        handoverId={handoverId}
        preferParticipant={firstParam(query.view) === "participant"}
        initialTab={firstParam(query.tab)}
        initialSection={firstParam(query.section)}
        returnUrl={firstParam(query.returnUrl)}
      />
    </Suspense>
  );
}
