import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, decideAccess, verifySession } from "@/lib/auth";

// Every page and every dashboard PDF sits behind the login. Only the login
// page, the auth API and the static brand/Next assets are public.
export const config = {
  matcher: ["/((?!login|api/auth|_next/static|_next/image|brand|favicon.ico).*)"],
};

export async function middleware(req: NextRequest) {
  // Local use only (PDF generation, development). Never honoured on Vercel.
  if (process.env.AUTH_DISABLED === "1" && !process.env.VERCEL) {
    return NextResponse.next();
  }

  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return new NextResponse("Authentication is not configured.", { status: 503 });
  }

  const { pathname, search } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value, secret);

  if (!session) {
    const login = new URL("/login", req.url);
    if (pathname !== "/") login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }

  const access = decideAccess(session, pathname);
  if (access.type === "allow") return NextResponse.next();
  if (access.type === "redirect") return NextResponse.redirect(new URL(access.to, req.url));
  return new NextResponse("Not found", { status: 404 });
}
