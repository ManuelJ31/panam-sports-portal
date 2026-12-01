import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { getLatestReportForNoc } from "@/lib/reports";

export const dynamic = "force-dynamic";

// Landing point after sign-in: committee users go straight to the latest
// weekly report of their committee, everyone else to the group overview.
export async function GET(req: NextRequest) {
  const secret = process.env.AUTH_SECRET;
  const session = secret ? await verifySession(req.cookies.get(SESSION_COOKIE)?.value, secret) : null;

  if (!session) return NextResponse.redirect(new URL("/login", req.url));
  if (session.role !== "noc" || !session.noc) return NextResponse.redirect(new URL("/", req.url));

  const latest = getLatestReportForNoc(session.noc);
  if (!latest) {
    return new NextResponse(
      "No weekly reports have been published for your committee yet. Please check back soon.",
      { status: 200, headers: { "content-type": "text/plain; charset=utf-8" } }
    );
  }
  return NextResponse.redirect(new URL(`/report/${latest.id}`, req.url));
}
