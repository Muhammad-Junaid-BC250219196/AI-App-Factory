const pages = ["Dashboard", ...model.modules, "Reports", "Team"];
let space,
  rows = [],
  access,
  usage,
  members,
  spaces,
  editing,
  current;
function listing() {
  const q = $("#query").value.toLowerCase(),
    status = $("#filter").value;
  const matches = rows.filter(
    (r) =>
      r.kind === current &&
      (!q || (r.name + " " + r.notes).toLowerCase().includes(q)) &&
      (status === "All" || status === r.status),
  );
  $("#results").innerHTML =
    matches
      .map(
        (r) =>
          '<article><p class="kicker">' +
          text(r.status) +
          "</p><h3>" +
          text(r.name) +
          "</h3><p>" +
          text(r.notes) +
          "</p>" +
          (r.related ? "<p>Linked to " + text(r.related) + "</p>" : "") +
          (r.due ? "<p>Due " + text(r.due) + "</p>" : "") +
          Object.entries(JSON.parse(r.attributes || "{}"))
            .filter(([, v]) => v)
            .map(([k, v]) => "<p>" + text(k) + " · " + text(v) + "</p>")
            .join("") +
          "<p>" +
          "</p><strong>" +
          money(r.amount) +
          "</strong><p>" +
          text(r.updated) +
          "</p>" +
          (access === "Viewer"
            ? ""
            : action("edit", "Edit", r.id) + action("remove", "Delete", r.id)) +
          "</article>",
      )
      .join("") || empty("No matching records");
}
async function render(screen) {
  current = screen;
  spaces = await api("spaces");
  if (!spaces.some((s) => s.id === space)) space = spaces[0].id;
  ({ rows, access, members, usage } = await api("records?space=" + space));
  let html =
    '<div class="row"><select aria-label="Workspace" id="workspace">' +
    spaces
      .map(
        (s) =>
          '<option value="' +
          s.id +
          '" ' +
          (space === s.id ? "selected" : "") +
          ">" +
          text(s.name) +
          "</option>",
      )
      .join("") +
    "</select><b>" +
    text(access) +
    "</b></div><h1>" +
    text(screen) +
    "</h1>";
  if (screen === "Dashboard" || screen === "Reports") {
    const due = rows.filter(
      (r) =>
        r.due &&
        r.due <= new Date().toISOString().slice(0, 10) &&
        !["done", "closed", "won", "lost", "completed"].includes(
          r.status.toLowerCase(),
        ),
    );
    if (due.length)
      html +=
        "<article><h2>Due or overdue</h2>" +
        due.map((r) => action("nav", r.name + " · " + r.due, r.kind)).join("") +
        "</article>";
    html +=
      "<p>" +
      text(model.headline) +
      '</p><div class="grid">' +
      model.modules
        .map((k) => {
          const list = rows.filter((r) => r.kind === k);
          return (
            '<article><p class="kicker">' +
            text(k) +
            "</p><h2>" +
            list.length +
            "</h2><p>" +
            money(list.reduce((n, r) => n + r.amount, 0)) +
            "</p>" +
            (screen === "Reports"
              ? model.states
                  .map(
                    (s) =>
                      "<p>" +
                      text(s) +
                      " · " +
                      list.filter((r) => r.status === s).length +
                      "</p>",
                  )
                  .join("")
              : action("nav", "Open " + k, k)) +
            "</article>"
          );
        })
        .join("") +
      "</div><p>Based on the latest 1,000 records in this workspace.</p>";
  } else if (screen === "Team") {
    html +=
      '<div class="split"><article>' +
      members
        .map((m) => "<p>" + text(m.email) + " · " + text(m.role) + "</p>")
        .join("") +
      "</article>" +
      form("space", input("Workspace name", "name"), "Create workspace") +
      "</div>";
    html +=
      "<p>Workspace records · " + usage.used + " / " + usage.capacity + "</p>";
    if (access === "Owner")
      html += form(
        "limits",
        input("Record limit", "capacity", "number", usage.capacity),
        "Update limit",
      );
    if (access === "Owner")
      html += form(
        "member",
        input("Registered team email", "email", "email") +
          '<label>Role<select name="permission">' +
          choice(["Viewer", "Editor", "Remove"]) +
          "</select></label>",
        "Update access",
      );
  } else {
    if (screen === "Deals" || screen === "Leads")
      html +=
        '<div class="grid">' +
        model.states
          .map(
            (s) =>
              "<article><strong>" +
              text(s) +
              "</strong><p>" +
              money(
                rows
                  .filter((r) => r.kind === screen && r.status === s)
                  .reduce((v, r) => v + r.amount, 0),
              ) +
              "</p></article>",
          )
          .join("") +
        "</div>";
    const r = editing?.kind === screen ? editing : null;
    if (access !== "Viewer")
      html +=
        form(
          "record",
          input("Name", "name", "text", r?.name || "") +
            '<label>Status<select name="status">' +
            choice(model.states, r?.status) +
            "</select></label>" +
            input(
              "Amount (" + text(config.currency || "USD") + ")",
              "amount",
              "number",
              (r?.amount || 0) / 100,
            ).replace('type="number"', 'type="number" min="0" step="0.01"') +
            '<label>Link record<select name="linked"><option value="">None</option>' +
            rows
              .filter((o) => o.id !== r?.id)
              .map(
                (o) =>
                  '<option value="' +
                  o.id +
                  '" ' +
                  (r?.linked === o.id ? "selected" : "") +
                  ">" +
                  text(o.kind + " · " + o.name) +
                  "</option>",
              )
              .join("") +
            "</select></label>" +
            '<label>Due date<input type="date" name="due" value="' +
            text(r?.due) +
            '"></label>' +
            (model.fields[screen] || [])
              .map(
                (key, i) =>
                  "<label>" +
                  text(key) +
                  '<input name="field' +
                  i +
                  '" maxlength="160" value="' +
                  text(JSON.parse(r?.attributes || "{}")[key]) +
                  '"></label>',
              )
              .join("") +
            '<label>Notes<textarea name="notes" maxlength="2000">' +
            text(r?.notes) +
            "</textarea></label>",
          r ? "Save changes" : "Add record",
        ) + (r ? action("cancel", "Cancel") : "");
    html +=
      '<div class="row"><input aria-label="Search" id="query" placeholder="Search records"><select aria-label="Filter" id="filter">' +
      choice(["All", ...model.states]) +
      '</select></div><div id="results" class="grid"></div>';
  }
  main.innerHTML = html;
  $("#workspace").onchange = (e) => {
    space = Number(e.target.value);
    editing = null;
    render(screen).catch((e) => report(e.message, true));
  };
  if ($("#query")) {
    $("#query").oninput = listing;
    $("#filter").onchange = listing;
    listing();
  }
}
start({
  pages,
  private: pages,
  render,
  navigate(v, go) {
    editing = null;
    return go(v);
  },
  async click(a, v, go) {
    if (a === "remove") {
      if (!confirm("Delete this record?")) return;
      await api("records", { space, id: Number(v), remove: true });
    }
    editing = a === "edit" ? rows.find((r) => r.id === Number(v)) : null;
    await go(current);
  },
  async submit(id, d, go) {
    if (id === "space") space = (await api("spaces", d)).id;
    if (id === "limits")
      await api("limits", { space, capacity: Number(d.capacity) });
    if (id === "member") await api("members", { ...d, space });
    if (id === "record")
      await api("records", {
        ...d,
        space,
        kind: current,
        id: editing?.id,
        amount: Math.round(Number(d.amount) * 100),
      });
    editing = null;
    await go(current);
  },
});
