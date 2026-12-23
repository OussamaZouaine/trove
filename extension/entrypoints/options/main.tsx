// Options page entry. WXT reads `entrypoints/options/` as the options page and
// points the manifest at it (`options_ui.page` in Chrome, `options_ui` with
// `open_in_tab` in Firefox).
//
// Three steps and one button: Connect tries the token against the server and
// stores it only if that works, so a saved setup is always a working one.
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../assets/styles.css";
import {
	HomeSticker,
	KeySticker,
	SparkSticker,
} from "../../components/stickers";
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
	const [busy, setBusy] = useState(false);
	const [advanced, setAdvanced] = useState(false);

	useEffect(() => {
		let cancelled = false;
		void getConfig().then((config) => {
			if (cancelled) return;
			setBaseUrl(config.baseUrl || DEFAULT_BASE_URL);
			setToken(config.token);
			setAdvanced(config.baseUrl !== DEFAULT_BASE_URL);
		});
		return () => {
			cancelled = true;
		};
	}, []);

	async function connect(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();

		let server: string;
		try {
			server = normalizeBaseUrl(baseUrl);
		} catch {
			setAdvanced(true);
			setStatus({ text: "Enter a valid http(s) server URL.", kind: "error" });
			return;
		}

		const value = token.trim();
		if (!value.startsWith("trove_")) {
			setStatus({
				text: "That does not look like a Trove token.",
				kind: "error",
			});
			return;
		}

		setBusy(true);
		setStatus({ text: "Checking...", kind: "" });
		const result = await fetchCollections(server, value);
		setBusy(false);

		if (!result.ok) {
			setStatus({
				text:
					result.status === 401
						? "Token rejected. Create a new one in Trove."
						: result.error,
				kind: "error",
			});
			return;
		}

		await saveConfig(server, value);
		setBaseUrl(server);
		setToken(value);
		const count = result.data.collections.length;
		setStatus({
			text: `Connected! ${count} collection${count === 1 ? "" : "s"} found. Press Alt+Shift+S on any page to save it.`,
			kind: "success",
		});
	}

	return (
		<main className="mx-auto flex w-full max-w-lg flex-col gap-3 px-5 py-10">
			<header className="mb-4 flex items-center gap-3">
				<img
					className="size-14 shrink-0 -rotate-8"
					src="/trove-mark.svg"
					alt=""
					width={56}
					height={56}
				/>
				<h1 className="font-display text-4xl font-black tracking-tight">
					trove
				</h1>
			</header>

			<Step art={<HomeSticker className="size-12" />} title="1. Open Trove">
				<p className="text-sm text-muted-foreground">
					Go to Settings → Browser extension and create a token.
				</p>
				<a
					className="w-fit text-sm font-semibold text-brand hover:underline"
					href={`${baseUrl || DEFAULT_BASE_URL}/settings`}
					target="_blank"
					rel="noreferrer"
				>
					Open Trove settings
				</a>
			</Step>

			<form className="flex flex-col gap-3" noValidate onSubmit={connect}>
				<Step
					art={<KeySticker className="size-12" />}
					title="2. Paste your token"
				>
					<Label htmlFor="token" className="sr-only">
						Token
					</Label>
					<Input
						id="token"
						type="password"
						className="h-11"
						value={token}
						onChange={(event) => setToken(event.target.value)}
						placeholder="trove_..."
						autoComplete="off"
						spellCheck={false}
					/>
					<p className="text-xs text-muted-foreground">
						It can save links and manage collections. Treat it like a password.
					</p>
				</Step>

				<Step art={<SparkSticker className="size-12" />} title="3. Connect">
					<p className="text-sm text-muted-foreground">
						We check the token first, then keep it in this browser.
					</p>
					<details
						open={advanced}
						onToggle={(event) => setAdvanced(event.currentTarget.open)}
					>
						<summary className="cursor-pointer text-xs font-semibold text-muted-foreground">
							Advanced
						</summary>
						<div className="mt-2 flex flex-col gap-1.5">
							<Label htmlFor="base-url">Server URL</Label>
							<Input
								id="base-url"
								type="url"
								className="h-11"
								value={baseUrl}
								onChange={(event) => setBaseUrl(event.target.value)}
								placeholder={DEFAULT_BASE_URL}
								autoComplete="off"
								spellCheck={false}
							/>
						</div>
					</details>
				</Step>

				<Button type="submit" className="h-12 w-full font-bold" disabled={busy}>
					{busy ? "Connecting..." : "Connect"}
				</Button>
				<p
					role="status"
					aria-live="polite"
					className={cn(
						"min-h-5 text-center text-sm",
						status.kind === "success" && "font-semibold text-mint",
						status.kind === "error" && "text-destructive",
					)}
				>
					{status.text}
				</p>
			</form>
		</main>
	);
}

function Step({
	art,
	title,
	children,
}: {
	art: ReactNode;
	title: string;
	children: ReactNode;
}) {
	return (
		<section className="flex gap-4 rounded-[26px] bg-card p-5 shadow-sm ring-1 ring-border">
			<div className="shrink-0 -rotate-8">{art}</div>
			<div className="flex min-w-0 flex-1 flex-col gap-2">
				<h2 className="font-display text-lg font-black tracking-tight">
					{title}
				</h2>
				{children}
			</div>
		</section>
	);
}

applySystemTheme();
createRoot(document.getElementById("root")!).render(<Options />);
