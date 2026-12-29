let direction = "idle",
  room = "",
  generation = 0,
  sound,
  previous = 0;
const colors = ["", "#63e8bd", "#ff8975", "#b49afa", "#5fcaff"];
function draw(state) {
  const ctx = $("canvas").getContext("2d");
  ctx.fillStyle = "#10182f";
  ctx.fillRect(0, 0, 640, 400);
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 10; j++) {
      ctx.fillStyle = "#253254";
      ctx.fillRect(18 + 40 * i, 18 + 40 * j, 4, 4);
    }
  ctx.fillStyle = "#ffda66";
  ctx.beginPath();
  ctx.arc(20 + 40 * state.star.x, 20 + 40 * state.star.y, 11, 0, Math.PI * 2);
  ctx.fill();
  for (const player of state.players) {
    ctx.fillStyle = colors[player.slot];
    ctx.fillRect(5 + player.x * 40, 5 + player.y * 40, 30, 30);
    ctx.fillStyle = "#10182f";
    ctx.font = "bold 18px system-ui";
    ctx.fillText(player.slot, 14 + player.x * 40, 27 + player.y * 40);
  }
  $("#hud").textContent =
    "You are P" +
    state.slot +
    " · Level " +
    state.level +
    " · " +
    state.players.map((p) => "P" + p.slot + " " + p.score + " pts").join(" · ");
  if (sound && state.level > previous && previous) {
    const o = sound.createOscillator(),
      g = sound.createGain();
    g.gain.value = 0.04;
    o.connect(g).connect(sound.destination);
    o.start();
    o.stop(sound.currentTime + 0.1);
  }
  previous = state.level;
}
async function poll(ticket) {
  if (ticket !== generation) return;
  try {
    const state = await api("arena", { code: room, move: direction });
    if (ticket !== generation || !$("#hud")) return;
    draw(state);
    setTimeout(() => poll(ticket), 245);
  } catch (e) {
    report(e.message + " · Rejoin to reconnect", true);
  }
}
start({
  pages: ["Arena"],
  private: ["Arena"],
  render() {
    generation++;
    main.innerHTML =
      "<h1>Star relay</h1><p>Share the same room code with up to three other players. Collect gold stars with the arrow keys. Five stars advance a level.</p>" +
      form(
        "join",
        input(
          "Room code",
          "code",
          "text",
          room || crypto.randomUUID().replaceAll("-", "").slice(0, 16),
        ),
        "Join room",
      );
    if (preview)
      main.innerHTML = empty(
        "Use Build & test or start the exported server to play with others.",
      );
  },
  async submit(id, d) {
    room = d.code;
    previous = 0;
    direction = "idle";
    main.innerHTML =
      "<p>Room " +
      text(room) +
      '</p><h3 id="hud">Connecting…</h3><canvas width="640" height="400"></canvas><div class="row">' +
      ["left", "up", "down", "right", "idle"]
        .map((v) => action("turn", v, v))
        .join("") +
      action("sound", "Level sound") +
      action("nav", "Rejoin", "Arena") +
      "</div>";
    poll(++generation);
  },
  async click(a, v) {
    if (a === "turn") direction = v;
    if (a === "sound") {
      if (sound) {
        await sound.close();
        sound = null;
      } else sound = new AudioContext();
      report(sound ? "Sound on" : "Sound off");
    }
  },
});
addEventListener("keydown", (e) => {
  if ($("#hud") && e.key.startsWith("Arrow")) {
    e.preventDefault();
    direction = e.key.slice(5).toLowerCase();
  }
});
addEventListener("keyup", (e) => {
  if (e.key.startsWith("Arrow")) direction = "idle";
});
