// node --import tsx --test src/server/feed-parse.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFeed } from "./feed-parse.server";

const BASE = "https://example.com/feed";

test("reads a YouTube feed and skips Shorts", () => {
	const feed = parseFeed(
		`<feed xmlns:media="m"><link rel="self" href="https://x/self"/>
		<link rel="alternate" href="https://www.youtube.com/channel/UC1"/><title>Chan</title>
		<entry><title>Long one</title><link rel="alternate" href="https://www.youtube.com/watch?v=a"/>
		<published>2026-12-20T10:00:00+00:00</published><updated>2026-12-22T10:00:00+00:00</updated>
		<media:group><media:title>other</media:title><media:thumbnail url="https://i/a.jpg"/></media:group></entry>
		<entry><title>A short</title><link rel="alternate" href="https://www.youtube.com/shorts/b"/></entry></feed>`,
		BASE,
	);
	assert.equal(feed?.title, "Chan");
	assert.equal(feed?.siteUrl, "https://www.youtube.com/channel/UC1");
	assert.equal(feed?.items.length, 1);
	assert.equal(feed?.items[0].title, "Long one");
	assert.equal(feed?.items[0].image, "https://i/a.jpg");
	assert.equal(
		feed?.items[0].publishedAt?.toISOString(),
		"2026-12-20T10:00:00.000Z",
	);
});

test("times an article from its text, not a teaser", () => {
	const words = "word ".repeat(440);
	const feed = parseFeed(
		`<rss><channel><title>Blog</title><link>https://example.com</link>
		<item><title>Full &amp; long</title><link>/a</link><content:encoded><![CDATA[<p><img src="https://i/p.png">${words}</p>]]></content:encoded></item>
		<item><title>Teaser</title><link>/b</link><description>Read more</description></item>
		<item><title>Bad</title><link>javascript:alert(1)</link></item></channel></rss>`,
		BASE,
	);
	assert.deepEqual(
		feed?.items.map((i) => [i.title, i.url, i.durationSeconds]),
		[
			["Full & long", "https://example.com/a", 120],
			["Teaser", "https://example.com/b", null],
		],
	);
	assert.equal(feed?.items[0].image, "https://i/p.png");
	// Nothing is not the feed's own address.
	assert.equal(feed?.items[1].image, null);
});

test("refuses pages and hostile files quickly", { timeout: 5000 }, () => {
	assert.equal(parseFeed("<html><body>hi</body></html>", BASE), null);
	assert.equal(parseFeed(`<rss>${"<a>".repeat(500_000)}`, BASE), null);
	parseFeed(
		`<rss><channel><item><title>x</title><link>/a</link><description><![CDATA[${"<".repeat(100_000)}]]></description></item></channel></rss>`,
		BASE,
	);
});
