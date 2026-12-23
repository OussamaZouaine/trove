// Poster colours are artwork, like the stickers: the same in both themes.
const posters = [
	"bg-poster-blue text-white",
	"bg-poster-butter text-poster-ink",
	"bg-poster-mint text-poster-ink",
	"bg-poster-coral text-poster-ink",
	"bg-poster-lilac text-poster-ink",
];

// The same site always gets the same colour, on its tile and in its preview.
export function posterFor(seed: string) {
	let hash = 0;
	for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return posters[hash % posters.length];
}
