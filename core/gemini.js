export function geminiRequest(name, key, instruction, payload, max) {
  if (!/^[a-z0-9.-]+$/i.test(name)) throw Error("Invalid model name");
  return {
    url:
      "https://generativelanguage.googleapis.com/v1beta/models/" +
      name +
      ":generateContent",
    headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: instruction }] },
      contents: [{ role: "user", parts: [{ text: payload }] }],
      generationConfig: {
        maxOutputTokens: max,
        responseMimeType: "application/json",
      },
    }),
  };
}
export function geminiResult(data) {
  const u = data.usageMetadata;
  return {
    choices: [
      {
        message: {
          content: data.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought)
            .map((p) => p.text)
            .join(""),
        },
      },
    ],
    usage: u && {
      prompt_tokens: u.promptTokenCount,
      completion_tokens:
        (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0),
      total_tokens: u.totalTokenCount,
      prompt_tokens_details: { cached_tokens: u.cachedContentTokenCount || 0 },
    },
  };
}
export function geminiError(data) {
  const reason = data?.error?.details?.find((d) => d.reason)?.reason;
  if (
    /^(API_KEY_(INVALID|SERVICE_BLOCKED|HTTP_REFERRER_BLOCKED|IP_ADDRESS_BLOCKED|ANDROID_APP_BLOCKED|IOS_APP_BLOCKED|EXPIRED)|SERVICE_DISABLED|CONSUMER_INVALID|BILLING_DISABLED|ACCESS_TOKEN_SCOPE_INSUFFICIENT)$/.test(
      reason,
    )
  )
    return reason;
  const msg = data?.error?.message || "";
  for (const [re, label] of [
    [/leaked/i, "key flagged as leaked"],
    [/unrestricted/i, "unrestricted key rejected"],
    [/location|region/i, "region unavailable"],
    [/suspend/i, "account suspended"],
    [/quota/i, "quota exhausted"],
    [/billing/i, "billing restriction"],
    [/not enabled|disabled/i, "service disabled"],
    [/invalid|not valid/i, "invalid credentials or parameters"],
    [/permission/i, "permission denied"],
  ])
    if (re.test(msg)) return label;
  return "request rejected";
}
