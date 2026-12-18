// Options page entry. WXT reads `entrypoints/options/` as the options page and
// points the manifest at it (`options_ui.page` in Chrome, `options_ui` with
// `open_in_tab` in Firefox).
//
// "Test connection" is the quick way to find out whether the token works before
// going back to the popup.
import {
	DEFAULT_BASE_URL,
	fetchCollections,
	getConfig,
	saveConfig,
} from "../../lib/api";
import "../../assets/styles.css";

function el<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id);
	if (!element) throw new Error(`Missing element #${id}`);
	return element as T;
}

const form = el<HTMLFormElement>("form");
const baseUrlInput = el<HTMLInputElement>("base-url");
const tokenInput = el<HTMLInputElement>("token");
const statusEl = el("status");
const testButton = el<HTMLButtonElement>("test");

function setStatus(text: string, kind = "") {
	statusEl.textContent = text;
	statusEl.className = `status ${kind}`.trim();
}

// Accepts what people paste (".../" or a path) but stores one canonical form,
// so every request URL is built the same way.
function normalizeBaseUrl(value: string): string {
	const url = new URL(value.trim());
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error("Use an http(s) address");
	}
	return url.origin + url.pathname.replace(/\/+$/, "");
}

async function testConnection(baseUrl: string, token: string) {
	testButton.disabled = true;
	setStatus("Checking...");

	const result = await fetchCollections(baseUrl, token);
	if (!result.ok) {
		setStatus(
			result.status === 401
				? "Token rejected. Create a new one in Trove."
				: result.error,
			"error",
		);
		testButton.disabled = false;
		return;
	}

	const count = result.data.collections.length;
	setStatus(
		`Connected. ${count} collection${count === 1 ? "" : "s"} found.`,
		"success",
	);
	testButton.disabled = false;
}

async function init() {
	const config = await getConfig();
	baseUrlInput.value = config.baseUrl || DEFAULT_BASE_URL;
	tokenInput.value = config.token;

	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		setStatus("");

		let baseUrl: string;
		try {
			baseUrl = normalizeBaseUrl(baseUrlInput.value);
		} catch {
			setStatus("Enter a valid http(s) server URL.", "error");
			return;
		}

		const token = tokenInput.value.trim();
		if (!token.startsWith("trove_")) {
			setStatus("That does not look like a Trove token.", "error");
			return;
		}

		await saveConfig(baseUrl, token);
		baseUrlInput.value = baseUrl;
		tokenInput.value = token;
		setStatus("Saved.", "success");
	});

	testButton.addEventListener("click", () => {
		setStatus("");

		let baseUrl: string;
		try {
			baseUrl = normalizeBaseUrl(baseUrlInput.value);
		} catch {
			setStatus("Enter a valid http(s) server URL.", "error");
			return;
		}

		const token = tokenInput.value.trim();
		if (!token) {
			setStatus("Paste a token first.", "error");
			return;
		}

		void testConnection(baseUrl, token);
	});
}

init();
