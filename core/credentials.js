// Resolve the deployment token only for the fixed Gateway origin.
export function providerConfig(env = process.env) {
  if (env.AI_KEY)
    return {
      key: env.AI_KEY,
      base: env.AI_URL || "https://api.openai.com/v1",
      model: env.AI_MODEL || "gpt-4.1-mini",
    };
  if (env.AI_GATEWAY === "1" && env.VERCEL_OIDC_TOKEN)
    return {
      key: env.VERCEL_OIDC_TOKEN,
      base: "https://ai-gateway.vercel.sh/v1",
      model: env.AI_MODEL || "openai/gpt-4.1-mini",
    };
  return {};
}
export const configured = () => Boolean(providerConfig().key);
