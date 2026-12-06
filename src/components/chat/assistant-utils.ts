import type { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import {
  ASSISTANT_STATE_TOMBSTONE_MAX_ENTRIES,
  ASSISTANT_STATE_TOMBSTONE_TTL_MS,
  clearAssistantStateTombstones,
  getAssistantStateTombstone,
  getDeletedMessageTombstone,
  isSameAssistantState,
  mergeAssistantState,
  mergeMessage,
  reconcileMessageAssistantState,
  reconcileMessagePageAssistantState,
  recordAssistantStateTombstone,
  recordDeletedMessageTombstone,
} from "@/lib/queries/chat/assistant-state";
import {
  chatKeys,
  CONTINUUM_AI_HANDLE,
  isAssistantMessage,
  type ChatAssistantFailureCode,
  type ChatAssistantJobState,
  type ChatAssistantMentionInput,
  type ChatAssistantStatus,
  type ChatAssistantStatusEvent,
  type ChatCapabilities,
  type ChatConversation,
  type ChatMessage,
  type ChatPage,
} from "@/lib/queries/chat/useChat";
import { foldSearchText, matchesNamePrefixes } from "./search-text";

export {
  ASSISTANT_STATE_TOMBSTONE_MAX_ENTRIES,
  ASSISTANT_STATE_TOMBSTONE_TTL_MS,
  clearAssistantStateTombstones,
  getAssistantStateTombstone,
  getDeletedMessageTombstone,
  mergeAssistantState,
  mergeMessage,
  reconcileMessageAssistantState,
  reconcileMessagePageAssistantState,
  recordAssistantStateTombstone,
  recordDeletedMessageTombstone,
};

const VALID_ASSISTANT_STATUSES = new Set<ChatAssistantStatus>([
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "INSUFFICIENT_EVIDENCE",
  "CANCELLED",
  "FAILED",
]);

const VALID_FAILURE_CODES = new Set<ChatAssistantFailureCode>([
  "SOURCE_CHANGED",
  "TRIGGER_DELETED",
  "ACCESS_REVOKED",
  "SERVICE_UNAVAILABLE",
  "TIMEOUT",
  "INVALID_MODEL_OUTPUT",
]);

const ASSISTANT_MENTION_TOKEN_RE = /(?:^|\s)@continuumAI(?=$|[\s.,!?;:)\]])/u;
const ASSISTANT_MENTION_STRIP_RE = /(?:^|\s)@continuumAI(?=$|[\s.,!?;:)\]])/gu;
const TRAILING_SUBJECT_LINK_RE =
  /(?:^|\s)(?:cua|cho|ve|voi|tu|boi|theo|cung|gap|den|tai|of|for|about|with|from|by|to|on|regarding|re)(?:\s+(?:anh|chi|em|ban|ong|ba|co|chu|bac|thay))?(?:\s*:)?$/u;
const QUERY_CODE_TOKEN_RE = /\b[a-z]{2,12}[-_]\d{1,8}\b/i;
const RECAP_INTENT_PHRASE_RE =
  /\b(?:tom tat|tong hop|summary|summarize|recap|overview|chot|thong nhat|thao luan|trao doi|ban gi|noi gi|dang ban|key points|action items|what happened|what did|catch up)\b/;
const RECAP_INTENT_STRIP_RE = new RegExp(RECAP_INTENT_PHRASE_RE.source, "g");
const RECAP_TIME_PHRASE_RE =
  /\b(?:20\d{2}-\d{2}-\d{2}|(?:ngay\s+)?\d{1,2}\/\d{1,2}(?:\/20\d{2})?|hom kia|day before yesterday|ngay hom qua|hom qua|yesterday|ngay hom nay|hom nay|today|tuan truoc|last week|tuan nay|this week|\d{1,2}\s+ngay\s+(?:qua|gan day|vua qua)|(?:last|past)\s+\d{1,2}\s+days?)\b/g;
