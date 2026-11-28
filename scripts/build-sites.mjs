import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
const hosting = JSON.parse(readFileSync(".openai/hosting.json", "utf8"));
if (!hosting.project_id || hosting.static) throw new Error("A Sites Worker project ID is required.");
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/server", { recursive: true });
mkdirSync("dist/.openai", { recursive: true });
cpSync("worker/sites-gateway.mjs", "dist/server/index.js");
writeFileSync("dist/.openai/hosting.json", JSON.stringify(hosting, null, 2) + "\n");
console.log("Built Sites gateway for BridgingMinds.");
