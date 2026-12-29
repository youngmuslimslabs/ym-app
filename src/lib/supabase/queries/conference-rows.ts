// A PostgREST row limit must not look like a complete roster. Every caller
// requests an exact count and orders rows by a stable, unique key.
export async function conferenceRows<T>(
  query: {
    range: (from: number, to: number) => PromiseLike<{
      data: T[] | null
      count: number | null
      error: unknown
    }>
  },
): Promise<T[]> {
  const rows: T[] = []
  let expected: number | undefined
  for (;;) {
    const { data, error, count } = await query.range(rows.length, rows.length + 999)
    if (error || !Array.isArray(data) || count == null) throw new Error('Could not load conference records')
    expected ??= count
    rows.push(...data)
    if (expected !== count || rows.length > expected || (!data.length && rows.length < expected)) {
      throw new Error('Conference records changed during loading')
    }
    if (rows.length === expected) return rows
  }
}
