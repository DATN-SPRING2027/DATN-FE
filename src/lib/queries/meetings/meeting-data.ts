export type Meeting = Readonly<{
  id: string;
  organizationId: string;
  projectId: string;
  title: string;
  createdBy: string;
  createdByName: string;
  status: "OPEN" | "ENDED";
  createdAt: string;
  endedAt: string | null;
  maxParticipants: number;
  canManage: boolean;
  presence?: Readonly<{
    state: "AVAILABLE" | "UNAVAILABLE";
    participants: ReadonlyArray<{
      identity: string;
      name: string;
      isAgent: boolean;
    }>;
  }>;
  javis: Readonly<{
    name: "Javis";
    state: "ABSENT" | "CONNECTING" | "CONNECTED" | "ERROR";
    brainConnected: boolean;
  }>;
}>;

export type MeetingPage = { data: Meeting[]; nextCursor: string | null };
export type MeetingJoin = {
  serverUrl: string;
  token: string;
  participantIdentity: string;
  meeting: Meeting;
};
export type MeetingMessage = { id: string; content: string; sentAt: number };
export type ReceivedMeetingMessage = MeetingMessage & {
  senderIdentity: string;
  senderName: string;
};
export const MEETING_CHAT_TOPIC = "meeting.chat.v1";
export const MEETING_HAND_ATTRIBUTE = "meeting.hand";

export const meetingKeys = {
  scope: (organizationId: string) => ["meetings", organizationId] as const,
  listScope: (organizationId: string, projectId: string) =>
    ["meetings", organizationId, "list", projectId] as const,
  list: (
    organizationId: string,
    projectId: string,
    status: "ALL" | Meeting["status"] = "ALL",
  ) => ["meetings", organizationId, "list", projectId, status] as const,
  detail: (organizationId: string, meetingId: string) =>
    ["meetings", organizationId, "detail", meetingId] as const,
};

export function meetingInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  return (words.length > 1 ? [words[0], words.at(-1)!] : words)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase();
}

export function decodeMeetingMessage(data: Uint8Array): MeetingMessage | null {
  if (data.byteLength > 10_000) return null;
  try {
    const value: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(data),
    );
    if (!value || typeof value !== "object") return null;
    const message = value as Record<string, unknown>;
    if (
      typeof message.id !== "string" ||
      !message.id ||
      message.id.length > 100 ||
      typeof message.content !== "string" ||
      !message.content.trim() ||
      message.content.length > 2000 ||
      typeof message.sentAt !== "number" ||
      !Number.isFinite(message.sentAt) ||
      message.sentAt < 0 ||
      message.sentAt > 8_640_000_000_000_000
    )
      return null;
    return { id: message.id, content: message.content, sentAt: message.sentAt };
  } catch {
    return null;
  }
}
