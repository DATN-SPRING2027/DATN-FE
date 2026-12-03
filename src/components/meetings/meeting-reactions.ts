export const MEETING_REACTION_TOPIC = "meeting.reaction.v1";
export const REACTION_INTERVAL_MS = 650;
export const REACTION_DURATION_MS = 4_000;
export const MEETING_REACTIONS = [
  { id: "like", unified: "1f44d" },
  { id: "clap", unified: "1f44f" },
  { id: "love", unified: "2764-fe0f" },
  { id: "laugh", unified: "1f602" },
  { id: "wow", unified: "1f62e" },
  { id: "party", unified: "1f389" },
] as const;

export type MeetingReactionId = (typeof MEETING_REACTIONS)[number]["id"];
export type MeetingReaction = { id: string; reaction: MeetingReactionId };
export type ReceivedMeetingReaction = MeetingReaction & {
  senderIdentity: string;
  senderName: string;
  receivedAt: number;
};

export function isMeetingReactionId(
  value: unknown,
): value is MeetingReactionId {
  return MEETING_REACTIONS.some(({ id }) => id === value);
}

export function decodeMeetingReaction(
  data: Uint8Array,
): MeetingReaction | null {
  if (data.byteLength > 256) return null;
  try {
    const value: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(data),
    );
    if (!value || typeof value !== "object") return null;
    const item = value as Record<string, unknown>;
    if (
      typeof item.id !== "string" ||
      !/^[\w-]{1,64}$/.test(item.id) ||
      !isMeetingReactionId(item.reaction)
    )
      return null;
    return { id: item.id, reaction: item.reaction };
  } catch {
    return null;
  }
}
