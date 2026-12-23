// Which browser extension Trove currently offers. The files live on GitHub
// releases, so publishing one there updates the app without a redeploy.
const RELEASES_URL =
	"https://api.github.com/repos/OussamaZouaine/trove/releases?per_page=10";

// GitHub allows 60 anonymous API calls an hour; this uses at most 12.
const CACHE_MS = 5 * 60 * 1000;

export type ExtensionRelease = {
	version: string;
	/** A GitHub URL, or a path in `public/` for the bundled fallback. */
	firefox: string;
	chrome: string;
};

// Served until the first GitHub release exists, or if GitHub never answered.
const BUNDLED: ExtensionRelease = {
	version: "0.4.0",
	firefox: "/extension/trove-0.4.0.xpi",
	chrome: "/extension/trove-0.4.0-chrome.zip",
};

type GithubRelease = {
	tag_name: string;
	draft: boolean;
	prerelease: boolean;
	assets: { name: string; browser_download_url: string }[];
};

// The newest published release that has both files. Releases come newest first.
export function pickRelease(
	releases: GithubRelease[],
): ExtensionRelease | null {
	for (const release of releases) {
		if (release.draft || release.prerelease) continue;
		const xpi = release.assets.find((a) => a.name.endsWith(".xpi"));
		// Not the Firefox upload zip or the sources zip, if those get attached.
		const zip = release.assets.find(
			(a) => a.name.endsWith(".zip") && !/firefox|sources/i.test(a.name),
		);
		if (!xpi || !zip) continue;
		// Firefox rejects an update whose announced version differs from the one
		// inside the file, so the file name AMO gave it beats the typed tag.
		const version =
			xpi.name.match(/\d+\.\d+\.\d+/)?.[0] ??
			release.tag_name.replace(/^v/, "");
		return {
			version,
			firefox: xpi.browser_download_url,
			chrome: zip.browser_download_url,
		};
	}
	return null;
}

let cached: { at: number; release: ExtensionRelease } | undefined;

export async function getExtensionRelease(): Promise<ExtensionRelease> {
	if (cached && Date.now() - cached.at < CACHE_MS) return cached.release;
	let release = cached?.release ?? BUNDLED;
	try {
		const response = await fetch(RELEASES_URL, {
			headers: { Accept: "application/vnd.github+json" },
			signal: AbortSignal.timeout(5000),
		});
		if (response.ok) {
			release = pickRelease(await response.json()) ?? BUNDLED;
		}
	} catch (error) {
		console.error("[extension release check failed]", error);
	}
	// Failures are cached too, so a GitHub outage isn't hit on every request.
	cached = { at: Date.now(), release };
	return release;
}

// Sends one of the release files from Trove's own address. GitHub labels a
// `.xpi` as a generic file, and Firefox only offers to install it when the type
// says it is an add-on.
export async function sendReleaseFile(
	kind: "firefox" | "chrome",
	request: Request,
): Promise<Response> {
	const release = await getExtensionRelease();
	const source = release[kind];
	if (source.startsWith("/")) {
		return Response.redirect(new URL(source, request.url), 302);
	}
	const file = await fetch(source);
	if (!file.ok) return new Response("Download failed", { status: 502 });
	return new Response(file.body, {
		headers:
			kind === "firefox"
				? { "Content-Type": "application/x-xpinstall" }
				: {
						"Content-Type": "application/zip",
						"Content-Disposition": `attachment; filename="trove-${release.version}-chrome.zip"`,
					},
	});
}
