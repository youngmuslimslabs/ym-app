import { handleNizamWebhook, nizamConfig } from '@/lib/fundraising/nizam'
import { writeNizamLines } from '@/lib/fundraising/database'
import type { NizamVerifier } from '@/lib/fundraising/nizam'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 30

// No public Nizam signature/payload contract was available. Do not replace
// this with an assumed format; implement and validate the vendor adapter
// against their official example and real test delivery before enabling.
const verifiedNizamContract: NizamVerifier | null = null

export async function POST(request: Request) {
  return handleNizamWebhook(request, nizamConfig(), verifiedNizamContract, writeNizamLines)
}
