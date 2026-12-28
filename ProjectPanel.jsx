import React, { useEffect, useRef, useState } from "react";
import { Monitor, Smartphone, Tablet, RotateCw, FileCode2 } from "lucide-react";
import { decode, documentFor } from "./core/format.js";
export default function ProjectPanel({
  draft,
  edit,
  tab,
  viewer,
  build,
  busy,
  original,
}) {
  const doc = decode(draft),
    s = doc.spec,
    files = doc.files,
    ref = useRef();
  const [path, open] = useState("src/app.js"),
    [width, size] = useState(s.kind === "mobile" ? "390px" : "100%"),
    [vendor, load] = useState(""),
    [serial, restart] = useState(0),
    [log, record] = useState([]);
  const [status, setStatus] = useState("Waiting for preview");
  useEffect(() => {
    if (s.kind === "racing")
      fetch("/three.js")
        .then((r) => {
          if (!r.ok) throw Error("WebGL library not available");
          return r.text();
        })
        .then(load)
        .catch((e) => setStatus(e.message));
  }, [s.kind]);
  useEffect(() => {
    setStatus("Waiting for preview");
    const timer = setTimeout(
      () =>
        setStatus((v) =>
          v === "Waiting for preview"
            ? "No runtime signal · inspect scripts and export for isolated testing"
            : v,
        ),
      8000,
    );
    function event(e) {
      if (
        e.source !== ref.current?.contentWindow ||
        !["ready", "error"].includes(e.data?.factory)
      )
        return;
      const message =
        (e.data.factory === "ready"
          ? "Preview running · "
          : "Runtime error · ") + String(e.data.detail).slice(0, 200);
      setStatus(message);
      record((a) => (a.at(-1) === message ? a : [...a.slice(-9), message]));
    }
    window.addEventListener("message", event);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("message", event);
    };
  }, [serial, draft]);
  const changed = original !== draft;
  const update = (path, value) =>
    edit(JSON.stringify({ ...doc, files: { ...files, [path]: value } }));
  const ready = status.startsWith("Preview running");
  const evidence = (changed ? 0 : 10) + (ready ? 10 : 0);
  return (
    <>
      <div className="projectline">
        <b>
          {s.category} · {s.complexity}
        </b>
        <small>
          {changed ? "Unsaved · export uses last checkpoint" : "Source checked"}{" "}
          · {Object.keys(files).length} files
        </small>
      </div>
      <div hidden={tab !== "Preview"} className="running">
        <div className="row">
          {[Monitor, Tablet, Smartphone].map((Icon, i) => (
            <button
              title={["Desktop", "Tablet", "Phone"][i]}
              key={i}
              onClick={() => size(["100%", "768px", "390px"][i])}
            >
              <Icon />
            </button>
          ))}
          <button title="Restart preview" onClick={() => restart((n) => n + 1)}>
            <RotateCw />
          </button>
          <span className="grow" />
          <label>
            Accent{" "}
            <input
              type="color"
              onChange={(e) =>
                update(
                  "src/style.css",
                  files["src/style.css"].replace(
                    /\n:root\{--accent:#[a-f0-9]{6}\}$/i,
                    "",
                  ) +
                    "\n:root{--accent:" +
                    e.target.value +
                    "}",
                )
              }
            />
          </label>
        </div>
        <small role="status">{status}</small>
        {(s.kind !== "racing" || vendor) && (
          <iframe
            ref={ref}
            title="App preview"
            sandbox="allow-scripts allow-forms"
            referrerPolicy="no-referrer"
            key={serial + "-" + draft}
            style={{ width }}
            srcDoc={
              `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">` +
              documentFor(files, vendor)
            }
          />
        )}
        <small>
          Only reviewed scripts run here. Modified JavaScript requires an
          isolated external build. Preview data resets on restart.
        </small>
      </div>
      {tab === "Code" && (
        <div className="files">
          <div>
            {Object.keys(files)
              .sort()
              .map((p) => (
                <button
                  key={p}
                  className={p === path ? "active" : ""}
                  onClick={() => open(p)}
                >
                  <FileCode2 />
                  {p}
                </button>
              ))}
          </div>
          <textarea
            className="code"
            aria-label={path}
            spellCheck={false}
            readOnly={viewer || ["build.mjs", "package.json"].includes(path)}
            value={files[path] || ""}
            onChange={(e) => update(path, e.target.value)}
          />
        </div>
      )}
      {tab === "Quality" && (
        <div className="quality">
          <article>
            <h2>{evidence}/100 evidence score</h2>
            <progress value={evidence} max="100" />
            <p>
              Saved source checks 10 · preview started 10. No project-specific
              evidence yet for compilation (15), feature coverage (15),
              functional tests (15), responsive UI (10), security (10),
              performance (5) or release checks (10).
            </p>
            <strong>Production readiness unverified</strong>
          </article>
          <article>
            <h3>Project brief</h3>
            {s.brief}
            <p>
              {s.frontend} · {s.backend} · {s.database} · {s.authentication}
            </p>
            <p>{s.design}</p>
            {s.review?.map((r, i) => (
              <p key={i}>
                {r.request} · {r.scope}
              </p>
            ))}
            {s.architecture && (
              <details>
                <summary>AI implementation plan</summary>
                <pre style={{ whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(s.architecture, null, 2)}
                </pre>
              </details>
            )}
            <b>
              {s.aiCustom
                ? "Planned features · verify implementation"
                : "Included in source · verify behavior"}
            </b>
            <p>{s.features.join(" · ")}</p>
            <b>Partial or external</b>
            <p>
              {s.pending.join(" · ") ||
                "Review remaining requirements manually."}
            </p>
            <b>Unsupported</b>
            <p>
              {s.unsupported.join(", ") ||
                "None detected by the planner. Coverage has not been certified."}
            </p>
          </article>
          <article>
            <h3>Build stages</h3>
            {doc.stages.map((t) => (
              <p key={t.name}>
                {t.name} · {t.dependencies.join(" + ") || "brief"}
              </p>
            ))}
            <b>Preview events</b>
            <pre>{log.join("\n") || "No runtime signals"}</pre>
          </article>
          <article>
            <h3>Deployment · {s.deployment}</h3>
            <pre>{files["README.md"]}</pre>
          </article>
        </div>
      )}
      {!viewer && (
        <button
          className="purple"
          disabled={busy}
          onClick={() => build("Manual checkpoint", draft)}
        >
          Save version
        </button>
      )}
    </>
  );
}
