import { decode } from "./format.js";

export const conflict = "A newer version exists or another build is running. Copy unsaved edits, then reopen the project before retrying.";

export function changedFiles(before, after) {
  const files = source => decode(source)?.files || (source ? { "index.html": source } : {});
  const a = files(before), b = files(after);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter(path => a[path] !== b[path])
    .sort()
    .map(path => ({
      path,
      action: !Object.hasOwn(a, path) ? "Added" : !Object.hasOwn(b, path) ? "Removed" : "Edited",
    }));
}
