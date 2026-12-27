import { pipeline, validate, trusted } from "./core/pipeline.js";
import { modern, decode } from "./core/format.js";
import { readFileSync, existsSync } from "node:fs";
import { parse } from "acorn";
import { parse as documentTree } from "parse5";
const q = async (...args) => (await import("./db.js")).q(...args);
const env = process.env;
export const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
function run(kind) {
  const $ = (s) => document.querySelector(s),
    main = $("main");
  function tone(f) {
    try {
      let c = new AudioContext(),
        o = c.createOscillator(),
        g = c.createGain();
      g.gain.value = 0.05;
      o.frequency.value = f;
      o.connect(g).connect(c.destination);
      o.start();
      o.stop(c.currentTime + 0.12);
      o.onended = () => c.close();
    } catch {}
  }
  async function submit(path, data) {
    try {
      let r = await fetch("/api/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      let result = await r.json();
      if (result.url) location.assign(result.url);
      return result.message;
    } catch {
      return "Run the exported server to connect this service.";
    }
  }
  if (kind === "shop") {
    let cart = [];
    const items = ["Canvas tote", "Studio mug", "Linen cap"];
    main.innerHTML =
      items
        .map(
          (x, i) =>
            "<article><big>" +
            ["👜", "☕", "🧢"][i] +
            "</big>" +
            x +
            " · $" +
            [24, 16, 32][i] +
            " <button>Add</button></article>",
        )
        .join("") +
      '<h2>Cart</h2><p></p><button id="pay">Checkout</button> <button id="clear">Clear</button><output></output>';
    function draw() {
      $("p").textContent =
        cart.map((i) => items[i]).join(", ") +
        " · $" +
        cart.reduce((n, i) => n + [24, 16, 32][i], 0);
    }
    document.querySelectorAll("article button").forEach(
      (b, i) =>
        (b.onclick = () => {
          cart.push(i);
          draw();
        }),
    );
    $("#clear").onclick = () => {
      cart = [];
      draw();
    };
    draw();
    $("#pay").onclick = async () => {
      $("output").textContent = cart.length
        ? await submit("checkout", cart)
        : "Add a product first.";
    };
  } else if (kind === "booking") {
    main.innerHTML =
      "<form><label>Email<input type=email required></label><label>Password<input type=password minlength=10 required></label><label>Appointment<input required type=datetime-local></label><button>Sign in or register & book</button></form><output></output>";
    $("form").onsubmit = async (e) => {
      e.preventDefault();
      $("output").textContent = await submit(
        "book",
        Array.from(document.querySelectorAll("input"), (x) => x.value),
      );
    };
  } else if (kind === "slots") {
    let n = 100;
    main.innerHTML =
      "<p>Virtual coins only · 5 per spin</p><big>🍇 🍒 🍋</big><button>Spin · 100</button><ol></ol>";
    $("button").onclick = () => {
      if (n < 5) return;
      let a = Array.from(
          { length: 3 },
          () => ["🍇", "🍒", "🍋"][Math.floor(Math.random() * 3)],
        ),
        win = new Set(a).size === 1 ? 35 : a[0] === a[1] ? 10 : 0;
      n += win - 5;
      $("big").textContent = a.join(" ");
      $("big").animate(
        [{ transform: "translateY(-25px)", opacity: 0 }, { opacity: 1 }],
        300,
      );
      tone(win ? 770 : 210);
      $("button").textContent = n < 5 ? "Out of coins" : "Spin · " + n;
      $("ol").insertAdjacentHTML(
        "afterbegin",
        "<li>" + a.join(" ") + " · Won " + win + " · Balance " + n + "</li>",
      );
    };
  } else if (kind === "race") {
    main.innerHTML =
      '<select aria-label="Car"><option>Coral</option><option>Azure</option></select><p>Use arrow keys to dodge traffic</p><canvas width=300 height=350></canvas><button>←</button> <button id=start>Start</button> <button id=right>→</button>';
    let ctx = $("canvas").getContext("2d"),
      x = 1,
      y = -60,
      lane = 0,
      score = 0,
      active = false;
    $("button").onclick = () => (x = Math.max(0, x - 1));
    $("#right").onclick = () => (x = Math.min(2, x + 1));
    onkeydown = (e) => {
      if (e.key === "ArrowLeft") $("button").click();
      if (e.key === "ArrowRight") $("#right").click();
    };
    function car(i, j, c) {
      let a = i * 100 + 30;
      ctx.fillStyle = "black";
      for (let dx of [-4, 34])
        for (let dy of [8, 42]) ctx.fillRect(a + dx, j + dy, 10, 13);
      ctx.fillStyle = c;
      ctx.fillRect(a, j, 40, 60);
      ctx.fillStyle = "#223047";
      ctx.fillRect(a + 4, j + 12, 32, 13);
      ctx.fillRect(a + 4, j + 41, 32, 10);
    }
    function frame() {
      let level = 1 + Math.floor(score / 5);
      ctx.fillStyle = "#343749";
      ctx.fillRect(0, 0, 300, 350);
      ctx.fillStyle = "#fff";
      for (let a of [99, 199])
        for (let b = -40; b < 350; b += 40)
          ctx.fillRect(a, b + (y % 40), 2, 20);
      car(x, 280, $("select").selectedIndex ? "deepskyblue" : "tomato");
      car(lane, y, "gold");
      if (!active) return;
      $("p").textContent = "Level " + level + " · Score " + score;
      if (x === lane && y > 220 && y < 340) {
        tone(90);
        active = false;
        $("p").textContent += " · Crash!";
        return;
      }
      y += Math.min(14, 3 + level);
      if (y > 350) {
        score++;
        tone(480);
        lane = Math.floor(Math.random() * 3);
        y = -60;
      }
      requestAnimationFrame(frame);
    }
    $("#start").onclick = () => {
      if (!active) {
        score = 0;
        y = -60;
        active = true;
        frame();
      }
    };
    frame();
  } else {
    main.innerHTML =
      '<form><input aria-label="New item" required placeholder="Add an item"><button>Add</button></form><section></section>';
    $("form").onsubmit = (e) => {
      e.preventDefault();
      let a = document.createElement("article");
      a.textContent = $("input").value;
      let b = document.createElement("button");
      b.textContent = "Done";
      b.onclick = () => a.remove();
      a.append(b);
      $("section").append(a);
      $("input").value = "";
    };
  }
}
export function check(source) {
  if (modern(source)) return validate(decode(source));
  if (!source || source.length > 150000)
    throw Error("Missing or oversized source");

  let queue = [documentTree(source)],
    title = false,
    body = false;
  while (queue.length) {
    let n = queue.pop(),
      tag = n.tagName;
    if (tag === "title") title = !!n.childNodes[0]?.value.trim();
    if (tag === "body")
      body = n.childNodes.some((c) => c.tagName || c.value?.trim());
    if (
      ["iframe", "object", "embed", "base"].includes(tag) ||
      (tag === "meta" && n.attrs.some((a) => a.name === "http-equiv")) ||
      (tag === "script" && n.attrs.some((a) => a.name === "src"))
    )
      throw Error(
        "External scripts, embedded documents and redirects are unsupported",
      );
    if (tag === "script")
      try {
        parse(n.childNodes[0]?.value || "", {
          ecmaVersion: "latest",
          sourceType: "module",
        });
      } catch (e) {
        throw Error("Script syntax at " + e.loc.line + ":" + e.loc.column);
      }
    for (let child of n.childNodes || []) queue.push(child);
  }
  if (!title || !body) throw Error("Include a title and body");
  return "Passed: document title, body, embed policy and inline script parsing. Skipped: runtime, accessibility, devices, dependencies, performance and security audit.";
}
export async function generate(j) {
  let { prompt: p, source: s, input } = j;
  if (input) return [input, "Saved source"];
  const advanced = await pipeline(j);
  if (advanced) return advanced;
  if (s && /^undo/i.test(p)) {
    let [v] = j.browserOnly
      ? j.previous
        ? [{ source: j.previous }]
        : []
      : await q(
          "select source from versions join jobs using(id) where project=$1 order by created desc offset 1 limit 1",
          j.project,
        );
    if (!v) throw Error("No earlier version");
    return [v.source, "Restored preceding version"];
  }
  let color = p.match(
    /#[a-f0-9]{6}|\b(orange|blue|green|purple|red|pink|teal|black)\b/i,
  )?.[0];
  if (s && color && /color|theme|rang/i.test(p) && p.length < 80)
    return [
      s.replace(
        "</head>",
        "<style>:root{--accent:" +
          color +
          "} button{background:" +
          color +
          "!important}</style></head>",
      ),
      "Applied " + color + " accent",
    ];
  if (s && /revenue chart/i.test(p) && s.includes("</body>"))
    return [
      s.replace(
        "</body>",
        '<section style="border-radius:22px;background:white;color:#222;padding:24px"><h2>Monthly revenue</h2>' +
          ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
            .map(
              (m) =>
                "<label>" +
                m +
                '<input type="number" min="0" value="0" oninput="this.nextSibling.value=this.value"><meter max="10000" value="0"></meter></label>',
            )
            .join("") +
          "</section></body>",
      ),
      "Added editable revenue chart with a 10,000 scale",
    ];
  if (s && /google (login|auth|sign)/i.test(p)) {
    if (!/<body[ >]/i.test(s) || s.includes("/auth/google"))
      throw Error(
        "Verify the existing login integration and body element first.",
      );
    return [
      s.replace(
        /<body[^>]*>/i,
        (m) => m + '<a href="/auth/google">Sign in with Google</a>',
      ),
      "Google sign-in routes added to export. Configure credentials and HTTPS before testing.",
    ];
  }
  if (env.AI_KEY && j.email && j.use_ai) {
    if ((s?.length || 0) + p.length > Number(env.AI_CHAR_LIMIT || 60000))
      throw Error(
        "Context budget exceeded. Shorten the request or edit manually.",
      );
    const model =
      (p.length > 400 && env.AI_ADVANCED) || env.AI_MODEL || "gpt-4.1-mini";
    if (env.AI_URL && !env.AI_URL.startsWith("https://"))
      throw Error("Provider must use HTTPS");
    let r = await fetch(
      (env.AI_URL || "https://api.openai.com/v1") + "/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.AI_KEY,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(env.VERCEL ? 45000 : 90000),
        body: JSON.stringify({
          model,
          max_completion_tokens: 8000,
          messages: [
            {
              role: "system",
              content:
                "Build or revise a responsive standalone HTML app. Return raw HTML including title, inline CSS and JS only. No network, external scripts, secrets, real money gaming or fake integrations. Use --accent. Preserve existing functions.",
            },
            {
              role: "user",
              content: JSON.stringify({
                target: j.target,
                source: s,
                request: p,
              }),
            },
          ],
        }),
      },
    );
    if (!r.ok) throw Error("AI provider HTTP " + r.status);
    let data = await r.json();
    let rates = JSON.parse(env.AI_RATES || "{}")[model],
      usage = data.usage || {};
    if (
      rates &&
      usage.prompt_tokens != null &&
      usage.completion_tokens != null
    ) {
      let cache = usage.prompt_tokens_details?.cached_tokens || 0;
      usage.estimated_usd =
        ((usage.prompt_tokens - cache) * rates.input +
          cache * (rates.cached ?? rates.input) +
          usage.completion_tokens * rates.output) /
        1e6;
    }
    await q(
      "insert into usage(job,model,tokens) values($1,$2,$3)",
      j.id,
      model,
      JSON.stringify(usage),
    );
    return [
      data.choices[0].message.content
        .replace(/^\x60\x60\x60html|\x60\x60\x60$/gi, "")
        .trim(),
      model + " · generated revision",
    ];
  }
  if (j.browserOnly && s)
    throw Error(
      "Local editing supports undo, theme colors, revenue charts and Google login. Use Code for other edits.",
    );
  if (s)
    throw Error(
      "Custom revisions require a signed-in account and AI_KEY. Try “Change color to orange” or edit source.",
    );
  let kind = /slot|casino|سلاٹ/i.test(p)
    ? "slots"
    : /racing|race|ریس/i.test(p)
      ? "race"
      : /book|appointment|بکنگ/i.test(p)
        ? "booking"
        : /shop|store|commerce|دکان/i.test(p)
          ? "shop"
          : /task|todo|to-do|list/i.test(p)
            ? "tasks"
            : null;
  if (!kind)
    throw Error(
      "Choose a supported project type or configure AI generation. Local engines support shops, bookings, tasks, racing and slots.",
    );
  let title = {
    slots: "Lucky Orchard",
    race: "Lane Rush",
    booking: "Book a visit",
    shop: "Studio Goods",
    tasks: "My tasks",
  }[kind];
  return [
    `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>:root{--accent:${color || "#5245dc"}}body{font:17px system-ui;background:#f4f4fc;color:#22213a;max-width:660px;margin:6vh auto;padding:18px}h1{font-size:clamp(32px,6vw,60px);letter-spacing:-2px}article,form,section{background:white;border-radius:18px;padding:20px;margin:12px 0}article{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}button,input,select{font:inherit;padding:12px;border:1px solid #ddd;border-radius:12px;max-width:90%}button{color:white;background:var(--accent);cursor:pointer}big{display:block;font-size:42px;padding:12px}input,output,canvas{display:block;margin:12px 0;max-width:100%}</style></head>
<body data-engine="${kind}"><h1>${title}</h1><main></main>
<script>(${run.toString()})('${kind}')</script></body></html>`,
    "Local " +
      kind +
      " engine · standalone HTML and JavaScript. Review scope before release.",
  ];
}

export const approvedScripts = [
  "race",
  "slots",
  "shop",
  "booking",
  "tasks",
].map((kind) => "(" + run.toString() + ")('" + kind + "')");

approvedScripts.push(...trusted);
if (existsSync("dist/three.js"))
  approvedScripts.push(readFileSync("dist/three.js", "utf8"));
