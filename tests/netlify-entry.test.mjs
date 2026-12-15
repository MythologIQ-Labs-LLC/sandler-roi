import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFile} from "node:fs/promises";
test("Netlify release landing exposes advisor sign-in and public discovery separately",async()=>{
 const run=spawnSync(process.execPath,["scripts/build-netlify.mjs"],{cwd:new URL("..",import.meta.url),encoding:"utf8"});assert.equal(run.status,0,run.stderr);
 const html=await readFile(new URL("../dist/index.html",import.meta.url),"utf8");
 assert.match(html,/<form class="arrival-login" method="post" action="\/login" aria-label="Advisor sign in">/);
 assert.match(html,/name="username"/);assert.match(html,/name="password" type="password"/);
 assert.match(html,/form-action 'self'/);assert.match(html,/href="\/survey\/" id="enter-workspace">Start discovery survey/);
 assert.doesNotMatch(html,/MARIN_ADMIN_PASSWORD|href="\.\/workbench.html\?start=manual"/);
 assert.match(html,/Potential growth/);assert.match(html,/Growth outlook/);
 assert.match(html,/class="growth-trend"/);assert.match(html,/not a forecast or guarantee of results/);
 assert.doesNotMatch(html,/\$\s*\d|\b(?:79,200|199,400|452,120|58,200)\b|class="exhibit-row"/,"No public sample business case");
 const staticEntry=await readFile(new URL("../index.html",import.meta.url),"utf8");assert.doesNotMatch(staticEntry,/<form\b/);
});
