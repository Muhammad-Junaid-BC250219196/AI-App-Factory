const verticals = [
  [
    /dental|dentist/,
    [
      "Dental care",
      "A healthier smile, one visit at a time.",
      "Explore preventive care, restorative treatments and consultations for your family.",
      "Preventive care",
      "Routine examinations and hygiene visits.",
      "Restorative care",
      "Discuss treatment options for damaged teeth.",
      "Consultations",
      "Plan a visit to talk about your needs.",
      "#166571",
    ],
  ],
  [
    /architecture|architectural|interior design/,
    [
      "Architecture",
      "Spaces shaped around people.",
      "From the first drawing to the final finish, explore how we design homes and workplaces.",
      "Residential",
      "Planning for homes and renovations.",
      "Workplaces",
      "Flexible interiors for growing teams.",
      "Site planning",
      "Context, feasibility and design direction.",
      "#66523e",
    ],
  ],
  [
    /law firm|lawyer|legal practice/,
    [
      "Legal services",
      "Clarity through complex decisions.",
      "Discuss your matter and arrange a consultation with the practice.",
      "Business law",
      "Contracts and commercial agreements.",
      "Property",
      "Transactions and leasing.",
      "Disputes",
      "Negotiation and dispute resolution.",
      "#233f68",
    ],
  ],
  [
    /photograph|portfolio/,
    [
      "Creative portfolio",
      "Stories told in frames.",
      "Commission portrait, editorial and commercial photography.",
      "Portraits",
      "Individual and team sessions.",
      "Editorial",
      "Visual storytelling for publications.",
      "Commercial",
      "Campaigns and product photography.",
      "#85374c",
    ],
  ],
  [
    /cleaning|cleaners/,
    [
      "Cleaning services",
      "More space for everyday life.",
      "Plan regular cleaning or a one-time visit for your home or office.",
      "Homes",
      "Flexible weekly cleaning.",
      "Workspaces",
      "Office and studio maintenance.",
      "Deep cleaning",
      "One-time seasonal and move-out cleaning.",
      "#236546",
    ],
  ],
];
export function requirements(prompt, kind) {
  const industry = verticals.find(([re]) => re.test(prompt.toLowerCase()))?.[1];
  const accent = prompt.match(/#[0-9a-f]{6}\b/i)?.[0] || industry?.at(-1);
  const currency =
    prompt.match(/\b(PKR|EUR|GBP|AUD|CAD|INR|USD)\b/i)?.[1].toUpperCase() ||
    "USD";
  const requests = prompt
    .split(/\bwith\b|,|\band\b|[.;\n]/i)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 36);
  const rules = {
    authentication: /auth|account|log[ -]?in|sign[ -]?in/i,
    persistence: /persist|database/i,
    contacts: /contact|customer/i,
    search: /search|filter/i,
    pipeline: /leads?|pipeline|dashboard/i,
    checkout: /checkout|cart|product|categor/i,
    model: /model|conversation|token|usage/i,
    vehicle: /drift|steer|physics|reverse|brak|camera|driv|accelerat|racing/i,
    screen: /navigation|responsive|design|seo|form|interface|mobile/i,
  };
  const supports = {
    business: ["contacts", "persistence", "screen"],
    crm: [
      "authentication",
      "persistence",
      "contacts",
      "search",
      "pipeline",
      "screen",
    ],
    mobile: ["authentication", "persistence", "screen"],
    assistant: ["model", "authentication", "persistence", "screen"],
    commerce: ["authentication", "persistence", "checkout", "screen"],
    racing: ["vehicle", "screen"],
  };
  const review = requests.map((request) => {
    const group = Object.keys(rules).find((k) => rules[k].test(request));
    return {
      request,
      scope:
        group && supports[kind]?.includes(group)
          ? "Mapped to source · needs verification"
          : "Review manually",
    };
  });
  return {
    industry: kind === "business" ? industry : null,
    accent,
    currency,
    review,
  };
}
