import { fundraisingDocument } from '@/lib/fundraising/document'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  return fundraisingDocument(request)
}
