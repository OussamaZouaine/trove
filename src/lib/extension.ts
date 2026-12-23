// The extension build offered in Settings. A new release means new files in
// `public/extension/` and a new number here: the signed `.xpi` from Firefox
// Add-ons, and the zip from `wxt zip` for Chrome and Edge.
export const EXTENSION_VERSION = "0.4.0";

export const EXTENSION_FILES = {
	firefox: `/extension/trove-${EXTENSION_VERSION}.xpi`,
	chrome: `/extension/trove-${EXTENSION_VERSION}-chrome.zip`,
};
