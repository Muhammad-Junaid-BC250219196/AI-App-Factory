export const prefix = '{"factoryVersion":2,';
export const modern = (s) => typeof s === "string" && s.startsWith(prefix);
export function decode(s) {
  return modern(s) ? JSON.parse(s) : null;
}
export function documentFor(files, three = "") {
  const scripts = [
    three,
    files["src/base.js"],
    files["src/app.js"],
    files["src/records.js"],
  ].filter(Boolean);
  const sheet = files["src/style.css"].replace(/<\/style/gi, "<\\/style");
  return files["src/index.html"]
    .replace(
      '<link rel="stylesheet" href="style.css">',
      () => "<style>" + sheet + "</style>",
    )
    .replace(/<script src="(three|base|app|records)\.js"><\/script>/g, "")
    .replace(
      "</body>",
      () =>
        scripts
          .map(
            (code) =>
              "<script>" +
              code.replace(/<\/script/gi, "<\\/script") +
              "</script>",
          )
          .join("") + "</body>",
    );
}
