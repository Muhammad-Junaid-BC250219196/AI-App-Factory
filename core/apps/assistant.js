const pages = ["Conversation", "Usage"];
start({
  pages,
  private: pages,
  async render(x) {
    const list = preview ? [] : await api("history");
    main.innerHTML =
      x === "Conversation"
        ? "<h1>What are you exploring?</h1>" +
          (list
            .map(
              (r) =>
                '<article class="question">' +
                text(r.question) +
                '</article><article class="answer">' +
                text(r.answer) +
                "</article>",
            )
            .join("") ||
            empty(
              "Start a conversation. Messages are sent to the configured model.",
            )) +
          form("ask", field("Message", "question"), "Send")
        : "<h1>Usage</h1><p>Latest 100 exchanges</p>" +
          (list
            .map(
              (r) =>
                "<article>" +
                text(r.model) +
                " · " +
                text(r.tokens ?? "Unknown") +
                " tokens · " +
                text(r.created) +
                "</article>",
            )
            .join("") || empty("No recorded usage"));
  },
  async submit(_, d, go) {
    await api("chat", d);
    await go("Conversation");
  },
});
