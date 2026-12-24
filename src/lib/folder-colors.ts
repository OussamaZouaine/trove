// The colours a collection's folder can be. Artwork like the stickers, so the
// same raw values in both themes; dark ink reads on every `front`.
// The extension keeps a copy in `extension/components/stickers.tsx`.
export const FOLDER_COLORS = [
	{ id: "butter", label: "Butter", front: "#ffc247", back: "#e59a12" },
	{ id: "lilac", label: "Lilac", front: "#b7a4fb", back: "#8b73e0" },
	{ id: "mint", label: "Mint", front: "#2fc48d", back: "#1f9a6d" },
	{ id: "coral", label: "Coral", front: "#ff8a7a", back: "#e0604f" },
	{ id: "blue", label: "Blue", front: "#4f9dff", back: "#2b74d1" },
	{ id: "pink", label: "Pink", front: "#ff7eb6", back: "#d9588f" },
] as const;

export type FolderColorId = (typeof FOLDER_COLORS)[number]["id"];

export const FOLDER_COLOR_IDS = FOLDER_COLORS.map((c) => c.id);

// The same tag name always gets the same colour.
export function tagColor(tag: string) {
	let hash = 0;
	for (const char of tag) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return FOLDER_COLORS[hash % FOLDER_COLORS.length].front;
}

// Collections made before colours could be picked have none: they keep the one
// their id used to give them (five colours then, so `pink` is left out).
export function folderColor(color: string | null | undefined, id = 0) {
	return FOLDER_COLORS.find((c) => c.id === color) ?? FOLDER_COLORS[id % 5];
}
