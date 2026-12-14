import { redirect } from "next/navigation";
import { requireAdminPage } from "@/server/admin-guard";

export default async function AdminPage(): Promise<never> {
  await requireAdminPage("/admin");
  redirect("/admin/reports");
}
