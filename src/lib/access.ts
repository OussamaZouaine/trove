// Limits and messages shared by the server and the pages.

// Summaries a friend may ask for per UTC day, until the owner changes it on the
// admin page. The owner has no limit.
export const AI_DAILY_LIMIT = 30;
export const MAX_AI_DAILY_LIMIT = 1000;

// Better Auth sends a refused Google sign-in back as `/sign-in?error=<code>`.
export const SIGN_IN_ERRORS: Record<string, string> = {
	not_invited: "This Google account isn't invited.",
	blocked: "This account is blocked.",
};
