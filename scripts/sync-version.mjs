// Runs as npm's "version" hook: copies the version npm just wrote to
// package.json into the manifest, which is the version Chrome and the Chrome
// Web Store read.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const { version } = JSON.parse(
	readFileSync(resolve(root, "package.json"), "utf8"),
);
const path = resolve(root, "src/manifest.json");
const manifest = readFileSync(path, "utf8");
writeFileSync(
	path,
	manifest.replace(/"version": "[^"]*"/, `"version": "${version}"`),
);
console.log(`src/manifest.json → ${version}`);
