/** One-sheet Excel download. Everything is written as text so IDs, phone numbers and dates are never reformatted. */
export async function downloadXlsx(filename: string, header: string[], rows: (string | number | null | undefined)[][]): Promise<void> {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const head = header.map((value) => ({ value, fontWeight: "bold" as const }));
  const body = rows.map((row) => row.map((value) => ({ value: String(value ?? ""), type: String })));
  const blob = await writeExcelFile([head, ...body], { columns: header.map(() => ({ width: 20 })) }).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
