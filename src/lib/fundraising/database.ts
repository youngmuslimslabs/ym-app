import 'server-only'

import { createClient } from '@supabase/supabase-js'
import type { Database, Json } from '@/types/database.types'
import type { FundraisingLoader } from './bridge'
import type { NizamWriter } from './nizam'

function ledgerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key || process.env.YM_FUNDRAISING_ENABLED !== 'true') {
    throw new Error('Fundraising database not configured')
  }
  return createClient<Database>(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(20_000) }) },
  })
}

export const loadFundraisingDatabase: FundraisingLoader = async action => {
  const { data, error } = await ledgerClient().rpc('fundraising_dashboard', { p_action: action })
  if (error) throw new Error('Fundraising snapshot unavailable')
  return data
}

export const writeNizamLines: NizamWriter = async lines => {
  const { data, error } = await ledgerClient().rpc('ingest_fundraising_nizam_lines', {
    p_lines: lines.map(line => ({ ...line })) as Json,
  })
  if (error || !data) throw new Error('Fundraising ingestion rejected')
  return data
}
