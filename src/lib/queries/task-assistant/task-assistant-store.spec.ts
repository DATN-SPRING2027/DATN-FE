import { describe, expect, it } from "vitest";
import { clearAllClientSessionCaches } from "@/lib/session-cleanup";
import {
  buildTaskAssistantConversationKey,
  clearAllTaskAssistantConversations,
  ensureTaskAssistantCleanupRegistered,
  getTaskAssistantTurns,
  setTaskAssistantTurns,
} from "./task-assistant-store";
import type { TaskAssistantTurn } from "./task-assistant.types";

function makeTurn(question: string): TaskAssistantTurn {
  return {
    id: `turn-${question}`,
    question,
    askedAt: "2026-12-16T06:45:00.000Z",
    status: "completed",
    contextRevision: "task-v1-abc",
    response: null,
    errorCode: null,
    errorStatus: null,
  };
}

describe("task-assistant-store isolation", () => {
  it("isolates conversations strictly by principal + org + project + task", () => {
    clearAllTaskAssistantConversations();
    const keyUserATask1 = buildTaskAssistantConversationKey({
      userId: "user-a",
      organizationId: "org-1",
      projectId: "proj-1",
      taskId: "task-1",
    });
    const keyUserATask2 = buildTaskAssistantConversationKey({
      userId: "user-a",
      organizationId: "org-1",
      projectId: "proj-1",
      taskId: "task-2",
    });
    const keyUserBTask1 = buildTaskAssistantConversationKey({
      userId: "user-b",
      organizationId: "org-1",
      projectId: "proj-1",
      taskId: "task-1",
    });

    setTaskAssistantTurns(keyUserATask1, [makeTurn("Confidential task 1 question")]);

    expect(getTaskAssistantTurns(keyUserATask1)).toHaveLength(1);
    expect(getTaskAssistantTurns(keyUserATask2)).toEqual([]);
    expect(getTaskAssistantTurns(keyUserBTask1)).toEqual([]);
  });

  it("wipes all conversations automatically on user switch / session cleanup (§12.7)", () => {
    clearAllTaskAssistantConversations();
    ensureTaskAssistantCleanupRegistered();
    const key = buildTaskAssistantConversationKey({
      userId: "user-a",
      organizationId: "org-1",
      projectId: "proj-1",
      taskId: "task-1",
    });
    setTaskAssistantTurns(key, [makeTurn("Secret answer for user A")]);
    expect(getTaskAssistantTurns(key)).toHaveLength(1);

    clearAllClientSessionCaches();

    expect(getTaskAssistantTurns(key)).toEqual([]);
  });
});
