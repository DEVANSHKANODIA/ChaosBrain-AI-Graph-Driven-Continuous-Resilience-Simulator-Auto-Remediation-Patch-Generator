export async function copyText(text: string): Promise<void> {
  if (!navigator.clipboard?.writeText) {
    throw new Error("Clipboard access is unavailable in this browser context.");
  }
  await navigator.clipboard.writeText(text);
}
