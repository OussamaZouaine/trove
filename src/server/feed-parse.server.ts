// Reads an RSS or Atom feed (YouTube channels, Substack, blogs).
//
// Whoever can follow an address chooses what is parsed here, so it is one
// streaming pass with no document tree, and nesting is capped: closing a tag
// searches the open ones, which goes quadratic on a deliberately deep file.
import { Parser } from "htmlparser2";
import { readingSeconds, wordCount } from "#/lib/duration";

const MAX_DEPTH = 100;
const MAX_ITEMS = 30;
const MAX_TEXT = 100_000;
// Below this an article is a teaser (a paid post's preview), not the article.
const MIN_WORDS = 100;

export type FeedItem = {
	url: string;
	title: string;
	image: string | null;
	publishedAt: Date | null;
	// Reading time from the article in the feed. Null for videos and teasers.
	durationSeconds: number | null;
};

export type Feed = {
	title: string | null;
	siteUrl: string | null;
	items: FeedItem[];
};

// Only web addresses: these end up in `href` and `src`.
function webUrl(value: string | undefined, base?: string): string | null {
	// `new URL("", base)` would answer the feed's own address.
	if (!value?.trim()) return null;
	try {
		const url = new URL(value.trim(), base);
		return url.protocol === "http:" || url.protocol === "https:"
			? url.toString()
			: null;
	} catch {
		return null;
	}
}

type Draft = {
	title: string;
	link: string;
	date: string;
	updated: string;
	body: string;
	summary: string;
	image: string | null;
};

// Which field of the item an element's text belongs to.
const FIELDS: Record<
	string,
	"title" | "link" | "date" | "updated" | "body" | "summary"
> = {
	title: "title",
	link: "link",
	pubdate: "date",
	published: "date",
	// Kept apart: an Atom entry has both, and one string of two dates is none.
	updated: "updated",
	"dc:date": "date",
	"content:encoded": "body",
	content: "body",
	description: "summary",
	summary: "summary",
};

function finish(draft: Draft, base: string): FeedItem | null {
	const url = webUrl(draft.link, base);
	const title = draft.title.replace(/\s+/g, " ").trim().slice(0, 500);
	// Shorts are what the edition is meant to keep you away from.
	if (!url || !title || url.includes("youtube.com/shorts/")) return null;

	const html = draft.body || draft.summary;
	const inline = html.match(/<img[^<>]+src="(https?:[^"<>]+)"/i)?.[1];
	// `[^<>]`, not `[^>]`: the latter is quadratic on a run of "<".
	const text = html.replace(/<[^<>]*>/g, " ");
	const date = new Date((draft.date || draft.updated).trim());
	return {
		url,
		title,
		image: webUrl(draft.image ?? inline, base),
		publishedAt: Number.isNaN(date.getTime()) ? null : date,
		durationSeconds: wordCount(text) < MIN_WORDS ? null : readingSeconds(text),
	};
}

// Null when the text is not a feed (or is nested absurdly deep).
export function parseFeed(xml: string, base: string): Feed | null {
	const open: string[] = [];
	const feed: Feed = { title: null, siteUrl: null, items: [] };
	let title = "";
	let link = "";
	let draft: Draft | null = null;
	let isFeed = false;
	let tooDeep = false;

	const parser = new Parser(
		{
			onopentag(name, attributes) {
				if (tooDeep) return;
				const tag = name.toLowerCase();
				open.push(tag);
				if (open.length > MAX_DEPTH) {
					tooDeep = true;
					parser.pause();
					return;
				}
				if (tag === "rss" || tag === "feed" || tag === "rdf:rdf") isFeed = true;
				if (tag === "item" || tag === "entry") {
					draft = {
						title: "",
						link: "",
						date: "",
						updated: "",
						body: "",
						summary: "",
						image: null,
					};
					return;
				}
				// Atom writes links as attributes.
				const alternate = !attributes.rel || attributes.rel === "alternate";
				if (tag === "link" && attributes.href && alternate) {
					if (draft) draft.link = attributes.href;
					else feed.siteUrl = webUrl(attributes.href, base);
				}
				if (draft && !draft.image) {
					const picture =
						tag === "media:thumbnail" ||
						(tag === "enclosure" && attributes.type?.startsWith("image/"));
					if (picture) draft.image = attributes.url ?? null;
				}
			},
			ontext(text) {
				if (tooDeep) return;
				const tag = open.at(-1) ?? "";
				const parent = open.at(-2);
				if (draft) {
					// Only the item's own children: media:group repeats some names.
					const field =
						parent === "item" || parent === "entry" ? FIELDS[tag] : undefined;
					if (field && draft[field].length < MAX_TEXT) draft[field] += text;
				} else if (parent === "channel" || parent === "feed") {
					if (tag === "title" && title.length < 500) title += text;
					if (tag === "link" && link.length < 2000) link += text;
				}
			},
			onclosetag(name) {
				if (tooDeep) return;
				const tag = name.toLowerCase();
				open.pop();
				if ((tag === "item" || tag === "entry") && draft) {
					const item = finish(draft, base);
					if (item && feed.items.length < MAX_ITEMS) feed.items.push(item);
					draft = null;
				}
			},
		},
		{ xmlMode: true, decodeEntities: true },
	);
	parser.write(xml);
	if (!tooDeep) parser.end();

	if (tooDeep || !isFeed) return null;
	feed.title = title.trim().slice(0, 200) || null;
	feed.siteUrl ??= webUrl(link, base);
	return feed;
}
