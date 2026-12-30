import type { DeviceCopy } from "./deviceCopy";
import type { DeviceRecords, RecordName } from "./deviceRecords";

// The device's copy travels in parts, each with its own hash, so a sale that changes the stock doesn't download every
// customer again. On the device the parts are put back together into one copy.

export const COPY_PARTS = {
  till: ["owner", "settings", "primaryColor", "readOnly", "shift", "drawerId"],
  products: ["products", "categories"],
  customers: ["customers"],
} as const satisfies Record<string, readonly (keyof DeviceCopy)[]>;

export type CopyPart = keyof typeof COPY_PARTS;
export type PartHashes = Record<CopyPart, string>;
export type CopyContent = Omit<DeviceCopy, "hash" | "parts" | "takenAt">;

export const PART_NAMES = Object.keys(COPY_PARTS) as CopyPart[];

export type RecordHashes = Partial<Record<RecordName, string>>;
/** For the other pages (lib/deviceRecords.ts); one that is missing this person may not see. */
export type RecordsAnswer = { [N in RecordName]?: { hash: string; data?: DeviceRecords[N] } };

/** The answer to `?parts=`; a part without `data` is the one the device already has. */
export type PartsAnswer = {
  parts: Record<CopyPart, { hash: string; data?: Partial<CopyContent> }>;
  records?: RecordsAnswer;
  hash: string;
  takenAt: string;
};

export const partOf = (content: CopyContent, part: CopyPart): Partial<CopyContent> =>
  Object.fromEntries(COPY_PARTS[part].map((field) => [field, content[field]]));

/** The hashes as they are asked with: "till.ab12,products.cd34"; "" when the device has nothing. */
export const writeKnown = (known: Partial<Record<string, string>> | undefined) =>
  Object.entries(known ?? {}).filter(([, hash]) => hash).map(([part, hash]) => `${part}.${hash}`).join();

export const readKnown = (text: string): Partial<Record<string, string>> =>
  Object.fromEntries(text.split(",").map((entry) => entry.split(".", 2)));

export function answerParts(copy: DeviceCopy & { parts: PartHashes }, known: Partial<Record<string, string>>): PartsAnswer {
  const parts = Object.fromEntries(
    PART_NAMES.map((part) => {
      const hash = copy.parts[part];
      return [part, known[part] === hash ? { hash } : { hash, data: partOf(copy, part) }];
    }),
  ) as PartsAnswer["parts"];
  return { parts, hash: copy.hash, takenAt: copy.takenAt };
}

/** The whole copy from the parts that came and those already here; null when one is missing. */
export function joinParts(answer: PartsAnswer, saved: DeviceCopy | null): DeviceCopy | null {
  const content: Partial<CopyContent> = {};
  const hashes = {} as PartHashes;
  for (const part of PART_NAMES) {
    const came = answer.parts[part];
    if (!came?.hash) return null;
    if (!came.data && saved?.parts?.[part] !== came.hash) return null;
    const from = came.data ?? partOf(saved!, part);
    if (COPY_PARTS[part].some((field) => from[field as keyof CopyContent] === undefined)) return null;
    Object.assign(content, from);
    hashes[part] = came.hash;
  }
  return { ...(content as CopyContent), hash: answer.hash, parts: hashes, takenAt: answer.takenAt };
}
