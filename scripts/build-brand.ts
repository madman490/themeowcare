// Writes the Meowork symbol and app icon to public/brand (and the favicon) from src/brand/logo.ts.
// Run: npm run brand
import { mkdirSync, writeFileSync } from "node:fs";
import { appIconSvg, symbolSvg } from "../src/brand/logo.ts";

const out = "public/brand";
mkdirSync(out, { recursive: true });
const files: Record<string, string> = {
  "meowork-symbol.svg": symbolSvg(),
  "meowork-symbol-mono.svg": symbolSvg({ tone: "mono" }),
  "meowork-app-icon.svg": appIconSvg(),
};
for (const [name, svg] of Object.entries(files)) writeFileSync(`${out}/${name}`, svg.replace(/\n\s*/g, "") + "\n");
writeFileSync("public/favicon.svg", appIconSvg().replace(/\n\s*/g, "") + "\n");
console.log(`wrote ${Object.keys(files).length} files to ${out} and public/favicon.svg`);
