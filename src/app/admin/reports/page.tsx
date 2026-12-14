import { requireAdminPage } from "@/server/admin-guard";
import { getReportRecord, listQueue } from "@/server/moderation-queue";
import { QueueList } from "./queue-list";
import { ReportRecord } from "./report-record";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  await requireAdminPage("/admin/reports");
  const { item } = await searchParams;
  const queue = await listQueue();
  const requested = typeof item === "string" && queue.some((q) => q.key === item) ? item : null;
  const selected = requested ?? queue[0]?.key ?? null;
  const record = selected ? await getReportRecord(selected) : null;
  const now = new Date();

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
      <QueueList
        items={queue}
        selected={selected}
        requested={requested !== null}
        now={now}
        className={requested ? "hidden lg:flex" : "flex"}
      />
      {record ? (
        <ReportRecord
          record={record}
          index={queue.findIndex((q) => q.key === record.key) + 1}
          total={queue.length}
          now={now}
          className={requested ? "block" : "hidden lg:block"}
        />
      ) : null}
    </div>
  );
}
