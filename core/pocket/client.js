(() => {
  const id = document.body.dataset.app,
    $ = (s) => document.querySelector(s),
    work = $("#work"),
    out = $("output"),
    ans = $("#answer"),
    key = "pocket-v1-" + id;
  const esc = (v) =>
    String(v ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  const day = (n = 0) => {
    let d = new Date();
    d.setDate(d.getDate() + n);
    return new Date(+d - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  };
  let today = day(); const
    month = today.slice(0, 7),
    seed = Math.floor(Date.parse(today) / 86400000);
  $("time").textContent = new Date().toLocaleDateString("en", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  let data = { items: [] },
    tab = 0,
    cleanup = () => {},
    memoryOnly = false;
  try {
    data = JSON.parse(localStorage.getItem(key)) || data;
  } catch {
    memoryOnly = true;
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      memoryOnly = true;
    }
  }
  const val = (k) => $("#" + k).value.trim(),
    field = (k, label, type = "text", v = "") =>
      "<label>" +
      label +
      (type === "area"
        ? '<textarea id="' + k + '">' + esc(v) + "</textarea>"
        : '<input id="' + k + '" type="' + type + '" value="' + esc(v) + '">') +
      "</label>";
  const pick = (k, label, options) =>
    "<label>" +
    label +
    '<select id="' +
    k +
    '">' +
    options.map((o) => "<option>" + esc(o) + "</option>").join("") +
    "</select></label>";
  const btn = (k, name, light = false) =>
    '<button id="' +
    k +
    '" class="' +
    (light ? "light" : "") +
    '">' +
    name +
    "</button>";
  const card = (title, body) =>
    "<article><h2>" + esc(title) + "</h2>" + body + "</article>";
  const on = (k, f) =>
    ($("#" + k).onclick = async () => {
      out.textContent = "";
      try {
        await f();
      } catch (e) {
        out.textContent = e.message;
      }
    });
  const need = (k) => {
    if (!val(k)) throw Error("Complete the required fields.");
    return val(k);
  };
  const positive = (k) => {
    let n = Number(need(k));
    if (!(n > 0 && n < 1e9)) throw Error("Enter a positive amount.");
    return n;
  };
  const add = (name, extra = {}) => {
    data.items.unshift({ name, date: today, ...extra });
    save();
    render();
  };
  const list = (items = data.items) =>
    items
      .map(
        (r) =>
          '<article><div class="row"><div><strong>' +
          esc(r.name) +
          "</strong><p>" +
          esc(r.note || r.date) +
          '</p></div><button class="light" data-remove="' +
          data.items.indexOf(r) +
          '" aria-label="Remove entry">×</button></div></article>',
      )
      .join("") || "<p>No entries yet.</p>";
  const say = (text) => {
    if (!window.speechSynthesis) throw Error("Speech playback unavailable.");
    speechSynthesis.cancel();
    const s = new SpeechSynthesisUtterance(text);
    s.lang = "en-US";
    s.rate = 0.9;
    speechSynthesis.speak(s);
  };
  function dictate(k) {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) throw Error("Use the microphone on your keyboard to dictate.");
    let rec = new R();
    rec.lang = "en-US";
    rec.onresult = (e) => ($("#" + k).value = e.results[0][0].transcript);
    rec.onerror = () =>
      (out.textContent = "Voice input unavailable. Try keyboard dictation.");
    rec.start();
  }
  function streak(dates) {
    let n = 0,
      i = dates.includes(today) ? 0 : 1;
    while (n < 3660 && dates.includes(day(-i++))) n++;
    return n;
  }
  function download(url, name) {
    if (window.PocketFiles) {
      fetch(url).then(r=>r.blob()).then(blob=>{
        const reader=new FileReader();
        reader.onload=()=>window.PocketFiles.write(name,reader.result.split(",")[1]);
        reader.readAsDataURL(blob);
      }).catch(()=>out.textContent="Could not save this file.");
      return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }
  function calendar(title, date) {
    const start = date.replaceAll("-", "");
    download(
      "data:text/calendar;charset=utf-8," +
        encodeURIComponent(
          "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:" +
            Date.now() +
            "@pocket\r\nDTSTAMP:" +
            new Date().toISOString().replace(/[-:]/g, "").split(".")[0] +
            "Z\r\nDTSTART;VALUE=DATE:" +
            start +
            "\r\nSUMMARY:" +
            title.replace(/[\r\n,;\\]/g, " ") +
            "\r\nEND:VEVENT\r\nEND:VCALENDAR",
        ),
      "event.ics",
    );
  }
  async function imageFrom(k) {
    let file = $("#" + k).files[0];
    if (!file) throw Error("Choose a photo.");
    let img = new Image();
    img.src = URL.createObjectURL(file);
    await img.decode();
    URL.revokeObjectURL(img.src);
    let c = document.createElement("canvas"),
      r = id==="studio" ? Math.min(1,Math.sqrt(12000000/(img.width*img.height)),6000/Math.max(img.width,img.height)) : Math.min(1, 920 / Math.max(img.width, img.height));
    c.width = img.width * r;
    c.height = img.height * r;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  const photo =
    '<label>Choose or take a photo<input type="file" accept="image/*" id="photo"></label>';
  async function post(path, body) {
    const r = await fetch("/api/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let j = await r.json();
    if (!r.ok) throw Error(j.error || "Service unavailable");
    return j;
  }
  function ai(label, get, vision = false,receive) {
    work.insertAdjacentHTML(
      "beforeend",
      card(
        "AI tools",
        btn("ask", label) +
          "<p><small>Responses may be saved locally. Sends the indicated input" +
          (vision ? " and selected image" : "") +
          ' to Groq. Avoid personal details. Requires a Factory account and available quota.</small></p><details id="login"><summary>Factory sign in</summary>' +
          field("email", "Email", "email") +
          field("password", "Password", "password") +
          btn("enter", "Sign in") +
          " " +
          btn("logout", "Sign out", true) +
          "<p><small>Create an account in App Builder first.</small></p></details>",
      ),
    );
    on("enter", async () => {
      await post("login", { email: need("email"), password: need("password") });
      $("#password").value = "";
      $("#login").open = false;
      out.textContent = "Signed in.";
    });
    on("logout", async () => {
      await post("logout", {});
      out.textContent = "Signed out.";
    });
    on("ask", async () => {
      const owner=$("#ask"); let text = get(),
        image =
          vision && $("#photo").files[0]
            ? (await imageFrom("photo")).toDataURL("image/jpeg", 0.66)
            : undefined;
      if (!text.trim() && !image) throw Error("Add text or a photo first.");
      if (location.protocol !== "https:" && location.hostname !== "localhost")
        throw Error("Open the installed app or the HTTPS version to use AI.");
      out.textContent = "Requesting help…";
      $("#ask").disabled = true;
      try {
        const { answer } = await post("pocket-ai", { id, text, image, structured:!!receive });
        if(!owner.isConnected)return; if(receive){receive(answer);return}
        if(!["social","studio","coach"].includes(id)){
          data.notebook=[{date:day(),answer},...(data.notebook||[])].slice(0,30);
          save();
          if($("#find"))$("#find").oninput();
        }
        ans.hidden = false;
        ans.textContent = answer;
        out.textContent = "";
        ans.scrollIntoView({ block: "nearest" });
      } finally {
        if($("#ask"))$("#ask").disabled = false;
      }
    });
  }
  let screens;
  function render() {
    today=day();
    cleanup();
    cleanup = () => {};
    out.textContent = "";
    ans.hidden = true;
    work.innerHTML = "";
    $("nav").innerHTML = screens
      .map(
        ([name], i) =>
          '<button class="' +
          (i === tab ? "on" : "") +
          '" data-tab="' +
          i +
          '">' +
          name +
          "</button>",
      )
      .join("");
    screens[tab][1]();
    if (memoryOnly) $("footer").firstChild.textContent = "Temporary preview · ";
  }
  document.addEventListener("click", (e) => {
    const d = e.target.dataset;
    if (!d) return;
    if (d.tab !== undefined) {
      tab = +d.tab;
      render();
    }
    if (d.remove !== undefined) {
      data.items.splice(+d.remove, 1);
      save();
      render();
    }
  });
  on("erase", () => {
    if (confirm("Clear this app’s saved entries on this device?")) {
      data = { items: [] };
      save();
      location.reload();
    }
  });
  const title = (t) => ($("h1").textContent = t);
  const track = (rows) =>
    rows
      .map(
        ([label, n]) =>
          "<small>" +
          esc(label) +
          " · " +
          esc(n) +
          '</small><div class="bar" style="width:' +
          Math.min(
            100,
            Math.max(1, (100 * n) / Math.max(1, ...rows.map((r) => r[1]))),
          ) +
          '%"></div>',
      )
      .join("");
  const dateField = field("date", "Date", "date", today);
  const voice = btn("voice", "Dictate", true);
  const tasks = (label) => {
    work.innerHTML =
      card(label, field("text", "New entry") + btn("save", "Add")) +
      data.items
        .map((r, i) =>
          card(
            r.name,
            btn("done" + i, r.done ? "✓ Completed" : "Mark done", r.done),
          ),
        )
        .join("");
    on("save", () => add(need("text")));
    data.items.forEach((r, i) =>
      on("done" + i, () => {
        r.done = !r.done;
        save();
        render();
      }),
    );
  };
  if (id === "life") {
    title("Your day, in order");
    screens = [
      [
        "Planner",
        () => {
          work.innerHTML =
            card(
              "What needs doing?",
              field("text", "Task or note", "area") +
                voice +
                dateField +
                field("at", "Reminder time · while open", "time") +
                btn("save", "Add to planner"),
            ) +
            data.items
              .map((r, i) =>
                card(
                  r.name,
                  "<p>" +
                    esc(r.date + " " + r.at) +
                    "</p>" +
                    btn("done" + i, r.done ? "✓ Done" : "Complete", r.done) +
                    " " +
                    btn("cal" + i, "Calendar", true),
                ),
              )
              .join("");
          on("voice", () => dictate("text"));
          on("save", () =>
            add(need("text"), { date: need("date"), at: val("at") }),
          );
          data.items.forEach((r, i) => {
            on("done" + i, () => {
              r.done = !r.done;
              save();
              render();
            });
            on("cal" + i, () => calendar(r.name, r.date));
          });
          ai("Prioritize my planner", () =>
            data.items
              .filter((r) => !r.done)
              .map((r) => r.date + " " + r.name)
              .join("\n"),
          );
        },
      ],
      [
        "Notes",
        () => {
          work.innerHTML = card(
            "Draft an email",
            field("note", "Notes", "area", data.note) +
              btn("save", "Save notes") +
              " " +
              btn("mail", "Email draft", true),
          );
          on("save", () => {
            data.note = val("note");
            save();
            out.textContent = "Saved";
          });
          on(
            "mail",
            () =>
              (location.href =
                "mailto:?body=" + encodeURIComponent(need("note"))),
          );
          ai("Draft from notes", () => need("note"));
        },
      ],
    ];
  }
  if (id === "habit") {
    title(
      ["Keep showing up", "Small steps count", "Make time for you"][seed % 3],
    );
    screens = [
      [
        "Today",
        () => {
          work.innerHTML =
            card(
              "Your routine",
              field("name", "Habit, e.g. Water or Sleep") +
                field("at", "Reminder time · while open", "time") +
                btn("save", "Add habit"),
            ) +
            data.items
              .map((r, i) =>
                card(
                  r.name,
                  btn(
                    "tick" + i,
                    r.days.includes(today) ? "✓ Done" : "Check in",
                    r.days.includes(today),
                  ) +
                    " · " +
                    streak(r.days) +
                    " day streak",
                ),
              )
              .join("");
          on("save", () => add(need("name"), { days: [], at: val("at") }));
          data.items.forEach((r, i) =>
            on("tick" + i, () => {
              r.days = r.days.includes(today)
                ? r.days.filter((d) => d !== today)
                : r.days.concat(today);
              save();
              render();
            }),
          );
        },
      ],
      [
        "Progress",
        () =>
          (work.innerHTML =
            card(
              "Last seven days",
              track(
                Array.from({ length: 7 }, (_, i) => [
                  day(i - 6),
                  data.items.filter((r) => r.days.includes(day(i - 6))).length,
                ]),
              ),
            ) + list()),
      ],
    ];
  }
  if (id === "habit" || id === "life")
    setInterval(() => {
      for (const r of data.items)
        if (
          r.at &&
          !r.done &&
          (id === "habit" || r.date === day()) &&
          r.alerted !== day() &&
          new Date().toTimeString().slice(0, 5) === r.at
        ) {
          r.alerted = day();
          save();
          out.textContent = "Reminder · " + r.name;
          out.scrollIntoView();
        }
    }, 12000);
  if (id === "money") {
    title("Know your balance");
    screens = [
      [
        "Expenses",
        () => {
          work.innerHTML =
            card(
              "Record an expense",
              field("name", "Category") +
                field("cost", "Amount", "number") +
                dateField +
                btn("save", "Record"),
            ) + list();
          on("save", () => {
            const amount = positive("cost");
            add(need("name"), {
              amount,
              date: need("date"),
              note: amount.toFixed(2) + " · " + val("date"),
            });
          });
        },
      ],
      [
        "Budget",
        () => {
          const rows = data.items.filter((r) => r.date.startsWith(month)),
            sum = rows.reduce((a, r) => a + r.amount, 0),
            totals = new Map();
          for (const r of rows)
            totals.set(r.name, (totals.get(r.name) || 0) + r.amount);
          work.innerHTML = card(
            month + " · " + sum.toFixed(2) + " spent",
            track([...totals]) +
              field("limit", "Monthly budget", "number", data.limit) +
              field("goal", "Savings target", "number", data.goal) +
              btn("save", "Set targets") +
              (data.limit
                ? "<p>Remaining " +
                  (data.limit - sum).toFixed(2) +
                  " · after savings target " +
                  (data.limit - sum - data.goal).toFixed(2) +
                  "</p>"
                : ""),
          );
          on("save", () => {
            data.limit = positive("limit");
            data.goal = positive("goal");
            save();
            render();
          });
          ai("Analyze category totals", () => JSON.stringify([...totals]));
        },
      ],
      [
        "Receipt",
        () => {
          work.innerHTML = card(
            "Read a receipt",
            photo + "Review the result before entering the expense.",
          );
          ai(
            "Read receipt",
            () =>
              "Extract merchant, date, currency and total. Flag uncertainty.",
            true,
          );
        },
      ],
    ];
  }
  if (id === "coach") {
    const lines = [
      "Could you tell me the way to the station?",
      "I have been working on a new project.",
      "What would you recommend for lunch?",
      "The weather is warmer than yesterday.",
      "Would you mind speaking more slowly?",
    ];
    title("Say it out loud");
    screens = [
      [
        "Practice",
        () => {
          const line = lines[(seed + (data.round || 0)) % lines.length];
          work.innerHTML = card(
            "Daily speaking challenge",
            "<p>" +
              line +
              "</p>" +
              btn("hear", "Listen") +
              field("speech", "Speak or type your attempt", "area") +
              voice +
              " " +
              btn("compare", "Compare words") +
              " " +
              btn("next", "Next", true) +
              '<p id="score"></p><small>Transcript match only. Accent and phonemes are not scored.</small>',
          );
          on("hear", () => say(line));
          on("voice", () => dictate("speech"));
          on("next", () => {
            data.round = (data.round || 0) + 1;
            save();
            render();
          });
          on("compare", () => {
            const words = (s) => s.toLowerCase().match(/[a-z]+/g) || [],
              a = words(line),
              b = words(need("speech")),
              miss = a.filter((w, i) => w !== b[i]);
            $("#score").textContent =
              Math.round(
                (100 * (a.length - miss.length)) / Math.max(a.length, b.length),
              ) +
              "% · " +
              (miss.length
                ? "Practice: " + miss.join(", ")
                : "All target words matched");
            data.attempts = (data.attempts || 0) + 1;
            save();
          });
          ai(
            "Coach my answer",
            () =>
              "Correct my grammar, teach one vocabulary word, then continue the conversation. I said: " +
              need("speech"),
          );
        },
      ],
      [
        "Vocabulary",
        () => {
          work.innerHTML =
            card(
              (data.attempts || 0) + " practice attempts",
              field("word", "New word") +
                field("meaning", "Meaning") +
                btn("save", "Save word"),
            ) + list();
          on("save", () => add(need("word"), { note: need("meaning") }));
        },
      ],
    ];
  }
  if (id === "fit") {
    title("Move at your pace");
    screens = [
      [
        "Plan",
        () => {
          work.innerHTML = card(
            "Weekly routine",
            pick("goal", "Focus", [
              "Gentle mobility",
              "Endurance",
              "Strength",
            ]) +
              pick("count", "Sessions per week", [2, 3, 4]) +
              btn("plan", "Make plan") +
              '<p id="guide"></p><small>Start gently. Stop if anything hurts.</small>',
          );
          on("plan", () => {
            const moves = [
              "Shoulder rolls · relax arms and slowly roll shoulders back",
              "Easy walk · keep a comfortable conversational pace",
              "Chair stand · sit, lean slightly forward and stand slowly with support",
            ][+$("#goal").selectedIndex];
            data.plan = Array.from(
              { length: +val("count") },
              (_, i) => day(i * 2) + " · " + moves,
            ).join("\n");
            save();
            $("#guide").textContent = data.plan;
          });
          $("#guide").textContent = data.plan || "";
          ai(
            "Suggest a weekly routine",
            () =>
              val("goal") +
              " for " +
              val("count") +
              " days, include safe beginner cues",
          );
        },
      ],
      [
        "Progress",
        () => {
          work.innerHTML =
            card(
              "Minutes completed",
              field("move", "Exercise") +
                field("minutes", "Minutes", "number") +
                btn("save", "Log workout") +
                track(data.items.slice(0, 7).map((r) => [r.name, r.minutes])),
            ) + list();
          on("save", () => add(need("move"), { minutes: positive("minutes") }));
        },
      ],
      [
        "Meals",
        () => {
          work.innerHTML = card(
            "My meal plan",
            field("meals", "Meals and preferences", "area", data.meals) +
              btn("save", "Save meals"),
          );
          on("save", () => {
            data.meals = val("meals");
            save();
            out.textContent = "Saved";
          });
          ai("Suggest meal ideas", () => need("meals"));
        },
      ],
    ];
  }
  if (id === "brain") {
    title("A little sharper");
    function win(name, points) {
      data.days = [...new Set([...(data.days || []), today])];
      data.items.unshift({ name, points, date: today });
      save();
      out.textContent =
        "Solved! +" + points + " points · " + streak(data.days) + " day streak";
    }
    screens = [
      [
        "Daily",
        () => {
          let a = 2 + (seed % 17),
            b = 2 + (seed % 7);
          work.innerHTML = card(
            "Find the next number",
            "<h2>" +
              [a, a + b, a + 2 * b, a + 3 * b, "?"].join(" · ") +
              "</h2>" +
              field("n", "Your answer", "number") +
              btn("check", "Check answer"),
          );
          on("check", () => {
            if (+need("n") !== a + 4 * b)
              out.textContent = "Try comparing the gaps.";
            else if (data.daily === today)
              out.textContent = "Already solved today";
            else {
              data.daily = today;
              win("Daily logic", 100);
            }
          });
        },
      ],
      [
        "Memory",
        () => {
          const deck = [1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 6, 7, 8];
          for (let i = 15; i; i--) {
            let j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
          }
          work.innerHTML = card(
            "Match eight pairs",
            '<div class="grid">' +
              deck.map((n, i) => btn("c" + i, "?")).join("") +
              '</div><p id="moves">0 turns</p>' +
              btn("reset", "Shuffle", true),
          );
          let prev = null,
            blocked = false,
            pairs = 0,
            moves = 0;
          on("reset", render);
          deck.forEach((n, i) =>
            on("c" + i, () => {
              if (blocked) return;
              const b = $("#c" + i);
              b.disabled = true;
              b.textContent = n;
              if (prev === null) {
                prev = i;
                return;
              }
              let p = $("#c" + prev);
              $("#moves").textContent = ++moves + " turns";
              if (n === deck[prev]) {
                if (++pairs === 8) win("Memory", Math.max(10, 300 - moves * 5));
              } else {
                blocked = true;
                setTimeout(() => {
                  for (const el of [b, p]) {
                    el.disabled = false;
                    el.textContent = "?";
                  }
                  blocked = false;
                }, 650);
              }
              prev = null;
            }),
          );
        },
      ],
      [
        "Scores",
        () => {
          work.innerHTML =
            card(
              "Device leaderboard",
              streak(data.days || []) +
                " day streak · " +
                (data.items.length >= 5
                  ? "Five wins badge"
                  : "Win five rounds for a badge"),
            ) +
            data.items
              .slice()
              .sort((a, b) => b.points - a.points)
              .slice(0, 10)
              .map((r) => card(r.name + " · " + r.points, r.date))
              .join("");
        },
      ],
    ];
  }
  if (id === "food") {
    title("What’s in the kitchen?");
    screens = [
      [
        "Recipe",
        () => {
          work.innerHTML = card(
            "Use your ingredients",
            photo +
              field("foods", "Ingredients or notes", "area") +
              pick("diet", "Preference", [
                "Any",
                "Vegan",
                "Vegetarian",
                "Gluten free",
              ]) +
              "<small>Check ingredient identification, allergens and food safety yourself.</small>",
          );
          ai(
            "Find a recipe",
            () => {
              if (!val("foods") && !$("#photo").files.length)
                throw Error("Add ingredients or a photo.");
              return (
                "Identify ingredients, list uncertain items and give a step-by-step " +
                val("diet") +
                " recipe and shopping list. " +
                val("foods")
              );
            },
            true,
          );
        },
      ],
      [
        "Meals",
        () => {
          work.innerHTML =
            card(
              "Meal plan",
              field("meal", "Recipe name") +
                dateField +
                btn("save", "Plan meal"),
            ) + list();
          on("save", () => add(need("meal"), { date: need("date") }));
        },
      ],
      [
        "Shopping",
        () => {
          work.innerHTML = card(
            "Groceries",
            field("shop", "One item per line", "area", data.shop) +
              btn("save", "Save shopping list"),
          );
          on("save", () => {
            data.shop = val("shop");
            save();
            out.textContent = "Shopping list saved";
          });
        },
      ],
    ];
  }
  if (id === "study") {
    title("Learn one step at a time");
    screens = [
      [
        "Tutor",
        () => {
          work.innerHTML = card(
            "Ask a question",
            photo +
              field("question", "Question or topic", "area") +
              pick("mode", "Help me", [
                "Explain step by step",
                "Write a short quiz with answers",
                "Create revision notes",
              ]),
          );
          ai(
            "Ask tutor",
            () => {
              if (!val("question") && !$("#photo").files.length)
                throw Error("Add a question or photo first.");
              return val("mode") + " · " + val("question");
            },
            true,
          );
        },
      ],
      [
        "Notes",
        () => {
          work.innerHTML =
            card(
              "Revision cards",
              field("q", "Question") +
                field("a", "Answer", "area") +
                btn("save", "Save card"),
            ) + list();
          on("save", () => add(need("q"), { note: need("a") }));
        },
      ],
      [
        "Quiz",
        () => {
          const r = data.items[(data.turn || 0) % data.items.length];
          work.innerHTML = card(
            "Correct · " + (data.right || 0) + " / " + (data.turn || 0),
            r
              ? "<p>" +
                  esc(r.name) +
                  "</p>" +
                  field("reply", "Answer") +
                  btn("check", "Check")
              : "Add a revision card first.",
          );
          if (r)
            on("check", () => {
              const ok = need("reply").toLowerCase() === r.note.toLowerCase();
              data.turn = (data.turn || 0) + 1;
              data.right = (data.right || 0) + Number(ok);
              save();
              render();
              out.textContent = ok ? "Correct" : "Answer: " + r.note;
            });
        },
      ],
    ];
  }
  if (id === "social") {
    title("Make your next post");
    screens = [
      [
        "Write",
        () => {
          work.innerHTML = card(
            "Creative brief",
            pick("network", "Platform", ["Instagram", "Facebook"]) +
              pick("kind", "Format", [
                "Caption with hashtags",
                "Short video script",
                "Announcement",
              ]) +
              field("topic", "Topic and audience", "area"),
          );
          ai(
            "Write my post",
            () => "Create an original campaign for "+val("network")+" focusing on "+val("kind")+". Return JSON with string fields headline (max 8 words), caption (engaging and specific with hashtags), label (brand or topic), cta (short), color (dark #RRGGBB), layout (Editorial, Orbit or Split), and scenes (array of 4 short connected reel lines: hook, problem, benefit, action). No invented claims. Brief: "+need("topic"),
            false,answer=>{
              let plan;
              try{plan=JSON.parse(answer)}catch{throw Error("Incomplete design. Try a shorter brief.")}
              if(!["headline","caption","color","label","cta"].every(k=>typeof plan[k]==="string")||!/^#[0-9a-f]{6}$/i.test(plan.color)||!Array.isArray(plan.scenes)||!plan.scenes.every(t=>typeof t==="string")||plan.scenes.length<2||plan.scenes.length>6)throw Error("Invalid design data. Retry.");
              data.campaign=plan;save();tab=1;render();
            },
          );
        },
      ],
      [
        "Design",
        () => {
          const plan=data.campaign||{};
          work.innerHTML=card("Art direction",
            field("copy","Headline","text",plan.headline||"A fresh start")+
            field("caption","Caption & hashtags","area",plan.caption||"")+
            field("color","Brand color","color",plan.color||"#5739d4")+
            pick("layout","Composition",["Editorial","Orbit","Split"])+photo+
            '<canvas width="1080" height="1080"></canvas>'+btn("export","Save graphic")+" "+btn("share","Share post",true)+
            '<small> Share opens your device’s share sheet. Choose your destination and confirm. Some apps accept images only.</small>')+
            card("Vertical reel",field("scenes","One line per scene (2–6 scenes)","area",(plan.scenes||[]).join("\n"))+
            '<p>Animated typography · 3 seconds per scene · silent</p>'+btn("reel","Render video")+'<video controls hidden playsinline></video>');
          const c=$("canvas"),layout=$("#layout");
          if(["Editorial","Orbit","Split"].includes(plan.layout))layout.value=plan.layout;
          let pic;
          function paint(canvas=c,text=val("copy"),progress=0,idx=0){
            const x=canvas.getContext("2d"),h=canvas.height,w=canvas.width,style=layout.value;
            x.save();x.scale(w/1080,w/1080);
            const H=h*1080/w;
            x.fillStyle=val("color");x.fillRect(0,0,1080,H);
            if(pic){
              const scale=Math.max(1080/pic.width,H/pic.height)*(1+.12*progress);
              x.drawImage(pic,(1080-pic.width*scale)/2,(H-pic.height*scale)/2,pic.width*scale,pic.height*scale);
            }
            const grad=x.createLinearGradient(0,0,0,H);
            grad.addColorStop(0,"#0c10252b");grad.addColorStop(1,"#050616d9");x.fillStyle=grad;x.fillRect(0,0,1080,H);
            if(style==="Orbit"){
              x.lineWidth=5;x.strokeStyle="#ffffff66";
              for(let i=0;i<8;i++){x.beginPath();x.arc(850,270,115+i*44+progress*80,0,Math.PI*2);x.stroke()}
            }else if(style==="Split"){
              x.fillStyle="#0c1025cc";x.fillRect(0,H*.44,1080,H*.56);
            }else{x.fillStyle="white";x.fillRect(74,110,110,9)}
            x.fillStyle="white";x.font="bold 38px sans-serif";
            x.fillText((plan.label||"").toUpperCase(),74,178,920);
            const lines=[];let line="";
            x.font="bold 98px sans-serif";
            for(const word of text.trim().split(/\s+/)){
              if(line&&x.measureText(line+" "+word).width>915){lines.push(line);line=""}
              line+=(line?" ":"")+word;
            }
            lines.push(line);
            const step=Math.min(115,H*.58/lines.length);
            x.font="bold "+Math.floor(step*.88)+"px sans-serif";
            x.translate(0,65*Math.max(0,1-progress*5)*(canvas===c?0:1));
            lines.forEach((l,i)=>x.fillText(l,74,H*.81-(lines.length-1-i)*step,925));
            x.font="bold 36px sans-serif";x.fillText(plan.cta||"",74,H*.92,900);
            if(canvas!==c)x.fillRect(74,H*.96,930*progress,6);
            x.restore();
          }
          for(const k of ["copy","color","layout","caption","scenes"])$("#"+k).oninput=()=>{
            data.campaign={...plan,headline:val("copy"),caption:val("caption"),color:val("color"),layout:val("layout"),scenes:val("scenes").split("\n")};save();paint();
          };
          $("#photo").onchange=async()=>{try{pic=await imageFrom("photo");paint()}catch{out.textContent="Select a valid image."}};
          paint();
          on("export",()=>download(c.toDataURL(),"post.png"));
          on("share",async()=>{
            const file=new File([await new Promise(r=>c.toBlob(r))],"post.png",{type:"image/png"});
            if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],text:val("caption")});
            else{download(c.toDataURL(),"post.png");out.textContent="Device sharing unavailable. Graphic saved. Copy the caption above."}
          });
          let timer,rec,url;
          cleanup=()=>{clearInterval(timer);if(rec?.state==="recording")rec.stop();if(url)URL.revokeObjectURL(url)};
          on("reel",()=>{
            const scenes=need("scenes").split("\n").map(x=>x.trim()).filter(Boolean);
            if(scenes.length<2||scenes.length>6)throw Error("Use two to six lines.");
            if(!window.MediaRecorder||!c.captureStream)throw Error("Video recording requires a supported browser.");
            const video=$("video"),frame=document.createElement("canvas");frame.width=720;frame.height=1280;
            const type=["video/mp4","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
            if(!type)throw Error("This browser cannot encode MP4 or WebM.");
            const chunks=[],stream=frame.captureStream(25);
            rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:4000000});
            rec.ondataavailable=e=>chunks.push(e.data);
            rec.onstop=()=>{
              stream.getTracks().forEach(t=>t.stop());
              if(!video.isConnected)return;
              $("#reel").disabled=false;
              if(!chunks.some(b=>b.size)){out.textContent="No video captured. Retry in Chrome.";return}
              if(url)URL.revokeObjectURL(url);
              url=URL.createObjectURL(new Blob(chunks,{type}));
              video.src=url;video.hidden=false;
              out.textContent="Video rendered. Review below.";
              download(url,type==="video/mp4"?"motion.mp4":"motion.webm");
            };
            rec.start();$("#reel").disabled=true;
            const start=performance.now();
            timer=setInterval(()=>{
              const time=(performance.now()-start)/3000,i=Math.floor(time);
              if(i>=scenes.length){clearInterval(timer);rec.stop();return}
              out.textContent="Rendering scene "+(i+1)+" of "+scenes.length;
              paint(frame,scenes[i],time-i,i);
            },40);
          });
        },
      ],
      [
        "Calendar",
        () => {
          work.innerHTML =
            card(
              "Plan a post",
              field("post", "Content", "area") +
                dateField +
                btn("save", "Schedule reminder"),
            ) + list();
          on("save", () => {
            calendar(need("post"), need("date"));
            add(val("post"), { date: val("date") });
          });
        },
      ],
    ];
  }
  if (id === "studio") {
    title("Your photo lab");
    screens = [
      [
        "Editor",
        () => {
          work.innerHTML =
            card(
              "Edit on device",
              photo +
                pick("crop", "Format", ["Original", "Square portrait"]) +
                '<label>Brightness<input id="light" type="range" min="50" max="180" value="100"></label><canvas hidden></canvas><p>Tap the background to remove similar colors. Retouch copies nearby pixels over a small spot.</p>' +
                pick("tool", "Tap tool", ["Color removal", "Retouch"]) +
                '<div class="row">' +
                btn("improve","Enhance detail") + btn("compare","Original",true) + '<small id="size"></small>' +
                btn("reset", "Reset", true) +
                btn("save", "Save PNG") +
                "</div>",
            ) +
            card(
              "Motion",
              "<p>Record a 3-second zoom clip in supported browsers.</p>" +
                btn("clip", "Make clip"),
            );
          let img,
            c = $("canvas"),
            x = c.getContext("2d");
          function paint() {
            if (!img) return;
            const size = Math.min(img.width, img.height),
              square = $("#crop").selectedIndex;
            enhanced=null; $("#size").textContent=(square?size:img.width)+" × "+(square?size:img.height)+" px · up to 12 MP";
            c.hidden = false;
            c.width = square ? size : img.width;
            c.height = square ? size : img.height;
            x.filter = "brightness(" + val("light") + "%) contrast(100%)";
            x.drawImage(
              img,
              (c.width - img.width) / 2,
              (c.height - img.height) / 2,
            );
            x.filter = "none";
          }
          $("#photo").onchange = async () => {
            try {
              img = await imageFrom("photo");
              paint();
            } catch {
              out.textContent = "Choose a valid image.";
            }
          };
          let enhanced=null;
          on("improve",()=>{
            if(!img)throw Error("Open a photo first.");
            const w=c.width,h=c.height;
            const frame=x.getImageData(0,0,w,h),a=frame.data,src=a.slice();
            const histogram=new Uint32Array(256);
            for(let i=0;i<a.length;i+=4)if(a[i+3])histogram[(54*a[i]+183*a[i+1]+19*a[i+2])>>8]++;
            const threshold=histogram.reduce((n,v)=>n+v,0)*.004;
            let lo=0,hi=255,n=0;
            while(lo<24 && (n+=histogram[lo])<threshold)lo++;
            n=0;while(hi>231 && (n+=histogram[hi])<threshold)hi--;
            for(let y=1;y<h-1;y++)for(let z=1;z<w-1;z++){
              const i=(y*w+z)*4;
              if(!src[i+3])continue;
              for(let k=i;k<i+3;k++){
                const v=src[k],diff=v-(src[k-4]+src[k+4]+src[k-w*4]+src[k+w*4])/4;
                const detail=Math.abs(diff)<5?-diff*.42:Math.max(-12,Math.min(12,diff*.43));
                a[k]=v*.38+.62*(v-lo)*255/(hi-lo)+detail;
              }
            }
            x.putImageData(frame,0,0);enhanced=frame;
            $("#compare").textContent="Original";
            out.textContent="Adaptive contrast, noise smoothing and sharpening applied.";
          });
          on("compare",()=>{
            if(!enhanced)throw Error("Enhance a photo first.");
            if($("#compare").textContent==="Original"){const held=enhanced;paint();enhanced=held;$("#compare").textContent="Enhanced";}
            else{x.putImageData(enhanced,0,0);$("#compare").textContent="Original";}
          });
          $("#light").oninput = $("#crop").onchange = paint;
          c.onclick = (e) => {
            const r = c.getBoundingClientRect(),
              u = Math.floor(((e.clientX - r.left) * c.width) / r.width),
              v = Math.floor(((e.clientY - r.top) * c.height) / r.height);
            if ($("#tool").selectedIndex) {
              x.drawImage(
                c,
                Math.max(0, u - 42),
                v - 12,
                24,
                24,
                u - 12,
                v - 12,
                24,
                24,
              );
              return;
            }
            let a = x.getImageData(u, v, 1, 1).data,
              b = x.getImageData(0, 0, c.width, c.height),
              d = b.data;
            for (let i = 0; i < d.length; i += 4)
              if (
                Math.hypot(d[i] - a[0], d[i + 1] - a[1], d[i + 2] - a[2]) < 54
              )
                d[i + 3] = 0;
            x.putImageData(b, 0, 0);
          };
          on("reset", paint);
          on("save", () => {
            if (!img) throw Error("Choose a photo first.");
            download(c.toDataURL(), "studio.png");
          });
          on("clip", () => {
            if (!img || !c.captureStream || !window.MediaRecorder)
              throw Error(
                "Select an image and use a recording-capable browser.",
              );
            const stream = c.captureStream(24),
              rec = new MediaRecorder(stream),
              parts = [],
              start = performance.now(),
              copy = document.createElement("canvas");
            copy.width = c.width;
            copy.height = c.height;
            copy.getContext("2d").drawImage(c, 0, 0);
            rec.ondataavailable = (e) => parts.push(e.data);
            rec.onstop = () => {
              stream.getTracks().forEach((t) => t.stop());
              download(
                URL.createObjectURL(new Blob(parts, { type: rec.mimeType })),
                "motion." + (rec.mimeType.includes("mp4") ? "mp4" : "webm"),
              );
              $("#clip").disabled = false;
            };
            rec.start();
            $("#clip").disabled = true;
            function step(t) {
              let k = 1 + 0.12 * Math.min(1, (t - start) / 3000);
              x.clearRect(0, 0, c.width, c.height);
              x.drawImage(
                copy,
                (c.width * (1 - k)) / 2,
                (c.height * (1 - k)) / 2,
                c.width * k,
                c.height * k,
              );
              if (t - start < 3000) requestAnimationFrame(step);
              else rec.stop();
            }
            requestAnimationFrame(step);
          });
          ai(
            "Suggest photo improvements",
            () => {
              if (!img) throw Error("Choose a photo first.");
              return "Give three editing tips for this photo.";
            },
            true,
          );
        },
      ],
    ];
  }
  if(["life","habit","food","fit","brain","study","money"].includes(id)){
    screens.push(["Insights",()=>{
      const labels={life:"Completed tasks by due date",habit:"Habit check-ins",food:"Planned meals",fit:"Training minutes",brain:"Puzzle points",study:"Revision cards added",money:"Spending"};
      work.innerHTML=card(labels[id],pick("period","Compare periods",["7 days","30 days","365 days"])+'<div id="trend"></div>')+card("AI notebook",field("find","Search saved responses")+'<div id="results"></div>'+btn("purge","Clear notebook",true));
      function report(){
        const n=parseInt(val("period")),values={};
        for(const r of data.items){
          const dates=id==="habit"?r.days:[r.date];
          for(const d of dates||[]){
            const amount=id==="life"?Number(!!r.done):id==="money"?r.amount:id==="fit"?r.minutes:id==="brain"?r.points:1;
            values[d]=(values[d]||0)+amount;
          }
        }
        const start=id==="food"?0:1-n;
        const sum=(i,j)=>{let t=0;for(let k=i;k<j;k++)t+=values[day(k)]||0;return Math.round(t*100)/100};
        const current=sum(start,start+n),previous=sum(start-n,start);
        const rows=Array.from({length:Math.min(n,10)},(_,i)=>{
          const a=start+Math.floor(i*n/10),b=start+Math.floor((i+1)*n/10);
          if(n===7)return [day(start+i).slice(5),sum(start+i,start+i+1)];
          return [day(a)+" – "+day(b-1),sum(a,b)];
        });
        let extra="";
        if(id==="life")extra="Overdue: "+data.items.filter(r=>!r.done&&r.date<today).length;
        if(id==="money")extra="Daily average: "+(current/n).toFixed(2);
        if(id==="habit")extra=data.items.map(r=>r.name+" · "+streak(r.days)+" day streak").join("\n");
        if(id==="study")extra=data.turn?"Recall accuracy: "+Math.round(100*data.right/data.turn)+"%":"No quiz answers yet.";
        if(id==="fit")extra="Active days: "+Object.keys(values).filter(d=>d>=day(start)&&d<=today).length;
        if(id==="food")extra="Days without a meal plan: "+(n-Object.keys(values).filter(d=>d>=today&&d<=day(n-1)).length);
        if(id==="brain")extra="Best score: "+data.items.reduce((best,r)=>Math.max(best,r.points),0);
        $("#trend").innerHTML="<h2>"+current+" · "+(id==="food"?"next":"last")+" "+n+" days</h2><p>Previous period: "+previous+"</p><p>"+esc(extra)+"</p>"+track(rows);
      }
      function search(){
        $("#results").innerHTML=(data.notebook||[]).filter(r=>r.answer.toLowerCase().includes(val("find").toLowerCase())).map(r=>"<details><summary>"+esc(r.date+" · "+r.answer.slice(0,52))+"</summary><p>"+esc(r.answer)+"</p></details>").join("")||"No matching responses saved on this device.";
      }
      $("#period").onchange=report;$("#find").oninput=search;search();report();
      on("purge",()=>{if(confirm("Delete saved AI responses on this device?")){data.notebook=[];save();search()}});
      ai("Suggest a plan from this report",()=> "Use this "+labels[id]+" report to give three specific next steps. Avoid made-up statistics. "+$("#trend").innerText.slice(0,1500));
    }]);
  }
  render();
  if(location.pathname.startsWith("/mobile/") && !window.matchMedia("(display-mode: standalone)").matches && !navigator.standalone){
    let pending;
    const install=document.createElement("button");
    install.textContent="Install app";install.className="light";
    $("header").append(install);
    const guide=document.createElement("article");
    guide.hidden=true;
    guide.textContent="iPhone or iPad: open in Safari → Share → Add to Home Screen → Open as Web App → Add. On Mac: Safari → File → Add to Dock. Windows: Edge → Apps → Install this site as an app. Chrome: use the install icon in the address bar.";
    $("header").after(guide);
    window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();pending=e});
    install.onclick=async()=>{if(pending){const event=pending;pending=null;await event.prompt()}else guide.hidden=!guide.hidden};
    if(location.search.includes("install"))guide.hidden=false;
    window.addEventListener("appinstalled",()=>{install.remove();guide.remove()});
  }
  if (
    "serviceWorker" in navigator &&
    location.protocol === "https:" &&
    location.pathname.startsWith("/mobile/")
  )
    navigator.serviceWorker.register("./sw.js").catch(() => {});
})();
