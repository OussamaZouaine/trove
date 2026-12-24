// npx tsx --test src/server/x-post.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { readXPost, xPostId } from "./x-post.server.ts";

test("finds post links only", () => {
	const id = (url: string) => xPostId(new URL(url));
	assert.equal(id("https://x.com/jack/status/20?s=46"), "20");
	assert.equal(id("https://mobile.twitter.com/jack/status/20/photo/1"), "20");
	assert.equal(id("https://x.com/jack"), null);
	assert.equal(id("https://notx.com/jack/status/20"), null);
});

test("reads author and text, without the media link", () => {
	const html =
		'<blockquote><p>one<br>two &amp; three <a href="#">pic.twitter.com/abc</a></p>&mdash; J</blockquote>';
	assert.deepEqual(readXPost({ author_name: "Jack", html }), {
		title: "Jack: one two & three",
		description: "one two & three",
	});
	assert.equal(readXPost({ html: "<p>not a post</p>" }), null);
	const long = readXPost({ html: `<blockquote><p>${"a".repeat(300)}</p>` });
	assert.equal(long?.title.length, 140);
	assert.equal(long?.description?.length, 300);
});
