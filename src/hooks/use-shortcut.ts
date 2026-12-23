import { useEffect } from "react";

// A single-key shortcut for the whole page. It stays quiet while someone is
// typing, or while a dialog, menu or popover owns the keyboard.
export function useShortcut(key: string, run: () => void) {
	useEffect(() => {
		function handleKeyDown(event: KeyboardEvent) {
			if (event.defaultPrevented || event.repeat || event.isComposing) return;
			if (event.metaKey || event.ctrlKey || event.altKey) return;
			// Shift is only refused for letters: some layouts need it to type "/".
			if (event.shiftKey && /^[a-z]$/.test(key)) return;
			if (event.key.toLowerCase() !== key) return;
			if (isTypingTarget(event.target)) return;
			if (
				document.querySelector(
					'[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
				)
			) {
				return;
			}
			event.preventDefault();
			run();
		}

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [key, run]);
}

function isTypingTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	return Boolean(target.closest("input, textarea, select"));
}