const RECAP_NON_TOPIC_TOKENS = new Set([
  // Vietnamese folded stopwords & generic recap words
  "hom",
  "qua",
  "nay",
  "kia",
  "tuan",
  "truoc",
  "ngay",
  "thang",
  "nam",
  "gan",
  "day",
  "hai",
  "nguoi",
  "chung",
  "ta",
  "minh",
  "ban",
  "anh",
  "chi",
  "em",
  "chot",
  "nhung",
  "gi",
  "la",
  "khi",
  "nao",
  "cua",
  "ve",
  "co",
  "khong",
  "duoc",
  "the",
  "tom",
  "tat",
  "noi",
  "trao",
  "doi",
  "hoi",
  "cho",
  "biet",
  "voi",
  "trong",
  "hay",
  "hoac",
  "va",
  "cac",
  "mot",
  "nhieu",
  "nhe",
  "nha",
  "roi",
  "chua",
  "da",
  "dang",
  "se",
  "de",
  "den",
  "tu",
  "tai",
  "nhu",
  "bao",
  "ai",
  "dau",
  "sao",
  "giup",
  "xem",
  "lai",
  "tin",
  "nhan",
  "cuoc",
  "tro",
  "chuyen",
  "thoai",
  "doan",
  "nhom",
  "phong",
  "moi",
  "ca",
  "thong",
  "nhat",
  "thao",
  "luan",
  "bac",
  "dong",
  "quyet",
  "dinh",
  "ket",
  "dung",
  "cong",
  "viec",
  "chinh",
  "quan",
  "trong",
  // English stopwords & generic recap words
  "the",
  "what",
  "when",
  "where",
  "who",
  "how",
  "which",
  "did",
  "does",
  "do",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "we",
  "you",
  "they",
  "our",
  "your",
  "about",
  "for",
  "of",
  "in",
  "on",
  "at",
  "to",
  "from",
  "and",
  "or",
  "with",
  "last",
  "past",
  "this",
  "days",
  "day",
  "week",
  "yesterday",
  "today",
  "before",
  "summary",
  "summarize",
  "recap",
  "overview",
  "agree",
  "agreed",
  "decide",
  "decided",
  "decision",
  "decisions",
  "talk",
  "talked",
  "discuss",
  "discussed",
  "discussion",
  "discussions",
  "conversation",
  "conversations",
  "message",
  "messages",
  "thread",
  "please",
  "tell",
  "me",
  "us",
  "group",
  "room",
  "team",
  "chat",
  "channel",
  "everyone",
  "everybody",
  "member",
  "members",
  "key",
  "points",
  "main",
  "topics",
  "action",
  "items",
  "happened",
  "happen",
  "happening",
  "history",
  "recent",
  "latest",
  "all",
  "up",
]);

function isGeneralRecapPrefix(prefix: string): boolean {
  const folded = foldSearchText(prefix).trim();
  if (!folded || TRAILING_SUBJECT_LINK_RE.test(folded)) {
    return false;
  }
  if (QUERY_CODE_TOKEN_RE.test(folded)) {
    return false;
  }
  if (!RECAP_INTENT_PHRASE_RE.test(folded)) {
    return false;
  }
  const remainder = folded
    .replace(RECAP_TIME_PHRASE_RE, " ")
    .replace(RECAP_INTENT_STRIP_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
  const substantiveTokens = remainder
    .split(/[^a-z0-9_-]+/g)
    .map((token) => token.replace(/^[-_]+|[-_]+$/g, ""))
    .filter((token) => token.length >= 2 && !RECAP_NON_TOPIC_TOKENS.has(token));
  return substantiveTokens.length === 0;
}

export const MAX_ASSISTANT_QUERY_LENGTH = 2000;

export function hasAssistantMentionToken(content: string): boolean {
  return ASSISTANT_MENTION_TOKEN_RE.test(content);
}

export function extractAssistantMentionQuery(
  content: string,
  pickedMentionDisplayNames?: readonly string[],
): string {
  const base = content
    .replace(ASSISTANT_MENTION_STRIP_RE, " ")
    .replace(/^[\s,:;-]+/u, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!base || !pickedMentionDisplayNames || pickedMentionDisplayNames.length === 0) {
    return base;
  }

  const sortedNames = [
    ...new Set(
      pickedMentionDisplayNames
        .map((name) => name.trim())
        .filter((name) => name.length > 0),
    ),
  ].sort((a, b) => b.length - a.length);
  if (sortedNames.length === 0) {
    return base;
  }

  // Peel consecutive trailing picked @DisplayName tags (optionally followed by . or !, never ?).
  let working = base.replace(/[.!]+$/u, "").trimEnd();
  let peeledCount = 0;
  while (working.length > 0) {
    let matched = false;
    for (const displayName of sortedNames) {
      const token = `@${displayName}`;
      if (working.endsWith(token)) {
        const beforeIdx = working.length - token.length;
        const charBefore = beforeIdx > 0 ? working[beforeIdx - 1] : "";
        if (beforeIdx === 0 || /[\s,;:/&+-]/u.test(charBefore)) {
          working = working
            .slice(0, beforeIdx)
            .replace(/[\s,&+-]+$/u, "")
            .trimEnd();
          peeledCount += 1;
          matched = true;
          break;
        }
      }
    }
    if (!matched) break;
  }

  if (peeledCount === 0 || working.length === 0) {
    return base;
  }

  // Strip trailing picked mentions when they follow a finished sentence (?, !, ., ;)
  // or trail a general recap prompt without a phrase linking them to the question.
  if (/[?!.;]$/u.test(working) || isGeneralRecapPrefix(working)) {
    return working;
  }

  return base;
}

export function matchesAssistantMentionTerm(term: string): boolean {
  if (term === "") return true;
  if (/\s/.test(term)) return false;
  const folded = foldSearchText(term);
  return (
    "continuumai".startsWith(folded) ||
    "ai".startsWith(folded) ||
    matchesNamePrefixes("Continuum AI", term)
  );
}

export function resolveBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz.trim().length > 0 && tz.length <= 64) {
      return tz;
    }
  } catch {
    // Fall back to canonical default timezone.
  }
  return "Asia/Ho_Chi_Minh";
}

