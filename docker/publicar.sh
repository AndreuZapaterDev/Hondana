#!/bin/sh
# Publica la app en Vercel (plan Hobby). Se ejecuta dentro del contenedor, ver README.
set -e

for name in VERCEL_TOKEN VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY; do
  eval "value=\${$name}"
  if [ -z "$value" ]; then
    echo "Falta $name en .env.production.local" >&2
    exit 1
  fi
done

vercel="npx --yes vercel@68.6.0"

# La primera vez crea el proyecto; las siguientes ya existe y el error se ignora.
$vercel project add hondana >/dev/null 2>&1 || true
$vercel link --yes --project hondana
$vercel pull --yes --environment=production
$vercel build --prod
$vercel deploy --prebuilt --prod
