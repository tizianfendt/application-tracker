// Turns a backup from the tool into the starting details for new users.
// Usage: node make-defaults.mjs <backup.json> <output.json>   (keep both files outside the repo)
// Applications and the signature are left out on purpose.
import { readFileSync, writeFileSync } from "node:fs";
const KEYS = ["name", "street", "postcode", "city", "email", "phone", "birthDate", "birthPlace", "photoData", "cv_en", "cv_de", "cvdoc_en", "cvdoc_de", "base_en", "base_de"];
const [from, to] = process.argv.slice(2);
if (!from || !to) { console.error("Usage: node make-defaults.mjs <backup.json> <output.json>"); process.exit(1); }
const { app, profile } = JSON.parse(readFileSync(from, "utf8"));
if (app !== "application-tracker" || !profile) { console.error("That file is not a backup from this tool."); process.exit(1); }
const out = Object.fromEntries(KEYS.filter(k => profile[k]).map(k => [k, String(profile[k])]));
writeFileSync(to, JSON.stringify(out));
console.log("Saved:", Object.keys(out).join(", "));