export function buildAssistantMentionInput(
  query: string,
): ChatAssistantMentionInput {
  return {
    handle: CONTINUUM_AI_HANDLE,
    query: query.trim(),
    timezone: resolveBrowserTimezone(),
  };
}

export type DmAssistantCapabilitySource = Readonly<{
  capabilities?: ChatCapabilities;
  dataUpdatedAt?: number;
  enabled?: boolean;
  scope?: "conversation" | "page";
}>;

export function resolveFreshDmAssistantCapability(input: Readonly<{
  conversation: Pick<ChatConversation, "type" | "capabilities"> | undefined;
  detail?: DmAssistantCapabilitySource;
  list?: DmAssistantCapabilitySource;
}>): boolean {
  if (
    !input.conversation ||
    (input.conversation.type !== "DIRECT" && input.conversation.type !== "ROOM")
  ) {
    return false;
  }

  const detailEnabled = input.detail?.enabled ?? true;
  const detailValue = input.detail?.capabilities?.dmAssistantEnabled;
  const detailUpdatedAt = input.detail?.dataUpdatedAt ?? 0;

  // For ROOM conversations, page/list-level capabilities (workspace flag on GET /conversations)
  // MUST NEVER enable or override a room's own capability (older BE sets page=true, room=false).
  const ignorePageListForRoom =
    input.conversation.type === "ROOM" && input.list?.scope === "page";

  const listEnabled = ignorePageListForRoom
    ? false
    : (input.list?.enabled ?? true);
  const listValue = ignorePageListForRoom
    ? undefined
    : (input.list?.capabilities?.dmAssistantEnabled ??
      (input.list === undefined
        ? input.conversation.capabilities?.dmAssistantEnabled
        : undefined));
  const listUpdatedAt = ignorePageListForRoom
    ? 0
    : (input.list?.dataUpdatedAt ?? 0);

  if (detailValue !== undefined && listValue !== undefined) {
    if (!detailEnabled && listEnabled) {
      return listValue;
    }
    if (detailEnabled && !listEnabled) {
      return detailValue;
    }
    if (
      detailUpdatedAt > 0 &&
      listUpdatedAt > 0 &&
      detailUpdatedAt !== listUpdatedAt
    ) {
      return detailUpdatedAt > listUpdatedAt ? detailValue : listValue;
    }
    return detailValue && listValue;
  }

  if (detailValue !== undefined && detailEnabled) {
    return detailValue;
  }
  if (listValue !== undefined && listEnabled) {
    return listValue;
  }
  if (detailValue !== undefined) {
    return detailValue;
  }
  if (listValue !== undefined) {
    return listValue;
  }
  return Boolean(input.conversation.capabilities?.dmAssistantEnabled);
}

export function isDmAssistantEnabledForConversation(
  conversation: Pick<ChatConversation, "type" | "capabilities"> | undefined,
  fallbackCapabilities?: ChatCapabilities,
  preferredCapabilities?: ChatCapabilities,
): boolean {
  if (
    !conversation ||
    (conversation.type !== "DIRECT" && conversation.type !== "ROOM")
  ) {
    return false;
  }
  if (conversation.type === "ROOM") {
    return Boolean(
      preferredCapabilities?.dmAssistantEnabled ??
        conversation.capabilities?.dmAssistantEnabled,
    );
  }
  return Boolean(
    preferredCapabilities?.dmAssistantEnabled ??
      conversation.capabilities?.dmAssistantEnabled ??
      fallbackCapabilities?.dmAssistantEnabled,
  );
}

