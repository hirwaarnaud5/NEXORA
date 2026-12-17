import { parsePositiveWholeNumber } from "./money";

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (quoted) throw new Error("The CSV contains an unfinished quoted field.");
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

export function parsePriceListCsv(text) {
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ""));
  if (rows.length < 2) throw new Error("The CSV has no product rows.");

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const required = ["category", "size", "density", "variant", "buying_price"];
  const positions = Object.fromEntries(required.map((name) => [name, headers.indexOf(name)]));
  const missing = required.filter((name) => positions[name] < 0);
  if (missing.length) {
    throw new Error(`Missing CSV column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.`);
  }

  const products = [];
  let skipped = 0;
  const errors = [];

  rows.slice(1).forEach((cells, index) => {
    const rowNumber = index + 2;
    const read = (name) => (cells[positions[name]] ?? "").trim();
    const category = read("category");
    const size = read("size");
    const density = read("density");
    const variant = read("variant");
    const buyingPriceText = read("buying_price");

    if ([category, size, density, variant, buyingPriceText].some((value) => value === "-")) {
      skipped += 1;
      return;
    }

    if (!category || !size) {
      errors.push(`Row ${rowNumber}: category and size are required.`);
      return;
    }

    try {
      products.push({
        category,
        size,
        density,
        variant,
        buying_price: parsePositiveWholeNumber(buyingPriceText, `Row ${rowNumber} buying price`),
      });
    } catch (error) {
      errors.push(`Row ${rowNumber}: ${error.message}`);
    }
  });

  if (errors.length) {
    throw new Error(`Please fix the CSV before importing:\n${errors.slice(0, 8).join("\n")}`);
  }
  if (!products.length) throw new Error("No valid products were found in this CSV.");

  const uniqueProducts = new Map();
  products.forEach((product) => {
    const key = [product.category, product.size, product.density, product.variant].join("\u0000");
    uniqueProducts.set(key, product);
  });

  return { products: [...uniqueProducts.values()], skipped };
}

export function downloadSalesCsv(sales) {
  const headers = [
    "sold_at",
    "product",
    "quantity",
    "sold_price",
    "buying_price_at_sale",
    "income",
    "cost",
    "profit",
    "sync_status",
  ];
  const escape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const rows = sales.map((sale) => [
    sale.sold_at,
    sale.label,
    sale.quantity,
    sale.sold_price,
    sale.buying_price_at_sale,
    sale.sold_price * sale.quantity,
    sale.buying_price_at_sale * sale.quantity,
    (sale.sold_price - sale.buying_price_at_sale) * sale.quantity,
    sale.sync_status || "synced",
  ]);
  const content = [headers, ...rows].map((row) => row.map(escape).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `nexora-sales-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
