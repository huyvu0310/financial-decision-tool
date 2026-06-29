/**
 * Browser download helpers (PRD §20). Client-only — call from event handlers.
 * No backend; uses Blob + object URL.
 */
export function downloadText(filename: string, content: string, mime: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const downloadCsv = (filename: string, csv: string) =>
  downloadText(filename, csv, "text/csv;charset=utf-8");

export const downloadJson = (filename: string, json: string) =>
  downloadText(filename, json, "application/json");

/** Read a user-selected File as text (for import). */
export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsText(file);
  });
}
