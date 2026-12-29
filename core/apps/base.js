const $ = (s) => document.querySelector(s);
const main = $("main"),
  preview = window.parent !== window && location.href === "about:srcdoc";
const text = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const config = JSON.parse(
  document.querySelector("meta[name=config]")?.content || "{}",
);
const money = (c) =>
  (c / 100).toLocaleString("en-US", {
    style: "currency",
    currency: config.currency || "USD",
  });
const brand = document.title;
const action = (a, label, value = "", style = "") =>
  '<button type="button" class="' +
  style +
  '" data-action="' +
  a +
  '" data-value="' +
  text(value) +
  '">' +
  text(label) +
  "</button>";
const input = (label, name, type = "text", value = "") =>
  "<label>" +
  label +
  '<input name="' +
  name +
  '" type="' +
  type +
  '" required value="' +
  text(value) +
  '"></label>';
const field = (label, name) =>
  "<label>" +
  label +
  '<textarea required name="' +
  name +
  '"></textarea></label>';
const form = (id, body, submit) =>
  '<form data-form="' +
  id +
  '">' +
  body +
  "<button>" +
  text(submit) +
  "</button></form>";
const empty = (s) => '<p class="empty">' + text(s) + "</p>";
const choice = (items, current) =>
  items
    .map(
      (x) =>
        "<option " +
        (x === current ? "selected" : "") +
        ">" +
        text(x) +
        "</option>",
    )
    .join("");
const report = (s, error = false) => {
  $("output").textContent = s;
  $("output").setAttribute("role", error ? "alert" : "status");
};
let token = preview ? "" : sessionStorage.getItem("session") || "",
  screen = "",
  ownerKey = "";
let local = {};
const authScreen = () => {
  main.innerHTML =
    '<div class="split"><div><p class="kicker">Private workspace</p><h1>Welcome to ' +
    text(brand) +
    "</h1><p>Sign in to access your saved work.</p></div>" +
    form(
      "auth",
      input("Email", "email", "email") +
        input("Password · 10 or more characters", "password", "password") +
        '<label>Access<select name="mode"><option>Sign in</option><option>Register</option></select></label>',
      "Continue",
    ) +
    "</div>" +
    action("account-reset", "Use a recovery code");
};
async function api(path, body, owner = false) {
  if (preview)
    throw Error(
      "This action requires the exported server. Run npm start in the built project.",
    );
  const r = await fetch(
    (document.querySelector("meta[name=api]").content || "") + "/api/" + path,
    {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + (owner ? ownerKey : token),
      },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  const data = await r.json();
  if (!r.ok) {
    if (r.status === 401) {
      sessionStorage.removeItem("session");
      token = "";
      authScreen();
    }
    throw Error(data.error || "Request failed");
  }
  return data;
}
async function start(app) {
  if (preview) {
    $("aside").hidden = false;
    $("aside").textContent =
      "Isolated preview · temporary data only. Use the export for sign-in, services and persistent storage.";
  } else $("aside").remove();
  async function render() {
    $("nav").innerHTML =
      app.pages
        .map((x) => action("nav", x, x, x === screen ? "active" : ""))
        .join("") +
      (token
        ? action("account-code", "Recovery code") + action("logout", "Sign out")
        : "");
    if (!preview && !token && app.private?.includes(screen)) {
      authScreen();
      return;
    }
    await app.render(screen, go);
  }
  async function go(next) {
    screen = next || app.pages[0];
    await render();
  }
  async function guard(fn) {
    report("Working…");
    try {
      await fn();
      if ($("output").textContent === "Working…") report("");
    } catch (e) {
      report(e.message, true);
      if (preview)
        parent.postMessage({ factory: "error", detail: e.message }, "*");
    }
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const { action: a, value: v } = b.dataset;
    guard(async () => {
      if (a === "nav") return app.navigate ? app.navigate(v, go) : go(v);
      if (a === "theme") return document.body.classList.toggle("night");
      if (a === "account-code") {
        main.innerHTML = form(
          "account-code",
          input("Current password", "password", "password"),
          "Generate one-time code",
        );
        return;
      }
      if (a === "account-reset") {
        main.innerHTML =
          form(
            "account-reset",
            input("Email", "email", "email") +
              input("Recovery code", "code", "password") +
              input("New password", "password", "password"),
            "Change password",
          ) + action("nav", "Back", screen);
        return;
      }
      if (a === "logout") {
        await api("logout", {});
        sessionStorage.removeItem("session");
        location.reload();
        return;
      }
      await app.click(a, v, go);
    });
  });
  document.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target,
      data = Object.fromEntries(new FormData(f));
    if (f.querySelector("button").disabled) return;
    f.querySelector("button").disabled = true;
    guard(async () => {
      if (f.dataset.form === "account-code") {
        const dataOut = await api("account/recovery", data);
        main.innerHTML =
          "<article>Save privately. Expires in 30 days. Previous codes are invalid.<p style='overflow-wrap:anywhere'>" +
          text(dataOut.code) +
          "</p></article>" +
          action("nav", "Done", screen);
        return;
      }
      if (f.dataset.form === "account-reset") {
        await api("account/reset", data);
        sessionStorage.removeItem("session");
        token = "";
        authScreen();
        report("Password changed. Sign in again.");
        return;
      }
      if (f.dataset.form === "auth") {
        let user = await api("auth", {
          ...data,
          register: data.mode === "Register",
        });
        token = user.token;
        sessionStorage.setItem("session", token);
        await render();
        report("Signed in");
        return;
      }
      await app.submit(f.dataset.form, data, go);
    }).finally(() => (f.querySelector("button").disabled = false));
  });
  await go(app.initial);
  if (preview)
    parent.postMessage({ factory: "ready", detail: document.title }, "*");
}
window.addEventListener("error", (e) => {
  if (preview) parent.postMessage({ factory: "error", detail: e.message }, "*");
});
window.addEventListener("unhandledrejection", (e) => {
  report(e.reason.message, true);
  if (preview)
    parent.postMessage({ factory: "error", detail: e.reason.message }, "*");
});
