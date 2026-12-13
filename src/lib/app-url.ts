const DEFAULT_DEV_URL = "http://localhost:3000";

/** Public address of the site, without trailing slash (used in QR codes and emails). */
export function getAppUrl(
  env: { APP_URL?: string; NODE_ENV?: string } = process.env,
): string {
  const configured = env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (env.NODE_ENV === "production") {
    throw new Error("APP_URL must be set in production (public address of the site).");
  }
  return DEFAULT_DEV_URL;
}

/** The URL encoded in a token's QR code. */
export function buildTokenUrl(appUrl: string, code: string): string {
  return `${appUrl.replace(/\/+$/, "")}/j/${code}?scan=1`;
}

export function tokenUrl(
  code: string,
  env: { APP_URL?: string; NODE_ENV?: string } = process.env,
): string {
  return buildTokenUrl(getAppUrl(env), code);
}
