import React, { useState } from "react";
import { decode } from "./core/format.js";
import { changedFiles } from "./core/revisions.js";

function CodeChange({ before = "", after = "" }) {
  const a = before.split("\n"),
    b = after.split("\n");
  let first = 0,
    end = 0;
  while (first < a.length && first < b.length && a[first] === b[first]) first++;
  while (
    end < Math.min(a.length, b.length) - first &&
    a.at(-1 - end) === b.at(-1 - end)
  )
    end++;
  return (
    <div className="source-change">
      {[a, b].map((lines, i) => (
        <div key={i}>
          <strong>
            {i ? "After" : "Before"} · line {first + 1}
          </strong>
          <pre>{lines.slice(first, lines.length - end).join("\n") || "∅"}</pre>
        </div>
      ))}
    </div>
  );
}

export default function RevisionDetails({ row, prior }) {
  const [open, setOpen] = useState(false);
  const doc = decode(row.source);
  const candidate =
    Array.isArray(doc?.changes) && doc.changes.findLast((c) => c?.plan)?.plan;
  const plan =
    candidate &&
    typeof candidate.current === "string" &&
    ["affected", "create", "dependencies", "tasks"].every(
      (k) =>
        Array.isArray(candidate[k]) &&
        candidate[k].every((v) => typeof v === "string"),
    )
      ? candidate
      : null;
  const files = (s) => decode(s)?.files || (s ? { "index.html": s } : {});
  const changes = changedFiles(prior, row.source);
  const tested =
    row.logs?.some((l) => l.stage === "test") &&
    row.summary?.includes("Sandbox smoke checks passed");
  return (
    <>
      <p>
        {row.status} ·{" "}
        {tested
          ? "Sandbox smoke tests passed"
          : "Runtime not verified for this version"}
      </p>
      {plan && plan.request === row.prompt.slice(0, 350).trim() && (
        <details>
          <summary>Implementation plan</summary>
          <p>{plan.current}</p>
          <p>Existing files · {plan.affected.join(", ")}</p>
          {plan.create.length > 0 && (
            <p>Proposed files · {plan.create.join(", ")}</p>
          )}
          <p>Dependencies · {plan.dependencies.join(", ")}</p>
          <ol>
            {plan.tasks.map((task, i) => (
              <li key={i}>{task}</li>
            ))}
          </ol>
        </details>
      )}
      <details
        onToggle={(e) => {
          if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
        }}
      >
        <summary>File changes</summary>
        {open &&
          changes.map(({ path, action }) => (
            <details key={path}>
              <summary>
                {action} · {path}
              </summary>
              <CodeChange
                before={files(prior)[path]}
                after={files(row.source)[path]}
              />
            </details>
          ))}
        {!changes.length && <p>No file changes</p>}
      </details>
      {row.logs?.length > 0 && (
        <details>
          <summary>Build, test and repair log</summary>
          {row.logs.map((item, i) => (
            <p key={i}>
              {item.stage} · {item.message}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
