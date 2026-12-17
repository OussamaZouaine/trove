// Popup logic: show the current tab, let the user pick a collection, and POST
// it to Trove's extension API with the personal access token from options.
//
// The token and server URL live in the extension's local storage (this browser
// only, not synced). Nothing is hard-coded except the default server URL.

const DEFAULT_BASE_URL = "https://trove-production-405a3545.up.railway.app";

// Firefox exposes promise-based APIs as `browser.*` and keeps `chrome.*` as the
// callback form; Chrome's `chrome.*` is promise-based in MV3. Picking whichever
// exists gives one codebase that runs in both.
const api = globalThis.browser ?? globalThis.chrome;

const setupSection = document.getElementById("setup");
const mainSection = document.getElementById("main");
const titleEl = document.getElementById("page-title");
const urlEl = document.getElementById("page-url");
const collectionEl = document.getElementById("collection");
const saveButton = document.getElementById("save");
const statusEl = document.getElementById("status");

/** @type {{ url?: string, title?: string } | null} */
let currentTab = null;

function setStatus(text, kind = "") {
	statusEl.textContent = text;
	statusEl.className = `status ${kind}`.trim();
}

async function getConfig() {
	const stored = await api.storage.local.get([
		"troveToken",
		"troveBaseUrl",
		"troveCollectionId",
	]);
	return {
		token: (stored.troveToken ?? "").trim(),
		baseUrl: (stored.troveBaseUrl ?? DEFAULT_BASE_URL).trim().replace(/\/+$/, ""),
		collectionId: stored.troveCollectionId ?? "",
	};
}

function openOptions() {
	api.runtime.openOptionsPage();
}

async function loadCollections({ token, baseUrl, collectionId }) {
	try {
		const response = await fetch(`${baseUrl}/api/extension/collections`, {
			headers: { Authorization: `Bearer ${token}` },
		});
		if (response.status === 401) {
			saveButton.disabled = true;
			setStatus("Token rejected. Open settings to fix it.", "error");
			return;
		}
		if (!response.ok) {
			// Saving can still work even if this list failed; say so quietly.
			setStatus("Could not load collections.", "error");
			return;
		}
		const data = await response.json();
		for (const collection of data.collections ?? []) {
			const option = document.createElement("option");
			option.value = String(collection.id);
			option.textContent = collection.name;
			collectionEl.append(option);
		}
		// Restore the collection used last time, if it still exists.
		if (collectionId) collectionEl.value = String(collectionId);
	} catch {
		setStatus(
			"Trove is unreachable. Check the server URL in settings.",
			"error",
		);
	}
}

async function save() {
	if (!currentTab?.url) return;
	const config = await getConfig();
	const collectionId = collectionEl.value
		? Number(collectionEl.value)
		: undefined;

	saveButton.disabled = true;
	saveButton.textContent = "Saving...";
	setStatus("");

	try {
		const response = await fetch(`${config.baseUrl}/api/extension/save`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: `Bearer ${config.token}`,
			},
			body: JSON.stringify({ url: currentTab.url, collectionId }),
		});
		const data = await response.json().catch(() => ({}));

		if (response.ok) {
			await api.storage.local.set({
				troveCollectionId: collectionEl.value,
			});
			const title = data.bookmark?.title;
			setStatus(title ? `Saved: ${title}` : "Saved.", "success");
			saveButton.textContent = "Saved";
			// The popup is a tiny window; closing it is the clearest "done".
			setTimeout(() => window.close(), 1200);
			return;
		}

		if (response.status === 409) {
			setStatus("Already in Trove.", "");
		} else if (response.status === 401) {
			setStatus("Token rejected. Open settings to fix it.", "error");
		} else {
			setStatus(data.error || "Could not save. Try again.", "error");
		}
	} catch {
		setStatus("Trove is unreachable. Check the server URL in settings.", "error");
	}

	saveButton.disabled = false;
	saveButton.textContent = "Save to Trove";
}

async function init() {
	document
		.getElementById("open-settings")
		.addEventListener("click", openOptions);
	document.getElementById("setup-button").addEventListener("click", openOptions);
	saveButton.addEventListener("click", save);

	const config = await getConfig();
	if (!config.token) {
		setupSection.hidden = false;
		return;
	}

	mainSection.hidden = false;
	const [tab] = await api.tabs.query({ active: true, currentWindow: true });
	currentTab = tab ?? null;

	if (!currentTab?.url || !/^https?:/i.test(currentTab.url)) {
		titleEl.textContent = "This page can't be saved";
		urlEl.textContent = currentTab?.url ?? "";
		saveButton.disabled = true;
		setStatus("Only http(s) pages can be saved.", "error");
		return;
	}

	titleEl.textContent = currentTab.title || currentTab.url;
	urlEl.textContent = currentTab.url;
	await loadCollections(config);
}

document.addEventListener("DOMContentLoaded", init);
