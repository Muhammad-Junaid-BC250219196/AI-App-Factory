export function routes({ app, db, str, auth }) {
  app.get("/api/notes", auth, (req, res) =>
    res.json(
      db
        .prepare("SELECT * FROM notes WHERE uid=? ORDER BY id DESC")
        .all(req.user.id),
    ),
  );
  app.post("/api/notes", auth, (req, res) => {
    const r = db
      .prepare("INSERT INTO notes(uid,title,body) VALUES(?,?,?)")
      .run(req.user.id, str(req.body.title), str(req.body.body, 3000));
    res.status(201).json({ id: r.lastInsertRowid });
  });
}
