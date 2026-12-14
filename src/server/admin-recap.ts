import { db } from "@/lib/db";
import { queueSummary } from "./moderation-queue";
import { moderationMail, type Recipient } from "./moderation-mail";
import { sendMail, describeMailError, type MailMessage } from "./mailer";

export async function listAdminRecipients(): Promise<Recipient[]> {
  const admins = await db.user.findMany({
    where: { role: "ADMIN", deletedAt: null },
    select: { email: true, locale: true, pseudonym: true },
  });
  return admins;
}

/** One recap mail per admin, in their language; none when nothing is waiting. */
export async function buildAdminRecap(
  summary: { count: number; oldest: Date | null },
  admins: Recipient[],
): Promise<MailMessage[]> {
  if (summary.count === 0 || !summary.oldest) return [];
  const oldest = summary.oldest;
  return Promise.all(
    admins.map((admin) => {
      const date = new Intl.DateTimeFormat(admin.locale, {
        day: "numeric",
        month: "long",
        timeZone: "Europe/Paris",
      }).format(oldest);
      return moderationMail("adminRecap", admin, { count: summary.count, date }, "/admin/reports");
    }),
  );
}

/** Sends the daily recap. Throws only when every mail failed, so the slot is retried at the next start. */
export async function sendAdminRecap(): Promise<void> {
  const mails = await buildAdminRecap(await queueSummary(), await listAdminRecipients());
  let failures = 0;
  for (const mail of mails) {
    try {
      await sendMail(mail);
    } catch (e) {
      failures++;
      console.error("[scheduler] admin-recap mail failed:", describeMailError(e));
    }
  }
  if (mails.length > 0 && failures === mails.length) throw new Error("every admin recap mail failed");
}
