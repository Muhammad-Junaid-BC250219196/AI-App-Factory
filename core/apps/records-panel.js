(() => {
  const root = document.querySelector("[data-record-panels]");
  const modules = JSON.parse(root.dataset.recordPanels);
  const memory = {};
  for (const [key, fields] of Object.entries(modules)) {
    const panel = document.createElement("details");
    const label = key.replaceAll("_", " ");
    panel.innerHTML =
      '<summary style="cursor:pointer;text-transform:capitalize">' +
      text(label) +
      '</summary><form><label>Name<input required maxlength="120" name="name"></label>' +
      fields
        .map(
          (f) =>
            "<label>" +
            text(f) +
            '<input maxlength="120" name="' +
            text(f) +
            '"></label>',
        )
        .join("") +
      '<button>Save record</button></form><p role="status"></p><section></section>';
    root.append(panel);
    const form = panel.querySelector("form"),
      message = panel.querySelector("p");
    const path = "records/" + key;
    memory[key] = [];
    async function refresh() {
      try {
        const rows = preview ? memory[key] : await api(path);
        message.textContent =
          rows.length + " records" + (preview ? " · temporary preview" : "");
        panel.querySelector("section").innerHTML = rows
          .map(
            (row) =>
              "<article>" +
              ["name", ...fields].map((f) => text(row[f])).join(" · ") +
              "</article>",
          )
          .join("");
      } catch (err) {
        message.textContent = err.message;
      }
    }
    panel.ontoggle = () => {
      if (panel.open) refresh();
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      event.stopPropagation();
      const data = Object.fromEntries(new FormData(form));
      if (!data.name.trim()) return;
      form.querySelector("button").disabled = true;
      try {
        if (preview) memory[key].unshift(data);
        else await api(path, data);
        form.reset();
        await refresh();
      } catch (err) {
        message.textContent = err.message;
      } finally {
        form.querySelector("button").disabled = false;
      }
    };
  }
})();
