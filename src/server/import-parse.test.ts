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
