// Export everything as a bookmarks file; `export.server.ts` builds it.
import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "./auth";
import { guard } from "./errors";
import { buildExport } from "./export.server";

// Returns the file's text; the browser turns it into a download (see
// settings.tsx).
export const exportBookmarks = createServerFn({ method: "GET" })
	.middleware([authMiddleware])
	.handler(({ context }) => guard(() => buildExport(context.user.id)));
