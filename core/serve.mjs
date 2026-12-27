import { createServer } from "node:http";
import { readFileSync } from "node:fs";
createServer((req, res) => {
  const p = req.url === "/" ? "index.html" : req.url.slice(1);
  if (!["index.html", "app.js", "base.js", "style.css", "three.js"].includes(p))
    return res.writeHead(404).end();
  res.setHeader(
    "Content-Type",
    p.endsWith(".js")
      ? "text/javascript"
      : p.endsWith(".css")
        ? "text/css"
        : "text/html",
  );
  res.end(readFileSync("dist/" + p));
}).listen(process.env.PORT || 4000, "127.0.0.1");
