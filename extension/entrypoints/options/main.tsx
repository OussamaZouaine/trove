// Options page entry. WXT reads `entrypoints/options/` as the options page and
// points the manifest at it (`options_ui.page` in Chrome, `options_ui` with
// `open_in_tab` in Firefox).
//
// "Test connection" is the quick way to find out whether the token works before
// going back to the popup.
import { type FormEvent, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../assets/styles.css";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import {
	DEFAULT_BASE_URL,
	fetchCollections,
	getConfig,
	saveConfig,
} from "../../lib/api";
import { applySystemTheme } from "../../lib/theme";
import { cn } from "../../lib/utils";

type Status = { text: string; kind: "" | "success" | "error" };

// Accepts what people paste (".../" or a path) but stores one canonical form,
// so every request URL is built the same way.
function normalizeBaseUrl(value: string): string {
	const url = new URL(value.trim());
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		throw new Error("Use an http(s) address");
	}
	return url.origin + url.pathname.replace(/\/+$/, "");
}

function Options() {
	const [baseUrl, setBaseUrl] = useState("");
	const [token, setToken] = useState("");
	const [status, setStatus] = useState<Status>({ text: "", kind: "" });
	const [testing, setTesting] = useState(false);

	useEffect(() => {
		let cancelled = false;
		void getConfig().then((config) => {
			if (cancelled) return;
			setBaseUrl(config.baseUrl || DEFAULT_BASE_URL);
			setToken(config.token);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	async function testConnection(server: string, value: string) {
		setTesting(true);
		setStatus({ text: "Checking...", kind: "" });

		const result = await fetchCollections(server, value);
		if (!result.ok) {
			setStatus({
				text:
					result.status === 401
						? "Token rejected. Create a new one in Trove."
						: result.error,
				kind: "error",
			});
			setTesting(false);
			return;
		}

		const count = result.data.collections.length;
		setStatus({
			text: `Connected. ${count} collection${count === 1 ? "" : "s"} found.`,
			kind: "success",
		});
		setTesting(false);
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setStatus({ text: "", kind: "" });

		let normalized: string;
		try {
			normalized = normalizeBaseUrl(baseUrl);
		} catch {
			setStatus({
				text: "Enter a valid http(s) server URL.",
				kind: "error",
			});
			return;
		}

		const trimmedToken = token.trim();
		if (!trimmedToken.startsWith("trove_")) {
			setStatus({
				text: "That does not look like a Trove token.",
				kind: "error",
			});
			return;
		}

		await saveConfig(normalized, trimmedToken);
		setBaseUrl(normalized);
		setToken(trimmedToken);
		setStatus({ text: "Saved.", kind: "success" });
	}

	function handleTest() {
		setStatus({ text: "", kind: "" });

		let normalized: string;
		try {
			normalized = normalizeBaseUrl(baseUrl);
		} catch {
			setStatus({
				text: "Enter a valid http(s) server URL.",
				kind: "error",
			});
			return;
		}

		const trimmedToken = token.trim();
		if (!trimmedToken) {
			setStatus({ text: "Paste a token first.", kind: "error" });
			return;
		}

		void testConnection(normalized, trimmedToken);
	}

	return (
		<main className="mx-auto flex w-full max-w-lg flex-col px-5 py-10">
			<header className="mb-8 flex items-center gap-2.5">
				<img
					className="size-7 shrink-0"
					src="/trove-mark.svg"
					alt=""
					width={28}
					height={28}
				/>
				<h1 className="text-xl font-semibold tracking-tight">Trove</h1>
			</header>

			<p className="mb-1.5 text-base font-medium">
				Connect this browser to your Trove.
			</p>
			<p className="mb-6 text-sm leading-relaxed text-muted-foreground">
				In Trove, open <strong>Settings → Browser extension</strong>, create a
				token and paste it below. A token can save links and manage collections;
				treat it like a password.
			</p>

			<form
				id="form"
				className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5"
				onSubmit={handleSubmit}
			>
				<div className="flex flex-col gap-2">
					<Label htmlFor="base-url">Server URL</Label>
					<Input
						id="base-url"
						type="url"
						required
						value={baseUrl}
						onChange={(event) => setBaseUrl(event.target.value)}
						placeholder="https://trove.up.railway.app"
						autoComplete="off"
						spellCheck={false}
					/>
				</div>

				<div className="flex flex-col gap-2">
					<Label htmlFor="token">Token</Label>
					<Input
						id="token"
						type="password"
						required
						value={token}
						onChange={(event) => setToken(event.target.value)}
						placeholder="trove_..."
						autoComplete="off"
						spellCheck={false}
					/>
				</div>

				<div className="flex items-center gap-2">
					<Button id="save" type="submit">
						Save
					</Button>
					<Button
						id="test"
						type="button"
						variant="outline"
						disabled={testing}
						onClick={handleTest}
					>
						Test connection
					</Button>
				</div>
				<p
					id="status"
					role="status"
					aria-live="polite"
					className={cn(
						"-mt-2 min-h-[18px] text-xs",
						status.kind === "success" && "font-medium text-mint",
						status.kind === "error" && "text-destructive",
					)}
				>
					{status.text}
				</p>
			</form>
		</main>
	);
}

applySystemTheme();
createRoot(document.getElementById("root")!).render(<Options />);
