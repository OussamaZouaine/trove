// CONCEPT: `src/start.ts` holds middleware that runs on EVERY request before
// routing, server functions and API routes included. (Next.js equivalent:
// `middleware.ts`.)
import {
	createCsrfMiddleware,
	createMiddleware,
	createStart,
} from "@tanstack/react-start";

// Start adds this by itself only while there is no `start.ts`, so it has to be
// listed here. It refuses server function calls coming from another site.
const csrf = createCsrfMiddleware({
	filter: (ctx) => ctx.handlerType === "serverFn",
});

// Nothing upstream limits a request's size, and the framework reads the whole
// body into memory before any handler can check who is asking. The largest real
// one is an import file (20 million characters, more bytes in other alphabets).
const MAX_BODY_BYTES = 40 * 1024 * 1024;

const bodyLimit = createMiddleware().server(({ request, next }) => {
	// Without a declared length the size is unknown until it is all read.
	// Browsers and the extension always declare it.
	if (request.headers.has("transfer-encoding")) {
		return new Response("Length required", { status: 411 });
	}
	if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
		return new Response("Request too large", { status: 413 });
	}
	return next();
});

export const startInstance = createStart(() => ({
	requestMiddleware: [bodyLimit, csrf],
}));
