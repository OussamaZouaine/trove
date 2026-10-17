// URL cleaning, applied before a link is saved. Two copies of the same page
// should be recognised as duplicates even when they were shared with different
// tracking junk attached, so we strip that junk first.

// Params that only identify who shared a link or which campaign it came from,
// never which page it is. Matched exactly (`utm_*` is handled separately).
const TRACKING_PARAMS = new Set([
	"fbclid",
	"gclid",
	"dclid",
	"msclkid",
	"mc_cid",
	"mc_eid",
	"igshid",
]);

// People often paste "github.com/foo" without the scheme. If the text has no
// scheme at all (nothing like "word:" at the start), assume https. Anything that
// DOES start with a scheme, such as "javascript:" or "ftp:", is left alone so
// validation can reject it instead of us accidentally "fixing" it.
export function withProtocol(raw: string): string {
	const value = raw.trim();
	return /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
}

// Returns a cleaned, canonical string for an already-validated http(s) URL.
export function normalizeUrl(raw: string): string {
	const url = new URL(raw.trim());

	// Collect first, delete after: removing keys while iterating the live
	// `searchParams` skips entries.
	const toDelete: string[] = [];
	for (const key of url.searchParams.keys()) {
		if (key.toLowerCase().startsWith("utm_") || TRACKING_PARAMS.has(key)) {
			toDelete.push(key);
		}
	}
	for (const key of toDelete) {
		url.searchParams.delete(key);
	}

	// `si` is YouTube's share-tracking id. We only strip it on YouTube hosts:
	// on other sites `si` could be a real parameter.
	const host = url.hostname.replace(/^(www\.|m\.)/, "");
	if (host === "youtube.com" || host === "youtu.be") {
		url.searchParams.delete("si");
	}

	// `new URL` already lowercases the host and drops default ports; toString()
	// also removes a dangling "?" when every param was stripped.
	return url.toString();
}
