#!/bin/sh
# Arranca Supabase local, crea mi usuario y lo detiene al hacer "docker compose down".
set -eu

# Supabase monta las funciones por su ruta, así que la CLI debe ver el proyecto
# en la misma ruta con la que Docker lo conoce. Por eso se ejecuta en un
# contenedor auxiliar con esa carpeta montada ahí.
origen=$(docker inspect "$(hostname)" -f '{{range .Mounts}}{{if eq .Destination "/work"}}{{.Source}}{{end}}{{end}}')
imagen=$(docker inspect "$(hostname)" -f '{{.Config.Image}}')
case "$origen" in
  [A-Za-z]:*) # Windows: la unidad C: es /run/desktop/mnt/host/c para Docker Desktop.
    unidad=$(printf '%s' "$origen" | cut -c1 | tr 'A-Z' 'a-z')
    origen="/run/desktop/mnt/host/$unidad$(printf '%s' "$origen" | cut -c3- | sed 's|\\|/|g')"
    ;;
esac

cli() {
  docker run --rm \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -v "$origen:$origen" -w "$origen" \
    --add-host host.docker.internal:host-gateway \
    -e SUPABASE_SERVICES_HOSTNAME=host.docker.internal \
    -e SUPABASE_TELEMETRY_DISABLED=1 \
    "$imagen" supabase "$@"
}

parar() {
  echo "Deteniendo Supabase local..."
  cli stop
  exit 0
}
trap parar TERM INT

rm -f /tmp/listo
cli start --network-id hondana_default --exclude realtime,imgproxy,logflare,vector,supavisor,studio,postgres-meta >/tmp/start.log 2>&1 || {
  cat /tmp/start.log
  exit 1
}

# Aplica las migraciones nuevas sin borrar los datos locales.
cli migration up --local --network-id hondana_default >/tmp/migrar.log 2>&1 || {
  cat /tmp/migrar.log
  exit 1
}

# Claves de la instancia local (solo existen en este contenedor).
eval "$(cli status -o env 2>/dev/null | grep -E '^(SECRET_KEY|SERVICE_ROLE_KEY)=')"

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
