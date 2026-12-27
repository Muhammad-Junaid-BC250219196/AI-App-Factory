const pages = ["Journal", "Write", "Profile"];
let notes = [];
start({
  pages,
  private: pages,
  async render(x) {
    if (!preview) notes = await api("notes");
    main.innerHTML =
      '<p class="kicker">' +
      text(
        new Date().toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        }),
      ) +
      "</p><h1>" +
      x +
      "</h1>";
    main.innerHTML +=
      x === "Write"
        ? form(
            "note",
            input("Title", "title") + field("Your thoughts", "body"),
            "Save entry",
          )
        : x === "Profile"
          ? "<article><h2>" +
            notes.length +
            " entries</h2><p>" +
            (preview
              ? "Preview session"
              : "Private journal · synced with this account") +
            "</p>" +
            action("theme", "Switch theme") +
            "</article>"
          : notes.length
            ? notes
                .map(
                  (n) =>
                    "<article><small>" +
                    text(n.created) +
                    "</small><h2>" +
                    text(n.title) +
                    "</h2><p>" +
                    text(n.body) +
                    "</p></article>",
                )
                .join("")
            : empty("Write your first journal entry.");
  },
  async submit(_, d, go) {
    if (preview) notes.unshift({ ...d, created: new Date().toLocaleString() });
    else await api("notes", d);
    await go("Journal");
    report("Entry saved");
  },
});
