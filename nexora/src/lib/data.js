import { supabase } from "./supabase";

export async function loadProducts() {
  const pageSize = 1000;
  const rows = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("id")
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function loadAllSales() {
  const pageSize = 1000;
  const rows = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("sales")
      .select("id, product_id, label, quantity, sold_price, buying_price_at_sale, sold_at")
      .order("sold_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}
