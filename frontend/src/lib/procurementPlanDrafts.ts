export async function saveDraftThenRefresh<T>(
  saveDraft: () => Promise<T>,
  refreshDrafts: () => Promise<unknown>,
): Promise<{ result: T; refreshed: boolean }> {
  const result = await saveDraft()
  try {
    await refreshDrafts()
    return { result, refreshed: true }
  } catch {
    return { result, refreshed: false }
  }
}
