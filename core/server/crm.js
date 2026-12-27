export function routes({ app, db, valid, str, auth }) {
  app.get("/api/deals", auth, (req, res) =>
    res.json(
      db
        .prepare("SELECT * FROM deals WHERE uid=? ORDER BY id DESC")
        .all(req.user.id),
    ),
  );
  app.post("/api/deals", auth, (req, res) => {
    let { id, company, contact, email, value, stage } = req.body;
    valid(
      ["Lead", "Qualified", "Proposal", "Won", "Lost"].includes(stage),
      "Invalid stage",
    );
    valid(
      /^\S+@\S+\.\S+$/.test(str(email, 254)) &&
        Number.isSafeInteger(value) &&
        value >= 0 &&
        value < 1e10,
      "Check value and email",
    );
    let args = [str(company), str(contact), email, value, stage, req.user.id];
    let r = id
      ? db
          .prepare(
            "UPDATE deals SET company=?,contact=?,email=?,value=?,stage=? WHERE uid=? AND id=?",
          )
          .run(...args, id)
      : db
          .prepare(
            "INSERT INTO deals(company,contact,email,value,stage,uid) VALUES(?,?,?,?,?,?)",
          )
          .run(...args);
    valid(r.changes, "Record not found", 404);
    res.json({ id: id || r.lastInsertRowid });
  });
}