export function getAssistantRetryPayload(triggerMessage: ChatMessage): {
  content: string;
  assistantMention: ChatAssistantMentionInput;
} | null {
  const query =
    triggerMessage.assistantMention?.query?.trim() ||
    extractAssistantMentionQuery(triggerMessage.content);
  if (!query || query.length > MAX_ASSISTANT_QUERY_LENGTH) {
    return null;
  }
  return {
    content: `@${CONTINUUM_AI_HANDLE} ${query}`,
    assistantMention: buildAssistantMentionInput(query),
  };
}

export function buildAssistantRetryFingerprint(
  triggerMessage: Pick<
    ChatMessage,
    "conversationId" | "replyToMessageId" | "assistantState"
  >,
  payload: Readonly<{
    content: string;
    assistantMention: ChatAssistantMentionInput;
  }>,
): string {
  return JSON.stringify([
    triggerMessage.conversationId,
    triggerMessage.replyToMessageId ?? null,
    triggerMessage.assistantState?.jobId ?? null,
    payload.content,
    payload.assistantMention.handle,
    payload.assistantMention.query ?? "",
    payload.assistantMention.timezone ?? "",
  ]);
}

export function resolveChatSendErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "CHAT_ASSISTANT_RATE_LIMITED":
        return "assistantErrorRateLimited";
      case "CHAT_AI_NOT_ENABLED":
        return "assistantErrorDisabled";
      case "CHAT_ASSISTANT_QUERY_INVALID":
        return "assistantQueryEmpty";
      case "CHAT_ASSISTANT_DIRECT_ONLY":
        return "assistantErrorDirectOnly";
      case "CHAT_DIRECT_UNAVAILABLE":
        return "assistantErrorBlocked";
      default:
        break;
    }
    if (error.status === 429) {
      return "assistantErrorRateLimited";
    }
  }
  return "sendError";
}

export function isAssistantStatusEvent(
  value: unknown,
): value is ChatAssistantStatusEvent {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.conversationId === "string" &&
    typeof candidate.triggerMessageId === "string" &&
    typeof candidate.jobId === "string" &&
    typeof candidate.status === "string" &&
    VALID_ASSISTANT_STATUSES.has(candidate.status as ChatAssistantStatus) &&
    (candidate.failureCode === null ||
      (typeof candidate.failureCode === "string" &&
        VALID_FAILURE_CODES.has(
          candidate.failureCode as ChatAssistantFailureCode,
        ))) &&
    (candidate.responseMessageId === null ||
      typeof candidate.responseMessageId === "string") &&
    typeof candidate.updatedAt === "string"
  );
}

export function applyAssistantStatusToMessagePage(
  page: ChatPage<ChatMessage> | undefined,
  event: ChatAssistantStatusEvent,
): ChatPage<ChatMessage> | undefined {
  if (!page) return page;
  let changed = false;
  const nextState: ChatAssistantJobState = {
    jobId: event.jobId,
    status: event.status,
    failureCode: event.failureCode,
    responseMessageId: event.responseMessageId,
    updatedAt: event.updatedAt,
  };
  const data = page.data.map((message) => {
    if (message.id !== event.triggerMessageId) return message;
    if (message.deletedAt) {
      if (message.assistantState === undefined) return message;
      changed = true;
      return {
        ...message,
        assistantState: undefined,
      };
    }
    const merged = mergeAssistantState(message.assistantState, nextState);
    if (!merged || isSameAssistantState(message.assistantState, merged)) {
      return message;
    }
    changed = true;
    return {
      ...message,
      assistantState: merged,
    };
  });
  return changed ? { ...page, data } : page;
}

