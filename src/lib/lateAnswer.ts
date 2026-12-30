// What the server's answer to a queued sale means. A sale leaves the device only on a clear yes: after a lost domain
// or behind a café's sign-in page, something else may answer in the server's place, even with 200.

export type Verdict =
  | { kind: "sent" }
  /** The server wasn't reached; the same goes for the sales behind this one. */
  | { kind: "unreached" }
  /** The server tripped over this sale; it is tried again later, after the others. */
  | { kind: "failed" }
  /** Nobody's sales can go until someone signs in, or pays. */
  | { kind: "paused"; why: "signin" | "readOnly" }
  /** A real no, with the reason to show. */
  | { kind: "refused"; reason: string };

/** Statuses a proxy gives when the app behind it is down. */
export const isGatewayDown = (status: number) => status === 502 || status === 503 || status === 504;

export function judgeLateAnswer(id: string, status: number, body: unknown): Verdict {
  const data = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (isGatewayDown(status)) return { kind: "unreached" };
  if (status >= 500) return { kind: "failed" };
  if (status >= 200 && status < 300) return data.ok === true && data.saleId === id ? { kind: "sent" } : { kind: "unreached" };
  if (typeof data.error !== "string") return { kind: "unreached" };
  if (status === 401) return { kind: "paused", why: "signin" };
  if (status === 402) return { kind: "paused", why: "readOnly" };
  return { kind: "refused", reason: data.error };
}
