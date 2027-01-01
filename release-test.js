import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {unzipSync} from "fflate";
import {collection} from "./core/pocket/list.js";
import {generate,check} from "./engine.js";
import {sections} from "./core/brief.js";
for (const [slug,,brand] of collection){
 const files=unzipSync(readFileSync("public/apks/"+brand+".apk"));
 assert.ok(files["classes.dex"] && files["AndroidManifest.xml"]);
 assert.ok(readFileSync("dist/mobile/"+slug+"/index.html").equals(files["assets/index.html"]));
}
const prompt="# MASTER BUILD PROMPT — AI ENGLISH SPEAKING COACH\n## Branding\nWorking product name: Speakora AI\n## Vocabulary\n"+ "Listen and repeat. ".repeat(1500);
assert.equal(sections(prompt).length,3);
const [source,summary]=await generate({prompt,target:"Mobile"});
check(source);
assert.match(source,/Speakora AI/);
assert.match(summary,/subset/);
await assert.rejects(generate({target:"Mobile",prompt:"Create a mobile app for gardeners"}),/Custom AI/);
console.log("PASS 10 APK assets, long coach brief, explicit scope and local fallback");
