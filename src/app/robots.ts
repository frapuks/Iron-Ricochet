import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api/",
        "/j/",
        "/account",
        "/tokens",
        "/notifications",
        "/unsubscribe/",
        "/login",
        "/reset-password",
        "/verify-email",
        "/confirm-email",
      ],
    },
  };
}
