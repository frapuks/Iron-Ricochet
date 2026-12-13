import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

type Mail = { to: string; subject: string; text: string };

async function readOutbox(dir: string): Promise<Mail[]> {
  let names: string[] = [];
  try {
    names = (await readdir(dir)).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  const mails: Mail[] = [];
  for (const name of names) {
    try {
      mails.push(JSON.parse(await readFile(path.join(dir, name), "utf8")) as Mail);
    } catch {
      // A file still being written: picked up on the next poll.
    }
  }
  return mails;
}

function outboxDir(): string {
  const dir = process.env.MAIL_OUTBOX_DIR;
  if (!dir) throw new Error("MAIL_OUTBOX_DIR is not set");
  return dir;
}

/** Polls the mail outbox until a mail to `to` with `subject` shows up. */
export async function waitForMail(to: string, subject: string, timeoutMs = 5000): Promise<{ text: string }> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = (await readOutbox(outboxDir())).find((m) => m.to === to && m.subject === subject);
    if (found) return { text: found.text };
    if (Date.now() > deadline) throw new Error(`No mail "${subject}" for ${to} within ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** True when the outbox holds any mail for `to`. */
export async function hasMailTo(to: string): Promise<boolean> {
  return (await readOutbox(outboxDir())).some((m) => m.to === to);
}

/** First URL in `text` containing `path`, reduced to its pathname + search. */
export function linkIn(text: string, path: string): string {
  const urls = text.match(/https?:\/\/[^\s<>"]+/g) ?? [];
  const url = urls.find((u) => u.includes(path));
  if (!url) throw new Error(`No link containing ${path} in the mail`);
  const parsed = new URL(url);
  return parsed.pathname + parsed.search;
}
