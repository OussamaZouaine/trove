// Popup entry. WXT reads `entrypoints/popup/` as the toolbar popup, so the
// manifest's `action.default_popup` is generated from this folder — there is no
// manifest.json to keep in sync.
//
// The logic is unchanged from the zero-build version: show the current tab, let
// the user pick a collection, then POST the URL to Trove's extension API.
import { browser } from "wxt/browser";
import {
	type StoredConfig,
	createCollection,
	fetchCollections,
	getConfig,
	rememberCollection,
	saveBookmark,
} from "../../lib/api";
import "../../assets/styles.css";

// Small helper: `getElementById` returns a nullable element, and this popup
// either has the element or is broken. Throwing early beats `?.` everywhere.
function el<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id);
	if (!element) throw new Error(`Missing element #${id}`);
	return element as T;
}

const setupSection = el("setup");
const mainSection = el("main");
const titleEl = el("page-title");
const urlEl = el("page-url");
const collectionEl = el<HTMLSelectElement>("collection");
const newCollectionToggle = el<HTMLButtonElement>("new-collection-toggle");
const newCollectionForm = el<HTMLFormElement>("new-collection-form");
const newCollectionName = el<HTMLInputElement>("new-collection-name");
const newCollectionCreate = el<HTMLButtonElement>("new-collection-create");
const newCollectionCancel = el<HTMLButtonElement>("new-collection-cancel");
const saveButton = el<HTMLButtonElement>("save");
const statusEl = el("status");

// Only http(s) tabs can be saved, so the URL is null for everything else.
let currentUrl: string | null = null;

function setStatus(text: string, kind = "") {
	statusEl.textContent = text;
	statusEl.className = `status ${kind}`.trim();
}

function openOptions() {
	browser.runtime.openOptionsPage();
}

async function loadCollections(config: StoredConfig) {
	const result = await fetchCollections(config.baseUrl, config.token);

	if (!result.ok) {
		if (result.status === 401) {
			saveButton.disabled = true;
			newCollectionToggle.disabled = true;
			setStatus("Token rejected. Open settings to fix it.", "error");
			return;
		}
		// Saving can still work even if this list failed; say so quietly.
		setStatus("Could not load collections.", "error");
		return;
	}

	for (const collection of result.data.collections ?? []) {
		const option = document.createElement("option");
		option.value = String(collection.id);
		option.textContent = collection.name;
		collectionEl.append(option);
	}

	// Restore the collection used last time, if it still exists.
	if (config.collectionId) collectionEl.value = config.collectionId;
}

// The inline "New" form: creates a collection on the server, adds it to the
// picker and selects it, so the next click on Save files the page into it.
function openNewCollection() {
	newCollectionForm.hidden = false;
	newCollectionToggle.hidden = true;
	newCollectionName.value = "";
	setStatus("");
	newCollectionName.focus();
}

function closeNewCollection(focusToggle: boolean) {
	newCollectionForm.hidden = true;
	newCollectionToggle.hidden = false;
	newCollectionName.value = "";
	newCollectionCreate.disabled = false;
	newCollectionCreate.textContent = "Create";
	if (focusToggle) newCollectionToggle.focus();
}

async function createNewCollection() {
	const name = newCollectionName.value.trim();
	if (!name) {
		setStatus("Give the collection a name.", "error");
		newCollectionName.focus();
		return;
	}

	const config = await getConfig();
	newCollectionCreate.disabled = true;
	newCollectionCreate.textContent = "Creating...";
	setStatus("");

	const result = await createCollection(config.baseUrl, config.token, name);

	if (result.ok) {
		const option = document.createElement("option");
		option.value = String(result.data.collection.id);
		option.textContent = result.data.collection.name;
		collectionEl.append(option);
		collectionEl.value = option.value;
		await rememberCollection(option.value);
		closeNewCollection(false);
		setStatus(`Created "${result.data.collection.name}".`, "success");
		saveButton.focus();
		return;
	}

	if (result.status === 401) {
		setStatus("Token rejected. Open settings to fix it.", "error");
	} else {
		setStatus(result.error, "error");
	}
	newCollectionCreate.disabled = false;
	newCollectionCreate.textContent = "Create";
	newCollectionName.focus();
}

async function save() {
	if (!currentUrl) return;

	const config = await getConfig();
	const collectionId = collectionEl.value
		? Number(collectionEl.value)
		: undefined;

	saveButton.disabled = true;
	saveButton.textContent = "Saving...";
	setStatus("");

	const result = await saveBookmark(
		config.baseUrl,
		config.token,
		currentUrl,
		collectionId,
	);

	if (result.ok) {
		await rememberCollection(collectionEl.value);
		const title = result.data.bookmark.title;
		setStatus(title ? `Saved: ${title}` : "Saved.", "success");
		saveButton.textContent = "Saved";
		// The popup is a tiny window; closing it is the clearest "done".
		setTimeout(() => window.close(), 1200);
		return;
	}

	if (result.status === 409) {
		setStatus("Already in Trove.");
	} else if (result.status === 401) {
		setStatus("Token rejected. Open settings to fix it.", "error");
	} else {
		setStatus(result.error, "error");
	}

	saveButton.disabled = false;
	saveButton.textContent = "Save to Trove";
}

async function init() {
	el("open-settings").addEventListener("click", openOptions);
	el("setup-button").addEventListener("click", openOptions);
	saveButton.addEventListener("click", save);
	newCollectionToggle.addEventListener("click", openNewCollection);
	newCollectionCancel.addEventListener("click", () =>
		closeNewCollection(true),
	);
	newCollectionForm.addEventListener("submit", (event) => {
		event.preventDefault();
		void createNewCollection();
	});
	newCollectionName.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			event.preventDefault();
			closeNewCollection(true);
		}
	});

	const config = await getConfig();
	if (!config.token) {
		setupSection.hidden = false;
		return;
	}

	mainSection.hidden = false;
	const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
	const url = tab?.url ?? "";

	if (!/^https?:/i.test(url)) {
		titleEl.textContent = "This page can't be saved";
		urlEl.textContent = url;
		saveButton.disabled = true;
		setStatus("Only http(s) pages can be saved.", "error");
		return;
	}

	currentUrl = url;
	titleEl.textContent = tab?.title || url;
	urlEl.textContent = url;
	await loadCollections(config);
}

init();
