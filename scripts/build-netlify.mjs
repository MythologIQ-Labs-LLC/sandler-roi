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
 ['<body class="marin-entry">','<body class="marin-entry release-arrival">'],
 ['<main class="arrival">','<div class="arrival-tabs" role="group" aria-label="Welcome view"><input type="radio" id="arrival-access" name="arrival-view" checked><label for="arrival-access">Advisor access</label><input type="radio" id="arrival-example" name="arrival-view"><label for="arrival-example">Example case</label></div><main class="arrival">'],
 ["form-action 'none'","form-action 'self'"],
 ['<link rel="stylesheet" href="./src/marin-executive.css">','<link rel="stylesheet" href="./src/marin-executive.css"><link rel="stylesheet" href="./src/pilot-login.css">'],
 ['<div class="access-label">Client workspace</div>','<div class="access-label">Private advisor workspace</div>'],
 ['<p>Start a discovery conversation or go straight to financial modeling with your advisory team.</p>','<p>Sign in to prepare and review customer business cases.</p><form class="arrival-login" method="post" action="/login" aria-label="Advisor sign in"><label for="advisor-username">Username</label><input id="advisor-username" name="username" autocomplete="username" required maxlength="100"><label for="advisor-password">Password</label><input id="advisor-password" name="password" type="password" autocomplete="current-password" required maxlength="256"><button class="primary" type="submit">Advisor sign in <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></button></form><div class="arrival-discovery"><strong>Here for a discovery survey?</strong><p>No login needed.</p></div>'],
 ['class="primary" href="./tools/" id="enter-workspace">Enter workspace','class="secondary" href="/survey/" id="enter-workspace">Start discovery survey'],
 ['<a class="secondary" href="./workbench.html?start=manual"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 4v16h16M8 15l4-5 3 3 5-7"/></svg>Start a business case <svg class="arrow" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></a>',''],
 ['<details class="access-details"><summary>Access and data handling</summary><p>For the restricted Netlify pilot, sign-in is handled by the hosting service before this page opens. No credentials are collected here. The public demonstration is not a protected client portal. Customer data is processed in the browser; exported files require approved storage.</p></details>','<div class="arrival-data"><button type="button" class="data-toggle" popovertarget="access-data-panel">Access and data handling <span aria-hidden="true">ⓘ</span></button><div id="access-data-panel" popover role="dialog" aria-labelledby="access-data-title"><div class="data-heading"><h3 id="access-data-title">Access and data handling</h3><button type="button" popovertarget="access-data-panel" popovertargetaction="hide" aria-label="Close data handling">Close</button></div><p>Discovery is open to visitors. The financial workspace requires advisor sign-in. Survey and business case data stay in your browser unless you choose to export a file.</p></div></div>']
]);
await patch("tools/index.html",[['Return to advisory access</a>','Return to advisory access</a> · <a href="/logout">Sign out</a>'],['<div class="choices">','<div class="choices">']]);
await patch("workbench.html",[['<a class="btn btn-dark" href="./tools/">All tools</a>','<a class="btn btn-dark" href="./tools/">All tools</a><a class="btn btn-dark" href="/logout">Sign out</a>']]);
await patch("survey/index.html",[
 ['<a class="back-link" href="../tools/">All tools</a>','<a class="back-link" href="../">Welcome</a>'],
 ['Open in ROI Workbench</button>','Advisor only: open in ROI Workbench</button>'],
 ['<p class="eyebrow">REVIEW &amp; EXPORT</p>','<p class="eyebrow">REVIEW &amp; SAVE</p>'],
 ['<p>Check your answers. Choose <strong>Open in ROI Workbench</strong> to use them in your business case, or save a file to open later.</p>','<p>Check your answers and save a discovery file to share with your advisor. Advisors can also open the answers in the Workbench.</p>'],
 ['<button id="download-intake" type="button">Download intake JSON for later</button>','<button id="download-intake" type="button">Save discovery file</button>']
]);
