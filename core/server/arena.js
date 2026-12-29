// One process per game host. Only inputs cross the trust boundary.
export function routes({ app, db, valid, auth }) {
  const rooms = new Map(),
    active = new Map();
  const prune = () => {
    for (const [code, r] of rooms) {
      for (const [uid, p] of r.players)
        if (Date.now() - p.last > 12000) {
          r.players.delete(uid);
          active.delete(uid);
        }
      if (!r.players.size) rooms.delete(code);
    }
  };
  setInterval(prune, 5000).unref();
  const spawn = () => ({
    x: 1 + Math.floor(Math.random() * 14),
    y: 1 + Math.floor(Math.random() * 8),
  });
  const vectors = {
    left: [-1, 0],
    right: [1, 0],
    up: [0, -1],
    down: [0, 1],
    idle: [0, 0],
  };
  app.post("/api/arena", auth, (req, res) => {
    const { code, move } = req.body,
      uid = req.user.id,
      now = Date.now();
    valid(
      typeof code === "string" &&
        /^[a-f0-9]{16}$/.test(code) &&
        typeof move === "string" &&
        Object.hasOwn(vectors, move),
      "Use a 16 character room code and valid direction",
    );
    if (active.has(uid) && active.get(uid) !== code)
      rooms.get(active.get(uid))?.players.delete(uid);
    let room = rooms.get(code);
    if (!room) {
      valid(rooms.size < 100, "All rooms busy", 503);
      room = { players: new Map(), star: spawn() };
      rooms.set(code, room);
    }
    let p = room.players.get(uid);
    if (!p) {
      valid(room.players.size < 4, "Room full", 409);
      const slot = [1, 2, 3, 4].find(
        (n) => ![...room.players.values()].some((o) => o.slot === n),
      );
      p = { slot, x: slot * 3, y: 5, last: 0, score: 0 };
      room.players.set(uid, p);
      active.set(uid, code);
    }
    if (now - p.last >= 150) {
      p.last = now;
      const [dx, dy] = vectors[move];
      p.x = Math.max(0, Math.min(15, p.x + dx));
      p.y = Math.max(0, Math.min(9, p.y + dy));
      if (p.x === room.star.x && p.y === room.star.y) {
        p.score++;
        room.star = spawn();
        db.prepare(
          "INSERT INTO best_scores VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET points=max(points,excluded.points)",
        ).run(uid, p.score);
      }
    }
    res.json({
      slot: p.slot,
      players: [...room.players.values()],
      star: room.star,
      level: 1 + Math.floor(p.score / 5),
    });
  });
}
