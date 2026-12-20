// The site part of a URL for display, without "www.":
// `https://www.example.com/a/b` -> `example.com`.
export function getDomain(url: string): string {
	try {
		return new URL(url).hostname.replace(/^www\./, "");
	} catch {
		return url;
	}
}
