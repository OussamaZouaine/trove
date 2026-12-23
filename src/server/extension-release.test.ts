import assert from "node:assert/strict";
import { test } from "node:test";
import { pickRelease, sendReleaseFile } from "./extension-release.server.ts";

const asset = (name: string) => ({ name, browser_download_url: `u/${name}` });
const release = (tag_name: string, names: string[], draft = false) => ({
	tag_name,
	draft,
	prerelease: false,
	assets: names.map(asset),
});

test("takes the newest published release that has both files", () => {
	const picked = pickRelease([
		release("v0.7.0", ["trove-0.7.0.xpi", "trove-0.7.0-chrome.zip"], true),
		release("notes", ["notes.txt"]),
		release("v0.6", ["x-sources.zip", "abc-0.6.1-an.fx.xpi", "x-chrome.zip"]),
	]);
	assert.deepEqual(picked, {
		version: "0.6.1",
		firefox: "u/abc-0.6.1-an.fx.xpi",
		chrome: "u/x-chrome.zip",
	});
	assert.equal(pickRelease([]), null);
});

test("serves a release .xpi as an installable add-on", async () => {
	const realFetch = globalThis.fetch;
	globalThis.fetch = async (input) =>
		String(input).startsWith("https://api.github.com")
			? Response.json([
					release("v0.5.0", ["a-0.5.0.xpi", "a-0.5.0-chrome.zip"]),
				])
			: new Response("file bytes");
	try {
		const response = await sendReleaseFile(
			"firefox",
			new Request("http://localhost/extension/firefox.xpi"),
		);
		assert.equal(
			response.headers.get("content-type"),
			"application/x-xpinstall",
		);
		assert.equal(await response.text(), "file bytes");
	} finally {
		globalThis.fetch = realFetch;
	}
});
