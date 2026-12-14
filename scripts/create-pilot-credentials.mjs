// Run in a trusted local terminal; do not redirect to a repository or paste into chat.
import {randomBytes} from "node:crypto";
import {makePasswordHash} from "../netlify/lib/pilot-password.mjs";
const username=process.argv[2]||"advisor";
if(!/^[A-Za-z0-9._@+-]{1,100}$/.test(username))throw Error("Choose a valid login name.");
const password=randomBytes(24).toString("base64url");
console.log("Save the generated password in a password manager and share privately with the advisor.");
console.log("Login name:",username);
console.log("Password:",password);
console.log("Set these values in the Netlify Functions-only secret environment scope for the selected deploy context:");
console.log("MARIN_ADMIN_USERNAME="+username);
console.log("MARIN_ADMIN_PASSWORD_HASH="+await makePasswordHash(password));
console.log("MARIN_SESSION_SECRET="+randomBytes(32).toString("hex"));
