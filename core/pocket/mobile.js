import { collection, prompts } from "./list.js";
import { readFileSync } from "node:fs";
export const mobileCode = readFileSync("core/pocket/client.js", "utf8");
const style = readFileSync("core/pocket/style.css", "utf8");
const coach = readFileSync("core/pocket/coach.js.txt","utf8");
export const coachCode = mobileCode.slice(0,mobileCode.indexOf('  if (id === "coach")')) .replace('function ai(label, get, vision = false)','function ai(label, get, vision = false, receive)').replace('ans.hidden = false;', 'if(receive){receive(answer);return} ans.hidden = false;').replace('$("#ask").disabled = false;', 'if($("#ask")) $("#ask").disabled = false;') + coach + mobileCode.slice(mobileCode.indexOf('  if (id === "fit")'));
const coachStyle=readFileSync("core/pocket/coach.css","utf8");
export function mobilePage(i, prompt="") {
  const [slug, title, brand, color, brief] = collection[i];
  const name=slug==="coach" ? prompt.match(/working product name: *([a-z0-9 .-]{1,45})/i)?.[1]?.trim()||"Speakora AI" : brand;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="${color}"><meta name="apple-mobile-web-app-capable" content="yes"><link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="./192.png"><title>${name} · ${title.replaceAll("&", "&amp;")}</title><style>:root{--a:${color}}${style}${slug==="coach"?coachStyle:""}</style></head><body data-app="${slug}" data-brand="${name}"><main><header><span>${name}</span><time></time></header><section class="hero"><small>${title.replaceAll("&", "&amp;")}</small><h1></h1><p>${brief}</p></section><nav></nav><div id="work"></div><output role="status"></output><div id="answer" hidden></div><footer>Saved on this device · <button id="erase">Clear data</button></footer></main><script>${slug==="coach"?coachCode:mobileCode}</script></body></html>`;
}
export function matchMobile(text) {
  if (/english speaking coach|speakora ai/i.test(text.slice(0,200)) && /vocabulary|pronunciation/i.test(text)) return 2;
  return prompts.findIndex(
    ([, , p], i) =>
      text === p ||
      text.trim().toLowerCase() === collection[i][1].toLowerCase(),
  );
}
