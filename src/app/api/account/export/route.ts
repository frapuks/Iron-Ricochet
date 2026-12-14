import { getCurrentUser } from "@/server/current-user";
import { buildAccountExport } from "@/server/profile";

// Read-only GET: no Origin check needed. Never cached, it holds personal data.
export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401, headers: { "Cache-Control": "no-store" } });
  const now = new Date();
  const data = await buildAccountExport(user.id, now);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="ricochet-mes-donnees-${now.toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
