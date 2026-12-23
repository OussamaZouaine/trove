// The right-click "Save to Trove" item. It saves without opening the popup, into
// the collection used last, and answers with a badge on the toolbar icon.
import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { getConfig, saveBookmark } from "../lib/api";

const MENU_ID = "save-to-trove";
const BADGE_MS = 3000;
// One pending badge reset per tab, so an earlier save can't wipe a later mark.
const resets = new Map<number, ReturnType<typeof setTimeout>>();

function createMenu() {
	// `removeAll` first: creating an id that already exists is an error.
	void browser.contextMenus.removeAll().then(() => {
		browser.contextMenus.create({
			id: MENU_ID,
			title: "Save to Trove",
			contexts: ["page", "link"],
			documentUrlPatterns: ["http://*/*", "https://*/*"],
		});
	});
}

async function badge(tabId: number, text: string, color: string, title: string) {
	await browser.action.setBadgeBackgroundColor({ tabId, color });
	await browser.action.setBadgeText({ tabId, text });
	await browser.action.setTitle({ tabId, title });
}

async function save(url: string, tabId: number) {
	const config = await getConfig();
	if (!config.token) return browser.runtime.openOptionsPage();

	clearTimeout(resets.get(tabId));
	await badge(tabId, "…", "#535964", "Saving to Trove");
	const collectionId = Number(config.collectionId) || undefined;
	let result = await saveBookmark(config.baseUrl, config.token, url, collectionId);
	// The last-used collection may have been deleted since: the link matters more.
	if (!result.ok && result.status === 400 && collectionId) {
		result = await saveBookmark(config.baseUrl, config.token, url);
	}

	// 409 is "you already saved this link", which is just as safe.
	if (result.ok || result.status === 409) {
		await badge(
			tabId,
			"✓",
			"#1f7a5c",
			result.ok ? "Saved to Trove" : "Already in Trove",
		);
	} else {
		await badge(tabId, "!", "#c2413b", result.error);
		if (result.status === 401) await browser.runtime.openOptionsPage();
	}
	// Again here: a second save may have finished while this one was in flight.
	clearTimeout(resets.get(tabId));
	resets.set(
		tabId,
		setTimeout(() => {
			// The tab may be gone by now.
			void badge(tabId, "", "#535964", "Save to Trove").catch(() => {});
		}, BADGE_MS),
	);
}

export default defineBackground(() => {
	browser.runtime.onInstalled.addListener(createMenu);
	browser.runtime.onStartup.addListener(createMenu);
	browser.contextMenus.onClicked.addListener((info, tab) => {
		const url = info.linkUrl ?? info.pageUrl;
		if (info.menuItemId !== MENU_ID || tab?.id === undefined) return;
		if (url && /^https?:/i.test(url)) void save(url, tab.id);
	});
});
