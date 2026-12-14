import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

export type PushPayload = { title: string; body: string; url: string; tag: string };
type PushRecord = { endpoint: string; payload: PushPayload };

async function readOutbox(dir: string): Promise<PushRecord[]> {
  let names: string[] = [];
  try {
    names = (await readdir(dir)).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  const records: PushRecord[] = [];
  for (const name of names) {
    try {
      records.push(JSON.parse(await readFile(path.join(dir, name), "utf8")) as PushRecord);
    } catch {
      // A file still being written: picked up on the next poll.
    }
  }
  return records;
}

/** Polls the push outbox until a push for `endpoint` shows up. */
export async function waitForPush(endpoint: string, timeoutMs = 5000): Promise<PushPayload> {
  const dir = process.env.PUSH_OUTBOX_DIR;
  if (!dir) throw new Error("PUSH_OUTBOX_DIR is not set");
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = (await readOutbox(dir)).find((r) => r.endpoint === endpoint);
    if (found) return found.payload;
    if (Date.now() > deadline) throw new Error(`No push for ${endpoint} within ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
