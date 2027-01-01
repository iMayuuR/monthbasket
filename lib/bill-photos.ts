/**
 * Bill photos, kept in IndexedDB because a few would fill localStorage.
 * They stay on this device.
 */

export const BILL_PHOTOS_DB = "monthbasket-bill-images";
const STORE = "bills";

function openStore(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(BILL_PHOTOS_DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      const transaction = request.result.transaction(STORE, mode);
      transaction.oncomplete = () => request.result.close();
      resolve(transaction.objectStore(STORE));
    };
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const store = await openStore(mode);
  return new Promise((resolve, reject) => {
    const request = action(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export const saveBillPhotos = (billId: string, files: Blob[]) => run("readwrite", (store) => store.put(files, billId));

export const getBillPhotos = (billId: string) =>
  run<Blob[] | undefined>("readonly", (store) => store.get(billId)).then((files) => files ?? []);

export const deleteBillPhotos = (billId: string) => run("readwrite", (store) => store.delete(billId));
