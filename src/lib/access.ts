// Limits and messages shared by the server and the pages.

// Summaries a friend may ask for per UTC day. The owner has no limit.
export const AI_DAILY_LIMIT = 30;

// Better Auth sends a refused Google sign-in back as `/sign-in?error=<code>`.
export const SIGN_IN_ERRORS: Record<string, string> = {
	not_invited: "This Google account isn't invited.",
	blocked: "This account is blocked.",
};
