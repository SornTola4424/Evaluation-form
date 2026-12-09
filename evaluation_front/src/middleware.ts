import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const accessToken = request.cookies.get("access_token")?.value;
  const refreshToken = request.cookies.get("refresh_token")?.value;
  const isAuthenticated = Boolean(accessToken || refreshToken);

  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/register");
  const isLandingPage = pathname === "/";
  const isServePage = pathname.startsWith("/serve");
  const isApiRoute = pathname.startsWith("/api");
  const isPublicStatic =
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon.ico") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".jpg");

  if (isPublicStatic || isApiRoute || isServePage) {
    return NextResponse.next();
  }

  // If on login/register page and already authenticated, redirect to /dashboard
  if (isAuthPage && isAuthenticated) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // Landing page / welcome page is publicly accessible to everyone!
  if (isLandingPage) {
    return NextResponse.next();
  }

  // If on protected app route and not authenticated, redirect to /login
  if (!isAuthPage && !isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for:
     * - api routes
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!api|_next/static|_next/image|favicon.ico).*)",
  ],
};
