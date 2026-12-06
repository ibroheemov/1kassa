// npm run clean:temp — empties render temp folders (renders copy public/ into a temp dir and can fill the disk).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TMP } from "./_common.mjs";

let freed = 0;
const size = (p) => {
  try {
    const st = fs.statSync(p);
    if (!st.isDirectory()) return st.size;
    return fs.readdirSync(p).reduce((n, f) => n + size(path.join(p, f)), 0);
  } catch {
    return 0;
  }
};
const remove = (p) => {
  freed += size(p);
  fs.rmSync(p, { recursive: true, force: true });
};

if (fs.existsSync(TMP)) remove(TMP);
const sys = os.tmpdir();
const hourAgo = Date.now() - 60 * 60 * 1000;
for (const name of fs.readdirSync(sys)) {
  if (!/^(remotion|react-motion|remotion-v\d)/i.test(name)) continue;
  const p = path.join(sys, name);
  try {
    if (fs.statSync(p).mtimeMs < hourAgo) remove(p);
  } catch {
    /* in use or gone */
  }
}
console.log(`Freed ${(freed / 1024 / 1024).toFixed(1)} MB of render temp files.`);
