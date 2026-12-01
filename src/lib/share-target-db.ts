export interface SharedTargetPayload {
  title: string;
  text: string;
  url: string;
  files: File[];
  receivedAt: number;
}

const SHARE_DB_NAME = "goonj-share-db";
const SHARE_STORE_NAME = "shared";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function consumeSharedPayload(): Promise<SharedTargetPayload | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SHARE_STORE_NAME, "readwrite");
    const store = tx.objectStore(SHARE_STORE_NAME);
    const getReq = store.get("latest");
    getReq.onsuccess = () => {
      const result = (getReq.result as SharedTargetPayload | undefined) ?? null;
      if (result) {
        store.delete("latest");
      }
      resolve(result);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}
