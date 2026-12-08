import {
  buildProjectWorkPath,
  type WorkDetailRouteMode,
} from "@/components/work/work-route";
import type { WorkView } from "@/components/work/WorkPageHeader";

export const MAX_RETURN_URL_LENGTH = 512;

export const RETURN_URL_ALLOWLIST = [
  "/projects/",
  "/knowledge",
  "/ai-chat",
  "/dashboard",
  "/notifications",
  "/chat",
] as const;

const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F]/;
const RELATIVE_ROOT_PATTERN = /^\/(?!\/|\\)/;
const LOCALE_PREFIX_PATTERN = /^\/(?:en|vi)(?=\/|[?#]|$)/i;
const MAX_DECODE_PASSES = 3;
const DUMMY_ORIGIN = "https://continuum.local";

function extractPathname(urlLike: string): string {
  const cutIndex = urlLike.search(/[?#]/);
  return cutIndex === -1 ? urlLike : urlLike.slice(0, cutIndex);
}

function hasPathTraversalSegment(pathname: string): boolean {
  return pathname.split("/").some((segment) => segment === "..");
}

function isAllowedReturnPathname(pathname: string): boolean {
  return RETURN_URL_ALLOWLIST.some((prefix) =>
    prefix.endsWith("/")
      ? pathname.startsWith(prefix)
      : pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function hasForbiddenCharactersOrProtocol(candidate: string): boolean {
  if (CONTROL_CHAR_PATTERN.test(candidate)) return true;
  if (!RELATIVE_ROOT_PATTERN.test(candidate)) return true;
  if (candidate.includes("\\")) return true;
  if (candidate.includes("//")) return true;
  if (candidate.includes(":")) return true;
  if (hasPathTraversalSegment(extractPathname(candidate))) return true;
  return false;
}

/**
 * Validates and normalizes an internal `returnUrl` query parameter.
 *
 * Security invariants:
 * - Relative paths only (`^\/(?!\/|\\)`)
 * - Rejects schemes/protocols (`:`), double slashes (`//`), backslashes (`\`),
 *   ASCII control characters (`\r`, `\n`, `\t`, `\0`, etc.), and `..` traversal
 *   in both raw and percent-decoded forms
 * - Enforces a 512-character upper bound
 * - Strips optional `/en` or `/vi` locale prefixes
 * - Strictly allowlists internal Continuum AI workspace prefixes
 * - Any invalid or malicious value silently returns `fallback`
 */
export function sanitizeReturnUrl(
  raw: string | null | undefined,
  fallback: string,
): string {
  if (typeof raw !== "string") return fallback;
  if (raw.length === 0 || raw.length > MAX_RETURN_URL_LENGTH) return fallback;
  if (hasForbiddenCharactersOrProtocol(raw)) return fallback;

  let decoded = raw;
  for (let pass = 0; pass < MAX_DECODE_PASSES; pass += 1) {
    let next: string;
    try {
      next = decodeURIComponent(decoded);
    } catch {
      return fallback;
    }
    if (hasForbiddenCharactersOrProtocol(next)) {
      return fallback;
    }
    if (next === decoded) {
      break;
    }
    decoded = next;
  }

  const normalized = raw.replace(LOCALE_PREFIX_PATTERN, "");
  if (!normalized || hasForbiddenCharactersOrProtocol(normalized)) {
    return fallback;
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized, DUMMY_ORIGIN);
  } catch {
    return fallback;
  }

  if (parsed.origin !== DUMMY_ORIGIN) {
    return fallback;
  }

  const normalizedPathname = extractPathname(normalized);
  if (
    hasPathTraversalSegment(parsed.pathname) ||
    !isAllowedReturnPathname(normalizedPathname) ||
    !isAllowedReturnPathname(parsed.pathname)
  ) {
    return fallback;
  }

  return normalized;
}

function appendQueryParams(basePath: string, params: URLSearchParams): string {
  const serialized = params.toString();
  return serialized ? `${basePath}?${serialized}` : basePath;
}

function appendSafeReturnUrl(
  params: URLSearchParams,
  returnUrl?: string | null,
): void {
  const safeReturnUrl = sanitizeReturnUrl(returnUrl, "");
  if (safeReturnUrl) {
    params.set("returnUrl", safeReturnUrl);
  }
}

export interface BuildTaskHrefOptions {
  projectId: string;
  taskKey?: string | null;
  taskId?: string | null;
  view?: WorkView;
  mode?: WorkDetailRouteMode | null;
  subtaskKeyOrId?: string | null;
  returnUrl?: string | null;
}

export function buildTaskHref(options: BuildTaskHrefOptions): string {
  const taskKeyOrId =
    options.taskKey?.trim() || options.taskId?.trim() || undefined;
  const basePath = buildProjectWorkPath({
    projectId: options.projectId,
    view: options.view,
    mode: taskKeyOrId ? (options.mode ?? "page") : options.mode,
    taskKeyOrId,
    subtaskKeyOrId: options.subtaskKeyOrId,
  });
  const params = new URLSearchParams();
  appendSafeReturnUrl(params, options.returnUrl);
  return appendQueryParams(basePath, params);
}

export interface BuildWorkNotesHrefOptions {
  projectId: string;
  taskId?: string | null;
  noteId?: string | null;
  returnUrl?: string | null;
}

export function buildWorkNotesHref(options: BuildWorkNotesHrefOptions): string {
  const basePath = `/projects/${encodeURIComponent(options.projectId.trim())}/work-notes`;
  const params = new URLSearchParams();
  const taskId = options.taskId?.trim();
  const noteId = options.noteId?.trim();
  if (taskId) params.set("taskId", taskId);
  if (noteId) params.set("noteId", noteId);
  appendSafeReturnUrl(params, options.returnUrl);
  return appendQueryParams(basePath, params);
}

export interface BuildDocumentHrefOptions {
  projectId: string;
  documentId?: string | null;
  version?: number | string | null;
  returnUrl?: string | null;
}

export function buildDocumentHref(options: BuildDocumentHrefOptions): string {
  const basePath = `/projects/${encodeURIComponent(options.projectId.trim())}/documents`;
  const params = new URLSearchParams();
  const documentId = options.documentId?.trim();
  const version =
    options.version !== undefined && options.version !== null
      ? String(options.version).trim()
      : "";
  if (documentId) params.set("documentId", documentId);
  if (version) params.set("version", version);
  appendSafeReturnUrl(params, options.returnUrl);
  return appendQueryParams(basePath, params);
}

export interface BuildWorkReportHrefOptions {
  projectId: string;
  reportId?: string | null;
  returnUrl?: string | null;
}

export function buildWorkReportHref(
  options: BuildWorkReportHrefOptions,
): string {
  const basePath = `/projects/${encodeURIComponent(options.projectId.trim())}/work-reports`;
  const params = new URLSearchParams();
  const reportId = options.reportId?.trim();
  if (reportId) params.set("reportId", reportId);
  appendSafeReturnUrl(params, options.returnUrl);
  return appendQueryParams(basePath, params);
}

export interface BuildHandoverHrefOptions {
  projectId: string;
  handoverId?: string | null;
  section?: string | null;
  returnUrl?: string | null;
}

export function buildHandoverHref(options: BuildHandoverHrefOptions): string {
  const encodedProjectId = encodeURIComponent(options.projectId.trim());
  const handoverId = options.handoverId?.trim();
  const basePath = handoverId
    ? `/projects/${encodedProjectId}/handover/${encodeURIComponent(handoverId)}`
    : `/projects/${encodedProjectId}/handover`;
  const params = new URLSearchParams();
  const section = options.section?.trim();
  if (section) params.set("section", section);
  appendSafeReturnUrl(params, options.returnUrl);
  return appendQueryParams(basePath, params);
}

export interface BuildAiChatHrefOptions {
  projectId?: string | null;
  prompt?: string | null;
  returnUrl?: string | null;
}

export function buildAiChatHref(options: BuildAiChatHrefOptions = {}): string {
  const basePath = "/ai-chat";
  const params = new URLSearchParams();
  const projectId = options.projectId?.trim();
  const prompt = options.prompt?.trim();
  if (projectId) params.set("projectId", projectId);
  if (prompt) params.set("prompt", prompt);
  appendSafeReturnUrl(params, options.returnUrl);
  return appendQueryParams(basePath, params);
}

export interface BuildKnowledgeUniverseHrefOptions {
  projectId?: string | null;
  unitId?: string | null;
  returnUrl?: string | null;
}

export function buildKnowledgeUniverseHref(
  options: BuildKnowledgeUniverseHrefOptions = {},
): string {
  const basePath = "/knowledge";
  const params = new URLSearchParams();
  const projectId = options.projectId?.trim();
  const unitId = options.unitId?.trim();
  if (projectId) params.set("projectId", projectId);
  if (unitId) params.set("unitId", unitId);
  appendSafeReturnUrl(params, options.returnUrl);
  return appendQueryParams(basePath, params);
}
