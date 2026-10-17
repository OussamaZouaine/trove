import type { z } from "zod";

// Server errors fall into two kinds, and the browser must only ever see one.
//
//  - UserError: an expected, user-caused problem ("You already saved this
//    link"). Its message was written to be read, so it is sent to the client.
//  - Anything else: a bug or an outage (database down, network failure). Its
//    message can contain internals such as SQL, table names or hostnames, and
//    TanStack Start serialises a thrown error's message to the browser, so we
//    log the real error on the server and send a generic one instead.
export class UserError extends Error {}

// Wraps a server function's handler body. Known errors pass through, unknown
// ones are logged here and replaced by a safe generic message.
export async function guard<T>(run: () => Promise<T>): Promise<T> {
	try {
		return await run();
	} catch (error) {
		if (error instanceof UserError) throw error;
		console.error("[server function failed]", error);
		throw new UserError("Something went wrong. Please try again.");
	}
}

// Validates untrusted input with a zod schema. `schema.parse()` would throw a
// ZodError whose message is a JSON dump of every issue; this throws the first
// issue's plain message as a UserError instead.
export function parseInput<S extends z.ZodType>(
	schema: S,
	input: unknown,
): z.output<S> {
	const result = schema.safeParse(input);
	if (!result.success) {
		throw new UserError(result.error.issues[0]?.message ?? "Invalid input");
	}
	return result.data;
}
