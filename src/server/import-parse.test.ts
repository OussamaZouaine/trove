// Guards what the HTML parser gives us, so an upgrade of cheerio or of the
// parsers under it (see the overrides in pnpm-workspace.yaml) cannot silently
// change an import or a preview.
//
//   npx tsx --test src/server/import-parse.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import * as cheerio from "cheerio";
import { parseBookmarksHtml } from "./import-parse.server.ts";

// The loose, unclosed markup browsers really export.
const exported = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<H1>Bookmarks</H1>
<DL><p>
  <DT><H3>Bookmarks bar</H3>
  <DL><p>
    <DT><A HREF="https://a.example/">A &amp; co</A>
    <DT><H3>Recipes</H3>
    <DL><p>
      <DT><A HREF="https://b.example/bread?utm_source=x">Bread</A>
      <DT><A HREF="javascript:alert(1)">bad</A>
    </DL><p>
  </DL><p>
  <DT><A HREF="https://a.example/">again</A>
</DL><p>`;

test("reads links, folders and junk from a browser export", () => {
	assert.deepEqual(parseBookmarksHtml(exported), {
		bookmarks: [
			{ url: "https://a.example/", title: "A & co", folder: null },
			{ url: "https://b.example/bread", title: "Bread", folder: "Recipes" },
		],
		found: 4,
		invalid: 1,
		duplicates: 1,
	});
});

test("keeps links whose text looks like something else", () => {
	const { bookmarks, invalid } = parseBookmarksHtml(
		[
			'<A HREF="https://a.example/?a=1&region=us&copy=2&amp;s=3">amp</A>',
			'<A HREF="https://b.example/#x<y">angle</A>',
			"<A HREF=\"javascript:void('<a href=https://evil.example/>')\">let</A>",
			'<!-- <A HREF="https://comment.example/">no</A> -->',
			'<A TITLE=" href=https://wrong.example/" HREF="https://c.example/">c\0</A>',
		].join("\n"),
	);
	assert.deepEqual(
		bookmarks.map((b) => b.url),
		[
			"https://a.example/?a=1&region=us&copy=2&s=3",
			"https://b.example/#x%3Cy",
			"https://c.example/",
		],
	);
	assert.equal(bookmarks[2].title, "c");
	assert.equal(invalid, 1);
});

// A file made to be slow or enormous must cost a moment, not the server.
test("stays fast on hostile files and caps their size", () => {
	const started = Date.now();
	for (const tags of ["<div>".repeat(1_000_000), "<dl>".repeat(500_000)]) {
		assert.throws(() => parseBookmarksHtml(tags), /too large/);
	}
	parseBookmarksHtml(`<a ${'x="'.repeat(100_000)}`);
	parseBookmarksHtml("<a x ".repeat(200_000));
	parseBookmarksHtml(`<a x="${"<a ".repeat(200_000)}`);
	// Thousands of tracking params on one link.
	const utm = Array.from({ length: 30_000 }, (_, i) => `utm_${i}=1`).join("&");
	parseBookmarksHtml(`<A HREF="https://g.example/?${utm}">t</A>`);
	assert.ok(Date.now() - started < 5000);

	const links = (n: number) =>
		Array.from({ length: n }, (_, i) => `<A HREF="https://e.example/${i}">t`);
	assert.throws(() => parseBookmarksHtml(links(50_001).join("")), /50,000/);

	const many = Array.from(
		{ length: 501 },
		(_, i) => `<H3>F${i}</H3><DL><A HREF="https://f.example/${i}">t</A></DL>`,
	);
	const { bookmarks } = parseBookmarksHtml(many.join(""));
	assert.equal(bookmarks[499].folder, "F499");
	assert.equal(bookmarks[500].folder, null);
});

// The selectors the link preview and the summary excerpt use.
test("reads preview tags and page text", () => {
	const $ = cheerio.load(
		`<head><title> T </title><meta property="og:title" content="OG"></head>
		<body><nav>menu</nav><article><p>Body <b>text</b></p></article><script>x()</script>`,
	);
	assert.equal($('meta[property="og:title"]').attr("content"), "OG");
	$("script, style, nav").remove();
	assert.equal($("article").first().text(), "Body text");
	assert.equal($("body").text().replace(/\s+/g, " ").trim(), "Body text");
});
