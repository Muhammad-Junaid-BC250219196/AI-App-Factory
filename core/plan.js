import { circuitScope } from "./brief.js";
import { requirements } from "./requirements.js";
export const domains = {
  inventory: {name:"Stockroom",design:"Stock levels and reorder alerts",features:["SKU records","Product quantities","Reorder alerts"]},
  arena: {
    name: "Star Relay",
    design: "Night grid and numbered players",
    features: [
      "2D arcade",
      "Four-player rooms",
      "Server scoring",
      "Keyboard and touch",
      "Level sound",
    ],
  },
  business: {
    name: "Form & Field",
    design: "Editorial studio • terracotta, linen and charcoal",
    features: [
      "multi-page navigation",
      "contact inbox",
      "SEO metadata",
      "services",
    ],
  },
  crm: {
    name: "Orbit",
    design: "Indigo workspace • dashboard and deal board",
    features: [
      "authentication",
      "customer management",
      "contacts",
      "leads",
      "pipelines",
      "dashboard",
      "search",
      "filtering",
      "persistence",
    ],
  },
  commerce: {
    name: "Object House",
    design: "Olive retail • product grid and order desk",
    features: [
      "categories",
      "products",
      "cart",
      "checkout",
      "accounts",
      "order management",
    ],
  },
  assistant: {
    name: "Thread",
    design: "Teal writing studio • conversation timeline",
    features: [
      "model API",
      "conversation history",
      "error handling",
      "usage tracking",
      "authentication",
    ],
  },
  mobile: {
    name: "Daybook",
    design: "Plum mobile journal • bottom navigation and touch controls",
    features: [
      "forms",
      "navigation",
      "authentication",
      "persistence",
      "responsive UI",
      "Capacitor shell",
    ],
  },
  racing: {
    name: "Apex Ridge",
    design: "Dusk circuit • telemetry and chase camera",
    features: [
      "3D scene",
      "steering",
      "acceleration",
      "braking",
      "reverse",
      "drifting",
      "camera switching",
      "collision",
      "physics",
      "timed laps",
    ],
  },
  custom: { name: "Workspace", design: "Industry specific", features: [] },
};
export function plan(prompt, target = "Web") {
  if (target === "Game" && prompt.startsWith(circuitScope)) {
    const spec = plan("Build a 3D racing circuit", target);
    spec.brief = prompt.slice(circuitScope.length);
    spec.pending.push("Circuit only. Original brief retained for reference. Open world, multiplayer and other custom requirements are outside this build.");
    return spec;
  }
  const p = prompt.toLowerCase();
  const game = /racing|racer|driving|car game|ریس/.test(p);
  const wants3d = /\b3d\b|open.world|realistic|drift|vehicle physics/.test(p);
  const kind =
    /inventory management|stock tracker/.test(p) && !/e-?commerce|shop|storefront|crm|erp|saas/.test(p) ? "inventory" :
    /multiplayer|2d (?:arcade|game)|star relay/i.test(p) &&
    !wants3d &&
    !/open.world|unity|godot|unreal/.test(p)
      ? "arena"
      : /expo|react native/.test(p)
        ? "mobile"
        : game && wants3d
          ? "racing"
          : /\bcrm\b|sales pipeline|customer management/.test(p)
            ? "crm"
            : /\bai[- ]?(powered|application|app|assistant|chat)|model api|chatbot/.test(
                  p,
                )
              ? "assistant"
              : /e-?commerce|store|shop/.test(p) &&
                  /categor|order|customer|account|professional|inventory/.test(
                    p,
                  )
                ? "commerce"
                : /(?:dental|photography|cleaning|business|law firm|architecture) (site|website)|multi.page|agency website|portfolio|company website|contact form/.test(
                      p,
                    )
                  ? "business"
                  : !game &&
                      !/booking|appointment|slot|casino/.test(p) &&
                      (/mobile (?:app|journal)|cross.platform|android|ios app/.test(p) ||
                        target === "Mobile")
                    ? "mobile"
                    : "custom";
  const category =
    kind === "custom"
      ? /\berp\b/.test(p)
        ? "ERP"
        : /saas|enterprise/.test(p)
          ? "SaaS"
          : game || /game/.test(p)
            ? "browser game"
            : "general web"
      : kind;
  const domain = domains[kind];
  const subtype = /multiplayer/.test(p)
    ? "network multiplayer"
    : /2\.5d/.test(p)
      ? "2.5D"
      : wants3d
        ? "real-time 3D"
        : /simulation/.test(p)
          ? "simulation"
          : "2D";
  const unsupported = [
    ...p.matchAll(
      /\b(?:unity|unreal|godot|playcanvas|babylon(?:\.js)?|next\.js|nextjs|react(?: native)?|angular|vue|nuxt|django|nestjs|fastapi|python|flutter|expo|native android|native ios|supabase|firebase|postgres(?:ql)?|mysql|mongodb|multiplayer|open.world|4d|photorealistic|realistic)\b/g,
    ),
  ]
    .map((m) => m[0])
    .filter(
      (k) =>
        !(kind === "arena" && k === "multiplayer") &&
        !(kind === "mobile" && ["react native", "expo"].includes(k)),
    );
  if (kind === "custom" && wants3d)
    unsupported.push("3D outside the driving adapter");
  const pending = [
    ...p.matchAll(
      /\b(?:stripe|paypal|payments?|oauth|sso|push notifications?|uploads?|sms|email delivery|multi.tenant|websocket|invoices?|shipping|taxes|refunds?|subscriptions?|leaderboards?|teams?|chat rooms?)\b/g,
    ),
  ].map((m) => m[0]);
  if (
    /\berp\b|accounting|hospital administration|clinic administration/i.test(p)
  )
    pending.push(
      "Administrative records only. No certified finance, payroll, stock ledger or medical data compliance.",
    );
  if (kind === "arena")
    pending.push(
      "Single server grid collection game with short polling. Other gameplay requires custom development.",
    );
  if (kind === "mobile") pending.push("Native build and device tests");
  if (kind === "assistant")
    pending.push("Live model verification requires MODEL_KEY");
  if (kind === "commerce")
    pending.push("Payment settlement • checkout records offline orders");
  const name =
    prompt.match(
      /(?:called|named|brand(?:ed)?)\s+["“]?([\p{L}\d &-]{2,36}?)(?=["”.,]| with\b| for\b|$)/iu,
    )?.[1] || domain.name;
  const complexity = /enterprise|multi.tenant/.test(p)
    ? "enterprise"
    : kind === "racing" ||
        ["crm", "commerce", "assistant"].includes(kind) ||
        p.split(/,| and /).length > 5
      ? "advanced"
      : kind !== "custom" || p.length > 90
        ? "intermediate"
        : "simple";
  const service = kind !== "racing";
  if (kind === "mobile" && !/journal|note|diary/i.test(p))
    pending.push(
      "Mobile domain defaults to journal entries. Verify workflow against the brief.",
    );
  return {
    ...requirements(prompt, kind),
    brief: prompt,
    kind,
    name,
    category,
    complexity,
    target:
      kind === "mobile"
        ? "Android and iOS"
        : kind === "racing"
          ? "WebGL 2"
          : target,
    game: game || /game/.test(p) ? subtype : null,
    languages: service
      ? ["JavaScript", "HTML", "CSS", "SQL"]
      : ["JavaScript", "WebGL", "CSS"],
    frontend:
      kind === "racing"
        ? "Three.js"
        : kind === "mobile"
          ? "Capacitor + DOM"
          : "Responsive HTML + DOM modules",
    design: domain.design,
    backend: service ? "Node 24 / Express 5" : "Static game",
    database: service ? "SQLite per installation" : "None",
    authentication:
      kind === "business"
        ? "Owner key for inbox"
        : service
          ? "Scrypt + expiring sessions"
          : "None",
    integrations: kind === "assistant" ? ["OpenAI compatible chat API"] : [],
    features: domain.features,
    unsupported,
    pending,
    security: service
      ? [
          "Validate requests",
          "Bound payloads",
          "Role and owner checks",
          "No public secrets",
        ]
      : ["Offline assets", "Sandboxed preview"],
    deployment:
      kind === "mobile"
        ? "HTTPS API and Capacitor targets"
        : service
          ? "HTTPS Node host with persistent volume"
          : "Static hosting",
    milestones: [
      "Validate requirements and stack",
      "Generate interface and domain logic",
      ...(service
        ? ["Provision schema and HTTP routes"]
        : ["Compile scene and controls"]),
      "Check sources and package",
      "Exercise runtime independently",
    ],
  };
}
