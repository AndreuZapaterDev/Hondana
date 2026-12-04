# Hondana

App personal para gestionar mi colección de manga. El plan completo está en `PLAN.md`.

**Estado:** fase 4 (foto de estantería) lista en local. La app está publicada en https://hondana-zetta.vercel.app. Falta subir la función nueva y probar la IA con fotos reales (fases 3 y 4).

## Arrancar

Solo hace falta Docker Desktop.

```sh
docker compose up
```

La primera vez descarga las imágenes de Supabase y tarda varios minutos.

| Qué | Dirección |
| --- | --- |
| La app | http://localhost:5173 |

Para entrar, pulsa **¿No tienes cuenta? Crea una** y usa cualquier email con una contraseña de 8 caracteres o más. No se envía ningún correo. Cada cuenta tiene su propia colección.

En el ordenador funciona tal cual. Para usarlo desde el móvil antes de publicar, sigue "Probar en el móvil Android".

Para apagarlo: `Ctrl+C` o `docker compose down`. Los datos locales se conservan.

## Probar la fase 4

Necesita la misma clave de Gemini que la fase 3.

1. En **Estanterías**, crea la estantería y sus baldas si no las tienes.
2. En **Escanear**, elige **Estante** y, en "Guardando en…", la balda que vas a fotografiar.
3. Haz una foto de una balda, de frente, con buena luz y sin reflejos. Si los números salen pequeños, usa **Subir foto** con una foto de la cámara del móvil, que tiene más detalle, o fotografía media balda cada vez.
4. Revisa la lista. Salen marcados solo los tomos seguros que no tienes; los dudosos van en ámbar y los que ya tienes aparecen con su ubicación.
5. Corrige lo que haga falta, marca y pulsa **Guardar**. **Deshacer** quita todos los de esa foto.

El plan pide que, en una balda de unos 15 tomos, detecte la mayoría y marque los dudosos.

La foto se reduce a 2048 px antes de enviarla. Se manda a Google junto con los nombres de tus series y no se guarda en la app.

### Subir las funciones a la nube

Vercel publica la app, pero **no** las funciones. Con `SUPABASE_ACCESS_TOKEN` en `.env.production.local`:

```sh
docker compose run --rm --no-deps --env-from-file .env.production.local supabase supabase functions deploy reconocer-estanteria --use-api --remote=ugndcwlezjbzjyehwhqn --yes
```

## Probar la fase 3

### 1. Conseguir la clave de Gemini (una vez)

1. Entra en https://aistudio.google.com con tu cuenta de Google y crea una clave de API. El plan gratuito no necesita facturación: no la actives.
2. Crea el archivo `supabase/functions/.env` con esta línea:

```
GEMINI_API_KEY=tu_clave
```

3. Ejecuta `docker compose down` y `docker compose up`.

La clave solo la usa el servidor y el archivo no se sube a GitHub. No la pegues en ningún chat.

En el plan gratuito, Google puede usar lo que se envía para mejorar sus productos. Se envían la foto y los nombres de tus series: fotografía solo portadas.

### 2. Prueba

1. Abre **Escanear** y elige **Portada**.
2. Fotografía 20 portadas sin código de barras legible. Apunta cuántas series acierta y en qué tomos tienes que corregir el número.
3. Revisa cada ficha antes de **Guardar y escanear otro**. Lo dudoso sale en ámbar y, si ya tienes ese tomo, se avisa en verde.

Cuando un ISBN no aparece en ninguna fuente, la ficha ofrece **Hacer foto a la portada**: al guardar, el ISBN queda asociado.

El modelo es `gemini-3.5-flash-lite` y se puede cambiar con `GEMINI_MODEL=...` en el mismo archivo. Si falla, el motivo sale en `docker logs supabase_edge_runtime_hondana`.

## Probar la fase 2

1. En **Estanterías**, crea una estantería si no la tienes.
2. Abre **Escanear** y da permiso a la cámara. Elige la balda en **Guardando en**.
3. Escanea 10 tomos. Revisa cada ficha y pulsa **Guardar y escanear otro**.
4. Vuelve a escanear varios: debe salir **YA LO TIENES** con su ubicación.

