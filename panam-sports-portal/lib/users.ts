// Server-only helpers for the user list and password checks (Node runtime).
// Users come from the AUTH_USERS environment variable: base64 of a JSON array
// of { username, label, role, noc?, hash }. Passwords are never stored, only
// salted scrypt hashes ("<saltHex>:<hashHex>"). scripts/manage-users.mjs
// generates the value.

import { scryptSync, timingSafeEqual } from "node:crypto";
import type { Role } from "@/lib/auth";

export interface UserRecord {
  username: string;
  label: string;
  role: Role;
  noc?: string;
  hash: string;
}

export function loadUsers(): UserRecord[] {
  const raw = process.env.AUTH_USERS;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    return Array.isArray(parsed) ? (parsed as UserRecord[]) : [];
  } catch {
    return [];
  }
}

// Used when the username does not exist, so a wrong user and a wrong password
// take the same time to answer.
const DUMMY_HASH = `${"00".repeat(16)}:${"00".repeat(32)}`;

export function verifyPassword(password: string, stored: string | undefined): boolean {
  const [saltHex, hashHex] = (stored ?? DUMMY_HASH).split(":");
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(actual, expected) && stored !== undefined;
}
