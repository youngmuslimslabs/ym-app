#!/usr/bin/env bash
# Writes .env.development.local (gitignored) so `bun run dev` talks to the LOCAL
# Supabase stack instead of production. Run after `bunx supabase start`.
# Never overwrites an existing file and never prints the keys.
set -euo pipefail
cd "$(dirname "$0")/../.."

OUT=.env.development.local
if [ -e "$OUT" ]; then
  echo "$OUT already exists, leaving it alone (delete it first to regenerate)."
  exit 0
fi

STATUS=$(bunx supabase status -o env 2>/dev/null) || {
  echo "Local Supabase is not running. Start it with: bunx supabase start" >&2
  exit 1
}
val() { printf '%s\n' "$STATUS" | sed -n "s/^$1=\"\{0,1\}\([^\"]*\)\"\{0,1\}$/\1/p"; }

# The Google client id is public (it ships to the browser). Take it from .env.local if present.
GOOGLE_ID=""
[ -f .env.local ] && GOOGLE_ID=$(sed -n 's/^NEXT_PUBLIC_GOOGLE_CLIENT_ID=//p' .env.local | head -1)

umask 077
cat > "$OUT" <<ENV
# LOCAL ONLY (gitignored). Overrides .env.local in dev so development talks to the
# local Supabase stack, never production.
NEXT_PUBLIC_SUPABASE_URL=$(val API_URL)
NEXT_PUBLIC_SUPABASE_ANON_KEY=$(val ANON_KEY)
SUPABASE_SERVICE_ROLE_KEY=$(val SERVICE_ROLE_KEY)
NEXT_PUBLIC_GOOGLE_CLIENT_ID=$GOOGLE_ID
NEXT_PUBLIC_ENABLE_DEV_LOGIN=true
ENV
echo "Wrote $OUT (local Supabase, dev login on)."
