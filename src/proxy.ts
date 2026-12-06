import { NextResponse, type NextRequest } from "next/server";

// Unauthenticated visitors are sent to the login page and returned to the
// requested page (e.g. a QR-linked item) after signing in.
export function proxy(req: NextRequest) {
  if (!req.cookies.get("fl_session")) {
    const url = req.nextUrl.clone();
    const next = req.nextUrl.pathname + req.nextUrl.search;
    url.pathname = "/login";
    url.search = next && next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|api|_next|favicon.ico|.*\\..*).*)"],
};
