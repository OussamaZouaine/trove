// Options page: the server URL and the personal access token. "Test
// connection" is the quick way to find out whether the token works before
// going back to the popup.

const DEFAULT_BASE_URL = "https://trove-production-405a3545.up.railway.app";

// Same shim as popup.js: `browser.*` (promises) in Firefox, `chrome.*` in Chrome.
const api = globalThis.browser ?? globalThis.chrome;

const form = document.getElementById("form");
const baseUrlInput = document.getElementById("base-url");
const tokenInput = document.getElementById("token");
const statusEl = document.getElementById("status");
const testButton = document.getElementById("test");

function setStatus(text, kind = "") {
	statusEl.textContent = text;
	statusEl.className = `status ${kind}`.trim();
}

function normalizeBaseUrl(value) {
	const url = new URL(value.trim());
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error("Use an http(s) address");
	}
	return url.origin + url.pathname.replace(/\/+$/, "");
}

async function testConnection(baseUrl, token) {
	testButton.disabled = true;
	setStatus("Checking...");
	try {
		const response = await fetch(`${baseUrl}/api/extension/collections`, {
			headers: { Authorization: `Bearer ${token}` },
		});
		if (response.status === 401) {
			setStatus("Token rejected. Create a new one in Trove.", "error");
			return;
		}
		if (!response.ok) {
			setStatus(`Trove answered with ${response.status}.`, "error");
			return;
		}
		const data = await response.json();
		const count = data.collections?.length ?? 0;
		setStatus(
			`Connected. ${count} collection${count === 1 ? "" : "s"} found.`,
			"success",
		);
	} catch {
		setStatus("Could not reach that server.", "error");
	} finally {
		testButton.disabled = false;
	}
}

async function init() {
	const stored = await api.storage.local.get([
		"troveBaseUrl",
		"troveToken",
	]);
	baseUrlInput.value = stored.troveBaseUrl ?? DEFAULT_BASE_URL;
	tokenInput.value = stored.troveToken ?? "";

	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		setStatus("");
		let baseUrl;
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
		await api.storage.local.set({ troveBaseUrl: baseUrl, troveToken: token });
		baseUrlInput.value = baseUrl;
		tokenInput.value = token;
		setStatus("Saved.", "success");
	});

	testButton.addEventListener("click", () => {
		setStatus("");
		let baseUrl;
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
		testConnection(baseUrl, token);
	});
}

document.addEventListener("DOMContentLoaded", init);
