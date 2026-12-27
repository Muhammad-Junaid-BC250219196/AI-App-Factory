const stages = ["Lead", "Qualified", "Proposal", "Won", "Lost"],
  pages = ["Dashboard", "Pipeline", "Contacts", "New lead"];
let deals = [],
  editing;
function deal(d) {
  return (
    "<article><h3>" +
    text(d.company) +
    "</h3><p>" +
    text(d.contact) +
    "<br>" +
    text(d.email) +
    "</p><b>" +
    money(d.value * 100) +
    '</b><select aria-label="Stage for ' +
    text(d.company) +
    '" data-id="' +
    d.id +
    '">' +
    choice(stages, d.stage) +
    "</select>" +
    action("edit", "Edit", d.id) +
    "</article>"
  );
}
async function save(d) {
  if (preview) {
    if (!d.id) {
      d.id = deals.length + 1;
      deals.push(d);
    } else deals = deals.map((x) => (x.id === d.id ? d : x));
  } else await api("deals", d);
}
start({
  pages,
  private: pages,
  async render(x, go) {
    if (!preview) deals = await api("deals");
    main.innerHTML =
      '<p class="kicker">Sales workspace</p><h1>' + text(x) + "</h1>";
    if (x === "Dashboard") {
      const total = (arr) => money(arr.reduce((n, d) => n + d.value, 0) * 100);
      main.innerHTML +=
        '<div class="grid">' +
        [
          [
            "Open pipeline",
            total(deals.filter((d) => !["Won", "Lost"].includes(d.stage))),
          ],
          ["Customers", new Set(deals.map((d) => d.company)).size],
          ["Won revenue", total(deals.filter((d) => d.stage === "Won"))],
        ]
          .map(
            ([a, b]) =>
              "<article><p>" +
              a +
              '</p><div class="metric">' +
              b +
              "</div></article>",
          )
          .join("") +
        "</div><article><h2>Deals by stage</h2>" +
        stages
          .map((s) => {
            let n = deals.filter((d) => d.stage === s).length;
            return (
              "<label>" +
              s +
              " · " +
              n +
              '<progress max="' +
              (deals.length || 1) +
              '" value="' +
              n +
              '"></progress></label>'
            );
          })
          .join("") +
        "</article>" +
        action("nav", "Add lead", "New lead", "primary");
    } else if (x === "New lead") {
      let d = editing || {};
      main.innerHTML += form(
        "deal",
        input("Company", "company", "text", d.company) +
          input("Contact name", "contact", "text", d.contact) +
          input("Email", "email", "email", d.email) +
          input("Deal value in dollars", "value", "number", d.value || 0) +
          '<label>Stage<select name="stage">' +
          choice(stages, d.stage) +
          "</select></label>",
        "Save lead",
      );
    } else {
      main.innerHTML +=
        '<div class="row"><input aria-label="Search" placeholder="Search companies, people, email"><select aria-label="Filter">' +
        choice(["All stages", ...stages]) +
        '</select></div><br><div id="results"></div>';
      function filter() {
        const list = deals.filter(
          (d) =>
            [d.company, d.contact, d.email]
              .join(" ")
              .toLowerCase()
              .includes($("main input").value.toLowerCase()) &&
            (!$("main select").selectedIndex ||
              d.stage === $("main select").value),
        );
        $("#results").innerHTML = !list.length
          ? empty("No matching leads. Add a lead or clear the filter.")
          : x === "Contacts"
            ? '<div class="grid">' + list.map(deal).join("") + "</div>"
            : '<div class="board">' +
              stages
                .map(
                  (s) =>
                    "<section><b>" +
                    s +
                    "</b>" +
                    list
                      .filter((d) => d.stage === s)
                      .map(deal)
                      .join("") +
                    "</section>",
                )
                .join("") +
              "</div>";
      }
      $("main input").oninput = filter;
      $("main select").onchange = filter;
      filter();
      $("#results").onchange = async (e) => {
        let d = deals.find((z) => z.id === Number(e.target.dataset.id));
        if (d) {
          await save({ ...d, stage: e.target.value });
          await go(screen);
          report("Stage updated");
        }
      };
    }
    if (x !== "New lead") editing = null;
  },
  click(a, v, go) {
    editing = deals.find((d) => d.id === Number(v));
    return go("New lead");
  },
  async submit(_, d, go) {
    await save({ ...d, id: editing?.id, value: Number(d.value) });
    editing = null;
    await go("Pipeline");
    report("Lead saved");
  },
});
