import {copyFile,mkdir,rm,readFile,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const output=join(root,"dist");
const assets=["index.html","workbench.html","src/marin-entry.css","src/pilot-login.css","src/marin-executive.css","src/workbench.css","src/app.mjs","src/roi.mjs","src/evidence.mjs","src/csv-import.mjs","src/story.mjs","src/customer-copy.mjs","src/customer-files.mjs","src/feedback.mjs","src/feedback-archive.mjs","src/intake-contract.mjs","src/intake-bridge.mjs","src/intake-handoff.mjs","tools/index.html","tools/tools.css","survey/index.html","survey/survey.css","survey/survey.mjs","inbox/index.html","inbox/inbox.css","inbox/inbox.mjs"];
await rm(output,{recursive:true,force:true});
for(const asset of assets){const destination=join(output,asset);await mkdir(dirname(destination),{recursive:true});await copyFile(join(root,asset),destination)}
console.log("Netlify static publish payload:",assets.length,"allowlisted files.");

// The public Pages example remains local-only. Netlify's distribution uses the server gate.
async function patch(asset,changes){const dest=join(output,asset);let html=await readFile(dest,"utf8");for(const [from,to] of changes){if(html.split(from).length!==2)throw Error("Missing or repeated Netlify entry marker: "+asset+" "+from);html=html.replace(from,to);}await writeFile(dest,html);}
await patch("index.html",[
 ['href="./tools/" id="enter-workspace">Enter workspace','href="/survey/" id="enter-workspace">Start discovery survey'],
 ['href="./workbench.html?start=manual"','href="/login"'],
 ['Start a business case <svg','Advisor sign in <svg'],
 ['For the restricted Netlify pilot, sign-in is handled by the hosting service before this page opens. No credentials are collected here. The public demonstration is not a protected client portal. Customer data is processed in the browser; exported files require approved storage.','Discovery is open to visitors. The financial workspace requires advisor sign-in. Review your answers before choosing to send them. If online submission is unavailable, save a copy and share it through an approved channel.']
]);
await patch("tools/index.html",[['Return to advisory access</a>','Return to advisory access</a> · <a href="/logout">Sign out</a>'],['<div class="choices">','<p><a class="action" href="/inbox/">Review discovery inbox →</a></p><div class="choices">']]);
await patch("workbench.html",[['<a class="btn btn-dark" href="./tools/">All tools</a>','<a class="btn btn-dark" href="./tools/">All tools</a><a class="btn btn-dark" href="/logout">Sign out</a>']]);
await patch("survey/index.html",[
 ["connect-src 'none'","connect-src 'self'"],
 ['Open in ROI Workbench</button>','Advisor only: open in ROI Workbench</button>'],
 ['<div class="export-bar">','<section id="hosted-submission" class="review-section" hidden><h3>Send your answers to Marin</h3><p>Protected test preview: enter fictional information only. Use a business name starting with Example and an example.com email address.</p><label for="submission-name">Sample contact name</label><input id="submission-name" maxlength="120" autocomplete="off"><label for="submission-email">Sample email address</label><input id="submission-email" type="email" maxlength="254" autocomplete="off"><p><label><input id="submission-consent" type="checkbox"> I agree to send these fictional answers to the advisor test inbox.</label></p><button type="button" id="submit-discovery" class="primary">Submit securely</button><p id="submission-status" role="status" aria-live="polite"></p></section><div class="export-bar">'],
 ['No automatic saving or submission','Answers are sent only after you choose to submit']
]);
