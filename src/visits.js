import { assessed, verdictLabel } from "./verdict.js";
export function visitSnapshot(data, previous) {
  const seen = { ...previous?.seen };
  for (const i of data.items) {
    seen[i.id] = {
      stamp: i.stamp,
      changed: i.verdict?.changedAt || seen[i.id]?.changed,
      replies: i.replies.map((r) => r.id),
      returned: i.returned && i.history[0]?.status === "reviewed",
    };
  }
  // Keep the active sample and a bounded set of recently seen issues.
  const active = new Set(data.items.map((i) => String(i.id)));
  const older = Object.keys(seen).filter((id) => !active.has(id));
  for (const id of older.slice(0, Math.max(0, older.length - 80)))
    delete seen[id];
  return {
    visitedAt: new Date().toISOString(),
    lastScan: data.scannedAt,
    seen,
  };
}
export function changesSince(data, visit) {
  if (!visit?.visitedAt) return null;
  const rows = [];
  for (const item of data.items) {
    const was = visit.seen?.[item.id],
      v = item.verdict;
    const replies = item.replies.filter((c) =>
      was
        ? !was.replies.includes(c.id)
        : Date.parse(c.at) > Date.parse(visit.lastScan),
    ).length;
    const changed = !!(
      assessed(item) &&
      v.changedAt &&
      (was
        ? v.changedAt !== was.changed
        : Date.parse(v.changedAt) > Date.parse(visit.visitedAt))
    );
    const returned = !!(
      item.returned &&
      item.history[0]?.status === "reviewed" &&
      !was?.returned
    );
    if (replies || changed || returned)
      rows.push({ item, replies, changed, returned });
  }
  return rows;
}
export function changeText(rows, detail = false) {
  if (!rows?.length) return "Nothing new since your last visit.";
  const n = rows.reduce((n, r) => n + r.replies, 0),
    v = rows.filter((r) => r.changed).length,
    b = rows.filter((r) => r.returned).length;
  return [
    n && n + (n === 1 ? " new reply" : " new replies"),
    v &&
      (detail
        ? "Verdict changed to " + verdictLabel(rows[0].item.verdict)
        : v + (v === 1 ? " verdict changed" : " verdicts changed")),
    b && (detail ? "Back after review" : b + " back after review"),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function inQueue(i, filter, name) {
  if (filter === "mine")
    return (
      !!name.trim() &&
      i.state === "claimed" &&
      i.history[0]?.actor.trim().toLowerCase() === name.trim().toLowerCase()
    );
  if (filter === "unclaimed") return i.state === "open";
  return i.state === filter;
}
export async function readToday(rooms, request, update) {
  const queue = [...rooms];
  async function worker() {
    while (queue.length) {
      const room = queue.shift();
      try {
        const data = await request({ action: "read", token: room.token });
        update(room, {
          rows: changesSince(data, room),
          scannedAt: data.scannedAt,
          error: data.error,
        });
      } catch (e) {
        update(room, {
          expired: e.status === 404,
          error:
            e.status === 404
              ? "Workspace expired."
              : "Couldn’t load this workspace.",
        });
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
}
