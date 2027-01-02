import { handleNizamProbe } from '@/lib/fundraising/nizam-probe'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export async function POST(request: Request) {
  return handleNizamProbe(request)
}
