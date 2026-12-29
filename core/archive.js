// Only accept self-contained Factory archives. Never extract paths to disk.
import { inflateSync } from "fflate";
export function readArchive(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u = (i) => view.getUint16(i, true),
    n = (i) => view.getUint32(i, true);
  function requireValue(ok) {
    if (!ok)
      throw Error(
        "Invalid or modified Factory ZIP. Import the original export or factory.json.",
      );
  }
  const end = bytes.length - 22;
  requireValue(
    end > 0 &&
      bytes.length <= 1048576 &&
      n(end) === 0x06054b50 &&
      u(end + 20) === 0 &&
      n(end + 4) === 0,
  );
  const total = u(end + 10),
    start = n(end + 16);
  requireValue(
    total === u(end + 8) && total <= 64 && start + n(end + 12) === end,
  );
  let cursor = start,
    offset = 0,
    size = 0;
  const entries = new Map(),
    decoder = new TextDecoder("utf-8", { fatal: true });
  for (let i = 0; i < total; i++) {
    requireValue(
      cursor + 46 <= end &&
        n(cursor) === 0x02014b50 &&
        n(cursor + 42) === offset &&
        n(offset) === 0x04034b50,
    );
    const flags = u(cursor + 8),
      method = u(cursor + 10),
      packed = n(cursor + 20),
      length = n(cursor + 24),
      len = u(cursor + 28);
    size += length;
    requireValue(
      !(flags & ~2048) &&
        [0, 8].includes(method) &&
        len > 0 &&
        len <= 128 &&
        length <= 600000 &&
        size <= 1500000 &&
        n(cursor + 16) === n(offset + 14) &&
        n(offset + 18) === packed &&
        n(offset + 22) === length &&
        u(offset + 6) === flags &&
        u(offset + 8) === method &&
        u(offset + 26) === len,
    );
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + len));
    requireValue(
      /^[\w.-]+(?:\/[\w.-]+)*$/.test(name) &&
        !name
          .split("/")
          .some((k) => k === "." || k === ".." || k === "__proto__") &&
        !entries.has(name) &&
        decoder.decode(bytes.subarray(offset + 30, offset + 30 + len)) === name,
    );
    const from = offset + 30 + len + u(offset + 28);
    offset = from + packed;
    requireValue(offset <= start);
    const src = bytes.subarray(from, offset);
    const data = method
      ? inflateSync(src, { out: new Uint8Array(length + 1) })
      : src;
    requireValue(data.length === length);
    let crc = -1;
    for (const byte of data) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    requireValue(~crc >>> 0 === n(cursor + 16));
    entries.set(name, decoder.decode(data));
    cursor += 46 + len + u(cursor + 30) + u(cursor + 32);
  }
  requireValue(
    cursor === end && offset === start && entries.has("factory.json"),
  );
  const source = entries.get("factory.json");
  const doc = JSON.parse(source);
  requireValue(
    doc.factoryVersion === 2 &&
      doc.files &&
      entries.has("project.json") &&
      JSON.stringify(JSON.parse(entries.get("project.json"))) ===
        JSON.stringify(doc.spec),
  );
  for (const [path, body] of Object.entries(doc.files))
    requireValue(entries.get(path) === body);
  for (const name of entries.keys())
    requireValue(
      Object.hasOwn(doc.files, name) ||
        [
          "factory.json",
          "project.json",
          "release.json",
          "checks.txt",
          ".env.example",
          ".gitignore",
          "DEPLOY.md",
          "deploy-static.mjs",
        ].includes(name) ||
        name.startsWith("native/"),
    );
  return source;
}
