import { supabase } from "./supabase";
import {
  addPendingSale,
  getPendingSales,
  removePendingSale,
  updatePendingSale,
} from "./offlineStore";
import { formatProductName } from "./money";

const activeSyncs = new Map();

function isNetworkError(error) {
  return (
    !navigator.onLine ||
    error instanceof TypeError ||
    error?.status === 0 ||
    /failed to fetch|network|offline|connection/i.test(error?.message || "")
  );
}

function rpcArguments(sale) {
  return {
    p_client_sale_id: sale.client_sale_id,
    p_product_id: sale.product_id,
    p_quantity: sale.quantity,
    p_sold_price: sale.sold_price,
    p_buying_price_at_sale: sale.buying_price_at_sale,
    p_label: sale.label,
    p_sold_at: sale.sold_at,
  };
}

export async function submitSale(userId, product, quantity, soldPrice) {
  const sale = {
    userId,
    client_sale_id: crypto.randomUUID(),
    product_id: product.id,
    label: formatProductName(product),
    quantity,
    sold_price: soldPrice,
    buying_price_at_sale: product.buying_price,
    sold_at: new Date().toISOString(),
  };

  if (!navigator.onLine) {
    await addPendingSale(sale);
    return { queued: true };
  }

  try {
    const { error } = await supabase.rpc("record_sale", rpcArguments(sale));
    if (!error) return { queued: false };
    if (!isNetworkError(error)) throw error;
  } catch (error) {
    if (!isNetworkError(error)) throw error;
  }

  await addPendingSale(sale);
  return { queued: true };
}

export function syncPendingSales(userId, { retryFailed = false } = {}) {
  if (activeSyncs.has(userId)) return activeSyncs.get(userId);
  if (!navigator.onLine) return Promise.resolve({ synced: 0, failed: 0, offline: true });

  const syncPromise = (async () => {
    const sales = await getPendingSales(userId);
    const toSync = sales.filter(
      (sale) => sale.status === "queued" || (retryFailed && sale.status === "failed"),
    );
    let synced = 0;
    let failed = 0;

    for (const sale of toSync) {
      if (!navigator.onLine) break;
      try {
        const { error } = await supabase.rpc("record_sale", rpcArguments(sale));
        if (error) throw error;
        await removePendingSale(userId, sale.client_sale_id);
        synced += 1;
      } catch (error) {
        const networkFailure = isNetworkError(error);
        await updatePendingSale(userId, sale.client_sale_id, {
          status: networkFailure ? "queued" : "failed",
          last_error: error.message || "Sale could not be synchronized.",
        });
        failed += 1;
        if (networkFailure) break;
      }
    }

    return { synced, failed, offline: !navigator.onLine };
  })().finally(() => {
    activeSyncs.delete(userId);
  });

  activeSyncs.set(userId, syncPromise);
  return syncPromise;
}
