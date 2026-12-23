import * as base from "react/jsx-dev-runtime";
import type { ElementType, Key } from "react";
import { localize } from "./runtime";

export type { JSX } from "react/jsx-runtime";
export const Fragment = base.Fragment;

type DevJsx = (type: ElementType, props: unknown, key: Key | undefined, ...rest: unknown[]) => unknown;

export function jsxDEV(type: ElementType, props: unknown, key: Key | undefined, ...rest: unknown[]) {
  return (base.jsxDEV as unknown as DevJsx)(type, localize(type, props), key, ...rest);
}
