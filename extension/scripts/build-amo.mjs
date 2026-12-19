// Single build entry point for AMO source review: installs dependencies and
// rebuilds the Firefox upload zip. Uses only Node built-ins so it works before
// node_modules exists.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const npm = process.platform === "win32" ? "npm.cmd" : "npm";

function run(args) {
	// `npm run build:amo` exposes npm-cli.js here; running it with Node avoids
	// Windows `.cmd` shell quirks.
	const npmCli = process.env.npm_execpath;
	const result = npmCli
		? spawnSync(process.execPath, [npmCli, ...args], { stdio: "inherit" })
		: spawnSync(npm, args, {
				stdio: "inherit",
				shell: process.platform === "win32",
			});
	if (result.error) throw result.error;
	if (result.status !== 0) process.exit(result.status ?? 1);
}

run([
	existsSync("package-lock.json") ? "ci" : "install",
	"--no-audit",
	"--no-fund",
]);
run(["run", "zip:firefox"]);
