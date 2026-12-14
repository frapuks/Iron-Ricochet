import type { Metadata } from "next";
import { getLegalDoc, LegalPage } from "@/components/legal/legal-page";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLegalDoc("privacy")).title };
}

export default async function PrivacyPage() {
  return <LegalPage kind="privacy" doc={await getLegalDoc("privacy")} />;
}
