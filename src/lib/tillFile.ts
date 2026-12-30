import type { QueuedSale } from "./till";

// Unsent sales as a file: the way out when a device breaks down or the app has to move to another address. Each sale
// keeps its id, so sending from the file and from the device still saves it once.

const KIND = "1kassa-unsent-sales";

export function saveSalesFile(sales: QueuedSale[]) {
  const file = new Blob([JSON.stringify({ kind: KIND, version: 1, savedAt: new Date().toISOString(), sales }, null, 1)], {
    type: "application/json",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = `1kassa-savdolar-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** The sales in a file, or null when it isn't one of ours. The server checks each sale itself. */
export function readSalesFile(text: string): QueuedSale[] | null {
  try {
    const data = JSON.parse(text);
    if (data?.kind !== KIND || data.version !== 1 || !Array.isArray(data.sales)) return null;
    return data.sales.every((entry: QueuedSale) => typeof entry?.sale?.id === "string" && typeof entry.total === "number")
      ? data.sales
      : null;
  } catch {
    return null;
  }
}
