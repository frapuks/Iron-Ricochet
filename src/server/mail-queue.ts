import { after } from "next/server";
import { describeMailError, sendMail, type MailMessage } from "./mailer";

async function sendAll(mails: MailMessage[]): Promise<void> {
  for (const m of mails) {
    try {
      await sendMail(m);
    } catch (e) {
      console.error("[mail] background send failed:", m.subject, describeMailError(e));
    }
  }
}

/** Sends the mails after the response, one by one: a failure is logged and the next one still goes. */
export function sendInBackground(mails: MailMessage[]): void {
  if (mails.length === 0) return;
  try {
    after(() => sendAll(mails));
  } catch {
    // Outside a request scope (tests, scripts): fall back to a detached promise.
    void sendAll(mails);
  }
}
