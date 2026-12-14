import {copyFile,mkdir,rm} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const output=join(root,"dist");
const assets=["index.html","workbench.html","src/marin-entry.css","src/marin-executive.css","src/workbench.css","src/app.mjs","src/roi.mjs","src/evidence.mjs","src/csv-import.mjs","src/story.mjs","src/customer-copy.mjs","src/customer-files.mjs","src/feedback.mjs","src/feedback-archive.mjs","src/intake-contract.mjs","src/intake-bridge.mjs","src/intake-handoff.mjs","tools/index.html","tools/tools.css","survey/index.html","survey/survey.css","survey/survey.mjs"];
await rm(output,{recursive:true,force:true});
for(const asset of assets){const destination=join(output,asset);await mkdir(dirname(destination),{recursive:true});await copyFile(join(root,asset),destination)}
console.log("Netlify static publish payload:",assets.length,"allowlisted files.");
