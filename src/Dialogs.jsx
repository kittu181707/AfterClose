import React, { useState, useRef, useEffect } from "react";
import {
  X,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  ArrowUpRight,
  Database,
  Clock,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

export function Modal({ title, close, children, wide = false }) {
  const dialog = useRef();
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="dialoginner">
        <div className="dialoghead">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Start({ close, corrected, order, submit, busy, error }) {
  return (
    <Modal title="Start a crew run" close={close}>
      <p>
        Give your volunteers one shared order. Each confirmation unlocks the
        next sign.
      </p>
      {corrected && (
        <div className="note">
          Your draft creates a loop. This run will use the working order below.
        </div>
      )}
      <div className="orderchips">
        {order.map((s, i) => (
          <React.Fragment key={s}>
            {i > 0 && <ArrowRight />}
            <b>{s}</b>
          </React.Fragment>
        ))}
      </div>
      <div className="guideitem">
        <Database />
        <div>
          <h3>
            {import.meta.env.DEV
              ? "Local Netlify Database"
              : "Netlify Database"}
          </h3>
          <p>
            The layout and timestamped confirmations are available for 24 hours.
            Expired runs are cleared on the next run creation. Use location
            labels only, without personal details.
          </p>
        </div>
      </div>
      <p>
        Anyone with the crew link can confirm signs or pause. Share it only with
        your team.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="primary full" disabled={busy} onClick={submit}>
        {busy ? "Opening run…" : "Start shared run"} <ArrowRight />
      </button>
    </Modal>
  );
}
export function Share({ url, close }) {
  const [copied, copy] = useState(false);
  const ref = useRef();
  return (
    <Modal title="Invite your crew" close={close}>
      <p>
        Scan or send the private link. Volunteers can confirm the next sign and
        pause the run.
      </p>
      <div className="qr">
        <QRCodeSVG value={url} size={172} marginSize={2} />
      </div>
      <input
        ref={ref}
        readOnly
        aria-label="Crew link"
        value={url}
        onClick={() => ref.current.select()}
      />
      {["localhost", "127.0.0.1"].includes(location.hostname) && (
        <p>Local preview. Use another tab on this computer.</p>
      )}
      <div className="actions">
        <button
          className="secondary"
          onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
        >
          Crew view
          <ArrowUpRight />
        </button>
        <button
          className="primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              copy(true);
            } catch {
              ref.current.select();
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
    </Modal>
  );
}
export function Runs({ items, close, open }) {
  return (
    <Modal title="Recent runs" close={close}>
      <p>
        Coordinator sessions started on this browser. Each link lasts 24 hours.
      </p>
      {items.length === 0 ? (
        <div className="note">
          No recent runs. Rehearse a layout and start a crew run to see it here.
        </div>
      ) : (
        items.map((item) => (
          <button
            className="runlink"
            key={item.token}
            onClick={() => open(item)}
          >
            <Clock />
            <span>
              <b>{item.title}</b>
              <small>Expires {new Date(item.expires).toLocaleString()}</small>
            </span>
            <ChevronRight />
          </button>
        ))
      )}
    </Modal>
  );
}
