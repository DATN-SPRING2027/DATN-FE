"use client";

import { registerSessionCacheCleanup } from "@/lib/session-cleanup";
import type { TaskAssistantTurn } from "./task-assistant.types";

export type TaskAssistantScopeParts = Readonly<{
  userId: string;
  organizationId: string;
  projectId: string;
  taskId: string;
}>;

/**
 * In-memory conversation store strictly isolated by principal + org + project + task
 * (§12.6, SHARED_AI_CONTRACT_V1 §9). Never persisted to localStorage so confidential
 * task answers cannot survive logout or user switch.
 */
const MAX_STORED_CONVERSATIONS = 20;
const MAX_TURNS_PER_CONVERSATION = 30;

const conversations = new Map<string, readonly TaskAssistantTurn[]>();
const listeners = new Set<() => void>();
let cleanupRegistered = false;

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function buildTaskAssistantConversationKey(
  scope: TaskAssistantScopeParts,
): string {
  return [
    scope.userId.trim().toLowerCase(),
    scope.organizationId.trim().toLowerCase(),
    scope.projectId.trim().toLowerCase(),
    scope.taskId.trim().toLowerCase(),
  ].join("::");
}

export function ensureTaskAssistantCleanupRegistered(): void {
  if (cleanupRegistered) return;
  cleanupRegistered = true;
  registerSessionCacheCleanup(() => {
    clearAllTaskAssistantConversations();
  });
}

export function getTaskAssistantTurns(
  conversationKey: string,
): readonly TaskAssistantTurn[] {
  return conversations.get(conversationKey) ?? EMPTY_TURNS;
}

const EMPTY_TURNS: readonly TaskAssistantTurn[] = [];

export function setTaskAssistantTurns(
  conversationKey: string,
  turns: readonly TaskAssistantTurn[],
): void {
  ensureTaskAssistantCleanupRegistered();
  const bounded =
    turns.length > MAX_TURNS_PER_CONVERSATION
      ? turns.slice(turns.length - MAX_TURNS_PER_CONVERSATION)
      : turns;
  // Refresh LRU ordering
  conversations.delete(conversationKey);
  if (bounded.length > 0) {
    conversations.set(conversationKey, bounded);
  }
  while (conversations.size > MAX_STORED_CONVERSATIONS) {
    const oldestKey = conversations.keys().next().value;
    if (!oldestKey) break;
    conversations.delete(oldestKey);
  }
  emitChange();
}

export function clearTaskAssistantConversation(conversationKey: string): void {
  if (conversations.delete(conversationKey)) {
    emitChange();
  }
}

export function clearAllTaskAssistantConversations(): void {
  if (conversations.size > 0) {
    conversations.clear();
    emitChange();
  }
}

export function subscribeTaskAssistantStore(
  listener: () => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
