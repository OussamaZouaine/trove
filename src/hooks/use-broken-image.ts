import { useCallback, useState } from "react";

// Tells whether an <img> failed, to swap in a cover. `onError` alone misses a
// server-rendered image that failed before React attached the handler, so the
// ref checks for one that is already finished and empty.
export function useBrokenImage() {
	const [broken, setBroken] = useState(false);
	const ref = useCallback((img: HTMLImageElement | null) => {
		if (img?.complete && img.naturalWidth === 0) setBroken(true);
	}, []);
	const onError = useCallback(() => setBroken(true), []);
	return { broken, imageProps: { ref, onError } };
}
