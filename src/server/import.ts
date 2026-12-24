// Bulk import of a browser bookmarks export. The file is parsed in
// `import-parse.server.ts` and saved by `import.server.ts`; this module is the
// server functions the Import page calls.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "./auth";
import { guard, parseInput } from "./errors";
import { importBookmarksFile, previewBookmarksFile } from "./import.server";
import { takeSlot } from "./rate-limit.server";

// Every server function here starts with `.middleware([authMiddleware])`: each
// one is a public HTTP endpoint, so each must check the session itself (see
// `auth.ts`). A new function added to this file needs the same line.

// The browser sends the file's text as one JSON string. Each bookmark costs
// ~200 bytes (more with embedded base64 icons), so a 19,000-link Zen export is
// ~6.6 MB. 20 MB leaves room for big libraries while still stopping someone
// from posting something huge to make the server parse it.
const MAX_FILE_CHARS = 20_000_000;

const importSchema = z.object({
	html: z.string().max(MAX_FILE_CHARS, "That file is too large to import"),
	// Put each bookmark in a collection named after its folder in the file.
	useFolders: z.boolean().default(false),
	// Folders the user unticked on the review step: their links are still saved,
	// just without a collection. Only meaningful with `useFolders`.
	excludedFolders: z.array(z.string()).max(50_000).default([]),
});

// The preview only needs the file.
const previewSchema = z.object({
	html: importSchema.shape.html,
});

// CONCEPT: two server functions for one feature. This one is the "dry run" of
// the import: it writes nothing, so the page can show a review step.
// `importBookmarks` below does the real save.
// (Next.js equivalent: two Server Actions, or two route handlers.)
export const previewImport = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(previewSchema, input))
	.handler(({ data, context }) =>
		guard(async () => {
			takeSlot("import", context.user.id);
			return previewBookmarksFile(context.user.id, data.html);
		}),
	);

export const importBookmarks = createServerFn({ method: "POST" })
	.middleware([authMiddleware])
	.validator((input: unknown) => parseInput(importSchema, input))
	.handler(({ data, context }) =>
		guard(async () => {
			takeSlot("import", context.user.id);
			return importBookmarksFile(context.user.id, data);
		}),
	);
