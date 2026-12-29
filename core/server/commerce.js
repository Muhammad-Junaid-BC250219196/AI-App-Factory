export function routes({ app, db, str, valid, auth, owner }) {
  if (
    typeof samples !== "undefined" &&
    samples.length &&
    !db.prepare("SELECT id FROM seed_version").get()
  ) {
    db.exec("BEGIN IMMEDIATE");
    try {
      samples.forEach((name, i) =>
        db
          .prepare(
            "INSERT INTO products(name,category,price,stock) VALUES(?,?,?,?)",
          )
          .run(name, "Sample", 1200 + i * 300, 10),
      );
      db.exec("INSERT INTO seed_version VALUES(1); COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  app.get("/api/products", (req, res) =>
    res.json(db.prepare("SELECT * FROM products").all()),
  );
  app.post("/api/products", owner, (req, res) => {
    let { name, category, price, stock } = req.body;
    valid(
      Number.isInteger(price) &&
        price > 0 &&
        price < 1e8 &&
        Number.isInteger(stock) &&
        stock >= 0 &&
        stock <= 100000,
      "Check cents and stock",
    );
    res.json({
      id: db
        .prepare(
          "INSERT INTO products(name,category,price,stock) VALUES(?,?,?,?)",
        )
        .run(str(name), str(category), price, stock).lastInsertRowid,
    });
  });
  app.get("/api/customers", owner, (_req, res) =>
    res.json(
      db
        .prepare(
          "SELECT email,COUNT(o.id) AS orders,COALESCE(SUM(total),0) AS spent FROM users u JOIN orders o ON o.uid=u.id GROUP BY u.id ORDER BY spent DESC LIMIT 200",
        )
        .all(),
    ),
  );
  app.post("/api/stock", owner, (req, res) => {
    const { id, stock, previous } = req.body;
    valid(
      Number.isInteger(stock) && stock >= 0 && stock <= 100000,
      "Invalid stock",
    );
    valid(
      db
        .prepare("UPDATE products SET stock=? WHERE id=? AND stock=?")
        .run(stock, id, previous).changes,
      "Stock changed. Reload inventory.",
      409,
    );
    res.json({ ok: true });
  });
  app.get("/api/orders", auth, (req, res) =>
    res.json(
      db
        .prepare("SELECT * FROM orders WHERE uid=? ORDER BY id DESC")
        .all(req.user.id),
    ),
  );
  app.get("/api/fulfil", owner, (req, res) =>
    res.json(db.prepare("SELECT * FROM orders ORDER BY id DESC").all()),
  );
  app.post("/api/fulfil", owner, (req, res) => {
    let { id, status } = req.body;
    valid(
      ["Packed", "Shipped", "Delivered"].includes(status),
      "Invalid status",
    );
    valid(
      db.prepare("UPDATE orders SET status=? WHERE id=?").run(status, id)
        .changes,
      "Order not found",
      404,
    );
    res.json({ ok: true });
  });
  app.post("/api/checkout", auth, (req, res) => {
    const { cart, address } = req.body;
    valid(
      Array.isArray(cart) && cart.length && cart.length <= 100,
      "Check your cart",
    );
    db.exec("BEGIN IMMEDIATE");
    try {
      let items = cart.map((id) => {
        valid(
          Number.isSafeInteger(id) &&
            db
              .prepare(
                "UPDATE products SET stock=stock-1 WHERE id=? AND stock>0",
              )
              .run(id).changes,
          "Stock changed. Refresh cart.",
          409,
        );
        return db.prepare("SELECT name,price FROM products WHERE id=?").get(id);
      });
      const total = items.reduce((s, p) => s + p.price, 0);
      const id = db
        .prepare("INSERT INTO orders(uid,address,items,total) VALUES(?,?,?,?)")
        .run(
          req.user.id,
          str(address, 400),
          JSON.stringify(items),
          total,
        ).lastInsertRowid;
      db.exec("COMMIT");
      res.status(201).json({ id, total });
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  });
}
