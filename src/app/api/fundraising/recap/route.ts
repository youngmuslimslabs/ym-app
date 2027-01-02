import { mayViewFundraising } from '@/lib/fundraising/access'
import { handleFundraisingApi } from '@/lib/fundraising/bridge'
import { loadFundraisingDatabase } from '@/lib/fundraising/database'
import { fundraisingConfig } from '@/lib/fundraising/config'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(request: Request) {
  if (!await mayViewFundraising()) {
    return Response.json({ ok: false, message: 'Sign in to YM to view fundraising.' }, {
      status: 401,
      headers: { 'Cache-Control': 'no-store' },
    })
  }
  return handleFundraisingApi(request, fundraisingConfig(), loadFundraisingDatabase, 'dailyRecap')
}
