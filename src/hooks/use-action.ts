import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

// Runs a server function, then `router.invalidate()` (Next.js:
// `router.refresh()`) so the loader reads the new state.
export function useAction() {
	const router = useRouter();
	const [busy, setBusy] = useState(false);
	async function run(work: () => Promise<unknown>) {
		setBusy(true);
		try {
			await work();
			await router.invalidate();
			return true;
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "That didn't work");
			return false;
		} finally {
			setBusy(false);
		}
	}
	return { busy, run };
}
