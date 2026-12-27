const pages = ["Home", "Services", "Contact"];
const industry = config.industry;
const paths = ["index.html", "services.html", "contact.html"];
function navigate(x, go) {
  if (preview) return go(x);
  location.assign(paths[pages.indexOf(x)]);
}
start({
  pages,
  navigate,
  initial: pages[paths.indexOf(location.pathname.split("/").pop())],
  render(x) {
    main.innerHTML =
      x === "Home"
        ? '<div class="split"><div><p class="kicker">Independent studio</p><h1>Thoughtful work.<br>Lasting impact.</h1><p>We help growing businesses clarify their positioning, build a distinctive identity and launch digital products.</p>' +
          action("nav", "Explore our services →", "Services", "primary") +
          '</div><div class="art" role="img" aria-label="Sun rising over layered hills"></div></div>'
        : x === "Services"
          ? '<p class="kicker">What we do</p><h1>From idea to launch.</h1><div class="grid">' +
            [
              [
                "Strategy",
                "Research, positioning and a clear product roadmap.",
              ],
              ["Identity", "Brand systems, typography and guidelines."],
              ["Digital", "Accessible websites and digital experiences."],
            ]
              .map(
                ([a, b], i) =>
                  "<article><small>0" +
                  (i + 1) +
                  "</small><h2>" +
                  a +
                  "</h2><p>" +
                  b +
                  "</p></article>",
              )
              .join("") +
            "</div><br>" +
            action("nav", "Start a project", "Contact", "primary")
          : '<div class="split"><h1>Tell us about your project.</h1>' +
            form(
              "contact",
              input("Name", "name") +
                input("Email", "email", "email") +
                field("Project details", "message"),
              "Send enquiry",
            ) +
            "</div>";
    if (industry && x === "Home") {
      $("main .kicker").textContent = industry[0];
      $("main h1").textContent = industry[1];
      $("main p:not(.kicker)").textContent = industry[2];
    }
    if (industry && x === "Services")
      document.querySelectorAll("article").forEach((a, i) => {
        a.querySelector("h2").textContent = industry[3 + i * 2];
        a.querySelector("p").textContent = industry[4 + i * 2];
      });
  },
  async submit(id, data) {
    let r = await api("contact", data);
    $("form").reset();
    report("Enquiry received · #" + r.id);
  },
});
