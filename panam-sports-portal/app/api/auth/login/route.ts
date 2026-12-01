import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, type Session } from "@/lib/auth";
import { loadUsers, verifyPassword } from "@/lib/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Authentication is not configured." }, { status: 503 });
  }

  const body = (await req.json().catch(() => null)) as {
    username?: unknown;
    password?: unknown;
  } | null;
  const username = String(body?.username ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "").trim();

  const user = loadUsers().find((u) => u.username === username);
  const valid = verifyPassword(password, user?.hash);

  if (!user || !valid) {
    // Slows down password guessing.
    await new Promise((resolve) => setTimeout(resolve, 600));
    return NextResponse.json({ error: "Incorrect username or password." }, { status: 401 });
  }

  const session: Session = {
    u: user.username,
    label: user.label,
    role: user.role,
    noc: user.role === "noc" ? user.noc : undefined,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession(session, secret), {
    httpOnly: true,
    sameSite: "lax",
    secure: req.headers.get("x-forwarded-proto") === "https" || req.nextUrl.protocol === "https:",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}
