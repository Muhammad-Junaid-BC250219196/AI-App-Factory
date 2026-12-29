// Runs inside the disposable VM. No production credentials cross this boundary.
import http from "node:http";
const prefix = "/" + process.argv[2] + "/";
const host = "http://127.0.0.1:4000";
http
  .createServer(async (req, res) => {
    res.setHeader("Cache-Control", "private,no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; worker-src 'none'",
    );
    if (!req.url.startsWith(prefix) || !["GET", "POST"].includes(req.method))
      return res.writeHead(404).end();
    const path = req.url.slice(prefix.length);
    if (path === "factory-monitor.js") {
      res.setHeader("Content-Type", "application/javascript");
      return res.end(`try { window.sessionStorage.getItem('session') } catch {
    const memory=new Map();
    Object.defineProperty(window,'sessionStorage',{value:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v)),removeItem:k=>memory.delete(k)}});
  }
  const emitFactory=(factory,detail)=>parent.postMessage({factory,detail},"*");
  addEventListener('error',e=>emitFactory('error',e.message||'Asset load error'),true);
  addEventListener('unhandledrejection',e=>emitFactory('error',String(e.reason)));
  const rawFetch=window.fetch.bind(window);
  window.fetch=async(url,init)=>{const r=await rawFetch(typeof url==='string'&&url.startsWith('/api/')?'./'+url.slice(1):url,init);if(!r.ok)emitFactory('error','API HTTP '+r.status);return r};
  addEventListener('load',()=>setTimeout(()=>{if(document.querySelector('main')?.children.length)emitFactory('ready','isolated sandbox')},450))`);
    }
    try {
      const headers = { "Content-Type": "application/json" };
      if (req.headers.authorization)
        headers.Authorization = req.headers.authorization;
      const r = await fetch(host + "/" + path, {
        method: req.method,
        headers,
        body: req.method === "POST" ? req : undefined,
        duplex: "half",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
      });
      const type = r.headers.get("content-type") || "application/octet-stream";
      res.writeHead(r.status, { "Content-Type": type });
      if (type.startsWith("text/html"))
        return res.end(
          (await r.text()).replace(
            /<head>/i,
            '<head><script src="factory-monitor.js"></script>',
          ),
        );
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch {
      res.writeHead(502).end();
    }
  })
  .listen(8080, "0.0.0.0");
