// Return safe classifications only, never forward provider-supplied messages.
export function providerFailure(
  status,
  detail,
  header,
  attempt,
  now = Date.now(),
) {
  const code = String(detail?.error?.code || "");
  const text = code + " " + String(detail?.error?.message || "");
  const hard =
    status === 429 &&
    /insufficient_quota|billing|daily|per day|\b(?:rpd|tpd)\b|credits exhausted/i.test(
      text,
    );
  const backoff = 1500 * 2 ** attempt;
  let wait = 0;
  if (status === 429 && !hard) {
    const seconds = header == null ? NaN : Number(header);
    const ms = Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(header) - now;
    wait = Math.max(
      backoff,
      Number.isFinite(ms) ? ms + 1000 : 12000 * 2 ** attempt,
    );
  } else if (
    [408, 500, 502, 503, 504].includes(status) ||
    (status === 400 && code === "json_validate_failed")
  )
    wait = backoff;
  const hint = hard
    ? "Quota exhausted. Check provider limits or wait for the next reset."
    : status === 429
      ? "Rate limited. Retry in " + Math.ceil(wait / 1000) + " seconds."
      : "";
  return { wait, hint };
}
