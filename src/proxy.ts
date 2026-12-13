import { NextResponse, type NextRequest } from "next/server";
import { isAdminAuthorized } from "@/lib/admin-auth";
import { SESSION_COOKIE, SESSION_MAX_AGE, shouldRefreshSessionCookie } from "@/lib/session-cookie";
import { DEVICE_COOKIE, isValidDeviceId, shouldUseSecureCookie } from "@/lib/device-cookie";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** Gives every browser an anonymous device id (used for the lookup rate limit). */
function withDeviceCookie(request: NextRequest): NextResponse {
  if (isValidDeviceId(request.cookies.get(DEVICE_COOKIE)?.value)) return NextResponse.next();

  const deviceId = crypto.randomUUID();
  // Forward the cookie on the request so Server Components see it on the first visit.
  request.cookies.set(DEVICE_COOKIE, deviceId);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(DEVICE_COOKIE, deviceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(process.env),
    maxAge: ONE_YEAR_SECONDS,
    path: "/",
  });
  return response;
}

function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export function proxy(request: NextRequest): NextResponse {
  if (
    isAdminPath(request.nextUrl.pathname) &&
    !isAdminAuthorized(request.headers.get("authorization"), process.env)
  ) {
    return new NextResponse("Authentication required", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Ricochet admin"' },
    });
  }
  const response = withDeviceCookie(request);
  const session = request.cookies.get(SESSION_COOKIE)?.value;
  if (shouldRefreshSessionCookie(request.method, session)) {
    // Slide the browser-side expiry; the database side slides in findSessionUser.
    response.cookies.set(SESSION_COOKIE, session!, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(process.env),
      maxAge: SESSION_MAX_AGE,
      path: "/",
    });
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|api/health|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest|js|css)$).*)",
  ],
};
