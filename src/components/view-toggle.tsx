import { LayoutGrid, List } from "lucide-react";

export type View = "grid" | "list";

// The Grid | List switch from the board toolbar. It is a controlled component:
// it only reports the click (`onChange`); the route decides what to do, which
// here means writing `?view=` to the URL so the choice survives a refresh and
// can be shared.
//
// Two buttons with `aria-pressed` (rather than radio inputs) because that is
// the standard pattern for a small segmented toggle: screen readers announce
// "Grid view, pressed".
export function ViewToggle({
	value,
	onChange,
}: {
	value: View;
	onChange: (next: View) => void;
}) {
	return (
		// Muted track with a white "thumb" on the active option, 44px tall to
		// match the filter pills and the Select button next to it.
		// A <fieldset> is the semantic "group of related controls"; its (hidden)
		// <legend> gives the group its accessible name.
		<fieldset className="inline-flex h-11 items-center gap-0.5 rounded-full bg-muted p-[3px]">
			<legend className="sr-only">Layout</legend>
			<ToggleButton
				label="Grid view"
				active={value === "grid"}
				onClick={() => onChange("grid")}
			>
				<LayoutGrid aria-hidden="true" />
			</ToggleButton>
			<ToggleButton
				label="List view"
				active={value === "list"}
				onClick={() => onChange("list")}
			>
				<List aria-hidden="true" />
			</ToggleButton>
		</fieldset>
	);
}

function ToggleButton({
	label,
	active,
	onClick,
	children,
}: {
	label: string;
	active: boolean;
	onClick: () => void;
	children: React.ReactNode;
}) {
	return (
		<button
			type="button"
			aria-label={label}
			aria-pressed={active}
			onClick={onClick}
			className="flex size-[38px] items-center justify-center rounded-full border border-transparent text-muted-foreground transition-colors hover:text-foreground aria-pressed:border-border aria-pressed:bg-background aria-pressed:text-foreground [&_svg]:size-4"
		>
			{children}
		</button>
	);
}
