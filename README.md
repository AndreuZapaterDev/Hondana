# Hondana

App personal para gestionar mi colección de manga. El plan completo está en `PLAN.md`.

**Estado:** fase 1 (colección manual) lista en local, pendiente de visto bueno. De la fase 0 falta conectar Supabase en la nube y publicar.

## Arrancar

Solo hace falta Docker Desktop.

```sh
docker compose up
```

La primera vez descarga las imágenes de Supabase y tarda varios minutos.

| Qué | Dirección |
| --- | --- |
| La app | http://localhost:5173 |
| Correos de prueba (aquí llega el enlace de acceso) | http://localhost:54324 |

En local se entra con `yo@hondana.local`. Para usar otro email, crea un archivo `.env` con `HONDANA_EMAIL=...` y vuelve a arrancar. Ningún correo sale de tu equipo.

El enlace de acceso local solo funciona en el ordenador. La prueba en el móvil se hace con la versión publicada.

Para apagarlo: `Ctrl+C` o `docker compose down`. Los datos locales se conservan.

## Probar la fase 1

1. En **Estanterías**, crea una estantería con 2 baldas.
2. En **Colección**, crea 3 series. En cada una usa **Añadir tomo**; con "Hasta el tomo" se añaden varios de golpe. Reparte unos 20 tomos entre las dos baldas.
3. En **Estanterías**, comprueba que están en su sitio.
4. En **Buscar**, escribe serie y número, y toca la ubicación.
5. En **Perfil y copias**: exporta, borra todo e importa el archivo.

La prueba en modo avión necesita la app instalada, así que se hace con la versión publicada.

## Cómo funciona

- La app lee siempre de una copia en el navegador, que se actualiza al abrir, al volver a la app y al recuperar la conexión.
- Sin conexión se puede consultar. Para guardar cambios hace falta red.
- "Lo tengo" incluye los prestados. Los pedidos se cuentan aparte y "lo quiero" cuenta como hueco.
- Las copias JSON y CSV contienen toda la colección. Antes de importar o borrar se descarga una copia de lo que había.
- Las portadas son enlaces a una imagen; subir fotos llega con el escaneo.

## Órdenes habituales

```sh
docker compose run --rm --no-deps app npm test          # pruebas
docker compose run --rm --no-deps app npm run build     # comprobar tipos y compilar
```

Si cambian las dependencias (`package.json`):

```sh
docker compose up --build -V
```

Para borrar los datos locales (con la app apagada):

```sh
docker compose run --rm --no-deps supabase supabase stop --no-backup
```

## Publicar (pendiente de cuentas)

Estos pasos todavía no se han probado contra servicios reales.

1. **Supabase:** crear un proyecto en el plan Free. En la sección de autenticación, desactivar el registro de usuarios nuevos, crear a mano el único usuario y poner la dirección publicada como URL del sitio.
2. **Cloudflare:** crear la cuenta y un token de API con permiso para editar Workers.
3. Crear `.env.production.local` a partir de `.env.example`. Las claves no se suben a GitHub. En la app solo va la clave *publishable*, nunca la *secret*.
4. Publicar:

```sh
docker compose run --rm --no-deps --env-from-file .env.production.local app npm run deploy
```

## Seguridad en local

Supabase local usa claves de ejemplo iguales en todas las instalaciones y sus puertos (54321, 54322, 54324) quedan abiertos a la red local. No guardes ahí datos delicados ni lo dejes encendido en redes públicas.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/` | La app (React, TypeScript, Tailwind) |
| `tests/` | Pruebas automáticas |
| `supabase/config.jsonc` | Configuración de Supabase local |
| `supabase/migrations/` | Tablas y reglas de acceso (RLS) |
| `docker/` | Contenedor que arranca y detiene Supabase |
| `wrangler.jsonc` | Publicación en Cloudflare Workers |

## Pendiente

- Publicar y probar la instalación en el móvil (cierra la fase 0).
- Tarea programada que evita la pausa de Supabase (necesita el proyecto en la nube y GitHub).
- Al conectar la nube: aplicar las migraciones de `supabase/migrations/` al proyecto.
- Sin hacer todavía: foto de estantería, tema claro y reordenar lomos arrastrando.
- HTTPS para probar la cámara desde el móvil en local: fase 2.
- Funciones del servidor en local: fase 2, hay que verificarlas con Supabase dentro de Docker.
