export function routes({ app, db, valid, str, owner }) {
  app.post("/api/contact", (req, res) => {
    const { name, email, message } = req.body;
    valid(/^\S+@\S+\.\S+$/.test(str(email, 254)), "Check email");
    const { lastInsertRowid: id } = db
      .prepare("INSERT INTO enquiries(name,email,message) VALUES(?,?,?)")
      .run(str(name), email, str(message, 2000));
    res.status(201).json({ id });
  });
  app.get("/api/inbox", owner, (req, res) =>
    res.json(
      db.prepare("SELECT * FROM enquiries ORDER BY id DESC LIMIT 200").all(),
    ),
  );
}
