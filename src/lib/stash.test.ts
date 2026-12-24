import assert from "node:assert/strict";
import { test } from "node:test";
import { addressForAi, hostSuggester, readSuggestions } from "./stash.ts";

test("drops logins, query strings and fragments from addresses", () => {
	assert.equal(
		addressForAi("https://me:secret@example.com/a?token=1#x"),
		"https://example.com/a",
	);
});

test("reads suggestions, keeping existing spellings and ignoring junk", () => {
	const items = [
		{ tab: 0, collection: "dev" },
		{ tab: 1, collection: " Cooking " },
		{ tab: 2, collection: "" },
		{ tab: 9, collection: "Dev" },
		null,
	];
	assert.deepEqual(readSuggestions(JSON.stringify({ items }), 3, ["Dev"]), [
		"Dev",
		"Cooking",
		undefined,
	]);
	assert.equal(readSuggestions("not json", 1, []), null);
});

test("stops inventing folders after five", () => {
	const items = Array.from({ length: 7 }, (_, tab) => ({
		tab,
		collection: `New ${tab}`,
	}));
	const result = readSuggestions(JSON.stringify({ items }), 7, []);
	assert.equal(result?.filter(Boolean).length, 5);
});

test("sends a site where most of its links are", () => {
	const filed = (url: string, collection: string) => ({ url, collection });
	const suggest = hostSuggester([
		filed("https://www.github.com/a", "Dev"),
		filed("https://github.com/b", "Dev"),
		filed("https://github.com/c", "Art"),
		filed("https://youtube.com/1", "Music"),
		filed("https://youtube.com/2", "Talks"),
	]);
	assert.equal(suggest("https://github.com/new"), "Dev");
	assert.equal(suggest("https://youtube.com/3"), undefined);
	assert.equal(suggest("https://example.com/"), undefined);
});
