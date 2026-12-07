// Shared helpers for the studio scripts. Rendering always uses a fixed port (3150) so it never clashes
// with Remotion Studio (3000), and a temp folder inside the project (out/.tmp) that is deleted afterwards,
// because every render copies public/ into the temp folder.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TMP = path.join(ROOT, "out", ".tmp");
export const PORT = "3150";

export const run = (cmd, args, opts = {}) => {
  const res = spawnSync(cmd, args, { stdio: "inherit", cwd: ROOT, ...opts });
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} exited with ${res.status}`);
  }
  return res;
};

export const capture = (cmd, args) => {
  const res = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8" });
  return { code: res.status, out: (res.stdout || "") + (res.stderr || "") };
};

// Browser: Remotion downloads its own headless shell (the right choice on a normal computer).
// Where that download is blocked (the Claude Code cloud sandbox), set BROWSER_EXECUTABLE, or the
// sandbox's pre-installed headless shell is picked up automatically. Never point this at a full
// desktop Chrome/Edge (on some Windows setups each headless launch counts as a failed sign-in).
const CLOUD_SHELL = "/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell";
export const browserArgs = () => {
  const exe = process.env.BROWSER_EXECUTABLE || (fs.existsSync(CLOUD_SHELL) ? CLOUD_SHELL : "");
  return exe ? [`--browser-executable=${exe}`] : [];
};

// Run remotion with the project's temp folder, then remove it.
export const remotion = (args) => {
  fs.mkdirSync(TMP, { recursive: true });
  try {
    run("npx", ["remotion", ...args, ...browserArgs(), `--port=${PORT}`], { env: { ...process.env, TMPDIR: TMP, TEMP: TMP, TMP } });
  } finally {
    fs.rmSync(TMP, { recursive: true, force: true });
  }
};

export const flag = (argv, name) => argv.includes(`--${name}`);
export const option = (argv, name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
export const positional = (argv) => argv.filter((a) => !a.startsWith("--"));
