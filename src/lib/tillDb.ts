// The till's own database in the browser: the copy of the server's data, the sales waiting to be sent, and the cart
// being made while offline.

const DB = "savdo-till";
const VERSION = 2;
const STORES = ["copy", "queue", "cart"] as const;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Some browsers now and then never answer here, and signing in waits for this.
    setTimeout(() => reject(new Error("IndexedDB did not open")), 3000);
    const request = indexedDB.open(DB, VERSION);
    request.onupgradeneeded = () => {
      for (const name of STORES) if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
    };
    request.onsuccess = () => {
      // A newer version of the app in another tab must be able to upgrade the database.
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

/** Runs one request; resolves once it is really on disk, so that what was "saved" survives the power going out. */
export async function tillDb<T>(
  store: (typeof STORES)[number],
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(store, mode, { durability: "strict" });
      const request = work(tx.objectStore(store));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