Si la cámara no lee un código, usa **Subir foto** o **Escribir ISBN**.

### Probar en el móvil Android

La cámara solo funciona en `localhost` o con HTTPS. Con un cable USB, el móvil puede usar el `localhost` del ordenador:

1. En el móvil, activa la depuración USB (opciones de desarrollador) y conéctalo.
2. En Chrome del ordenador, abre `chrome://inspect/#devices` y entra en **Port forwarding**.
3. Añade `5173` → `localhost:5173` y `54321` → `localhost:54321`, y activa el reenvío.
4. En Chrome del móvil, abre `http://localhost:5173` y entra con tu cuenta.

El reenvío solo dura mientras la pestaña `chrome://inspect` siga abierta.

## De dónde salen los datos de un ISBN

Una función del servidor (`supabase/functions/buscar-isbn`) consulta Open Library, Google Books y AniList. Los tomos que ya tienes se reconocen sin consultar nada, también sin conexión.

Ninguna fuente conoce todos los tomos españoles: si falta, se rellena a mano y desde entonces se reconoce.

Google Books responde con un error si no se usa clave. La clave es opcional: se crea en Google Cloud (API "Books") y se guarda en `supabase/functions/.env`:

```
GOOGLE_BOOKS_API_KEY=tu_clave
```

Después, `docker compose down` y `docker compose up`. No actives ningún servicio de pago para conseguirla.

## Datos de las series

A las series sin autor, total japonés o portada se les piden a AniList desde el navegador, entren como entren. Solo se rellena lo vacío y solo si el título coincide exactamente; con títulos traducidos puede quedar sin completar (cambiar el título hace que se vuelva a preguntar).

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
- Las portadas son enlaces a una imagen o miniaturas propias (400 px) en un almacén privado de Supabase, con copia en el navegador.
- Las copias JSON y CSV guardan la referencia a esas miniaturas, no la imagen.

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

1. **Supabase:** crear un proyecto en el plan Free. En **Authentication → Sign In / Providers**, dejar activado "Allow new users to sign up" y desactivar "Confirm email" (el correo gratuito solo llega a los miembros del proyecto). Poner la dirección publicada como URL del sitio.

   El registro es abierto y sin confirmar el correo: no se comprueba que el email sea de quien se registra, no hay recuperación de contraseña y todas las cuentas comparten las cuotas gratuitas.
2. **Vercel:** crear la cuenta en el plan gratuito Hobby (solo uso personal y no comercial) y un token en https://vercel.com/account/tokens. Va en `VERCEL_TOKEN`.
3. Crear `.env.production.local` a partir de `.env.example`. Las claves no se suben a GitHub. En la app solo va la clave *publishable*, nunca la *secret*.
4. **Base de datos y función:** aplicar `supabase/migrations/` y desplegar `buscar-isbn` y `reconocer-portada` con la CLI de Supabase, con los secretos `GEMINI_API_KEY` y, si lo usas, `GOOGLE_BOOKS_API_KEY`.
5. Publicar:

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
| `supabase/functions/` | Funciones del servidor y la lógica que comparten con la app |
| `docker/` | Contenedor que arranca y detiene Supabase |
| `vercel.json`, `docker/publicar.sh` | Publicación en Vercel |

## Pendiente

- Publicar y probar la instalación en el móvil (cierra la fase 0).
- La tarea que evita la pausa de Supabase está en `.github/workflows/supabase-activo.yml`. Necesita la función de `supabase/migrations/20261204020000_latido.sql` en la nube. Se prueba en GitHub, en **Actions → Mantener Supabase activo → Run workflow**. GitHub desactiva las tareas programadas de un repositorio público tras 60 días sin cambios; se reactivan desde esa misma pantalla.
- Al conectar la nube: aplicar las migraciones y desplegar las dos funciones.
- Sin hacer todavía: foto de estantería, tema claro y reordenar lomos arrastrando.
- Probar el reconocimiento con portadas reales (hace falta la clave).
- IA de respaldo cuando se agote Gemini (Workers AI): era opcional y no está hecha.
- Sin probar en un teléfono: la lectura nativa de Android y la linterna.
