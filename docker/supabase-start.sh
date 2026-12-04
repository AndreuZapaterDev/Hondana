#!/bin/sh
# Arranca Supabase local y lo detiene al hacer "docker compose down".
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

echo "Supabase local listo."
touch /tmp/listo

while true; do
  sleep 3600 &
  wait $!
done
