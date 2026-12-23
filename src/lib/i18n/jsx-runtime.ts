// Set as "jsxImportSource" in tsconfig.json: React's own JSX functions, with the words translated on the way in.
import * as base from "react/jsx-runtime";
import type { ElementType, Key } from "react";
import { localize } from "./runtime";

export type { JSX } from "react/jsx-runtime";
export const Fragment = base.Fragment;

export function jsx(type: ElementType, props: unknown, key?: Key) {
  return base.jsx(type, localize(type, props), key);
}

export function jsxs(type: ElementType, props: unknown, key?: Key) {
  return base.jsxs(type, localize(type, props), key);
}
