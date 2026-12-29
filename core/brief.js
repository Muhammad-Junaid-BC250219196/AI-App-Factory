export const maxPrompt = 50000;
export const circuitScope = "Build only a single-player Three.js 3D racing circuit. Keep the following as reference only:\n";
export function promptError(text) {
  if (typeof text !== "string" || !text.trim()) return "Enter a project description.";
  if (text.length > maxPrompt)
    return "Prompt is " + text.length + " characters. Maximum 50,000. Remove " + (text.length - maxPrompt) + " characters or split it into stages.";
}
export function projectTarget(prompt, target) {
  return target === "Game" ? target : /android|ios|mobile/i.test(prompt) ? "Mobile" : target || "Web";
}

export function originalBrief(text, target) {
  return target === "Game" && typeof text === "string" && text.startsWith(circuitScope)
    ? text.slice(circuitScope.length) : text;
}
