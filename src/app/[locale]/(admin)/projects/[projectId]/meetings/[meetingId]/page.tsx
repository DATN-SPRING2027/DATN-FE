import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import MeetingWorkspace from "@/components/meetings/MeetingWorkspace";
import { buildAppPageMetadata } from "@/lib/page-titles.server";

export function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  return buildAppPageMetadata(params, "meetings");
}

export default async function MeetingPage({
  params,
}: {
  params: Promise<{ locale: string; projectId: string; meetingId: string }>;
}) {
  const { locale, projectId, meetingId } = await params;
  setRequestLocale(locale);
  return <MeetingWorkspace projectId={projectId} meetingId={meetingId} />;
}
