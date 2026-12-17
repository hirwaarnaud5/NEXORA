import { supabase } from "./supabase";
import {
  cacheProducts,
  cacheSales,
  getCachedProducts,
  getCachedSales,
} from "./offlineStore";

function isNetworkUnavailable(error) {
  return (
    !navigator.onLine ||
    error instanceof TypeError ||
    error?.status === 0 ||
    /failed to fetch|network|offline|connection/i.test(error?.message || "")
  );
}

export async function loadProducts(userId) {
  const pageSize = 1000;
  const rows = [];

  try {
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .order("id")
        .range(offset, offset + pageSize - 1);

      if (error) throw error;
      rows.push(...data);
      if (data.length < pageSize) break;
    }
  } catch (error) {
    if (!isNetworkUnavailable(error)) throw error;
    const cachedProducts = await getCachedProducts(userId);
    if (cachedProducts.length) return cachedProducts;
    throw new Error(
      "You are offline and this device has no saved product catalogue yet.",
      { cause: error },
    );
  }

  await cacheProducts(userId, rows);
  return rows;
}

export async function loadAllSales(userId) {
  const pageSize = 1000;
  const rows = [];

  try {
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase
        .from("sales")
        .select("id, client_sale_id, product_id, label, quantity, sold_price, buying_price_at_sale, sold_at")
        .order("sold_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) throw error;
      rows.push(...data);
      if (data.length < pageSize) break;
    }
  } catch (error) {
    if (!isNetworkUnavailable(error)) throw error;
    return getCachedSales(userId);
  }

  await cacheSales(userId, rows);
  return rows;
}
