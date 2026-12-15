import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root=dirname(fileURLToPath(import.meta.url));
const files={
  "/":"index.html", "/index.html":"index.html",
  "/workbench.html":"workbench.html", "/src/marin-entry.css":"src/marin-entry.css",
  "/src/marin-executive.css":"src/marin-executive.css",
  "/concepts/":"concepts/index.html", "/concepts/index.html":"concepts/index.html",
  "/concepts/concepts.css":"concepts/concepts.css", "/concepts/concepts.mjs":"concepts/concepts.mjs",
  "/tools/":"tools/index.html", "/tools/index.html":"tools/index.html",
  "/tools/tools.css":"tools/tools.css",
  "/src/intake-handoff.mjs":"src/intake-handoff.mjs",
  "/survey/":"survey/index.html", "/survey/index.html":"survey/index.html",
  "/survey/survey.css":"survey/survey.css", "/survey/survey.mjs":"survey/survey.mjs",
  "/src/intake-contract.mjs":"src/intake-contract.mjs",
  "/src/intake-bridge.mjs":"src/intake-bridge.mjs",
  "/src/app.mjs":"src/app.mjs", "/src/roi.mjs":"src/roi.mjs",
  "/src/evidence.mjs":"src/evidence.mjs",
  "/src/csv-import.mjs":"src/csv-import.mjs",
  "/src/story.mjs":"src/story.mjs",
  "/src/customer-copy.mjs":"src/customer-copy.mjs",
  "/src/customer-files.mjs":"src/customer-files.mjs",
  "/src/feedback.mjs":"src/feedback.mjs",
  "/src/feedback-archive.mjs":"src/feedback-archive.mjs",
  "/src/workbench.css":"src/workbench.css"
};
const types={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8"};
const host="127.0.0.1";
const port=Number(process.env.PORT??4173);
if(!Number.isInteger(port)||port<1||port>65535)throw Error("PORT must be an integer from 1 to 65535");
const server=createServer(async(req,res)=>{
  const path=req.url?.split("?")[0]??"/";
  if(req.method!=="GET"&&req.method!=="HEAD"){res.writeHead(405,{"Allow":"GET, HEAD"});res.end();return;}
  const mapped=files[path];
  if(!mapped){res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8","X-Content-Type-Options":"nosniff"});res.end("Not found");return;}
  try{
    const data=await readFile(join(root,mapped));
    res.writeHead(200,{"Content-Type":types[mapped.slice(mapped.lastIndexOf("."))]??"application/octet-stream","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'","X-Content-Type-Options":"nosniff","Cache-Control":"no-store"});
    res.end(req.method==="HEAD"?undefined:data);
  }catch{res.writeHead(500,{"Content-Type":"text/plain; charset=utf-8"});res.end("Unable to serve application");}
});
server.listen(port,host,()=>console.log("Marin Sales Advisory: http://"+host+":"+port));
