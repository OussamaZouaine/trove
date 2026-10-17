// Bulk import of a browser bookmarks export. The file is parsed in
// `import-parse.ts`; this module is the server function that saves the result.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { db } from "#/db";
import { bookmarks } from "#/db/schema";
import { guard, parseInput, UserError } from "./errors";
import { parseBookmarksHtml } from "./import-parse";
import { getOfflineMetadata } from "./metadata";

// The browser sends the file's text as one JSON string. Each bookmark costs
// ~200 bytes (more with embedded base64 icons), so a 19,000-link Zen export is
// ~6.6 MB. 20 MB leaves room for big libraries while still stopping someone
// from posting something huge to make the server parse it.
const MAX_FILE_CHARS = 20_000_000;

const importSchema = z.object({
	html: z.string().max(MAX_FILE_CHARS, "That file is too large to import"),
});

// Rows per INSERT. Postgres allows ~65k bind parameters per statement and each
// row uses 7, so 500 rows is far inside the limit while still being 1 query
// per 500 links instead of 1 per link.
const CHUNK = 500;

export const importBookmarks = createServerFn({ method: "POST" })
	.validator((input: unknown) => parseInput(importSchema, input))
	.handler(({ data }) =>
		guard(async () => {
			const parsed = parseBookmarksHtml(data.html);
			if (parsed.found === 0) {
				// Most likely the wrong file (a .html page that isn't a bookmarks export).
				throw new UserError("No bookmarks found in that file");
			}

			const rows = parsed.bookmarks.map((b) => ({
				url: b.url,
				...getOfflineMetadata(b.url, b.title),
			}));

			// `onConflictDoNothing` skips links already on the board instead of
			// failing the whole batch; `returning` gives back only the rows that
			// were actually inserted, so the difference is the "already saved" count.
			let imported = 0;
			for (let i = 0; i < rows.length; i += CHUNK) {
				const inserted = await db
					.insert(bookmarks)
					.values(rows.slice(i, i + CHUNK))
					.onConflictDoNothing({ target: bookmarks.url })
					.returning({ id: bookmarks.id });
				imported += inserted.length;
			}

			return {
				found: parsed.found,
				imported,
				// Already on the board, plus repeats within the file itself.
				duplicates: rows.length - imported + parsed.duplicates,
				invalid: parsed.invalid,
			};
		}),
	);
