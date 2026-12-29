export function routes({ app, db, auth, valid, str }) {
  const spaces = (uid) =>
    db
      .prepare(
        "SELECT id,name,role FROM spaces JOIN access_list ON space=id WHERE uid=? ORDER BY id",
      )
      .all(uid);
  function create(uid, name) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const id = db
        .prepare("INSERT INTO spaces(name) VALUES(?)")
        .run(str(name)).lastInsertRowid;
      db.prepare("INSERT INTO access_list VALUES(?,?,'Owner')").run(id, uid);
      db.exec("COMMIT");
      return id;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function role(req, space) {
    const r = db
      .prepare("SELECT role FROM access_list WHERE uid=? AND space=?")
      .get(req.user.id, space);
    valid(r, "Workspace access denied", 403);
    return r.role;
  }
  app.get("/api/spaces", auth, (req, res) => {
    const uid = req.user.id;
    if (!spaces(uid).length) create(uid, "My workspace");
    res.json(spaces(uid));
  });
  app.post("/api/spaces", auth, (req, res) =>
    res.json({ id: create(req.user.id, req.body.name) }),
  );
  const usage = (space) =>
    db
      .prepare(
        "SELECT COUNT(*) AS used,coalesce((SELECT max_records FROM workspace_limits WHERE space=?),1000) AS capacity FROM records WHERE space=?",
      )
      .get(space, space);
  app.post("/api/limits", auth, (req, res) => {
    const { space, capacity } = req.body;
    valid(role(req, space) === "Owner", "Owner required", 403);
    valid(
      Number.isInteger(capacity) &&
        capacity > 0 &&
        capacity <= 1000 &&
        capacity >= usage(space).used,
      "Choose a limit from the current record count through 1,000",
    );
    db.prepare(
      "INSERT INTO workspace_limits VALUES(?,?) ON CONFLICT(space) DO UPDATE SET max_records=excluded.max_records",
    ).run(space, capacity);
    res.json(usage(space));
  });
  app.get("/api/records", auth, (req, res) => {
    const space = Number(req.query.space);
    const access = role(req, space);
    const members = db
      .prepare(
        "SELECT email,role FROM access_list JOIN users ON uid=id WHERE space=?",
      )
      .all(space);
    const rows = db
      .prepare(
        "SELECT r.*, d.linked, d.due, d.attributes, l.name AS related FROM records r LEFT JOIN record_details d ON d.record=r.id LEFT JOIN records l ON d.linked=l.id AND r.space=l.space WHERE r.space=? ORDER BY r.id DESC LIMIT 1000",
      )
      .all(space);
    res.json({ access, members, rows, usage: usage(space) });
  });
  app.post("/api/members", auth, (req, res) => {
    const { space, email, permission } = req.body;
    valid(role(req, space) === "Owner", "Owner required", 403);
    const u = db
      .prepare("SELECT id FROM users WHERE email=?")
      .get(str(email, 254).toLowerCase());
    valid(u && u.id !== req.user.id, "Choose another registered account");
    valid(["Editor", "Viewer", "Remove"].includes(permission), "Invalid role");
    if (permission === "Remove")
      db.prepare("DELETE FROM access_list WHERE space=? AND uid=?").run(
        space,
        u.id,
      );
    else
      db.prepare(
        "INSERT INTO access_list VALUES(?,?,?) ON CONFLICT(space,uid) DO UPDATE SET role=excluded.role",
      ).run(space, u.id, permission);
    res.json({ ok: true });
  });
  app.post("/api/records", auth, (req, res) => {
    const { space, kind, name, status, notes, amount, id, remove } = req.body;
    valid(role(req, space) !== "Viewer", "Read only", 403);
    if (remove)
      valid(
        db.prepare("DELETE FROM records WHERE space=? AND id=?").run(space, id)
          .changes,
        "Missing record",
        404,
      );
    else {
      valid(
        model.modules.includes(kind) && model.states.includes(status),
        "Unknown module or status",
      );
      valid(
        Number.isSafeInteger(amount) && amount >= 0 && amount <= 1e10,
        "Invalid amount",
      );
      const fields = [
        str(name),
        status,
        String(notes || "").slice(0, 2000),
        amount,
      ];
      const linked = Number(req.body.linked) || null,
        due = req.body.due || null;
      valid(
        !linked ||
          (linked !== Number(id) &&
            db
              .prepare("SELECT id FROM records WHERE space=? AND id=?")
              .get(space, linked)),
        "Invalid related record",
      );
      valid(
        !due ||
          (typeof due === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(due) &&
            Number.isFinite(Date.parse(due)) &&
            new Date(due).toISOString().startsWith(due)),
        "Invalid due date",
      );
      const attributes = {};
      for (const [i, key] of (model.fields[kind] || []).entries())
        attributes[key] = String(req.body["field" + i] || "").slice(0, 160);
      if (!id) {
        const { used, capacity } = usage(space);
        valid(used < capacity, "Workspace record limit reached", 409);
      }
      let record = id;
      db.exec("BEGIN IMMEDIATE");
      try {
        if (id)
          valid(
            db
              .prepare(
                "UPDATE records SET name=?,status=?,notes=?,amount=?,updated=CURRENT_TIMESTAMP WHERE space=? AND id=? AND kind=?",
              )
              .run(...fields, space, id, kind).changes,
            "Missing record",
            404,
          );
        else
          record = db
            .prepare(
              "INSERT INTO records(name,status,notes,amount,space,kind,author) VALUES(?,?,?,?,?,?,?)",
            )
            .run(...fields, space, kind, req.user.id).lastInsertRowid;
        db.prepare(
          "INSERT INTO record_details VALUES(?,?,?,?) ON CONFLICT(record) DO UPDATE SET linked=excluded.linked,due=excluded.due,attributes=excluded.attributes",
        ).run(record, linked, due, JSON.stringify(attributes));
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
    res.json({ ok: true });
  });
}
