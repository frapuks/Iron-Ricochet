import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, shouldRefreshSessionCookie } from "@/lib/session-cookie";
import { DEVICE_COOKIE, DEVICE_COOKIE_MAX_AGE, isValidDeviceId, shouldUseSecureCookie } from "@/lib/device-cookie";

/**
 * Gives every browser an anonymous device id (used for the lookup rate limit). /api/places is left out of
 * the matcher on purpose: a cookie-less client must reach getDeviceId() as null and share one bucket.
 */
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
    maxAge: DEVICE_COOKIE_MAX_AGE,
    path: "/",
  });
  return response;
}

export function proxy(request: NextRequest): NextResponse {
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
    "/((?!_next/static|_next/image|api/health|api/places/|icon/|apple-icon|manifest\\.webmanifest|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest|js|css)$).*)",
  ],
};
