const DATABASE_NAME = "nexora-offline";
const DATABASE_VERSION = 1;
const MAX_CACHED_SALES = 5000;
const UPDATED_EVENT = "nexora:offline-sales-updated";

function openDatabase() {
  if (!("indexedDB" in window)) {
    return Promise.reject(new Error("This browser does not support offline storage."));
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("products")) {
        const store = database.createObjectStore("products", { keyPath: "key" });
        store.createIndex("userId", "userId", { unique: false });
      }
      if (!database.objectStoreNames.contains("sales")) {
        const store = database.createObjectStore("sales", { keyPath: "key" });
        store.createIndex("userId", "userId", { unique: false });
      }
      if (!database.objectStoreNames.contains("pendingSales")) {
        const store = database.createObjectStore("pendingSales", {
          keyPath: "client_sale_id",
        });
        store.createIndex("userId", "userId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open offline storage."));
    request.onblocked = () => reject(new Error("Offline storage is blocked by another app tab."));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error || new Error("Offline storage transaction failed."));
    transaction.onabort = () =>
      reject(transaction.error || new Error("Offline storage transaction was cancelled."));
  });
}

function getUserRecords(store, userId) {
  return new Promise((resolve, reject) => {
    const request = store.index("userId").getAll(IDBKeyRange.only(userId));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not read offline data."));
  });
}

function notifyPendingSalesChanged(userId, shouldSync = false) {
  window.dispatchEvent(
    new CustomEvent(UPDATED_EVENT, { detail: { userId, shouldSync } }),
  );
}

export async function cacheProducts(userId, products) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction("products", "readwrite");
    const store = transaction.objectStore("products");
    const existing = await getUserRecords(store, userId);
    existing.forEach((product) => store.delete(product.key));
    products.forEach((product) => {
      store.put({ ...product, key: `${userId}:${product.id}`, userId });
    });
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function getCachedProducts(userId) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction("products", "readonly");
    const products = await getUserRecords(transaction.objectStore("products"), userId);
    await transactionDone(transaction);
    return products.map((product) => {
      const cachedProduct = { ...product };
      delete cachedProduct.key;
      delete cachedProduct.userId;
      return cachedProduct;
    });
  } finally {
    database.close();
  }
}

export async function cacheSales(userId, sales) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction("sales", "readwrite");
    const store = transaction.objectStore("sales");
    const existing = await getUserRecords(store, userId);
    existing.forEach((sale) => store.delete(sale.key));
    sales.slice(0, MAX_CACHED_SALES).forEach((sale) => {
      store.put({ ...sale, key: `${userId}:${sale.id}`, userId });
    });
    await transactionDone(transaction);
  } finally {
    database.close();
  }
}

export async function getCachedSales(userId) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction("sales", "readonly");
    const sales = await getUserRecords(transaction.objectStore("sales"), userId);
    await transactionDone(transaction);
    return sales
      .map((sale) => {
        const cachedSale = { ...sale };
        delete cachedSale.key;
        delete cachedSale.userId;
        return cachedSale;
      })
      .sort((left, right) => new Date(right.sold_at) - new Date(left.sold_at));
  } finally {
    database.close();
  }
}

export async function addPendingSale(sale) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction("pendingSales", "readwrite");
    transaction.objectStore("pendingSales").put({
      ...sale,
      status: "queued",
      last_error: null,
    });
    await transactionDone(transaction);
  } finally {
    database.close();
  }
  notifyPendingSalesChanged(sale.userId, true);
}

export async function getPendingSales(userId) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction("pendingSales", "readonly");
    const sales = await getUserRecords(transaction.objectStore("pendingSales"), userId);
    await transactionDone(transaction);
    return sales.sort((left, right) => new Date(left.sold_at) - new Date(right.sold_at));
  } finally {
    database.close();
  }
}

export async function updatePendingSale(userId, clientSaleId, changes) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction("pendingSales", "readwrite");
    const store = transaction.objectStore("pendingSales");
    const sale = await new Promise((resolve, reject) => {
      const request = store.get(clientSaleId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not update pending sale."));
    });
    if (sale?.userId === userId) store.put({ ...sale, ...changes });
    await transactionDone(transaction);
  } finally {
    database.close();
  }
  notifyPendingSalesChanged(userId);
}

export async function removePendingSale(userId, clientSaleId) {
  const database = await openDatabase();
  try {
    const transaction = database.transaction("pendingSales", "readwrite");
    const store = transaction.objectStore("pendingSales");
    const sale = await new Promise((resolve, reject) => {
      const request = store.get(clientSaleId);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Could not remove pending sale."));
    });
    if (sale?.userId === userId) store.delete(clientSaleId);
    await transactionDone(transaction);
  } finally {
    database.close();
  }
  notifyPendingSalesChanged(userId);
}

export function subscribeToPendingSales(listener) {
  const handler = (event) => listener(event.detail);
  window.addEventListener(UPDATED_EVENT, handler);
  return () => window.removeEventListener(UPDATED_EVENT, handler);
}

export function mergePendingSales(sales, pendingSales) {
  const serverSaleIds = new Set(
    sales.map((sale) => sale.client_sale_id).filter(Boolean),
  );
  const pendingRows = pendingSales
    .filter((sale) => !serverSaleIds.has(sale.client_sale_id))
    .map((sale) => ({
      ...sale,
      id: `pending:${sale.client_sale_id}`,
      sync_status: sale.status,
    }));
  return [...sales, ...pendingRows].sort(
    (left, right) => new Date(right.sold_at) - new Date(left.sold_at),
  );
}
