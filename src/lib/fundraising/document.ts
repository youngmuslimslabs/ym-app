import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { mayViewFundraising } from '@/lib/fundraising/access'
import { isFundraisingDemo } from '@/lib/fundraising/config'
import { renderFundraisingHtml } from './markup'
import { loginUrlFor } from '@/lib/auth/next-path'

/** Serve the existing campaign scoreboard as an independent same-origin document.
 * It intentionally keeps its own layout and animation styles rather than
 * loading a second copy of the member app's shell or using an iframe.
 */
export async function fundraisingDocument(request: Request): Promise<Response> {
  if (!await mayViewFundraising()) return Response.redirect(loginUrlFor(new URL(request.url)), 303)

  const html = await readFile(path.join(process.cwd(), 'src/lib/fundraising/views/dashboard.html'), 'utf8')

  return new Response(renderFundraisingHtml(html, !isFundraisingDemo()), {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    },
  })
}
