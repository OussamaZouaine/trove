// Creates the owner's account, or resets its password. Run it yourself in a
// terminal (it asks for the password, which never goes in a file or argument):
//
//   pnpm create-user
//
// Why a script and not a sign-up page: public sign-up is switched off in
// `src/lib/auth.server.ts`, so the sign-up URL refuses everyone. This is the only way
// an account comes into existence, and it needs access to your database.
//
// Forgot the password? Run it again with the same email: it sets a new one.
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { auth } from "#/lib/auth.server";
import { getAccess, makeOwner } from "#/server/access.server";

// Prompts. Typed lines are queued as they arrive, so it works the same whether
// you type them or pipe them in (piped input can hit end-of-file before the
// later questions are asked). While `muted` is true the terminal does not echo
// what is typed, which is how the password stays off the screen.
let muted = false;
const output = new Writable({
	write(chunk, _encoding, done) {
		if (!muted) process.stdout.write(chunk);
		done();
	},
});
const rl = createInterface({ input: process.stdin, output, terminal: true });

const queued: string[] = [];
let waiting: ((line: string) => void) | null = null;
let closed = false;
rl.on("line", (line) => {
	if (waiting) {
		const give = waiting;
		waiting = null;
		give(line);
	} else queued.push(line);
});
rl.on("close", () => {
	closed = true;
	waiting?.("");
});

function ask(question: string, hidden = false): Promise<string> {
	process.stdout.write(question);
	muted = hidden;
	return new Promise((resolve) => {
		const finish = (line: string) => {
			muted = false;
			if (hidden) process.stdout.write("\n");
			resolve(line.trim());
		};
		const next = queued.shift();
		if (next !== undefined) finish(next);
		else if (closed) finish("");
		else waiting = finish;
	});
}

async function main() {
	// CONCEPT: `auth.$context` is Better Auth's internals (database adapter,
	// password hasher). We use them directly because the public sign-up API is
	// disabled on purpose; this is the same sequence the library uses itself.
	const ctx = await auth.$context;

	const email = (await ask("Email: ")).toLowerCase();
	if (!email) {
		throw new Error(
			"No input received. Run this in a terminal where you can type (not through a tool that has no keyboard).",
		);
	}
	if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("That is not an email.");

	const existing = await ctx.internalAdapter.findUserByEmail(email);
	// This script only ever touches the owner: friends join through an invite.
	if (existing && (await getAccess(existing.user.id))?.role !== "owner") {
		throw new Error("That account isn't the owner's. It signs in with Google.");
	}
	if (!existing && (await ctx.internalAdapter.countTotalUsers()) > 0) {
		throw new Error(
			"Accounts already exist. Only the first one is created here.",
		);
	}

	const password = await ask(
		existing ? "New password (min 8 characters): " : "Password (min 8 characters): ",
		true,
	);
	if (password.length < 8) throw new Error("Use at least 8 characters.");
	if (password !== (await ask("Repeat password: ", true))) {
		throw new Error("The passwords do not match.");
	}

	const hash = await ctx.password.hash(password);

	if (existing) {
		await ctx.internalAdapter.updatePassword(existing.user.id, hash);
		console.log(`Password updated for ${email}.`);
		return;
	}

	const name = (await ask("Name (shown in Settings): ")) || email.split("@")[0];
	// The second argument says where the user came from; "admin" means "created
	// by the operator, not through a sign-up form".
	const user = await ctx.internalAdapter.createUser(
		{ email, name, emailVerified: true },
		{ method: "admin" },
	);
	await makeOwner(user.id);
	// The password lives on a separate "credential" account row, as a hash.
	await ctx.internalAdapter.linkAccount({
		userId: user.id,
		providerId: "credential",
		accountId: user.id,
		password: hash,
	});
	console.log(`Account created for ${email}. You can sign in now.`);
}

main()
	.catch((error) => {
		console.error(error instanceof Error ? error.message : error);
		process.exitCode = 1;
	})
	// The database pool keeps the process alive, so end it explicitly.
	.finally(() => process.exit());
