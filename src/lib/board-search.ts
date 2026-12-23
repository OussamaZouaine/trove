import { z } from "zod";

// What the URL of a board (home, or one collection) can hold.
//
// CONCEPT: validated search params. The filter lives in the URL (`?kind=video`)
// instead of in React state, so it survives a refresh, can be shared, and works
// with the back button. `validateSearch` parses and types it; `.catch(undefined)`
// turns junk such as `?kind=banana` into "no filter" instead of an error page.
// Next.js equivalent: `useSearchParams`, but typed and validated.
export const boardSearchSchema = z.object({
	kind: z.enum(["video", "link"]).optional().catch(undefined),
	// Grid or list. Not a loader dep: it only changes the drawing.
	view: z.enum(["grid", "list"]).optional().catch(undefined),
	// Search text. Capped like the server's own limit.
	q: z.string().max(100).optional().catch(undefined),
	// AI tags picked in the tag row (a bookmark must have all).
	tags: z
		.array(z.string().toLowerCase().max(30))
		.max(10)
		.optional()
		.catch(undefined),
});

export type BoardSearch = z.infer<typeof boardSearchSchema>;
