import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_COOKIE } from "@/lib/device";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** Gives every browser an anonymous device id (used for the lookup rate limit). */
function withDeviceCookie(request: NextRequest): NextResponse {
  if (request.cookies.has(DEVICE_COOKIE)) return NextResponse.next();

  const deviceId = crypto.randomUUID();
  // Forward the cookie on the request so Server Components see it on the first visit.
  request.cookies.set(DEVICE_COOKIE, deviceId);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(DEVICE_COOKIE, deviceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: ONE_YEAR_SECONDS,
    path: "/",
  });
  return response;
}

export function proxy(request: NextRequest): NextResponse {
  return withDeviceCookie(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|api/health|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest|js|css)$).*)",
  ],
};
