// SSRF protection.
//
// SSRF (server-side request forgery): when the SERVER fetches a URL a user
// gave it, that user can point it at things only the server can reach, such as
// http://localhost:5432, a router at 192.168.1.1, or a cloud provider's
// metadata endpoint at 169.254.169.254. Trove fetches pages to build previews,
// so every URL it fetches has to be checked first.
//
// Known limit: we resolve the hostname to check it, then fetch() resolves it
// again. A hostile DNS server could answer differently the second time ("DNS
// rebinding"). Closing that fully means pinning the connection to the checked
// IP with a custom agent; for a personal app this check-then-fetch is the
// pragmatic middle.
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { UserError } from "./errors";

// Address ranges that must never be fetched. `BlockList` (built into Node)
// answers "is this IP inside any of these subnets?" for both IPv4 and IPv6,
// and also understands IPv4 written inside IPv6 (::ffff:127.0.0.1).
const blocked = new BlockList();
// IPv4
blocked.addSubnet("0.0.0.0", 8); // "this network"
blocked.addSubnet("10.0.0.0", 8); // private
blocked.addSubnet("100.64.0.0", 10); // carrier-grade NAT
blocked.addSubnet("127.0.0.0", 8); // loopback (localhost)
blocked.addSubnet("169.254.0.0", 16); // link-local, incl. cloud metadata
blocked.addSubnet("172.16.0.0", 12); // private
blocked.addSubnet("192.0.0.0", 24); // reserved
blocked.addSubnet("192.168.0.0", 16); // private
blocked.addSubnet("198.18.0.0", 15); // benchmarking
blocked.addSubnet("224.0.0.0", 4); // multicast
blocked.addSubnet("240.0.0.0", 4); // reserved
// IPv6
blocked.addAddress("::", "ipv6"); // unspecified
blocked.addAddress("::1", "ipv6"); // loopback
blocked.addSubnet("fc00::", 7, "ipv6"); // unique local (private)
blocked.addSubnet("fe80::", 10, "ipv6"); // link-local
blocked.addSubnet("ff00::", 8, "ipv6"); // multicast

// Thrown when a URL points at a private or internal address. It is a
// UserError because the message is safe to show and tells the user what to fix.
export class BlockedAddressError extends UserError {
	constructor() {
		super("That address points to a private network and can't be saved");
	}
}

function isBlocked(ip: string): boolean {
	return blocked.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
}

// Throws BlockedAddressError if the URL's host is, or resolves to, a private
// address. A host that does not resolve at all is NOT an error here: it cannot
// reach anything internal, and the later fetch will simply fail.
export async function assertPublicUrl(url: URL): Promise<void> {
	// URL.hostname keeps the brackets on IPv6 literals ("[::1]"); drop them.
	const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();

	if (host === "localhost" || host.endsWith(".localhost")) {
		throw new BlockedAddressError();
	}

	let addresses: string[];
	if (isIP(host)) {
		addresses = [host];
	} else {
		try {
			// `all: true` returns every A/AAAA record. We must check all of them:
			// fetch() may connect to any, and one private record is enough to abuse.
			addresses = (await lookup(host, { all: true })).map((a) => a.address);
		} catch {
			return;
		}
	}

	if (addresses.some(isBlocked)) {
		throw new BlockedAddressError();
	}
}

// fetch() that re-checks every redirect hop. Plain fetch follows redirects on
// its own, so a public URL could answer "302 -> http://169.254.169.254/" and
// slip past a check done only on the first URL. With `redirect: "manual"` we
// get the 3xx response back, validate the next URL, and follow it ourselves.
export async function safeFetch(
	url: URL,
	init: RequestInit,
	maxRedirects = 5,
): Promise<Response> {
	let current = url;
	for (let hop = 0; hop <= maxRedirects; hop++) {
		await assertPublicUrl(current);
		const res = await fetch(current, { ...init, redirect: "manual" });

		const location = res.headers.get("location");
		if (res.status >= 300 && res.status < 400 && location) {
			// Free the connection; we won't read this redirect's body.
			await res.body?.cancel();
			current = new URL(location, current);
			if (current.protocol !== "http:" && current.protocol !== "https:") {
				throw new Error("Redirected to an unsupported protocol");
			}
			continue;
		}
		return res;
	}
	throw new Error("Too many redirects");
}

// Reads a response body as text but stops after `maxBytes`. `res.text()` would
// download everything, so a huge file (or an endless stream) could eat memory.
// A truncated page is fine for us: the <meta> tags we want are in the <head>.
export async function readTextLimited(
	res: Response,
	maxBytes: number,
): Promise<string> {
	if (!res.body) return "";

	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let received = 0;
	while (received < maxBytes) {
		const { done, value } = await reader.read();
		if (done) break;
		chunks.push(value);
		received += value.byteLength;
	}
	// Stop the download if we quit before the end.
	await reader.cancel();

	const bytes = new Uint8Array(received);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	// If the cut landed inside a multi-byte character, TextDecoder substitutes
	// a replacement character instead of throwing.
	return new TextDecoder().decode(bytes.subarray(0, maxBytes));
}
