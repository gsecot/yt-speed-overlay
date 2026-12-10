// Zips the contents of src/ once per store: manifest.json must sit at the root
// of each archive, not inside a folder. src/manifest.json is the Chrome one;
// Firefox additionally needs an add-on ID and, for new add-ons, a declaration
// of the data the extension collects (none).
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { strToU8, zipSync } from "fflate";

const root = resolve(import.meta.dirname, "..");
const src = resolve(root, "src");

function collect(dir, files = {}) {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) collect(path, files);
		else files[relative(src, path)] = readFileSync(path);
	}
	return files;
}

const GECKO = {
	id: "yt-speed-overlay@gsecot",
	// data_collection_permissions is supported from Firefox 140 on desktop and
	// 142 on Android; older versions reject the add-on.
	strict_min_version: "142.0",
	data_collection_permissions: { required: ["none"] },
};

const files = collect(src);
const manifest = JSON.parse(readFileSync(join(src, "manifest.json"), "utf8"));
const firefox = { ...manifest, browser_specific_settings: { gecko: GECKO } };

for (const [store, json] of [
	["chrome", manifest],
	["firefox", firefox],
]) {
	const out = resolve(
		root,
		`yt-speed-overlay-${manifest.version}-${store}.zip`,
	);
	const archive = {
		...files,
		"manifest.json": strToU8(`${JSON.stringify(json, null, "\t")}\n`),
	};
	writeFileSync(out, zipSync(archive, { level: 9 }));
	console.log(relative(root, out));
}
