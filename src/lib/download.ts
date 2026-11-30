// Hands the user a JSON file to save. Returns false if the browser refused.

export function downloadJSON(filename: string, value: unknown): boolean {
  try {
    const blob = new Blob([JSON.stringify(value, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
