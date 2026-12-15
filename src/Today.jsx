import React, { useState, useEffect } from "react";
import Modal from "./Modal";
import { ArrowRight } from "lucide-react";
import { changesSince, changeText, readToday } from "./visits";
export function CatchUp({ data, visit, jump }) {
  const rows = changesSince(data, visit);
  if (!rows) return null;
  if (!rows.length) return <p className="quietVisit">{changeText(rows)}</p>;
  return (
    <details className="catchup">
      <summary>
        Since your last visit<span>{changeText(rows)}</span>
      </summary>
      {rows.map((r) => (
        <button key={r.item.id} onClick={() => jump(r.item)}>
          #{r.item.id} · {changeText([r], true)}
        </button>
      ))}
    </details>
  );
}
export default function Today({ rooms, request, visit, forget, close }) {
  const [results, set] = useState({});
  const [initial] = useState(rooms);
  useEffect(() => {
    let active = true;
    readToday(initial, request, (r, v) => {
      if (active) set((old) => ({ ...old, [r.token]: v }));
    });
    return () => {
      active = false;
    };
  }, [initial, request]);
  return (
    <Modal title="Today" close={close}>
      <p>
        Changes since you last opened each workspace on this browser. Showing
        saved scans only.
      </p>
      {!rooms.length && <p>No saved workspaces yet.</p>}
      <div className="todayList" aria-live="polite">
        {rooms.map((room) => {
          const row = results[room.token];
          return (
            <section key={room.token}>
              <div className="row">
                <strong>{room.name}</strong>
                {row?.expired ? (
                  <button className="small" onClick={() => forget(room.token)}>
                    Forget
                  </button>
                ) : (
                  <button
                    className="small"
                    aria-label={"Open " + room.name}
                    onClick={() => visit(room.token)}
                  >
                    Open <ArrowRight />
                  </button>
                )}
              </div>
              {row?.error && <p className="deliveryError">{row.error}</p>}
              {row?.scannedAt && (
                <small>
                  Scanned {new Date(row.scannedAt).toLocaleString()}
                </small>
              )}
              {!row ? (
                <p>Reading workspace…</p>
              ) : row.rows === null ? (
                <p>Open once to start tracking changes.</p>
              ) : (
                row.rows && (
                  <>
                    <p>{changeText(row.rows)}</p>
                    {row.rows.map((r) => (
                      <div className="todayIssue" key={r.item.id}>
                        #{r.item.id} {r.item.title}
                        <small>{changeText([r], true)}</small>
                      </div>
                    ))}
                  </>
                )
              )}
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
