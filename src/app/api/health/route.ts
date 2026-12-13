import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function checkHealth(ping: () => Promise<unknown>): Promise<Response> {
  try {
    await ping();
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "error" }, { status: 503 });
  }
}

export function GET(): Promise<Response> {
  return checkHealth(() => db.$queryRaw`SELECT 1`);
}
