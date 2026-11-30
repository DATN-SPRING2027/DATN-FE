"use client";

import type { ReactNode } from "react";
import { NextIntlClientProvider, useLocale, useMessages } from "next-intl";
import english from "@/messages/en.json";
import vietnamese from "@/messages/vi.json";

export default function PlatformRagTraceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const locale = useLocale();
  const messages = useMessages();
  const catalog = locale === "vi" ? vietnamese : english;

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{ ...messages, platformRagTrace: catalog.platformRagTrace }}
    >
      {children}
    </NextIntlClientProvider>
  );
}