export function syncTriggerStateFromAssistantMessage(
  page: ChatPage<ChatMessage> | undefined,
  incoming: ChatMessage,
): ChatPage<ChatMessage> | undefined {
  if (!isAssistantMessage(incoming) || !incoming.triggerMessageId) {
    return page;
  }
  const resolvedStatus: ChatAssistantStatus =
    incoming.assistantStatus === "INSUFFICIENT_EVIDENCE"
      ? "INSUFFICIENT_EVIDENCE"
      : "COMPLETED";
  const existingTrigger = page?.data.find(
    (item) => item.id === incoming.triggerMessageId,
  );
  if (
    existingTrigger?.deletedAt ||
    getDeletedMessageTombstone(incoming.triggerMessageId)
  ) {
    if (!page || !existingTrigger || existingTrigger.assistantState === undefined) {
      return page;
    }
    return {
      ...page,
      data: page.data.map((item) =>
        item.id === incoming.triggerMessageId
          ? { ...item, assistantState: undefined }
          : item,
      ),
    };
  }
  const tracked = getAssistantStateTombstone(incoming.triggerMessageId);
  const incomingState: ChatAssistantJobState = {
    jobId:
      existingTrigger?.assistantState?.jobId ?? tracked?.jobId ?? incoming.id,
    status: resolvedStatus,
    failureCode: null,
    responseMessageId: incoming.id,
    updatedAt: incoming.createdAt,
  };
  const effectiveState = recordAssistantStateTombstone(
    incoming.triggerMessageId,
    incomingState,
  );
  if (!page) {
    return page;
  }
  let changed = false;
  const data = page.data.map((item) => {
    if (item.id !== incoming.triggerMessageId) return item;
    if (item.deletedAt) {
      if (item.assistantState === undefined) return item;
      changed = true;
      return {
        ...item,
        assistantState: undefined,
      };
    }
    const merged = mergeAssistantState(item.assistantState, effectiveState);
    if (!merged || isSameAssistantState(item.assistantState, merged)) {
      return item;
    }
    changed = true;
    return {
      ...item,
      assistantState: merged,
    };
  });
  return changed ? { ...page, data } : page;
}

export function applyAssistantStatusToCaches(
  queryClient: QueryClient,
  organizationId: string,
  event: ChatAssistantStatusEvent,
): void {
  if (getDeletedMessageTombstone(event.triggerMessageId)) {
    return;
  }
  const incomingState: ChatAssistantJobState = {
    jobId: event.jobId,
    status: event.status,
    failureCode: event.failureCode,
    responseMessageId: event.responseMessageId,
    updatedAt: event.updatedAt,
  };
  const effectiveState = recordAssistantStateTombstone(
    event.triggerMessageId,
    incomingState,
  );
  const effectiveEvent: ChatAssistantStatusEvent = {
    ...event,
    jobId: effectiveState.jobId,
    status: effectiveState.status,
    failureCode: effectiveState.failureCode,
    responseMessageId: effectiveState.responseMessageId,
    updatedAt: effectiveState.updatedAt,
  };

  const baseKey = chatKeys.messages(organizationId, event.conversationId);
  queryClient.setQueriesData<ChatPage<ChatMessage>>(
    { queryKey: baseKey },
    (page) => applyAssistantStatusToMessagePage(page, effectiveEvent),
  );

  if (
    (event.status === "COMPLETED" ||
      event.status === "INSUFFICIENT_EVIDENCE") &&
    (effectiveEvent.status === "COMPLETED" ||
      effectiveEvent.status === "INSUFFICIENT_EVIDENCE")
  ) {
    const responseId =
      effectiveEvent.responseMessageId ?? event.responseMessageId;
    const regularPage =
      queryClient.getQueryData<ChatPage<ChatMessage>>(baseKey);
    const hasResponse =
      Boolean(responseId) &&
      Boolean(regularPage?.data.some((item) => item.id === responseId));
    if (!hasResponse) {
      void queryClient.invalidateQueries({ queryKey: baseKey });
      void queryClient.invalidateQueries({
        queryKey: chatKeys.conversations(organizationId),
      });
    }
  }
}

export function invalidateConversationMessageQueries(
  queryClient: QueryClient,
  organizationId: string,
  conversationId: string,
): Promise<void> {
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: chatKeys.messages(organizationId, conversationId),
    }),
    queryClient.invalidateQueries({
      queryKey: chatKeys.search(organizationId, conversationId),
    }),
    queryClient.invalidateQueries({
      queryKey: chatKeys.toolsSearch(organizationId),
      predicate: (query) => {
        const queryCid = query.queryKey[4];
        const onlyCurrent = query.queryKey[10];
        return (
          queryCid === undefined ||
          queryCid === "" ||
          queryCid === conversationId ||
          onlyCurrent === false
        );
      },
    }),
    queryClient.invalidateQueries({
      queryKey: chatKeys.toolsLibrary(organizationId, conversationId),
    }),
  ]).then(() => undefined);
}
