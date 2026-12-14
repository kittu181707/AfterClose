import React, { useRef, useState } from "react";
import {
  Flag,
  Signpost,
  ImagePlus,
  ImageOff,
  Trash2,
  MousePointer2,
  ArrowRight,
  ChevronRight,
  Plus,
  FileUp,
} from "lucide-react";
import { uid, importSheet, blank } from "./layout";
import { Board } from "./Map";
import { Modal } from "./Dialogs";
import { MAX_SIGNS } from "../shared/planner.mjs";

export async function photo(file) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 16000000
  )
    throw Error("Choose a PNG, JPG or WebP under 16 MB.");
  const image = await createImageBitmap(file),
    c = document.createElement("canvas"),
    fit = Math.min(1, 1600 / Math.max(image.width, image.height));
  c.width = Math.max(1, Math.round(image.width * fit));
  c.height = Math.max(1, Math.round(image.height * fit));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(image, 0, 0, c.width, c.height);
  image.close();
  return { image: c.toDataURL("image/jpeg", 0.83), ratio: c.width / c.height };
}
export function Import({ close, load }) {
  const [value, set] = useState(""),
    [title, name] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const file = useRef();
  async function read(f) {
    if (!f) return;
    wait(true);
    fail("");
    try {
      const label = f.name.replace(/\.[^.]+$/, "").slice(0, 50);
      if (f.type.startsWith("image/"))
        return load({ ...blank(), title: label, ...(await photo(f)) });
      if (f.size > 256000) throw Error("Choose a CSV or TSV under 256 KB.");
      name(label);
      set(await f.text());
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Import layout" close={close}>
      <input
        ref={file}
        type="file"
        hidden
        accept=".csv,.tsv,image/png,image/jpeg,image/webp"
        onChange={(e) => read(e.target.files[0])}
      />
      <button
        className="drop"
        disabled={busy}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          read(e.dataTransfer.files[0]);
        }}
        onClick={() => file.current.click()}
      >
        <FileUp />
        {busy ? "Reading…" : "Choose a file or drop it here"}
        <small>Floor plan (JPG, PNG, WebP) or sign list (CSV, TSV)</small>
      </button>
      <p>
        Images stay on this device. Place signs and destinations over the image
        yourself.
      </p>
      <label>
        Or paste spreadsheet rows
        <textarea
          autoFocus
          rows={5}
          value={value}
          onChange={(e) => set(e.target.value)}
          placeholder="Sign, Current, Target"
        />
      </label>
      <p>
        Use three columns. Give each sign a name, its current next stop and its
        new next stop. Names without a sign row become open destinations.
      </p>
      {value.trim() && (
        <label>
          Layout name
          <input
            maxLength={50}
            value={title}
            onChange={(e) => name(e.target.value)}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        className="primary full"
        disabled={!value.trim() || busy}
        onClick={() => {
          try {
            if (!title.trim()) throw Error("Give this layout a name.");
            load(importSheet(value, title));
          } catch (e) {
            fail(e.message);
          }
        }}
      >
        Review map <ArrowRight />
      </button>
    </Modal>
  );
}
export function Editor({ doc, change, inspect }) {
  const [selected, select] = useState(""),
    [tool, pick] = useState(doc.nodes.length ? "" : "end"),
    [side, setSide] = useState("from");
  const [error, fail] = useState(""),
    file = useRef(null),
    focusNext = useRef(false);
  const n = doc.nodes.find((n) => n.id === selected),
    signs = doc.nodes.filter((n) => n.sign),
    ends = doc.nodes.length - signs.length;
  const patch = (id, fields, gesture) => {
    change(
      {
        ...doc,
        nodes: doc.nodes.map((v) => (v.id === id ? { ...v, ...fields } : v)),
      },
      gesture ?? id + Object.keys(fields).join(),
    );
    fail("");
  };
  const add = (pos) => {
    if (tool === "sign" ? signs.length >= MAX_SIGNS : ends >= 16) {
      fail(
        "This map has reached its " +
          (tool === "sign" ? "sign" : "destination") +
          " limit.",
      );
      return;
    }
    const id = uid();
    focusNext.current = true;
    change({
      ...doc,
      nodes: [
        ...doc.nodes,
        { ...pos, id, sign: tool === "sign", name: "", from: "", to: "" },
      ],
    });
    select(id);
    pick("");
    fail("");
  };
  function remove() {
    change({
      ...doc,
      nodes: doc.nodes
        .filter((p) => p !== n)
        .map((p) => ({
          ...p,
          from: p.from === selected ? "" : p.from,
          to: p.to === selected ? "" : p.to,
        })),
    });
    select("");
    fail("");
  }
  function choose(t) {
    pick(t);
    select("");
    fail("");
  }
  const list = (
    <div className="nodelist">
      {doc.nodes.map((p) => (
        <button
          className={selected === p.id ? "selected" : ""}
          key={p.id}
          onClick={() => {
            select(p.id);
            pick("");
          }}
        >
          {p.sign ? <Signpost /> : <Flag />}
          <span>{p.name || "Unnamed point"}</span>
          {p.sign && (!p.from || !p.to) && <small>Set routes</small>}
          <ChevronRight />
        </button>
      ))}
    </div>
  );
  return (
    <>
      <section className="canvas">
        <div className="toolbox">
          {[
            [MousePointer2, "", "Select"],
            [Flag, "end", "Destination"],
            [Signpost, "sign", "Sign"],
          ].map(([Icon, k, title]) => (
            <button
              key={k}
              className={tool === k ? "selected" : ""}
              onClick={() => choose(k)}
              aria-pressed={tool === k}
            >
              <Icon />
              {title}
            </button>
          ))}
        </div>
        <input
          hidden
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const f = e.target.files[0];
            e.target.value = "";
            if (f)
              try {
                change({ ...doc, ...(await photo(f)) });
              } catch (e) {
                fail(e.message);
              }
          }}
        />
        <Board
          doc={doc}
          editable
          side={side}
          select={(id) => {
            select(id);
            pick("");
          }}
          selected={selected}
          place={tool ? add : null}
          update={patch}
          picture={
            <button
              title={doc.image ? "Remove floor plan" : "Add floor plan"}
              aria-label={doc.image ? "Remove floor plan" : "Add floor plan"}
              onClick={() =>
                doc.image ? change({ ...doc, image: "" }) : file.current.click()
              }
            >
              {doc.image ? <ImageOff /> : <ImagePlus />}
            </button>
          }
        />
        <div className="switch">
          {["from", "to"].map((k) => (
            <button
              key={k}
              onClick={() => setSide(k)}
              className={side === k ? "selected" : ""}
            >
              {k === "from" ? "Current" : "Target"}
            </button>
          ))}
        </div>
      </section>
      <aside className="inspect">
        <div className="scroll">
          <div className="eyebrow">
            {n
              ? n.sign
                ? "Sign details"
                : "Destination details"
              : "Layout editor"}
          </div>
          {n ? (
            <div key={n.id} className="form">
              <label>
                {n.sign ? "Sign name" : "Destination name"}
                <input
                  ref={(el) => {
                    if (el && focusNext.current) {
                      focusNext.current = false;
                      el.focus();
                    }
                  }}
                  maxLength={32}
                  value={n.name}
                  onChange={(e) => patch(n.id, { name: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") select("");
                  }}
                />
              </label>
              {n.sign ? (
                <>
                  {["from", "to"].map((k) => (
                    <label key={k}>
                      {k === "from" ? "Currently points to" : "Will point to"}
                      <select
                        value={n[k]}
                        onChange={(e) => {
                          patch(n.id, { [k]: e.target.value });
                          setSide(k);
                        }}
                      >
                        <option value="">Choose next stop</option>
                        {doc.nodes
                          .filter((p) => p !== n && p.name.trim())
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                  <label>
                    Location <small>Optional</small>
                    <input
                      maxLength={32}
                      value={n.location || ""}
                      onChange={(e) =>
                        patch(n.id, { location: e.target.value })
                      }
                    />
                  </label>
                </>
              ) : (
                <p>Keep this destination open for the entire changeover.</p>
              )}
              <div className="row">
                <button className="danger" onClick={remove}>
                  <Trash2 />
                  Remove
                </button>
                <button className="secondary" onClick={() => select("")}>
                  Done
                </button>
              </div>
            </div>
          ) : (
            <>
              <h2>
                {tool
                  ? "Place a " + (tool === "sign" ? "sign" : "destination")
                  : doc.nodes.length
                    ? "Your map"
                    : "Start with a destination"}
              </h2>
              <p>
                {tool
                  ? "Tap the map to place a marker. Drag it to adjust its position."
                  : doc.nodes.length
                    ? "Select a point to edit it. Compare the current and target directions on the map."
                    : "Add places that will stay open, then place the signs that point to them."}
              </p>
            </>
          )}
          <div className="quick">
            <button onClick={() => choose("end")}>
              <Plus />
              Destination
            </button>
            <button onClick={() => choose("sign")}>
              <Plus />
              Sign
            </button>
          </div>
          {!doc.image && !n && (
            <button className="link" onClick={() => file.current.click()}>
              <ImagePlus />
              Upload floor plan
              <ChevronRight />
            </button>
          )}
          {doc.nodes.length > 0 && (
            <>
              <div className="eyebrow">
                {ends} {ends === 1 ? "destination" : "destinations"} ·{" "}
                {signs.length} {signs.length === 1 ? "sign" : "signs"}
              </div>
              {list}
            </>
          )}
        </div>
        <div className="foot">
          {error && <p role="alert">{error}</p>}
          <button
            className="primary full"
            onClick={() => {
              try {
                inspect();
              } catch (e) {
                fail(e.message);
              }
            }}
          >
            Rehearse changes <ArrowRight />
          </button>
        </div>
      </aside>
    </>
  );
}
