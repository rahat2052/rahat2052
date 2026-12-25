/**
 * Encode a bench snapshot into a URL hash so a learner can share the same
 * vessels without an account. Restore goes through `restoreBench`.
 */
import type { LabWorkspace } from "@/domain/types";
import { restoreBench } from "./restore";

const PREFIX = "w=";

function toBase64Url(bytes: string): string {
  const b64 =
    typeof btoa === "function"
      ? btoa(bytes)
      : Buffer.from(bytes, "binary").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(token: string): string {
  const b64 = token.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  return typeof atob === "function"
    ? atob(b64 + pad)
    : Buffer.from(b64 + pad, "base64").toString("binary");
}

export function encodeWorkspace(ws: LabWorkspace): string {
  const payload: LabWorkspace = {
    version: 1,
    items: ws.items,
    ...(ws.titration && Object.keys(ws.titration).length > 0 ? { titration: ws.titration } : {}),
    ...(ws.log && ws.log.length > 0 ? { log: ws.log } : {}),
  };
  const json = JSON.stringify(payload);
  const bytes = unescape(encodeURIComponent(json));
  return `${PREFIX}${toBase64Url(bytes)}`;
}

export function decodeWorkspace(hash: string): LabWorkspace | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw.startsWith(PREFIX)) return null;
  try {
    const json = decodeURIComponent(escape(fromBase64Url(raw.slice(PREFIX.length))));
    const parsed = JSON.parse(json) as LabWorkspace;
    if (parsed?.version !== 1 || !Array.isArray(parsed.items)) return null;
    const restored = restoreBench(parsed);
    return { version: 1, ...restored };
  } catch {
    return null;
  }
}

export function workspaceShareUrl(origin: string, pathname: string, ws: LabWorkspace): string | null {
  const encoded = encodeWorkspace(ws);
  if (encoded.length > 7000) return null;
  return `${origin}${pathname}#${encoded}`;
}
