# CLI de Supabase en un contenedor: crea los servicios como contenedores "hermanos".
FROM node:24-bookworm-slim
COPY --from=docker:29-cli /usr/local/bin/docker /usr/local/bin/docker
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g supabase@3.5.0
COPY docker/supabase-start.sh /usr/local/bin/supabase-start
RUN chmod +x /usr/local/bin/supabase-start
CMD ["supabase-start"]
