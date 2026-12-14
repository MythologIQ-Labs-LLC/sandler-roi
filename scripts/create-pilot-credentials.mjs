// Optional helper: a password manager can generate this instead.
import {randomBytes} from "node:crypto";
console.log("MARIN_ADMIN_PASSWORD="+randomBytes(24).toString("base64url"));
console.log("Save the password in a password manager; set the value as a secret in Netlify Functions scope.");
