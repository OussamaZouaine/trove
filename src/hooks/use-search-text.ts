import { useEffect, useRef, useState } from "react";

// The typing half of a `?q=` search box: what you type stays in local state and
// is reported after a 250ms pause, so not every keystroke is a database query.
export function useSearchText(
	value: string,
	onSearch: (query: string) => void,
	// What the current text should search for.
	toQuery: (text: string) => string = (text) => text.trim(),
) {
	const [text, setText] = useState(value);
	// The last value we reported (or adopted from the URL). Only a URL that
	// changed on its own (Back button, a link) may overwrite the box; our own
	// searches would otherwise eat characters typed while the request ran.
	const lastSent = useRef(value);
	// Refs, so a fresh function on every render doesn't restart the timer.
	const onSearchRef = useRef(onSearch);
	const toQueryRef = useRef(toQuery);
	useEffect(() => {
		onSearchRef.current = onSearch;
		toQueryRef.current = toQuery;
	});

	useEffect(() => {
		if (value !== lastSent.current) {
			lastSent.current = value;
			setText(value);
		}
	}, [value]);

	useEffect(() => {
		const query = toQueryRef.current(text);
		if (query === lastSent.current) return;
		const timer = setTimeout(() => {
			lastSent.current = query;
			onSearchRef.current(query);
		}, 250);
		return () => clearTimeout(timer);
	}, [text]);

	function clear() {
		setText("");
		lastSent.current = "";
		onSearchRef.current("");
	}

	return { text, setText, clear };
}
