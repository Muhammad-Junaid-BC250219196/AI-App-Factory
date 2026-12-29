function drive() {
  main.innerHTML =
    '<div class="hud"><span id="speed"></span><span id="stat"></span><span id="camera">Chase</span></div><div class="hint">WASD / arrows · Space drift · C camera · R reset · Follow the amber gates</div><div class="controls"><button data-key="ArrowLeft">◀</button><button data-key="ArrowRight">▶</button><button data-key="Space">Drift</button><button id="view">Camera</button><button id="reset">Reset</button><button id="sound">Sound off</button><button data-key="ArrowDown">Brake / R</button><button id="gas" data-key="ArrowUp">Gas</button></div>';
  const T = THREE,
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(62, 1, 0.09, 440),
    renderer = new T.WebGLRenderer({ antialias: false });
  const gl = renderer.getContext(),
    debug = gl.getExtension("WEBGL_debug_renderer_info");
  const software =
    debug &&
    /swiftshader|llvmpipe/i.test(
      gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    );
  renderer.setPixelRatio(software ? 0.45 : Math.min(devicePixelRatio, 1.4));
  renderer.shadowMap.enabled = !software;
  scene.background = new T.Color(0xffd8af);
  scene.fog = new T.FogExp2(0xf5d1b4, 0.007);
  main.append(renderer.domElement);
  function resize() {
    let w = main.clientWidth,
      h = main.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);
  const sun = new T.DirectionalLight(0xffecbf, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -48,
    right: 48,
    top: 48,
    bottom: -48,
    near: 1,
    far: 180,
  });
  scene.add(new T.HemisphereLight(0xfff1de, 0x83978c, 1.9), sun, sun.target);
  const cube = new T.BoxGeometry(),
    materials = new Map();
  function mesh(parent, geo, color, x, y, z, w, h, d) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, roughness: 0.65 }),
      );
    const m = new T.Mesh(geo, materials.get(color));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (p, c, ...args) => mesh(p, cube, c, ...args);
  const ground = box(scene, 0x748557, 0, -0.26, 0, 600, 0.5, 600);
  ground.castShadow = false;
  const radius = 78;
  function ring(inner, outer, color, y) {
    const m = mesh(
      scene,
      new T.RingGeometry(inner, outer, 200),
      color,
      0,
      y,
      0,
      1,
      1,
      1,
    );
    m.rotation.x = -Math.PI / 2;
    m.castShadow = false;
  }
  ring(67, 89, 0x353b43, 0.01);
  ring(68, 68.3, 0xfaf5d5, 0.02);
  ring(87.7, 88, 0xfaf5d5, 0.02);
  const cone = new T.ConeGeometry(1, 1, 7),
    tire = new T.CylinderGeometry(0.36, 0.36, 0.29, 16);
  for (let i = 0; i < 104; i++) {
    let a = (i * Math.PI * 2) / 104,
      x = Math.cos(a),
      z = Math.sin(a);
    box(
      scene,
      0xebe2bd,
      x * radius,
      0.035,
      z * radius,
      0.15,
      0.018,
      1.95,
    ).rotation.y = -a;
    for (let r of [66, 90])
      box(
        scene,
        i % 2 ? 0xe95b3c : 0xfdf7dc,
        x * r,
        0.2,
        z * r,
        1,
        0.44,
        r * 0.061,
      ).rotation.y = -a;
    let r = i % 3 ? 100 + ((i * 13) % 30) : 35 + (i % 23);
    box(scene, 0x593f38, x * r, 1.6, z * r, 0.55, 3.2, 0.55);
    mesh(scene, cone, 0x205c47, x * r, 4, z * r, 2, 5 + (i % 4), 2);
    if (i % 4 === 0)
      mesh(scene, cone, 0x877c89, 170 * x, 0, 170 * z, 55, 65 + (i % 40), 52);
  }
  // Batch static meshes by material. Moving vehicles and gates stay independent.
  scene.updateMatrixWorld(true);
  const batches = new Map();
  for (const obj of [...scene.children]) {
    if (!obj.isMesh || ![cube, cone].includes(obj.geometry) || obj === ground)
      continue;
    const key = obj.geometry.uuid + obj.material.uuid;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(obj);
    scene.remove(obj);
  }
  for (const group of batches.values()) {
    const first = group[0],
      batch = new T.InstancedMesh(first.geometry, first.material, group.length);
    batch.castShadow = batch.receiveShadow = true;
    group.forEach((m, i) => batch.setMatrixAt(i, m.matrixWorld));
    scene.add(batch);
  }
  const gates = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      g = new T.Group();
    scene.add(g);
    g.position.set(radius * Math.cos(a), 0, radius * Math.sin(a));
    g.rotation.y = -a;
    for (let x of [-10, 10]) box(g, 0x26364b, x, 3, 0, 0.3, 6, 0.4);
    gates.push(box(g, 0xffc34b, 0, 6, 0, 20.4, 0.65, 0.52));
  }
  function car(color) {
    const group = new T.Group();
    scene.add(group);
    box(group, color, 0, 0.64, 0, 2, 0.66, 4.15);
    box(group, 0x172736, 0, 1.14, 0.14, 1.69, 0.6, 2.2);
    box(group, color, 0, 1.47, 0.12, 1.67, 0.11, 1.8);
    box(group, 0x151d2c, 0, 1.13, 1.86, 2.05, 0.12, 0.36);
    const wheels = [];
    for (let side of [-1, 1]) {
      box(group, 0xff3424, 0.64 * side, 0.76, 2.09, 0.62, 0.22, 0.08);
      box(group, 0xfff5bc, 0.65 * side, 0.75, -2.09, 0.54, 0.2, 0.07);
      for (let z of [-1.3, 1.3]) {
        const w = mesh(group, tire, 0x151922, side, 0.39, z, 1, 1, 1);
        w.rotation.z = Math.PI / 2;
        wheels.push(w);
      }
    }
    return { group, wheels };
  }
  const barriers = [];
  const challenge = config.challenge || {};
  for (let i = 0; i < (challenge.obstacles || 6); i++) {
    const a = 0.8 + (i * 5.1) / (challenge.obstacles || 6),
      r = i % 2 ? 73 : 83;
    const block = box(
      scene,
      0xff752b,
      r * Math.cos(a),
      0.65,
      -r * Math.sin(a),
      2,
      1.3,
      1.3,
    );
    block.rotation.y = a;
    barriers.push(block);
  }
  const player = car(challenge.paint || 0xfc6238),
    rival = car(0x488dda),
    keys = new Set();
  let penalty = 0,
    hit = 0,
    finished = false;
  let x,
    z,
    yaw,
    speed,
    slip,
    view = 0,
    progress,
    lap,
    time,
    bot,
    steer,
    context,
    osc,
    gain;
  function reset() {
    penalty = hit = 0;
    finished = false;
    x = radius;
    z = 0;
    yaw = 0;
    speed = slip = progress = time = steer = 0;
    bot = 0.4;
    lap = 1;
    keys.clear();
  }
  reset();
  function change() {
    view = (view + 1) % 3;
    $("#camera").textContent = ["Chase", "Hood", "Overhead"][view];
  }
  $("#view").onclick = change;
  $("#reset").onclick = reset;
  $("#sound").onclick = () => {
    if (context) {
      context.close();
      context = null;
      $("#sound").textContent = "Sound off";
      return;
    }
    context = new AudioContext();
    osc = context.createOscillator();
    gain = context.createGain();
    osc.type = "triangle";
    gain.gain.value = 0.055;
    osc.connect(gain).connect(context.destination);
    osc.start();
    $("#sound").textContent = "Sound on";
  };
  for (const b of document.querySelectorAll("[data-key]")) {
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId);
      keys.add(b.dataset.key);
    };
    b.onlostpointercapture = () => keys.delete(b.dataset.key);
  }
  window.onkeydown = (e) => {
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    keys.add(e.code);
    if (!e.repeat && e.code === "KeyC") change();
    if (e.code === "KeyR") reset();
  };
  window.onkeyup = (e) => keys.delete(e.code);
  window.onblur = () => keys.clear();
  const down = (a, b) => Number(keys.has(a) || keys.has(b));
  function step(dt) {
    if (finished) return;
    hit = Math.max(0, hit - dt);
    const drive = down("ArrowUp", "KeyW") - down("ArrowDown", "KeyS"),
      turn = down("ArrowLeft", "KeyA") - down("ArrowRight", "KeyD"),
      drift = keys.has("Space");
    steer += (turn - steer) * Math.min(1, dt * 6);
    speed +=
      dt *
      (drive * (drive * speed < 0 ? 26 : 13) -
        speed * (0.09 + 0.003 * Math.abs(speed)) -
        (drive ? 0 : Math.sign(speed) * 2));
    speed = Math.max(-14, Math.min(51, speed));
    if (!drive && Math.abs(speed) < 0.1) speed = 0;
    const omega =
      (Math.tan(steer * (drift ? 0.43 : 0.28)) * speed) /
      (2.7 + 0.22 * Math.abs(speed));
    yaw += omega * dt;
    slip += (-omega * speed * 0.48 - slip * (drift ? 1.6 : 9)) * dt;
    let c = Math.cos(yaw),
      s = Math.sin(yaw);
    x += (-s * speed + c * slip) * dt;
    z += (-c * speed - s * slip) * dt;
    let r = Math.hypot(x, z);
    if (r < 68 || r > 88) {
      const k = Math.max(68, Math.min(88, r)) / r;
      x *= k;
      z *= k;
      speed *= 0.87;
      slip *= 0.5;
    }
    if (
      !hit &&
      barriers.some((b) => Math.hypot(x - b.position.x, z - b.position.z) < 2.2)
    ) {
      speed *= -0.35;
      slip = 0;
      penalty += 25;
      hit = 1;
    }
    bot += ((15 + 3 * Math.sin(bot * 3)) * dt) / 82;
    const bx = 82 * Math.cos(bot),
      bz = -82 * Math.sin(bot);
    rival.group.position.set(bx, 0.045, bz);
    rival.group.rotation.y = bot;
    if (Math.hypot(x - bx, z - bz) < 3.3) {
      speed *= 0.7;
      if (
        !hit &&
        barriers.some(
          (b) => Math.hypot(x - b.position.x, z - b.position.z) < 2.2,
        )
      ) {
        speed *= -0.35;
        slip = 0;
        penalty += 25;
        hit = 1;
      }
      bot += 0.05;
    }
    const angle = Math.atan2(-z, x);
    if (Math.cos(angle - ((progress + 1) * Math.PI) / 4) > 0.999) {
      progress++;
      if (progress % 8 === 0) {
        if (lap >= (challenge.laps || 3)) {
          finished = true;
          speed = slip = 0;
        } else lap++;
      }
    }
    if (speed || time) time += dt;
  }
  let then = performance.now(),
    acc = 0,
    frames = 0,
    fps = 0,
    start = then;
  function draw(now) {
    acc += Math.min(0.1, (now - then) / 1000);
    then = now;
    while (acc >= 1 / 120) {
      step(1 / 120);
      acc -= 1 / 120;
    }
    const p = player.group;
    p.position.set(x, 0.06, z);
    p.rotation.y = yaw;
    for (let i of [0, 2]) player.wheels[i].rotation.y = steer * 0.35;
    let c = Math.cos(yaw),
      s = Math.sin(yaw);
    sun.position.set(x + 25, 55, z + 28);
    sun.target.position.copy(p.position);
    camera.position.set(
      x + s * [8, -1, 1][view],
      [4.4, 1.61, 32][view],
      z + c * [8, -1, 1][view],
    );
    camera.lookAt(x - s * 8, view === 1 ? 1.3 : 0.6, z - c * 8);
    gates.forEach(
      (g, i) =>
        (g.material = materials.get(
          i === (progress + 1) % 8 ? 0xffc34b : 0x26364b,
        )),
    );
    if (context) osc.frequency.value = 54 + Math.abs(speed) * 3;
    if (now - start >= 500) {
      fps = Math.round((frames * 1000) / (now - start));
      frames = 0;
      start = now;
    }
    frames++;
    $("#speed").innerHTML = "<b>" + Math.round(speed * 3.6) + "</b> km/h";
    $("#stat").textContent =
      (finished ? "Finish · R to restart · " : time ? "" : "Gas to start · ") +
      Math.max(0, progress * 100 - penalty) +
      " pts · Lap " +
      lap +
      " · " +
      (progress % 8) +
      "/8 · " +
      time.toFixed(1) +
      "s · " +
      fps +
      " fps";
    renderer.render(scene, camera);
    renderer.domElement.dataset.heading = yaw.toFixed(4);
    renderer.domElement.dataset.slip = slip.toFixed(3);
    renderer.domElement.dataset.position = [x, z].join(",");
    if (frames === 1 && preview)
      parent.postMessage(
        { factory: "ready", detail: "WebGL · " + fps + " fps" },
        "*",
      );
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
try {
  drive();
} catch (e) {
  main.textContent =
    "WebGL 2 unavailable. Enable hardware acceleration in a compatible browser.";
  throw e;
}
