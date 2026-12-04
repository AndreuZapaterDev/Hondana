#!/bin/sh
# Arranca Supabase local, crea mi usuario y lo detiene al hacer "docker compose down".
set -eu

parar() {
  echo "Deteniendo Supabase local..."
  supabase stop
  exit 0
}
trap parar TERM INT

rm -f /tmp/listo
supabase start --network-id hondana_default --exclude realtime,imgproxy,logflare,vector,supavisor,edge-runtime,studio,postgres-meta >/tmp/start.log 2>&1 || {
  cat /tmp/start.log
  exit 1
}

# Aplica las migraciones nuevas sin borrar los datos locales.
supabase migration up --local --network-id hondana_default >/tmp/migrar.log 2>&1 || {
  cat /tmp/migrar.log
  exit 1
}

# Claves de la instancia local (solo existen en este contenedor).
eval "$(supabase status -o env 2>/dev/null | grep -E '^(SECRET_KEY|SERVICE_ROLE_KEY)=')"

# Los registros están desactivados: el único usuario se crea aquí.
codigo=$(curl -s -o /tmp/usuario.json -w '%{http_code}' \
  -X POST "http://host.docker.internal:54321/auth/v1/admin/users" \
  -H "apikey: $SECRET_KEY" \
  -H "Authorization: Bearer $SERVICE_ROLE_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$HONDANA_EMAIL\",\"email_confirm\":true}")

case "$codigo" in
  200) echo "Usuario creado: $HONDANA_EMAIL" ;;
  422) echo "El usuario ya existe: $HONDANA_EMAIL" ;;
  *)
    echo "No se pudo crear el usuario (HTTP $codigo):"
    cat /tmp/usuario.json
    exit 1
    ;;
esac

echo "Supabase local listo. Correos de prueba en http://localhost:54324"
touch /tmp/listo

while true; do
  sleep 3600 &
  wait $!
done
