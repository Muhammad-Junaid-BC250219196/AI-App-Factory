export function routes({ app, db, str, valid, auth }) {
  const history = db.prepare(
    "SELECT * FROM exchanges WHERE uid=? ORDER BY id DESC LIMIT 100",
  );
  app.get("/api/history", auth, (req, res) =>
    res.json(history.all(req.user.id).reverse()),
  );
  app.post("/api/chat", auth, async (req, res) => {
    const question = str(req.body.question, 2000);
    const {
      MODEL_KEY,
      MODEL_URL = "https://api.openai.com/v1",
      MODEL_NAME = "gpt-4.1-mini",
    } = process.env;
    valid(
      MODEL_KEY && MODEL_URL.startsWith("https://"),
      "Configure MODEL_KEY and HTTPS endpoint on the server",
      503,
    );
    const messages = history
      .all(req.user.id)
      .slice(0, 5)
      .reverse()
      .flatMap((r) => [
        { role: "user", content: r.question },
        { role: "assistant", content: r.answer },
      ]);
    messages.push({ role: "user", content: question });
    const response = await fetch(MODEL_URL + "/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + MODEL_KEY,
      },
      body: JSON.stringify({
        model: MODEL_NAME,
        messages,
        max_completion_tokens: 1000,
      }),
      signal: AbortSignal.timeout(30000),
    });
    valid(response.ok, "Provider returned HTTP " + response.status, 502);
    const result = await response.json(),
      answer = result.choices?.[0]?.message?.content;
    valid(
      typeof answer === "string" && answer.trim(),
      "Provider returned no answer",
      502,
    );
    db.prepare(
      "INSERT INTO exchanges(uid,question,answer,model,tokens) VALUES(?,?,?,?,?)",
    ).run(
      req.user.id,
      question,
      answer,
      MODEL_NAME,
      result.usage?.total_tokens ?? null,
    );
    res.json({ answer });
  });
}
