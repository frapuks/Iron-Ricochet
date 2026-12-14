import type { Metadata } from "next";
import { getLegalDoc, LegalPage } from "@/components/legal/legal-page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLegalDoc("legal")).title };
}

export default async function LegalNoticePage() {
  return <LegalPage kind="legal" doc={await getLegalDoc("legal")} />;
}
