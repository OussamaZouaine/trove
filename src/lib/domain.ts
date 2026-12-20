// The site part of a URL for display, without "www.":
// `https://www.example.com/a/b` -> `example.com`. Stored URLs were validated on
// the server, but a bad row still falls back to the raw string instead of
// throwing during render.
export function getDomain(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return url;
	}
}
