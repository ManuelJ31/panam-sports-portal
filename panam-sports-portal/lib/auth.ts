// Session handling shared by the middleware (Edge runtime) and the login
// route (Node runtime). Only Web Crypto is used here, so it runs in both.
//
// A session is a small JSON payload signed with HMAC-SHA256 and stored in an
// httpOnly cookie. Nothing is kept on the server: the signature proves the
// payload (who, which role, which committee, until when) was issued by us.

export const SESSION_COOKIE = "ps_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

/** owner and admin see every committee; noc sees only its own. */
export type Role = "owner" | "admin" | "noc";

export interface Session {
  /** Username. */
  u: string;
  /** Display name, e.g. "Grenada" or "Olympic Solidarity". */
  label: string;
  role: Role;
  /** Committee code for role "noc". */
  noc?: string;
  /** Expiry, seconds since epoch. */
  exp: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signSession(session: Session, secret: string): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(session)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySession(
  token: string | undefined,
  secret: string
): Promise<Session | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      fromBase64Url(sig),
      encoder.encode(body)
    );
    if (!ok) return null;
    const session = JSON.parse(decoder.decode(fromBase64Url(body))) as Session;
    if (typeof session.exp !== "number" || session.exp < Date.now() / 1000) return null;
    if (session.role !== "owner" && session.role !== "admin" && session.role !== "noc") return null;
    if (session.role === "noc" && !/^[A-Z]{3}$/.test(session.noc ?? "")) return null;
    return session;
  } catch {
    return null;
  }
}

export type Access =
  | { type: "allow" }
  | { type: "redirect"; to: string }
  | { type: "deny" };

const ALLOW: Access = { type: "allow" };

/**
 * Decides whether a signed-in user may open a path. Committee users are
 * limited to their own committee (report pages, athlete section, PDFs);
 * everything not listed is refused (default deny).
 */
export function decideAccess(session: Session, pathname: string): Access {
  if (session.role !== "noc") return ALLOW;

  const noc = session.noc as string;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  if (path === "/home") return ALLOW;
  if (new RegExp(`^/report/PS-${noc}-[A-Za-z0-9-]+$`).test(path)) return ALLOW;
  if (path === `/athletes/${noc}`) return ALLOW;
  if (new RegExp(`^/dashboards/PS-${noc}-[A-Za-z0-9-]+\\.pdf$`).test(path)) return ALLOW;
  if (path === "/athletes") return { type: "redirect", to: `/athletes/${noc}` };
  if (path.startsWith("/dashboards/")) return { type: "deny" };
  return { type: "redirect", to: "/home" };
}
