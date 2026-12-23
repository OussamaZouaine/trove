import { type SyntheticEvent, useCallback, useState } from "react";

// For a site it has no icon for, Google's favicon service answers 404 but still
// sends a 16px globe. The browser draws it and never fires `error`.
function isPlaceholder(img: HTMLImageElement) {
	return img.src.includes("google.com/s2/favicons") && img.naturalWidth <= 16;
}

// Tells whether an <img> has nothing worth showing, to swap in a cover. The
// event handlers alone miss a server-rendered image that finished before React
// attached them, so the ref checks that case.
export function useBrokenImage() {
	const [broken, setBroken] = useState(false);
	const ref = useCallback((img: HTMLImageElement | null) => {
		if (img?.complete && (img.naturalWidth === 0 || isPlaceholder(img))) {
			setBroken(true);
		}
	}, []);
	const onError = useCallback(() => setBroken(true), []);
	const onLoad = useCallback((event: SyntheticEvent<HTMLImageElement>) => {
		if (isPlaceholder(event.currentTarget)) setBroken(true);
	}, []);
	return { broken, imageProps: { ref, onError, onLoad } };
}
