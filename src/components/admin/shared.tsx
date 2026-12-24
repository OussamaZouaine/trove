// Bits the admin page's cards share.
import { useRouter } from "@tanstack/react-router";
import { Minus, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "#/components/ui/button";
import { MAX_AI_DAILY_LIMIT } from "#/lib/access";

// UTC and a fixed locale, so the server and the browser print the same text.
export const longDay = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});
export const shortDay = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
});

export const number = (value: number) => value.toLocaleString("en-US");

export const cardTitle = "font-display text-lg font-black";

// A person keeps one colour everywhere on the page. Only three colours stay
// tellable apart, so everyone after the third shares the grey.
const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];
export const seriesColor = (index: number) =>
	SERIES[index] ?? "var(--muted-foreground)";

// Runs a server function, then reloads the page's data.
// CONCEPT: `router.invalidate()` re-runs the loaders (Next's `router.refresh()`).
export function useAction() {
	const router = useRouter();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	async function run(action: () => Promise<unknown>) {
		setBusy(true);
		setError("");
		try {
			await action();
			await router.invalidate();
			return true;
		} catch (e) {
			setError(e instanceof Error ? e.message : "Something went wrong");
			return false;
		} finally {
			setBusy(false);
		}
	}

	return { busy, error, run };
}

export function ErrorText({ children }: { children: string }) {
	if (!children) return null;
	return (
		<p role="alert" className="text-sm font-medium text-destructive">
			{children}
		</p>
	);
}

// Minus, a number you can type, plus. Clicking several times saves once, half a
// second after the last click.
export function AllowanceStepper({
	value,
	label,
	onSave,
}: {
	value: number;
	label: string;
	onSave: (value: number) => void;
}) {
	const [draft, setDraft] = useState(String(value));
	const [saved, setSaved] = useState(value);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	// The server's number changed (a save landed, or the default moved).
	if (saved !== value) {
		setSaved(value);
		setDraft(String(value));
	}

	const clamp = (n: number) =>
		Math.min(MAX_AI_DAILY_LIMIT, Math.max(0, Math.round(n)));

	function commit(text: string) {
		clearTimeout(timer.current);
		const next = text.trim() === "" ? Number.NaN : Number(text);
		if (!Number.isFinite(next)) return setDraft(String(value));
		setDraft(String(clamp(next)));
		if (clamp(next) !== value) onSave(clamp(next));
	}

	function step(by: number) {
		const next = String(clamp(Number(draft || value) + by));
		setDraft(next);
		clearTimeout(timer.current);
		timer.current = setTimeout(() => commit(next), 500);
	}

	const button = (by: number) => (
		<Button
			type="button"
			variant="secondary"
			size="icon-lg"
			className="size-11"
			aria-label={`${by < 0 ? "Lower" : "Raise"} ${label}`}
			disabled={Number(draft) === (by < 0 ? 0 : MAX_AI_DAILY_LIMIT)}
			onClick={() => step(by)}
		>
			{by < 0 ? <Minus aria-hidden="true" /> : <Plus aria-hidden="true" />}
		</Button>
	);

	return (
		<div className="flex items-center gap-1">
			{button(-5)}
			<input
				inputMode="numeric"
				aria-label={label}
				value={draft}
				onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
				onBlur={() => commit(draft)}
				onKeyDown={(e) => {
					if (e.key === "Enter") commit(draft);
				}}
				className="h-11 w-14 rounded-full bg-transparent text-center font-display text-xl font-black tabular-nums outline-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
			/>
			{button(5)}
		</div>
	);
}
