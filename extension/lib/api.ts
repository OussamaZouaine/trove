// Shared storage + API helpers for the popup and the options page.
//
// `browser` comes from WXT: it is Firefox's promise-based API in Firefox and a
// promise-wrapped `chrome.*` in Chromium, so one code path works in both.
import { browser } from "wxt/browser";

export const DEFAULT_BASE_URL = "https://trove.up.railway.app";

// Builds saved before the Railway domain changed stored the old host; map it
// so an upgraded extension works without re-entering settings.
const LEGACY_BASE_URL =
	"https://trove-production-405a3545.up.railway.app";

export type StoredConfig = {
	token: string;
	baseUrl: string;
	collectionId: string;
};

export type Collection = { id: number; name: string; color?: string | null };

export type SavedBookmark = {
	id: number;
	url: string;
	title: string | null;
	kind: string | null;
};

// Storage holds the token and server URL (per browser, not synced) and the last
// collection picked in the popup.
export async function getConfig(): Promise<StoredConfig> {
	const stored = await browser.storage.local.get([
		"troveToken",
		"troveBaseUrl",
		"troveCollectionId",
	]);
	const storedBaseUrl = String(stored.troveBaseUrl ?? DEFAULT_BASE_URL)
		.trim()
		.replace(/\/+$/, "");
	return {
		token: String(stored.troveToken ?? "").trim(),
		baseUrl:
			storedBaseUrl === LEGACY_BASE_URL ? DEFAULT_BASE_URL : storedBaseUrl,
		collectionId: String(stored.troveCollectionId ?? ""),
	};
}

export async function saveConfig(baseUrl: string, token: string): Promise<void> {
	// Collection ids mean something else on another server or account.
	const old = await getConfig();
	if (old.baseUrl !== baseUrl || old.token !== token) {
		await browser.storage.local.remove("troveCollectionId");
	}
	await browser.storage.local.set({
		troveBaseUrl: baseUrl,
		troveToken: token,
		// The cached list belongs to the old server or account.
		troveCollections: [],
	});
}

// Last fetched list, so the popup can draw before the server answers.
export async function getCachedCollections(): Promise<Collection[]> {
	const stored = await browser.storage.local.get("troveCollections");
	return (stored.troveCollections as Collection[] | undefined) ?? [];
}

export async function cacheCollections(list: Collection[]): Promise<void> {
	await browser.storage.local.set({ troveCollections: list });
}

export async function rememberCollection(id: string): Promise<void> {
	await browser.storage.local.set({ troveCollectionId: id });
}

// Every API answer is either data or a message safe to show. A status of 0 means
// the request never reached Trove (wrong URL, offline).
export type ApiResult<T> =
	| { ok: true; data: T }
	| { ok: false; status: number; error: string };

async function request<T>(
	baseUrl: string,
	path: string,
	token: string,
	init?: RequestInit,
): Promise<ApiResult<T>> {
	try {
		const response = await fetch(`${baseUrl}${path}`, {
			...init,
			headers: {
				...(init?.headers ?? {}),
				Authorization: `Bearer ${token}`,
			},
		});
		const body = (await response.json().catch(() => ({}))) as {
			error?: unknown;
		};
		if (!response.ok) {
			return {
				ok: false,
				status: response.status,
				error:
					typeof body.error === "string"
						? body.error
						: `Trove answered with ${response.status}.`,
			};
		}
		return { ok: true, data: body as T };
	} catch {
		return {
			ok: false,
			status: 0,
			error: "Trove is unreachable. Check the server URL in settings.",
		};
	}
}

export function fetchCollections(baseUrl: string, token: string) {
	return request<{ collections: Collection[] }>(
		baseUrl,
		"/api/extension/collections",
		token,
	);
}

export function createCollection(
	baseUrl: string,
	token: string,
	name: string,
) {
	return request<{ ok: true; collection: Collection }>(
		baseUrl,
		"/api/extension/collections",
		token,
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ name }),
		},
	);
}

export function saveBookmark(
	baseUrl: string,
	token: string,
	url: string,
	collectionId?: number,
	// One tab of a whole window, which the server limits separately.
	stash?: boolean,
) {
	return request<{ ok: true; bookmark: SavedBookmark }>(
		baseUrl,
		"/api/extension/save",
		token,
		{
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ url, collectionId, stash }),
		},
	);
}

export type StashPlan = {
	collections: Collection[];
	/** False when the AI could not or may not suggest anything. */
	suggested: boolean;
	/** Why there are no AI suggestions, or null. */
	aiError?: string | null;
	tabs: { savable: boolean; saved: boolean; collection: string | null }[];
};

export function planStash(
	baseUrl: string,
	token: string,
	tabs: { url: string; title: string }[],
) {
	return request<StashPlan>(baseUrl, "/api/extension/stash", token, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ tabs }),
	});
}
