import type { Listing } from "./channel-listings";

export function checkListing(row: Listing) {
  const stock = row.availability?.trim().toLowerCase().replace(/_/g, " ") || "";
  const warnings: string[] = [];
  if (!row.title.trim()) warnings.push("Missing title");
  if (!row.price?.trim()) warnings.push("Missing price");
  else if (!/[0-9]/.test(row.price)) warnings.push("Check price");
  else if (!/[1-9]/.test(row.price)) warnings.push("Review zero price");
  if (!stock) warnings.push("Missing availability");
  else if (
    ![
      "in stock",
      "out of stock",
      "preorder",
      "available for order",
      "discontinued",
      "pending",
      "backorder",
    ].includes(stock)
  )
    warnings.push("Check availability");
  return { row, stock, warnings };
}

export function reportRows(rows: Listing[], query: string, filter: string) {
  const needle = query.trim().toLowerCase();
  const all = rows.map(checkListing);
  const visible = all.filter(
    ({ row, stock, warnings }) =>
      (!needle ||
        row.sku.toLowerCase().includes(needle) ||
        row.title.toLowerCase().includes(needle)) &&
      (filter === "all" ||
        (filter === "issues" ? warnings.length > 0 : stock === filter)),
  );
  return {
    visible,
    available: all.filter((r) => r.stock === "in stock").length,
    sold: all.filter((r) => r.stock === "out of stock").length,
    flagged: all.filter((r) => r.warnings.length).length,
  };
}
function cell(value: string) {
  // Neutralize spreadsheet formulas, including those after whitespace.
  const safe = /^[\s\u0000-\u001f]*[=+@-]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function reportCsv(rows: ReturnType<typeof checkListing>[]) {
  return (
    "\uFEFF" +
    [
      ["SKU", "Title", "Price as displayed", "Availability", "Checks"],
      ...rows.map(({ row, warnings }) => [
        row.sku,
        row.title,
        row.price || "",
        row.availability || "",
        warnings.join(", "),
      ]),
    ]
      .map((row) => row.map(cell).join(","))
      .join("\r\n")
  );
}
