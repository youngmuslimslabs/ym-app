/** Only local development demo paths bypass member authentication. */
const DEMO_PATHS = new Set([
  '/fundraising',
  '/api/fundraising/summary',
  '/api/fundraising/recap',
])

export function isFundraisingDemo(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'development' && env.YM_FUNDRAISING_DEMO === 'true'
}

export function isFundraisingDemoPath(pathname: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return isFundraisingDemo(env) && DEMO_PATHS.has(pathname.replace(/\/$/, ''))
}

export interface FundraisingConfig {
  demo: boolean
  enabled: boolean
}

export function fundraisingConfig(env: NodeJS.ProcessEnv = process.env): FundraisingConfig {
  return {
    demo: isFundraisingDemo(env),
    enabled: env.YM_FUNDRAISING_ENABLED === 'true' && Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
  }
}

/** Exact machine-to-machine POST routes have independent server-side gates. */
export function isNizamWebhookRequest(pathname: string, method: string, env: NodeJS.ProcessEnv = process.env): boolean {
  if (method !== 'POST' || env.YM_FUNDRAISING_DEMO === 'true') return false
  const path = pathname.replace(/\/$/, '')
  return (path === '/api/fundraising/nizam/webhook' && env.YM_NIZAM_WEBHOOK_ENABLED === 'true') ||
    (path === '/api/fundraising/nizam/probe' && env.YM_NIZAM_PROBE_ENABLED === 'true')
}
