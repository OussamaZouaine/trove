// npx tsx --test src/server/page-parse.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPage, previewTags } from "./page-parse.server.ts";

test("takes the page's title, not an icon's", () => {
	const icons = "<svg><title>MDN</title></svg>";
	const plain = loadPage(`<title>Page</title>${icons}`);
	assert.equal(plain && previewTags(plain).title, "Page");
	const named = loadPage(
		`<meta name="og:title" content="Shared"><title>Page</title>${icons}`,
	);
	assert.equal(named && previewTags(named).title, "Shared");
});

test("reads a normal page and refuses a very deep one", () => {
	assert.equal(loadPage("<title>ok</title>")?.("title").text(), "ok");
	const started = Date.now();
	// 2 MB, the most a preview ever downloads.
	assert.equal(loadPage("<div>".repeat(400_000)), null);
	// Flat and broken pages are cut short instead.
	for (const tags of ["<nav></nav>", "<b><p>", "<a><div>"]) {
		const $ = loadPage(`<title>ok</title>${tags.repeat(200_000)}`);
		$?.("nav").remove();
	}
	assert.ok(Date.now() - started < 10_000);
});
