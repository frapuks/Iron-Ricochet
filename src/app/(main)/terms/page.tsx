import type { Metadata } from "next";
import { getLegalDoc, LegalPage } from "@/components/legal/legal-page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLegalDoc("terms")).title };
}

export default async function TermsPage() {
  return <LegalPage kind="terms" doc={await getLegalDoc("terms")} />;
}
