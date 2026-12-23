import { readFileSync } from "node:fs";

let version: string | undefined;

/** The build this server runs, from the id `next build` writes. "dev" when there is no build to read. */
export function appVersion() {
  if (version === undefined) {
    try {
      version = readFileSync(".next/BUILD_ID", "utf8").trim();
    } catch {
      version = "dev";
    }
  }
  return version;
}
