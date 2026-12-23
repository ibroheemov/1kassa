// The compiler falls back to createElement from here for `<div {...props} key={k}>`.
import { createElement as create, type Attributes, type ElementType, type ReactNode } from "react";
import { localize } from "./runtime";

export function createElement(type: ElementType, props?: Attributes | null, ...children: ReactNode[]) {
  const merged = children.length ? { ...props, children: children.length === 1 ? children[0] : children } : props;
  return create(type, localize(type, merged) as Attributes);
}
