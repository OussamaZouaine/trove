// Extension pages follow the OS color scheme, with no in-app theme setting:
// the `dark` class on <html> is kept in sync with `prefers-color-scheme` and
// the stylesheet swaps every token under `.dark`.
//
// This runs before React mounts so the first paint already has the right
// theme. (An inline <head> script would be simpler, but MV3's CSP blocks inline
// scripts in extension pages.)

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function applySystemTheme(): void {
	const query = matchMedia(DARK_QUERY);
	const apply = () => {
		document.documentElement.classList.toggle("dark", query.matches);
	};
	apply();
	query.addEventListener("change", apply);
}
