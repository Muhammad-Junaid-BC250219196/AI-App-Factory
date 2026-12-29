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
        "SELECT * FROM records WHERE space=? ORDER BY id DESC LIMIT 1000",
      )
      .all(space);
    res.json({ access, members, rows });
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
        db.prepare(
          "INSERT INTO records(name,status,notes,amount,space,kind,author) VALUES(?,?,?,?,?,?,?)",
        ).run(...fields, space, kind, req.user.id);
    }
    res.json({ ok: true });
  });
}
