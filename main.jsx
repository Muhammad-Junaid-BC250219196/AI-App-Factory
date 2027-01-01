import { collection } from "./core/pocket/list.js";
import {starterList} from "./core/starter-list.js";
import RevisionDetails from "./RevisionDetails.jsx";
import { promptError, circuitScope, sections } from "./core/brief.js";
import { plan } from "./core/plan.js";
import ProjectPanel from "./ProjectPanel.jsx";
import { modern } from "./core/format.js";
import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelLeft,
  Plus,
  Folder,
  House,
  LayoutGrid,
  Users,
  Settings,
  CircleHelp,
  ChartNoAxesColumn,
  Moon,
  Sun,
  ChevronDown,
  ChevronRight,
  Globe,
  Smartphone,
  Gamepad2,
  Mic,
  ArrowUp,
  ArrowUpRight,
  Paperclip,
  Box,
  Download,
  Monitor,
  Tablet,
  History,
  Volume2,
  Search,
  Square,
  X,
  Layers,
  Check,
  Code,
  Shield,
  Command,
  AudioLines,
  ChevronsUpDown,
  SlidersHorizontal,
  Zap,
} from "lucide-react";
import "@fontsource-variable/inter";
import "./style.css";
import { Wave, Art } from "./Art";
import { workspace, localRequest, download } from "./browser-store";
let browserOnly = false;
async function api(path, body) {
  if (path === "state") {
    const result = await request(path);
    browserOnly = !!result.browserOnly;
    return browserOnly ? workspace(result.brand) : result;
  }
  return browserOnly ? localRequest(path, body, request) : request(path, body);
}
const request = async (path, body) => {
  let r = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(path.startsWith("build") ? 245000 : 30000),
        }
      : { signal: AbortSignal.timeout(30000) },
  );
  let data = await r
    .json()
    .catch(() => ({ error: "Request unavailable. Try later." }));
  if (!r.ok || data.error)
    throw Error(data.error || "Service unavailable. Retry in a moment.");
  return data;
};
const starters = [
  [
    "Ecommerce store",
    "Web",
    "Create an ecommerce store with a cart and checkout",
    Globe,
  ],
  [
    "Appointment booking",
    "Mobile",
    "Build an appointment booking app for Android and iOS",
    Smartphone,
  ],
  [
    "Arcade racer",
    "Game",
    "Build an offline racing game with cars, levels and sound",
    Gamepad2,
  ],
  ["Task manager", "Web", "Create a task list", Globe],
  ["Virtual slots", "Game", "Create a virtual coin slot game", Gamepad2],
  [
    "Business website",
    "Web",
    "Build a multi-page business website with a contact form",
    Globe,
  ],
  [
    "Sales CRM",
    "Web",
    "Create a CRM with customers, leads and a pipeline",
    Users,
  ],
  [
    "Commerce platform",
    "Web",
    "Build a shop with product categories, customer accounts and orders",
    Box,
  ],
  [
    "AI assistant",
    "Web",
    "Build an AI assistant with model API and usage tracking",
    Command,
  ],
  [
    "Mobile journal",
    "Mobile",
    "Create a cross-platform mobile application with authentication and a journal",
    Smartphone,
  ],
  [
    "3D racing",
    "Game",
    "Create a 3D racing game with vehicle physics and drifting",
    Gamepad2,
  ],
];
const busy = (r) => ["Building", "Queued"].includes(r?.status);
function Logo() {
  return (
    <svg width="33" height="34" viewBox="0 0 36 36">
      <path fill="#9f84ff" d="M18 1 35 10 18 19 1 10Z" />
      <path fill="#7146ef" d="M1 14 18 23 35 14V21L18 30 1 21Z" />
      <path fill="#4f27bf" d="M1 24 18 33 35 24 18 36Z" />
    </svg>
  );
}
function App() {
  let [d, set] = state({}),
    [page, go] = state(location.search==="?collection=2027"?"Projects":"Home"),
    [pid, select] = state(""),
    [rows, list] = state([]),
    [prompt, type] = state(""),
    [target, platform] = state("Web"),
    [error, warn] = state(""),
    [fold, toggle] = state(innerWidth < 850),
    [dark, theme] = state(localStorage.dark === "true"),
    [search, filter] = state(""),
    [category, categoryTo] = state(""),
    [login, sign] = state(false),
    [file, attach] = state(""),
    [rec, listen] = state(null),
    [lang, speak] = state("en-US"),
    [pending, wait] = state(false),
    [batch, setBatch] = state(""),
    [removing, setRemoving] = state(false),
    [revision, reloadVersions] = state(0),
    [progress, progressTo] = state(""),
    [ai, mode] = state(false);
  let field = useRef(),
    u = d.u,
    project = d.projects?.find((p) => p.id === pid);
  const attempt =
    (fn) =>
    async (...args) => {
      warn("");
      try {
        await fn(...args);
      } catch (e) {
        warn(e.message);
      }
    };
  async function refresh() {
    let data = await api("state");
    if (!data.u) {
      await api("guest", {});
      data = await api("state");
    }
    if (!data.u) throw Error("Could not open a session. Allow cookies for this site and retry.");
    document.title = data.brand;
    set(data);
  }
  useEffect(() => {
    attempt(refresh)();
  }, []);
  useEffect(() => {
    if (!pid) return;
    let cancelled = false,
      t;
    async function poll() {
      let r = await api("project/" + pid);
      if (cancelled) return;
      list(r);
      if (busy(r.at(-1))) t = setTimeout(attempt(poll), 1000);
      else await refresh();
    }
    attempt(poll)();
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [pid, revision]);
  function nav(p, id = "") {
    go(p);
    if (p === "Projects" && !pending && !removing && !batch) attempt(refresh)();
    select(id);
    list([]);
    type("");
    attach("");
    filter("");
    categoryTo("");
    warn("");
    if (innerWidth < 850) toggle(true);
  }
  async function action(a, b) {
    let r = await api(a, b);
    if (r.invite)
      window.prompt(
        "Share privately with the recipient. Single use, expires in 48 hours. No email was sent.",
        r.invite,
      );
    if (r.code)
      window.prompt(
        "Save this one-time recovery code in your password manager. Older codes are now invalid.",
        r.code,
      );
    if (a === "recover") {
      sign(true);
      window.alert("Password changed. Sign in with your new password.");
    }
    if (r.url) location.assign(r.url);
    await refresh();
    if (["switch", "logout", "login", "register"].includes(a)) nav("Home");
  }
  const build = attempt(
    async (text = prompt, source = file, verify = false, repair = false) => {
      if (pending || busy(rows.at(-1))) return;
      const issue = promptError(text);
      if (issue) return warn(issue);
      if (!pid && !source && target === "Game" && !ai && /racing|racer|driving/i.test(text) && /3d|open.world/i.test(text) && plan(text, target).unsupported.length) {
        if (!window.confirm("Local mode can build a single-player 3D racing circuit with Three.js. Open-world exploration, multiplayer and custom engines are unavailable. Build the circuit and keep your original brief as reference? Cancel to edit.")) return;
        text = circuitScope + text;
      }
      if(!pid && !source && /english speaking coach|speakora ai/i.test(text.slice(0,200)) && text.length>500 && !ai){
        if(!confirm("Local build uses Speakora’s five-tab coach with device storage and online tutoring. It cannot implement the entire brief, including store billing, native Expo, phoneme scoring or a separate admin portal. Continue with this subset?"))return;
      }
      let customAI=ai;
      if(!pid && !source && !ai && target==="Mobile" && d.ai && text.length>180 && !/english speaking coach|speakora ai/i.test(text.slice(0,200))){
        if(!confirm("Use Custom AI for this mobile brief? The configured provider will receive the prompt and use your AI quota.")) return;
        customAI=true;
      }
      wait(true);
      const requestKey = crypto.randomUUID();
      let stopped = false;
      progressTo("Submitting request…");
      const timer = browserOnly
        ? null
        : setInterval(async () => {
            try {
              const [current] = await api("progress/" + requestKey);
              if (current && !stopped)
                progressTo(current.stage + " · " + current.message);
            } catch {}
          }, 1500);
      try {
        let r = await api("build" + (pid ? "/" + pid : ""), {
          prompt: text,
          baseVersion: pid ? rows.findLast(row => row.source)?.id ?? null : undefined,
          requestKey,
          verify,
          target,
          source,
          ai: !!d.ai && (repair || (customAI && !source)),
        });
        nav("Studio", r.project);
        reloadVersions(n => n + 1);
        await refresh();
      } finally {
        stopped = true;
        clearInterval(timer);
        progressTo("");
        wait(false);
      }
    },
  );
  function voice() {
    if (rec) {
      rec.stop();
      return;
    }
    let R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R)
      return warn(
        "Speech recognition unavailable. Use a supported browser with microphone access.",
      );
    let r = new R();
    r.lang = lang;
    r.interimResults = true;
    r.onresult = (e) => type(prompt + " " + e.results[0][0].transcript);
    r.onerror = (e) => warn("Microphone: " + e.error);
    r.onend = () => listen(null);
    r.start();
    listen(r);
  }
  let note = error && (
    <button className="error" onClick={() => warn("")}>
      {error}
      <X />
    </button>
  );
  if (!u)
    return (
      <div className="center">
        {error ? (
          <div>
            {error}
            <button onClick={attempt(refresh)}>Retry</button>
          </div>
        ) : (
          "Opening workspace…"
        )}
      </div>
    );
  let home = page === "Home",
    studio = page === "Studio",
    viewer = u.role === "Viewer";
  const form = (a, children, label) => (
    <form
      onSubmit={attempt(async (e) => {
        e.preventDefault();
        let f = e.currentTarget;
        await action(a, Object.fromEntries(new FormData(f)));
        f.reset();
      })}
    >
      {children}
      <button className="purple">{label}</button>
    </form>
  );
  const composer = (
    <div className="composer">
      {pending && (
        <div className="phase-status" role="status">
          {progress}
        </div>
      )}
      {d.ai && ai && (
        <small>
          AI sends your prompt and current source to the provider. Usage charges
          may apply.
        </small>
      )}
      <textarea
        ref={field}
        disabled={viewer}
        value={prompt}
        dir="auto"
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            prompt.trim()
          ) {
            e.preventDefault();
            build();
          }
        }}
        placeholder={
          viewer
            ? "View only"
            : studio
              ? "Describe a change…"
              : "Describe the app you want to build…"
        }
      />
      {file && (
        <button onClick={() => attach("")}>
          {modern(file) ? "Project snapshot" : "HTML"} attached <X />
        </button>
      )}
      <div className="row">
        <label
          className="icon"
          title="Import a Factory ZIP, factory.json or HTML"
        >
          <Paperclip />
          <input
            hidden
            type="file"
            accept=".html,.json,.zip"
            onChange={attempt(async (e) => {
              let f = e.target.files[0];
              if (f) {
                const zipped = /\.zip$/i.test(f.name);
                if (f.size > (zipped ? 1048576 : 500000))
                  throw Error("Maximum 1 MB ZIP or 500 KB text");
                const raw = zipped
                  ? (await import("./core/archive.js")).readArchive(
                      new Uint8Array(await f.arrayBuffer()),
                    )
                  : await f.text();
                if (raw.length > 150000)
                  throw Error("Maximum 150,000 source characters");
                if (zipped || /\.json$/i.test(f.name)) {
                  if (studio)
                    throw Error(
                      "Import from Home to create a separate project.",
                    );
                  if (!modern(raw) || !JSON.parse(raw)?.files)
                    throw Error(
                      "Select factory.json from an extracted AI App Factory ZIP.",
                    );
                  const spec = JSON.parse(raw).spec;
                  platform(
                    spec.kind === "mobile"
                      ? "Mobile"
                      : spec.kind === "racing"
                        ? "Game"
                        : "Web",
                  );
                }
                attach(raw);
                type("Import " + f.name);
              }
            })}
          />
        </label>
        {!studio && (
          <label className="select">
            {target === "Web" ? (
              <Globe />
            ) : target === "Mobile" ? (
              <Smartphone />
            ) : (
              <Gamepad2 />
            )}
            {target}
            <ChevronDown size={14} />
            <select
              aria-label="Platform"
              value={target}
              onChange={(e) => platform(e.target.value)}
            >
              {["Web", "Mobile", "Game"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <span className="grow" />
        <button
          className="model"
          title="Switch generation engine"
          onClick={() => (d.ai ? mode(!ai) : nav("Settings"))}
        >
          <Box />
          {ai && d.ai ? "Custom AI" : "Local"}
          <ChevronDown size={14} />
        </button>
        <button className="icon" title="Dictate prompt" onClick={voice}>
          {rec ? <AudioLines color="red" /> : <Mic />}
        </button>
        {busy(rows.at(-1)) ? (
          <button
            className="purple"
            onClick={attempt(() => action("cancel/" + pid, {}))}
          >
            <Square />
          </button>
        ) : (
          <button
            className="purple send"
            title="Build project"
            disabled={viewer || pending}
            onClick={() => build()}
          >
            <ArrowUp size={22} />
          </button>
        )}
      </div>
    </div>
  );
  const gallery = (
    <div className="cards">
      {starters
        .slice(0, home ? 3 : starters.length)
        .map(([name, t, p, I], i) => (
          <button
            className="card"
            key={name}
            onClick={() => {
              nav("Home");
              type(p);
              platform(t);
              setTimeout(() => field.current?.focus(), 50);
            }}
          >
            {i < 3 ? (
              <Art i={i} />
            ) : (
              <div className="center">
                <I size={38} />
              </div>
            )}
            <div className="row">
              <b>{name}</b>
              <span className="grow" />
              <ArrowUpRight />
            </div>
            <small>
              <I size={14} />
              {t === "Mobile" ? "Mobile app" : t === "Web" ? "Web app" : "Game"}
            </small>
          </button>
        ))}
    </div>
  );
  const savedMobile = collection.map(([slug,title])=>({
    slug, title, project:d.projects.find(p=>p.title===title && p.target==="Mobile" && p.last_status==="Checked")
  })).filter(item=>item.project);
  const hasCollection = savedMobile.length === collection.length;
  const projects = d.projects
    .filter((p) => !category || p.target === category)
    .filter((p) => p.title.toLowerCase().includes(search.toLowerCase()))
    .map((p) => (
      <div key={p.id}>
        <button className="item" onClick={() => nav("Studio", p.id)}>
          <Folder />
          <span className="grow">{p.title}</span>
          {p.target} {p.last_status && <small>{p.last_status}</small>}
          <ChevronRight />
        </button>
        {!browserOnly &&
          !viewer &&
          u.allow_manage !== false &&
          page === "Projects" && (
            <div className="row">
              <button
                onClick={attempt(async () => {
                  const title = window.prompt("Project name", p.title);
                  if (title?.trim()) await action("rename/" + p.id, { title });
                })}
              >
                Rename
              </button>
              <button onClick={attempt(() => action("duplicate/" + p.id, {}))}>
                Duplicate
              </button>
              {u.role === "Owner" && (
                <button
                  onClick={attempt(async () => {
                    if (
                      window.confirm(
                        "Remove this project from the workspace? Versions are retained for recovery.",
                      )
                    )
                      await action("delete/" + p.id, {});
                  })}
                >
                  Delete
                </button>
              )}
            </div>
          )}
      </div>
    ));
  let username = u.email?.split("@")[0] || "Guest";
  return (
    <div className={"app " + (fold ? "fold " : "") + (dark ? "dark" : "")}>
      {note}
      <aside>
        <div className="brand">
          <Logo />
          {d.brand}
          <span className="grow" />
          <button title="Collapse sidebar" onClick={() => toggle(true)}>
            <PanelLeft />
          </button>
        </div>
        <button
          className="purple new"
          onClick={() => {
            nav("Home");
            setTimeout(() => field.current?.focus(), 50);
          }}
        >
          <Plus />
          New project
        </button>
        {[
          [House, "Home"],
          [Folder, "Projects"],
          [LayoutGrid, "Templates"],
          ...(browserOnly ? [] : [[Users, "Team"]]),
          [ChartNoAxesColumn, "Usage"],
          ...(u.root ? [[Shield, "Admin"]] : []),
        ].map(([I, n]) => (
          <button
            key={n}
            className={page === n ? "active" : ""}
            onClick={() => nav(n)}
          >
            <I />
            {n}
          </button>
        ))}
        <hr />
        <small className="recent">Recent projects</small>
        {d.projects.slice(0, 5).map((p) => (
          <button key={p.id} onClick={() => nav("Studio", p.id)}>
            <Box />
            <span className="cut">{p.title}</span>
          </button>
        ))}
        {!d.projects.length && (
          <small className="recent">No projects yet</small>
        )}
        <span className="grow" />
        <button onClick={() => nav("Support")}>
          <CircleHelp />
          Help & support
        </button>
        <button onClick={() => nav("Settings")}>
          <Settings />
          Settings
        </button>
        <hr />
        <button onClick={() => nav(browserOnly ? "Projects" : "Account")}>
          <span className="avatar">{username[0].toUpperCase()}</span>
          <span className="grow cut">
            {username}
            <small>{u.plan} plan</small>
          </span>
          <ChevronsUpDown />
        </button>
      </aside>
      <main>
        <header>
          {fold && (
            <button title="Show sidebar" onClick={() => toggle(false)}>
              <PanelLeft />
            </button>
          )}
          <button onClick={() => nav(browserOnly ? "Projects" : "Team")}>
            <Layers />
            {browserOnly ? "Saved in this browser" : "My workspace"}
          </button>
          <ChevronRight size={14} />
          <span className="cut">{project?.title || page}</span>
          <span className="grow" />
          <button className="meter" onClick={() => nav("Usage")}>
            <Zap size={15} />
            {browserOnly
              ? d.stats.length + " builds"
              : u.builds - d.stats.length + " builds left"}
          </button>
          <button
            title="Toggle theme"
            onClick={() => {
              localStorage.dark = !dark;
              theme(!dark);
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </header>
        {home ? (
          <>
            <div className="hero">
              <Wave />
              <div className="content">
                <h1>What will you build today?</h1>
                <p>
                  {browserOnly
                    ? "Create a CRM, storefront, mobile journal, business site or 3D racer."
                    : "Describe your idea and turn it into a working app."}
                </p>
                {composer}
                <div className="chips">
                  {[
                    [
                      "Website",
                      "Web",
                      "Create an ecommerce website with categories and customer accounts ",
                    ],
                    [
                      "Mobile app",
                      "Mobile",
                      "Build a cross-platform mobile application with navigation and login ",
                    ],
                    [
                      "Game",
                      "Game",
                      "Build a 3D racing game with vehicle physics ",
                    ],
                  ].map(([n, t, p], i) => {
                    let I = [Globe, Smartphone, Gamepad2][i];
                    return (
                      <button
                        key={n}
                        onClick={() => {
                          type(p);
                          platform(t);
                          field.current.focus();
                        }}
                      >
                        <I />
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <section className="content">
              <div className="row">
                <h2>Start with a template</h2>
                <span className="grow" />
                <button onClick={() => nav("Templates")}>
                  View all <ChevronRight size={15} />
                </button>
              </div>
              {!d.projects.length && (
                <details className="guide">
                  <summary>Build your first app</summary>
                  <p>
                    Choose a starting point or describe your users, data and
                    workflow. Register to access Custom AI when available. Use
                    test data in previews.
                  </p>
                  <p>
                    Check Quality for test results. Export saves your project
                    files. Temporary preview data expires separately.
                  </p>
                  <div className="row">
                    {[
                      [
                        "Sales workspace",
                        "Build a CRM with contacts, companies, leads, deals and tasks",
                      ],
                      [
                        "Expo journal",
                        "Build an Expo mobile journal for Android and iOS",
                      ],
                      [
                        "Two-player game",
                        "Build a 2D multiplayer star relay game",
                      ],
                    ].map(([name, idea]) => (
                      <button
                        key={name}
                        onClick={() => {
                          type(idea);
                          platform(
                            name === "Expo journal"
                              ? "Mobile"
                              : name === "Two-player game"
                                ? "Game"
                                : "Web",
                          );
                          field.current?.focus();
                        }}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              {gallery}
              {projects.length > 0 && (
                <>
                  <h2>Recent projects</h2>
                  {projects.slice(0, 3)}
                </>
              )}
            </section>
          </>
        ) : studio ? (
          <Studio
            {...{
              rows,
              composer,
              build,
              pid,
              viewer,
              type,
              lang,
              pending,
              canRun: !!d.sandbox,
              canFix: !!d.ai,
            }}
          />
        ) : (
          <section className="content panel">
            <h1>{page}</h1>
            {page === "Templates" && gallery}
            {page === "Projects" && (
              <>
                {hasCollection ? (
                  <>
                    <p>10 mobile apps saved · Select an app to open its Studio preview, code and version history.</p>
                    <div className="saved-apps">
                      {savedMobile.map(({slug,title,project})=>(
                        <div className="release-card" key={project.id}><button onClick={()=>nav("Studio",project.id)}>
                          <img src={"/mobile/"+slug+"/192.png"} alt="" width="38" height="38"/>
                          <span>{title}</span>
                        </button><InstallLinks slug={slug}/></div>
                      ))}
                    </div>
                    <a href="/mobile/index.html">Install mobile apps ↗</a>
                    <h2>Manage projects</h2>
                  </>
                ) : <article>
                  <h2>2027 · Mobile collection</h2>
                  <p>10 apps for Android, iPhone and desktop. Open the collection to install each app.</p>
                  <a href="/mobile/index.html">Open mobile apps ↗</a>
                  {!browserOnly && u.role==="Owner" && u.allow_manage && <button disabled={removing || pending || !!batch} onClick={attempt(async()=>{
                    const ids=d.projects.map(p=>p.id)
                    if(!window.confirm("Replace all "+ids.length+" current workspace projects with the 10 mobile apps? This affects all members and uses 10 builds. Old versions are retained for recovery."))return
                    setRemoving(true)
                    try{await action("replace-collection",{ids});filter("");categoryTo("")}finally{setRemoving(false)}
                  })}>{removing?"Updating…":"Replace workspace with 10 mobile apps"}</button>}
                </article>}
                {!hasCollection && !viewer && <div className="row">
                  <button disabled={!!batch || removing || pending} onClick={attempt(async()=>{
                    const todo=starterList.filter(([, ,prompt])=>!d.projects.some(p=>p.title===prompt.slice(0,55)&&p.last_status!=="Failed"));
                    if(!todo.length) return warn("All 10 starter apps already exist.");
                    if(!window.confirm("Build "+todo.length+" local starter projects in this workspace? "+todo.map(([title])=>title).join(", ")+". Each counts toward your build limit."))return;
                    try {
                      for(const [title,target,prompt] of todo){
                        setBatch("Building "+title+"…");
                        const {project}=await api("build",{target,prompt,requestKey:crypto.randomUUID()});
                        let result;
                        for(let n=0;n<60;n++){
                          result=(await api("project/"+project)).at(-1);
                          if(result && !busy(result))break;
                          await new Promise(resolve=>setTimeout(resolve,500));
                        }
                        if(!result?.source) throw Error(title+" · "+(result?.error||"Still processing. Check Projects."));
                      }
                    } finally {setBatch("");await refresh()}
                  })}>{batch||"Build 10 starter apps"}</button>
                </div>}
                {u.role === "Owner" && (browserOnly || u.allow_manage) && d.projects.length>0 && (
                  <button disabled={removing || pending || !!batch} style={{color:"#be123c"}} onClick={attempt(async()=>{
                    const ids=d.projects.map(p=>p.id);
                    if(!window.confirm("Delete all "+ids.length+" projects in this workspace, including hidden search results? " +
                      (browserOnly ? "This permanently removes this browser’s local copies." : "All workspace members will lose access. Versions are retained for recovery."))) return;
                    setRemoving(true);
                    try {
                      await action("delete-all",{ids});
                      filter(""); categoryTo("");
                    } finally {setRemoving(false)}
                  })}>{removing ? "Deleting…" : "Delete all projects ("+d.projects.length+")"}</button>
                )}
                <input
                  placeholder="Search projects"
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                />
                <select
                  aria-label="Filter by platform"
                  value={category}
                  onChange={(e) => categoryTo(e.target.value)}
                >
                  <option value="">All platforms</option>
                  {Array.from(new Set(d.projects.map((x) => x.target))).map(
                    (t) => (
                      <option key={t}>{t}</option>
                    ),
                  )}
                </select>
                {!browserOnly && !viewer && (
                  <p>
                    To import a project, attach a Factory ZIP or factory.json on
                    Home.
                  </p>
                )}
                {projects.length ? projects : <p>No matching projects</p>}
              </>
            )}
            {page === "Account" && (
              <>
                <p>
                  {u.email ||
                    "Register to keep access after this guest session expires in seven days."}
                </p>
                <small>Account ID {u.uid}</small>
                {u.email ? (
                  <>
                    {form(
                      "recovery",
                      <input
                        required
                        type="password"
                        name="password"
                        placeholder="Confirm password"
                      />,
                      "Generate recovery code",
                    )}
                    <button onClick={attempt(() => action("logout", {}))}>
                      Sign out
                    </button>
                  </>
                ) : (
                  <>
                    {form(
                      login ? "login" : "register",
                      <>
                        <input
                          required
                          name="email"
                          type="email"
                          placeholder="Email"
                        />
                        <input
                          required
                          name="password"
                          type="password"
                          minLength="10"
                          placeholder="Password (10+ characters)"
                        />
                      </>,
                      login ? "Sign in" : "Register",
                    )}
                    <button onClick={() => sign(!login)}>
                      {login ? "Create account" : "Sign in to another account"}
                    </button>
                    <details>
                      <summary>Recover account</summary>
                      {form(
                        "recover",
                        <>
                          <input
                            required
                            type="email"
                            name="email"
                            placeholder="Email"
                          />
                          <input
                            required
                            type="password"
                            name="code"
                            placeholder="Recovery code"
                          />
                          <input
                            type="password"
                            name="password"
                            required
                            minLength={10}
                            placeholder="New password"
                          />
                        </>,
                        "Reset password",
                      )}
                    </details>
                  </>
                )}
              </>
            )}
            {page === "Team" && (
              <>
                <h3>Workspace</h3>
                {d.orgs.map((m) => (
                  <button
                    key={m.org}
                    onClick={attempt(() => action("switch", m))}
                  >
                    {m.org === u.org && <Check />}
                    {m.display_name || m.org.slice(0, 8)} · {m.role}
                  </button>
                ))}
                {!browserOnly && u.email && (
                  <>
                    {u.role === "Owner" &&
                      form(
                        "orgname",
                        <input
                          required
                          maxLength={70}
                          name="name"
                          placeholder="Workspace name"
                        />,
                        "Rename workspace",
                      )}
                    <details>
                      <summary>Join with invitation code</summary>
                      {form(
                        "accept",
                        <input
                          required
                          name="invite"
                          type="password"
                          placeholder="Invitation code"
                        />,
                        "Join workspace",
                      )}
                    </details>
                    {["Owner", "Administrator"].includes(u.role) && (
                      <>
                        <details>
                          <summary>Invite by private code</summary>
                          <p>
                            Share the code directly with the recipient. They
                            must register with the same email and open Team.
                          </p>
                          {form(
                            "invite",
                            <>
                              <input
                                type="email"
                                name="email"
                                required
                                placeholder="Recipient email"
                              />
                              <select name="role" aria-label="Invitation role">
                                <option>Viewer</option>
                                <option>Designer</option>
                                <option>Developer</option>
                              </select>
                            </>,
                            "Create invitation",
                          )}
                          {d.invites?.map((i) => (
                            <p key={i.email}>
                              {i.email} · {i.role}{" "}
                              <button
                                onClick={attempt(() =>
                                  action("revoke", { email: i.email }),
                                )}
                              >
                                Revoke
                              </button>
                            </p>
                          ))}
                        </details>
                        <details>
                          <summary>Recent workspace events</summary>
                          {d.activity?.map((e, i) => (
                            <p key={i}>
                              {new Date(e.created).toLocaleString()} · {e.event}
                            </p>
                          ))}
                        </details>
                      </>
                    )}
                  </>
                )}
                <h3>Members</h3>
                {d.members.map((m) => (
                  <div className="item" key={m.uid}>
                    {m.email || "Guest"} ·{" "}
                    {m.role_label ? m.role_label + " (" + m.role + ")" : m.role}
                    {["Owner", "Administrator"].includes(u.role) &&
                      m.role !== "Owner" &&
                      (u.role === "Owner" || m.role !== "Administrator") && (
                        <button onClick={attempt(() => action("remove", m))}>
                          Remove
                        </button>
                      )}
                  </div>
                ))}
                {["Owner", "Administrator"].includes(u.role) &&
                  u.email &&
                  form(
                    "member",
                    <>
                      <input
                        required
                        type="email"
                        name="email"
                        placeholder="Registered email"
                      />
                      <select name="role">
                        <option>Viewer</option>
                        <option>Developer</option>
                        <option>Designer</option>
                        <option>Custom</option>
                        {u.role === "Owner" && <option>Administrator</option>}
                      </select>
                      <input
                        name="label"
                        maxLength={40}
                        placeholder="Custom role name"
                        aria-label="Custom role name"
                      />
                      <select name="scope" aria-label="Custom role permissions">
                        <option value="read">Custom · Read only</option>
                        <option value="edit">Edit locally</option>
                        <option value="organize">
                          Edit, rename and duplicate
                        </option>
                        <option value="generate">Edit, AI and sandbox</option>
                        <option value="full">
                          Edit, AI, sandbox and organize
                        </option>
                      </select>
                    </>,
                    "Grant access",
                  )}
              </>
            )}
            {page === "Settings" && (
              <>
                <h3>Generation</h3>
                {browserOnly && (
                  <p>
                    Browser storage only. Download projects before changing
                    devices. Administrators can enable cloud accounts and Custom
                    AI by setting DATABASE_URL and AI_KEY on the server and
                    redeploying.
                  </p>
                )}
                <p>
                  {d.ai
                    ? "Select Local in the composer to switch to AI. Prompts, selected source files and project context go to the configured provider and any fallback."
                    : "Local engines include business sites, CRM, commerce, AI chat, mobile journals, racing and legacy starters. Custom AI generation requires sign-in and server configuration."}
                </p>
                <h3>Voice recognition</h3>
                <select value={lang} onChange={(e) => speak(e.target.value)}>
                  <option value="en-US">English</option>
                  <option value="ur-PK">Urdu</option>
                </select>
                <p>
                  Your browser may send audio to its speech service. Review text
                  before building.
                </p>
                <button
                  onClick={() => nav(browserOnly ? "Projects" : "Account")}
                >
                  {browserOnly ? "My projects" : "Account settings"}{" "}
                  <ChevronRight />
                </button>
              </>
            )}
            {page === "Usage" && (
              <>
                <h3>
                  {browserOnly
                    ? "Browser history"
                    : u.plan +
                      " · " +
                      d.stats.length +
                      " of " +
                      u.builds +
                      " monthly builds"}
                </h3>
                {!browserOnly && (
                  <progress value={d.stats.length} max={u.builds} />
                )}
                {d.plans.map(
                  (p) =>
                    p.purchasable &&
                    p.name !== u.plan && (
                      <button
                        key={p.name}
                        onClick={attempt(() => action("subscribe", p))}
                      >
                        Subscribe to {p.name} · {p.builds} builds
                      </button>
                    ),
                )}
                {d.modelBudget && (
                  <p>
                    Builds remaining this month ·{" "}
                    {Math.max(0, u.builds - d.stats.length)} of {u.builds}
                  </p>
                )}
                {d.modelBudget && (
                  <p>
                    Model tokens used or reserved · {d.modelBudget.spent} /{" "}
                    {d.modelBudget.limit}
                  </p>
                )}
                {d.oversight && (
                  <p>
                    Workspace history ·{" "}
                    {d.oversight
                      .map((x) => x.status + " " + x.jobs)
                      .join(" · ") || "No builds yet"}
                  </p>
                )}
                {d.stats.map((j) => (
                  <button key={j.id} onClick={() => nav("Studio", j.project)}>
                    {new Date(j.created).toLocaleString()} · {j.status} ·{" "}
                    {j.model || "Local"} · {j.tokens?.total_tokens || 0} tokens{" "}
                    {j.model &&
                      (j.tokens?.estimated_usd != null
                        ? " · ~$" + j.tokens.estimated_usd.toFixed(5)
                        : " · cost unavailable")}
                  </button>
                ))}
              </>
            )}
            {page === "Support" && (
              <>
                <p>
                  Choose a template, review its prompt and press the arrow to
                  build. Open a project to edit, restore or export its source.
                </p>
                {!browserOnly &&
                  form(
                    "ticket",
                    <textarea
                      name="body"
                      required
                      placeholder="Describe your issue"
                    />,
                    "Open ticket",
                  )}
                {d.tickets.map((t) => (
                  <article key={t.id}>
                    {t.body}
                    <p>{t.response || "Open"}</p>
                  </article>
                ))}
              </>
            )}
            {page === "Admin" && d.admin && (
              <>
                <h3>System activity</h3>
                <div className="metrics">
                  {Object.entries(d.admin.metrics || {}).map(([k, v]) => (
                    <div key={k}>
                      <b>{v}</b>
                      <small>{k.replaceAll("_", " ")}</small>
                    </div>
                  ))}
                </div>
                <h3>Service status</h3>
                <p>
                  AI provider ·{" "}
                  {d.admin.settings.providerConfigured
                    ? "Configured"
                    : "Missing credentials"}
                </p>
                <p>
                  Latest model call ·{" "}
                  {d.admin.settings.lastCall
                    ? [
                        d.admin.settings.lastCall.model,
                        d.admin.settings.lastCall.status,
                        new Date(
                          d.admin.settings.lastCall.created,
                        ).toLocaleString(),
                      ].join(" · ")
                    : "No requests recorded"}
                </p>
                <p>
                  Sandbox ·{" "}
                  {d.admin.settings.sandbox_enabled ? "Enabled" : "Off"} ·{" "}
                  {d.admin.settings.sandboxCapacity} requested builds per hour
                </p>
                <h3>Generation settings</h3>
                <p>
                  {d.admin.settings.database} · Fallback{" "}
                  {d.admin.settings.fallback} · Monthly USD cap{" "}
                  {d.admin.settings.costCap}
                </p>
                <p>
                  Manage AI_KEY, AI_URL, AI_FALLBACK_KEY, AI_FALLBACK_URL,
                  AI_FALLBACK_MODEL and AI_MONTHLY_USD in Vercel Environment
                  Variables. Redeploy after changes.
                </p>
                {d.admin.settings.errors.map((e, i) => (
                  <p key={i}>
                    {e.created} · {e.task} · {e.status}
                  </p>
                ))}
                <p>
                  Provider key on server ·{" "}
                  {d.admin.settings.providerConfigured
                    ? "configured"
                    : "missing"}
                </p>
                {form(
                  "models",
                  <>
                    <label>
                      Model access
                      <select
                        name="enabled"
                        defaultValue={d.admin.settings.enabled ? "on" : "off"}
                      >
                        <option>on</option>
                        <option>off</option>
                      </select>
                    </label>
                    <label>
                      Standard model
                      <input
                        name="standard"
                        defaultValue={d.admin.settings.standard || ""}
                        placeholder="Server default"
                      />
                    </label>
                    <label>
                      Advanced model
                      <input
                        name="advanced"
                        defaultValue={d.admin.settings.advanced || ""}
                        placeholder="Server default"
                      />
                    </label>
                    <label>
                      Sandbox checks
                      <select
                        name="sandbox"
                        defaultValue={
                          d.admin.settings.sandbox_enabled ? "on" : "off"
                        }
                      >
                        <option>on</option>
                        <option>off</option>
                      </select>
                    </label>
                    <label>
                      Repair attempts per stage
                      <input
                        name="repairs"
                        type="number"
                        min="0"
                        max="3"
                        defaultValue={d.admin.settings.repairs}
                      />
                    </label>
                    <label>
                      VM lifetime in seconds
                      <input
                        name="seconds"
                        type="number"
                        min="120"
                        max="600"
                        defaultValue={d.admin.settings.sandbox_seconds}
                      />
                    </label>
                    <label>
                      Monthly tokens per user
                      <input
                        name="budget"
                        type="number"
                        min="1"
                        defaultValue={d.admin.settings.budget}
                      />
                    </label>
                  </>,
                  "Save routing",
                )}
                <h3>All-time usage</h3>
                {d.admin.totals.map((t) => (
                  <p key={t.model}>
                    {t.model} · {t.tasks} tasks · {t.tokens} tokens ·{" "}
                    {t.estimate
                      ? "$" + t.estimate + " estimated"
                      : "cost unavailable"}
                  </p>
                ))}
                <h3>Plans</h3>
                {form(
                  "plan",
                  <>
                    <input name="name" placeholder="Plan" />
                    <input
                      name="builds"
                      type="number"
                      placeholder="Build limit"
                    />
                    <input name="price" placeholder="Stripe price ID" />
                  </>,
                  "Save",
                )}
                <h3>Accounts</h3>
                {d.admin.users.map((m) => (
                  <button
                    key={m.id}
                    onClick={attempt(() => action("suspend", m))}
                  >
                    {m.email || m.id} · {m.disabled ? "Restore" : "Suspend"}
                  </button>
                ))}
                {d.tickets.map((t) => (
                  <article key={t.id}>
                    {t.body}
                    {form(
                      "reply",
                      <>
                        <input hidden name="id" value={t.id} readOnly />
                        <input name="response" defaultValue={t.response} />
                      </>,
                      "Reply",
                    )}
                  </article>
                ))}
                <pre>{JSON.stringify(d.admin, null, 2)}</pre>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
function BriefReview({version}) {
  const parts=sections(version?.prompt||"");
  if(parts.length<2)return null;
  return <details className="brief-review">
    <summary>Requirements · {parts.length} sections to review</summary>
    <p>Review each request against this version. Source checks alone do not verify features.</p>
    {parts.map(({title,body},i)=><details key={i}>
      <summary>{title}</summary>
      <div style={{whiteSpace:"pre-wrap"}}>{body}</div>
    </details>)}
  </details>
}
function InstallLinks({slug}) {
  const app=collection.find(x=>x[0]===slug);
  if(!app)return null;
  const path="/mobile/"+slug+"/index.html";
  return <div className="releases">
    <small>Collection release · 1.2{slug==="coach"?" · Speakora AI":""}</small>
    <a href={path} target="_blank" rel="noopener">Open app ↗</a>
    <a download href={"/apks/"+app[2]+".apk"}>Android APK ↓</a>
    <a href={path+"?install=ios"} target="_blank" rel="noopener">Install on iPhone</a>
    <a href={path+"?install=desktop"} target="_blank" rel="noopener">Install desktop app</a>
    <details><summary>Install instructions</summary>iPhone · Open in Safari, tap Share → Add to Home Screen. Desktop · Open in Chrome or Edge and select Install app. These web installs use device storage. APK uses Android WebView. Project edits are not included in these releases.</details>
  </div>
}
function Studio({
  rows,
  composer,
  build,
  pid,
  viewer,
  type,
  lang,
  pending,
  canRun,
  canFix,
}) {
  let [tab, show] = state("Preview"),
    [width, size] = state("100%"),
    [draft, edit] = state(""),
    [selected, choose] = state(""),
    [query, search] = state("");
  let last = rows.findLast((j) => j.source),
    v = rows.find((j) => j.id === selected) || last;
  useEffect(() => {
    choose("");
    show("Preview");
  }, [last?.id]);
  useEffect(() => {
    edit(v?.source || "");
  }, [v?.id]);
  const css = (key, value) =>
    edit((s) =>
      s.replace(
        /<\/head>/i,
        "<style>body{" +
          key +
          ":" +
          value +
          "!important}" +
          (key === "--accent"
            ? "button{background:" + value + "!important}"
            : "") +
          "</style></head>",
      ),
    );
  return (
    <div className="studio">
      <div className="chat">
        {last && <small>Editing latest saved version · {modern(last.source) ? Object.keys(JSON.parse(last.source).files).length : 1} files</small>}
        <input
          type="search"
          placeholder="Search conversation"
          onChange={(e) => search(e.target.value)}
        />
        <div className="scroll">
          {rows
            .filter((j) => j.prompt.toLowerCase().includes(query.toLowerCase()))
            .map((j) => (
              <article key={j.id}>
                <b>{j.prompt}</b>
                <p>{j.error || j.summary || j.status + "…"}</p>
                {j.tokens?.requests?.length > 0 && (
                  <details>
                    <summary>AI requests</summary>
                    {j.tokens.requests.map((r, i) => (
                      <p key={i}>
                        {r.task} · {r.provider} / {r.model} · {r.status} ·{" "}
                        {r.input_tokens ?? "?"} in / {r.output_tokens ?? "?"}{" "}
                        out ·{" "}
                        {r.total_tokens != null && r.usd != null
                          ? "~$" + r.usd
                          : "cost unknown"}
                      </p>
                    ))}
                  </details>
                )}
                {j.logs?.length > 0 && (
                  <details>
                    <summary>Generation log</summary>
                    {j.logs.map((l) => (
                      <p key={l.id}>
                        {l.stage} · {l.message}
                      </p>
                    ))}
                  </details>
                )}
                <div className="row">
                  <button onClick={() => type(j.prompt)}>Reuse</button>
                  {j.summary && (
                    <button
                      title="Read aloud"
                      onClick={() => {
                        if (speechSynthesis.speaking)
                          return speechSynthesis.cancel();
                        let msg = new SpeechSynthesisUtterance(j.summary);
                        msg.lang = lang;
                        speechSynthesis.speak(msg);
                      }}
                    >
                      <Volume2 />
                    </button>
                  )}
                  {j.report && (
                    <details>
                      <summary>Checks</summary>
                      {j.report}
                    </details>
                  )}
                </div>
              </article>
            ))}
        </div>
        {composer}
      </div>
      <div className="editor">
        <div className="row">
          {[
            "Preview",
            "Code",
            ...(modern(draft) ? ["Quality"] : []),
            "History",
          ].map((t) => (
            <button
              key={t}
              className={t === tab ? "active" : ""}
              onClick={() => show(t)}
            >
              {t}
            </button>
          ))}
          <span className="grow" />
          {v &&
            (browserOnly ? (
              <button
                onClick={() => download(v).catch((e) => alert(e.message))}
              >
                <Download /> Export
              </button>
            ) : (
              <a href={"/api/project/" + pid + "?download=" + v.id}>
                <Download />
                Export
              </a>
            ))}
        </div>
        <BriefReview version={rows.find(j=>j.source)}/>
        {v && !browserOnly && <InstallLinks slug={v.source?.match(/<body data-app="([a-z]+)"/)?.[1]}/>}
        {tab === "History" ? (
          <>
          {rows.filter(j=>j.error).map(j=><article key={j.id}><b>{j.prompt}</b><p>Failed · {j.error}</p></article>)}
          {rows
            .filter((j) => j.source)
            .reverse()
            .map((j, index, versions) => (
              <article key={j.id}>
                {j.prompt} · {new Date(j.created).toLocaleString()}
                <RevisionDetails row={j} prior={versions[index + 1]?.source} />
                <button
                  onClick={() => {
                    choose(j.id);
                    show("Code");
                  }}
                >
                  View source
                </button>
                {!viewer && (
                  <button onClick={() => build("Restore " + j.id, j.source)}>
                    Restore
                  </button>
                )}
              </article>
            ))}
          </>
        ) : !v ? (
          <div className="center">
            {rows.at(-1)?.error ? (
              <section role="alert">
                <h3>Build failed</h3>
                <p>{rows.at(-1).error}</p>
                <button onClick={()=>type(rows.at(-1).prompt)}>Edit and retry</button>
              </section>
            ) : "Preparing project…"}
          </div>
        ) : modern(draft) ? (
          <ProjectPanel
            key={v.id}
            {...{ draft, edit, tab, viewer }}
            build={(...args) => {
              if (v.id !== last.id) return window.alert("Restore this version before editing it.");
              return build(...args);
            }}
            busy={pending || busy(rows.at(-1))}
            preview={v.preview}
            canRun={canRun}
            canFix={canFix}
            logs={v.logs}
            original={v.source}
          />
        ) : (
          <>
            {tab === "Code" ? (
              <textarea
                className="code"
                spellCheck={false}
                value={draft}
                onChange={(e) => edit(e.target.value)}
              />
            ) : (
              <>
                <div className="row">
                  {[Monitor, Tablet, Smartphone].map((I, i) => (
                    <button
                      key={i}
                      title={["Desktop", "Tablet", "Phone"][i]}
                      onClick={() => size(["100%", "768px", "375px"][i])}
                    >
                      <I />
                    </button>
                  ))}
                  <span className="grow" />
                  <label>
                    Accent{" "}
                    <input
                      type="color"
                      onChange={(e) => css("--accent", e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="Font"
                    onChange={(e) => css("font-family", e.target.value)}
                  >
                    <option>system-ui</option>
                    <option>Georgia</option>
                    <option>monospace</option>
                  </select>
                </div>
                <small>
                  Only built-in scripts run here. Export to test custom scripts
                  and services.
                </small>
                <iframe
                  key={draft}
                  title="App preview"
                  sandbox="allow-scripts allow-forms"
                  referrerPolicy="no-referrer"
                  style={{ width }}
                  srcDoc={
                    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">` +
                    draft.replace(/<link rel="(?:apple-touch-icon|manifest)"[^>]*>/gi,"")
                  }
                />
              </>
            )}
            {!viewer && (
              <button
                className="purple"
                disabled={v.id !== last.id || busy(rows.at(-1))}
                onClick={() => build("Manual checkpoint", draft)}
              >
                Save version
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
createRoot(document.querySelector("#root")).render(<App />);
