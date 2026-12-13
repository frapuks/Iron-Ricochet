import { db } from "@/lib/db";
import { getAppUrl } from "@/lib/app-url";
import { renderBatchPdf, slugify } from "@/server/batch-pdf";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const notFound = () => new Response("Not found", { status: 404 });

  const batch = await db.batch.findUnique({
    where: { id },
    select: { name: true, tokens: { select: { code: true }, orderBy: { code: "asc" } } },
  });
  if (!batch) return notFound();

  const pdf = await renderBatchPdf(
    batch,
    batch.tokens.map((t) => t.code),
    getAppUrl(),
  );
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="ricochet-${slugify(batch.name)}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
