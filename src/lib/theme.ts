// Light / dark / system theme, stored per device.
//
// How it works: the theme is just a `dark` class on <html>. The stylesheet
// (`styles.css`) redefines every color token under `.dark`, so putting the class
// there or taking it off restyles the whole app. The choice lives in
// localStorage (that is what makes it "for this device" as the Settings page
// says), not in the database.

export type Theme = "light" | "dark" | "system";

const KEY = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

// Anything unknown (nothing saved yet, a hand-edited value, storage blocked in
// a private window) counts as "light", the design's default.
export function getStoredTheme(): Theme {
	try {
		const value = localStorage.getItem(KEY);
		return value === "dark" || value === "system" ? value : "light";
	} catch {
		return "light";
	}
}

// Puts or removes the `dark` class. "system" asks the browser what the
// operating system prefers right now.
export function applyTheme(theme: Theme) {
	const dark =
		theme === "dark" || (theme === "system" && matchMedia(DARK_QUERY).matches);
	document.documentElement.classList.toggle("dark", dark);
}

export function saveTheme(theme: Theme) {
	try {
		localStorage.setItem(KEY, theme);
	} catch {
		// Storage can be blocked; the theme still applies until the page closes.
	}
	applyTheme(theme);
}

// While "system" is selected, follow the operating system live (for example
// when it switches to dark at sunset). Returns the cleanup function that
// `useEffect` expects.
export function watchSystemTheme(): () => void {
	const query = matchMedia(DARK_QUERY);
	const onChange = () => {
		if (getStoredTheme() === "system") applyTheme("system");
	};
	query.addEventListener("change", onChange);
	return () => query.removeEventListener("change", onChange);
}

// CONCEPT: avoiding a "flash of the wrong theme". The server renders HTML
// without knowing this device's choice, so a dark-mode user would first see a
// white page. This tiny script runs in <head>, BEFORE the page is painted and
// before React loads, and sets the class right away. It repeats the logic of
// `getStoredTheme` + `applyTheme` in plain ES5 because it is inlined as text
// and cannot import anything. Keep the two in sync.
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${KEY}");var d=t==="dark"||(t==="system"&&matchMedia("${DARK_QUERY}").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;
