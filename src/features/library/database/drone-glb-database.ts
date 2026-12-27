export const DRONE_GLB_DB_NAME = "skytrack-mission-studio-drone-glb-v1";
export const DRONE_GLB_DB_VERSION = 1;
export const DRONE_GLB_STORE_NAME = "drone_glb_assets";

let cachedDb: IDBDatabase | null = null;
let dbOpeningPromise: Promise<IDBDatabase> | null = null;

function getIndexedDBFactory(): IDBFactory {
  const factory =
    typeof window !== "undefined" && window.indexedDB
      ? window.indexedDB
      : typeof globalThis !== "undefined"
        ? globalThis.indexedDB
        : null;
  if (!factory) {
    throw new Error("IndexedDB storage is not available or is disabled in this environment.");
  }
  return factory;
}

export function closeDroneGlbDatabase(): void {
  if (cachedDb) {
    try {
      cachedDb.close();
    } catch {
      // Ignore errors on close
    }
    cachedDb = null;
  }
  dbOpeningPromise = null;
}

function openDatabase(): Promise<IDBDatabase> {
  if (cachedDb) return Promise.resolve(cachedDb);
  if (dbOpeningPromise) return dbOpeningPromise;

  const openingPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let wasBlocked = false;
    const clearOpening = () => {
      if (dbOpeningPromise === openingPromise) dbOpeningPromise = null;
    };
    let factory: IDBFactory;
    try {
      factory = getIndexedDBFactory();
    } catch (error) {
      dbOpeningPromise = null;
      reject(error);
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = factory.open(DRONE_GLB_DB_NAME, DRONE_GLB_DB_VERSION);
    } catch (error) {
      dbOpeningPromise = null;
      const message = error instanceof Error ? error.message : String(error);
      reject(new Error(`Failed to initiate opening IndexedDB "${DRONE_GLB_DB_NAME}": ${message}`));
      return;
    }

    request.onblocked = () => {
      wasBlocked = true;
      clearOpening();
      reject(
        new Error(
          `IndexedDB "${DRONE_GLB_DB_NAME}" open operation is blocked. Please close other open tabs using this application.`,
        ),
      );
    };
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DRONE_GLB_STORE_NAME)) {
        db.createObjectStore(DRONE_GLB_STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (wasBlocked) {
        db.close();
        clearOpening();
        return;
      }
      cachedDb = db;
      db.onversionchange = closeDroneGlbDatabase;
      db.onclose = () => {
        if (cachedDb === db) {
          cachedDb = null;
          dbOpeningPromise = null;
        }
      };
      resolve(db);
    };
    request.onerror = () => {
      clearOpening();
      reject(
        new Error(`Failed to open IndexedDB "${DRONE_GLB_DB_NAME}": ${request.error?.message || "Unknown open error"}`),
      );
    };
  });
  dbOpeningPromise = openingPromise;
  return openingPromise;
}

export async function withDroneGlbStore<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, transaction: IDBTransaction) => Promise<T>,
): Promise<T> {
  let db = await openDatabase();
  let transaction: IDBTransaction;
  try {
    transaction = db.transaction(DRONE_GLB_STORE_NAME, mode);
  } catch {
    closeDroneGlbDatabase();
    try {
      db = await openDatabase();
      transaction = db.transaction(DRONE_GLB_STORE_NAME, mode);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to open IndexedDB transaction on store "${DRONE_GLB_STORE_NAME}": ${message}`);
    }
  }

  const store = transaction.objectStore(DRONE_GLB_STORE_NAME);
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const succeed = (value: T) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    transaction.onerror = () =>
      fail(
        new Error(
          `IndexedDB transaction error on store "${DRONE_GLB_STORE_NAME}": ${transaction.error?.message || "Unknown transaction error"}`,
        ),
      );
    transaction.onabort = () =>
      fail(
        new Error(
          `IndexedDB transaction was aborted on store "${DRONE_GLB_STORE_NAME}": ${transaction.error?.message || "Transaction aborted"}`,
        ),
      );

    let actionPromise: Promise<T>;
    try {
      actionPromise = action(store, transaction);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        transaction.abort();
      } catch {
        // Ignore secondary abort failure
      }
      fail(new Error(`Operation failed on store "${DRONE_GLB_STORE_NAME}": ${message}`));
      return;
    }

    actionPromise
      .then((value) => {
        transaction.oncomplete = () => succeed(value);
      })
      .catch((error: unknown) => {
        try {
          transaction.abort();
        } catch {
          // Ignore secondary abort failure
        }
        fail(error instanceof Error ? error : new Error(String(error)));
      });
  });
}
