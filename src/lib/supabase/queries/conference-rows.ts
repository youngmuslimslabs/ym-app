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
  // A signup or cancellation can change the total between requests. Start
  // over with a fresh first page instead of mixing the two sets of results.
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows: T[] = []
    let expected: number | undefined
    for (;;) {
      const { data, error, count } = await query.range(rows.length, rows.length + 999)
      // Deleting the last page during a read can invalidate its offset.
      if (rows.length && error && typeof error === 'object' && 'code' in error && error.code === 'PGRST103') break
      if (error || !Array.isArray(data) || count == null) throw new Error('Could not load conference records')
      expected ??= count
      if (count !== expected) break
      rows.push(...data)
      if (rows.length === expected) return rows
      if (!data.length || rows.length > expected) throw new Error('Incomplete conference records')
    }
  }
  throw new Error('Conference records changed during loading')
}
