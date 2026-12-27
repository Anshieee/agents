export type HintShell = "posix" | "cmd" | "powershell";

const BARE_POSIX = /^[a-zA-Z0-9_./-]+$/;
const BARE_WINDOWS = /^[a-zA-Z0-9_./\\:-]+$/;

/** The shell that will receive the printed hint, inferred from the platform and environment. */
export function hintShell(
	platform: NodeJS.Platform = process.platform,
	env: Readonly<Record<string, string | undefined>> = process.env,
): HintShell {
	if (platform !== "win32") return "posix";
	// Git Bash and MSYS set SHELL and take POSIX quoting.
	if (env.SHELL !== undefined && env.SHELL !== "") return "posix";
	// PowerShell adds its user and versioned module folders to PSModulePath at startup, so it
	// carries more entries than the single system path that cmd.exe inherits.
	const modulePaths = (env.PSModulePath ?? "").split(";").filter((path) => path.trim() !== "");
	return modulePaths.length > 1 ? "powershell" : "cmd";
}

export function directoryFlag(dir: string, shell: HintShell = hintShell()): string {
	const value = quote(dir, shell);
	return dir.startsWith("-") ? ` --dir=${value}` : ` --dir ${value}`;
}

function quote(dir: string, shell: HintShell): string {
	if (shell === "posix") {
		return BARE_POSIX.test(dir) ? dir : `'${dir.replaceAll("'", "'\\''")}'`;
	}
	if (shell === "powershell") {
		return BARE_WINDOWS.test(dir)
			? dir
			: `'${dir.replace(/['\u2018-\u201B]/g, (ch) => ch + ch)}'`;
	}
	// Windows file names cannot contain double quotes, but escape any anyway for argv parsing.
	// Trailing backslashes would escape the closing quote, so double only that final run.
	// Escape % outside double quotes with ^% so cmd does not expand environment variables.
	if (BARE_WINDOWS.test(dir)) return dir;
	const parts = dir.split("%").map((part, idx, arr) => {
		if (part === "") return "";
		const escaped = part.replaceAll('"', '\\"');
		const finalPart =
			idx === arr.length - 1 ? escaped.replace(/\\+$/, (run) => run + run) : escaped;
		return `"${finalPart}"`;
	});
	return parts.filter((p, idx) => p !== "" || (idx > 0 && idx < parts.length)).join("^%");
}
