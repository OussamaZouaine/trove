// Backfill smart summaries and tags for bookmarks that are still pending.
// Run it against the local database (`pnpm enrich`, optional `.env` key) or
// against production with the Railway DATABASE_URL proxy, like create-user:
//
//   pnpm enrich                          # next 20 pending bookmarks
//   pnpm enrich -- --limit=100 --all     # keep going until 100 are processed
//   pnpm enrich -- --retry-failed        # retry bookmarks that failed before
//   pnpm enrich -- --delay=6000          # longer pause if the free tier is strict
//
// Each item gets one Gemini call (YouTube videos go in as video input), so the
// script pauses between calls and stops cleanly when the rate limit is hit:
// the remaining rows stay 'pending' for the next run. It shares `enrichBatch`
// with the Settings button, so both paths validate, tag and save identically.
import { enrichBatch } from "#/server/enrich.server";

const args = process.argv.slice(2);
const hasFlag = (name: string) => args.includes(name);

// Accepts both `--limit=20` and `--limit 20` (pnpm passes arguments after `--`).
function option(name: string, fallback: string): string {
	const prefix = `${name}=`;
	const inline = args.find((arg) => arg.startsWith(prefix));
	if (inline) return inline.slice(prefix.length);
	const index = args.indexOf(name);
	const next = index >= 0 ? args[index + 1] : undefined;
	return next && !next.startsWith("--") ? next : fallback;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function positiveInt(value: string, fallback: number): number {
	const parsed = Number(value);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

async function main() {
	const all = hasFlag("--all");
	const retryFailed = hasFlag("--retry-failed");
	const limit = positiveInt(option("--limit", all ? "0" : "20"), 20);
	const delayMs = positiveInt(option("--delay", "4500"), 4500);

	let processed = 0;
	let enriched = 0;
	let failed = 0;

	while (all || processed < limit) {
		const remaining = all ? 5 : Math.min(5, limit - processed);
		if (remaining <= 0) break;

		const result = await enrichBatch({
			limit: remaining,
			// Only the first batch retries failed rows; later batches move on to
			// pending rows so one stubborn link isn't retried in a tight loop.
			retryFailed: retryFailed && processed === 0,
			delayMs,
		});

		if (result.missingKey) {
			console.log(
				"GEMINI_API_KEY is not set. Add it to .env (free key: https://aistudio.google.com/apikey) and run again.",
			);
			process.exitCode = 1;
			return;
		}

		const batchProcessed = result.enriched + result.failed;
		processed += batchProcessed;
		enriched += result.enriched;
		failed += result.failed;

		console.log(
			`Enriched ${result.enriched}, failed ${result.failed} (total this run: ${enriched + failed}${limit ? `/${limit}` : ""})`,
		);

		if (result.rateLimited) {
			console.log(
				"Gemini rate limit reached. The rest stay pending; wait a minute (or until the daily quota resets) and run again.",
			);
			return;
		}
		if (batchProcessed === 0) {
			console.log(
				retryFailed && processed === 0
					? "Nothing left to retry."
					: "Nothing pending.",
			);
			return;
		}

		// Pause between batches too, not just between items inside one batch.
		if (all || processed < limit) await sleep(delayMs);
	}

	console.log(
		`Done: ${enriched} enriched, ${failed} failed.${failed > 0 ? " Failed rows can be retried with --retry-failed." : ""}`,
	);
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	})
	// The database pool keeps the process alive, so end it explicitly.
	.finally(() => process.exit());
