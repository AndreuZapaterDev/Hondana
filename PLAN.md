# Plan: Hondana, app para gestionar mi colección de manga

4 de diciembre de 2026

## Cómo usar este documento

Este plan está pensado para pasárselo entero a una IA de programación (Claude Code, Cursor, Lovable, Bolt o similar). Tiene que construir la app por fases, sin saltarse ninguna, y parar al final de cada fase para que yo la pruebe.

- Lo que está en **Decidido** no se cambia sin preguntarme.
- Lo que está en **A criterio del constructor** lo puede decidir la IA, pero tiene que explicar en una línea qué ha elegido.
- El prompt para empezar está en `PROMPT.md`, y el diseño, en la carpeta `diseno/`.

## Objetivo y contexto

Quiero una app personal para controlar mi colección de manga, que es muy grande. Debe añadir tomos haciéndoles una foto, sin tener que escribir los datos a mano. La usaré sobre todo desde el móvil y a veces desde el ordenador.

**Nombre de la app: Hondana** (本棚, "estantería" en japonés). Es el nombre que aparece en el icono, en la pantalla de inicio y en la pestaña del navegador. La dirección web gratuita puede ser algo como `hondana.vercel.app`.

**Decidido:**

- Es una sola app web instalable en el móvil (PWA): un único código para el móvil y el ordenador, sin publicar nada en las tiendas de apps.
- Varias cuentas: cualquiera puede registrarse con su email y una contraseña, y cada cuenta tiene su propia colección. (Cambiado el 2026-12-04; antes era un único usuario.)
- Tiene que resolver dos problemas:
  1. **En la tienda:** saber en menos de 3 segundos si ya tengo un tomo, para no comprarlo repetido.
  2. **En casa:** ver de cada serie qué tomos tengo, cuáles me faltan y en qué estantería están.
- Mis mangas son sobre todo ediciones en español (Norma, Planeta Cómic, Ivrea, Panini, Milky Way...).

**Fuera de alcance:** red social, compraventa, lector de manga, compartir colecciones entre cuentas.

**Sería un fracaso aunque funcione si:** añadir un tomo cuesta más de unos segundos, la app guarda tomos equivocados sin que yo lo confirme, o pierdo los datos.

## Funcionalidades

La versión mínima incluye la colección, la ubicación en estanterías, el escaneo por código de barras y el reconocimiento de la portada. El resto llega después.

| Función | Qué hace | Fase |
| --- | --- | --- |
| Colección | Series y tomos con estado: tengo, lo quiero, pedido, prestado. También leído sí/no | 1 |
| Rejilla de huecos | En cada serie, los tomos del 1 al total, con los que faltan bien marcados | 1 |
| Búsqueda "¿lo tengo?" | Buscador instantáneo por título y número, pensado para usar en la tienda. También dice en qué estantería y balda está el tomo | 1 |
| Estanterías | Estanterías y baldas, ubicación de cada tomo y vista visual de las estanterías | 1 |
| Exportar e importar | Copia de seguridad en JSON y CSV, descargable en cualquier momento | 1 |
| Escanear el ISBN | La cámara lee el código de barras y rellena los datos del tomo | 2 |
| Reconocer la portada | Foto de la portada, la IA propone serie, número y editorial, y yo confirmo | 3 |
| Escaneo en ráfaga | Escaneo seguido de muchos tomos para la carga inicial de la colección | 3 |
| Foto de estantería | Una foto de los lomos detecta varios tomos a la vez, que reviso en una lista | 4 |
| Préstamos | A quién he prestado qué y desde cuándo | 5 |
| Estadísticas | Total de tomos, dinero gastado, series completas, por editorial | 5 |
| Avisos de novedades | Aviso cuando sale un tomo nuevo de una serie que sigo | 5, opcional |

## Reconocimiento por imagen

El método principal es leer el código de barras (ISBN). La foto de la portada con IA queda como respaldo. Las portadas de una misma serie se parecen mucho y la IA puede confundir el tomo 12 con el 13. El ISBN, en cambio, identifica la edición y el tomo exactos.

**Flujo al escanear (Decidido):**

1. Abro "Escanear" y la cámara se activa enseguida, con el modo ISBN por defecto.
2. Si lee un ISBN, se busca primero en mi colección. Si ya lo tengo, aparece un aviso grande en verde: "YA LO TIENES", con su ubicación.
3. Si no lo tengo, se buscan los datos del ISBN en fuentes externas (ver la sección siguiente).
4. Si no hay ISBN legible o no aparece en ninguna fuente, cambio a "Foto de portada" con un botón.
5. La foto va a un modelo de IA con visión. Le acompaña la lista de series que ya tengo, para que intente encajarla en una de ellas.
6. La IA devuelve un JSON: `{serie, numero_tomo, editorial, idioma, isbn_si_visible, confianza}`.
7. **Siempre** veo una ficha de confirmación con los datos propuestos y puedo corregirlos antes de guardar. Si la confianza es baja, el campo dudoso se marca en ámbar.
8. Al guardar, el ISBN queda asociado al tomo, así que la próxima vez se reconoce al instante.

**Detalles técnicos:**

- Lectura del código de barras: la API nativa `BarcodeDetector` donde exista (Chrome en Android) y, si no, una librería como `@zxing/browser` o `zxing-wasm`. Safari en iPhone no tiene la API nativa, así que el respaldo es obligatorio. Hay que comprobarlo en ambos.
- Modelo de visión: la API de Gemini con su plan gratuito, llamada **desde el servidor**, nunca desde el navegador, para no exponer la clave.
- Antes de enviarla, la foto se reduce en el móvil a unos 1024 px de lado para que vaya rápido y gaste poca cuota.
- La respuesta de la IA se valida con un esquema. Si no cumple el formato, se reintenta una vez y si vuelve a fallar se pasa a entrada manual.
- Modo ráfaga: tras guardar, la cámara se reabre sola para el siguiente tomo y hay un contador de tomos añadidos en la sesión.

**A criterio del constructor:** el modelo concreto (uno rápido basta), el texto exacto del prompt y la librería de escaneo.

## Fuentes de datos y modelo de datos

Ninguna fuente gratuita cubre bien las ediciones españolas de manga, así que se combinan varias y siempre se permite corregir a mano. La IA constructora debe comprobar que cada API sigue funcionando y cuáles son sus límites antes de usarla.

| Fuente | Para qué | Notas |
| --- | --- | --- |
| Mi propia base de datos | Todo ISBN ya confirmado | Siempre es la primera consulta |
| Google Books API | Buscar datos por ISBN: título, editorial, portada | Gratis. Probar primero |
| Open Library API | Respaldo de búsqueda por ISBN | Gratis. Cobertura irregular en ediciones españolas |
| AniList (GraphQL) | Datos de la serie: autor, total de tomos en Japón, si está terminada | Gratis. Sirve para saber cuántos tomos tendrá la serie |
| ListadoManga.es | La referencia de ediciones españolas | Sin API pública: solo un enlace desde la ficha de la serie, nunca scraping |

**Modelo de datos (Decidido en esencia; los nombres de campo, a criterio del constructor):**

- **Serie:** título, título original, autor, total de tomos en Japón, estado de publicación (en curso / terminada), id de AniList, portada, notas.
- **Edición:** pertenece a una Serie. Editorial española, formato (tankōbon, kanzenban, integral...), total de tomos publicados en España, si la sigo comprando. Una serie puede tener varias ediciones.
- **Tomo:** pertenece a una Edición. Número, ISBN, foto de portada, estado (tengo / lo quiero / pedido / prestado), leído, fecha de compra, precio, balda, fila y posición (ver Ubicación física), prestado a, notas.
- **Tomo especial:** número nulo y un campo de texto libre para guías, artbooks o tomos 0.
- **Estantería** y **Balda:** ver la sección siguiente.

Los huecos se calculan comparando los tomos que tengo con el total publicado de esa edición. Si el total es desconocido, se usa el número más alto que tengo y se avisa.

## Ubicación física: dónde está cada tomo

Cada tomo guarda en qué estantería y en qué balda está, y la app dibuja las estanterías para verlo de un vistazo. Así, al buscar "berserk 23", además de saber si lo tengo, veo exactamente dónde está.

**Estructura (Decidido):**

- **Estantería:** nombre libre ("Estantería 1", "Salón", "Caja del trastero"), tipo (estantería o caja), número de baldas y una foto opcional.
- **Balda:** número contado desde arriba. Puede tener dos filas, delante y detrás, porque muchas colecciones de manga se guardan en doble fila. Tiene una capacidad aproximada en tomos, opcional, para avisar si se llena.
- **Tomo:** balda, fila (delante o detrás) y posición dentro de la balda, opcional. Un tomo sin ubicación va a una bandeja "Sin ubicar".

**Cómo se asignan los tomos sin esfuerzo:**

- Al escanear en ráfaga, elijo una vez "Guardando en: Estantería 1 · Balda 2" y todos los tomos de la sesión van ahí. Escaneo balda por balda.
- Cuando añado un tomo nuevo de una serie, la app propone la misma balda que los anteriores de esa serie.
- Puedo mover una serie entera, o varios tomos seleccionados, a otra balda de una vez.

**Vista visual (Decidido):**

- La pantalla **Estanterías** dibuja de frente cada estantería con sus baldas. Cada balda muestra los lomos como franjas finas del color de cada serie, agrupadas por serie, con el número de tomos.
- Al tocar una balda, veo la lista de lo que contiene, en orden. Si tiene doble fila, hay dos pestañas: Delante y Detrás.
- Desde el resultado de una búsqueda, el botón **Ver dónde está** abre la estantería con la balda resaltada y el tomo marcado.
- Cada balda muestra cuántos tomos tiene y si está casi llena.

**A criterio del constructor:** cómo se dibuja (HTML con CSS grid o SVG) y si se permite reordenar los lomos arrastrándolos.

## Arquitectura y stack técnico

La app es una PWA con copia local de la colección, de modo que la búsqueda en la tienda funciona aunque no haya cobertura. Los datos viven en un backend gestionado y gratuito.

```text
[Móvil / ordenador (PWA)]                [Supabase (servidor)]                 [Servicios externos]
 Interfaz y búsqueda  <---- datos ---->   Base de datos (Postgres + RLS, fotos)
 Copia local (IndexedDB, sin conexión)
 Cámara: ISBN -------------------------->  Función "buscar ISBN" ------------>  Google Books, Open Library, AniList
 Cámara: foto de portada --------------->  Función "portada" ---------------->  IA de visión (Gemini, plan gratuito)
```

El móvil nunca habla directamente con la IA ni con las fuentes externas: todo pasa por dos funciones del servidor.

**Decidido:**

- **Frontend:** React + Vite + TypeScript, Tailwind CSS y `vite-plugin-pwa` (instalable, con icono y funcionamiento sin conexión).
- **Copia local:** IndexedDB (por ejemplo con Dexie). La búsqueda "¿lo tengo?" consulta siempre la copia local, que se sincroniza al abrir la app y tras cada cambio.
- **Backend:** Supabase: base de datos Postgres, acceso con email y contraseña, registro abierto, almacenamiento de fotos y funciones en el servidor.
- **Funciones en el servidor:** una para buscar un ISBN en las fuentes externas y otra para reconocer portadas con la IA. Las claves de API solo están ahí.
- **Seguridad:** reglas de acceso por fila (RLS) activadas, para que nadie más que yo pueda leer ni escribir.
- **Alojamiento:** Vercel, plan gratuito Hobby, solo para uso personal y no comercial (ver "Todo gratis").
- **Desarrollo:** todo dentro de Docker (ver la sección siguiente).

**Coste: 0 €.** Todas las piezas usan planes gratuitos sin tarjeta, incluida la IA de visión. No se usa ningún servicio de pago.

**A criterio del constructor:** la librería de estado, el enrutado y los componentes de interfaz.

## Desarrollo dentro de Docker

El proyecto se crea y se desarrolla entero dentro de contenedores Docker, para no instalar nada en mi ordenador aparte de Docker Desktop. Con un solo comando debo poder levantarlo todo en cualquier ordenador.

**Decidido:**

- **`Dockerfile` de desarrollo:** imagen de Node (versión LTS fijada, por ejemplo `node:22-alpine`) con las dependencias del proyecto. Todos los comandos (`npm install`, `npm run dev`, pruebas, `npm run build`) se ejecutan dentro del contenedor, nunca en mi máquina.
- **`docker-compose.yml`:** con `docker compose up` arranca la app en `http://localhost:5173`, con recarga automática al cambiar el código (carpeta del proyecto montada como volumen y `node_modules` en un volumen aparte).
- **Supabase local:** para desarrollar sin tocar los datos reales, se usa Supabase en local, que también funciona con contenedores Docker (`supabase start`). Las migraciones de la base de datos y las funciones del servidor se prueban ahí antes de subirlas.
- **Prueba en el móvil:** el servidor de desarrollo escucha en la red local (`--host 0.0.0.0`), para abrirlo desde el móvil en la misma wifi. La cámara necesita HTTPS, así que se añade un certificado de desarrollo o un túnel gratuito.
- **Variables de entorno:** las claves van en un archivo `.env` que no se sube a GitHub. Hay un `.env.example` con los nombres de las variables, sin valores.
- **Publicación:** el `npm run build` también se hace en Docker, y el resultado se publica en Vercel (gratis). En producción no se ejecuta ningún contenedor, porque eso obligaría a pagar un servidor.
- **Opcional:** un `Dockerfile` de producción (Nginx sirviendo la carpeta compilada) por si algún día quiero alojarla en mi propio ordenador o servidor.

**A criterio del constructor:** la versión exacta de Node, si se usa un dev container de VS Code además de Docker Compose, y cómo se resuelve el HTTPS en local.

## Todo gratis: dónde alojar cada pieza

Toda la app cabe en planes gratuitos y en ninguno de ellos se añade tarjeta, así que no puede llegar ningún cobro. Si se agota algún límite, esa función deja de responder hasta el día siguiente, pero no cobra.

| Pieza | Servicio gratuito | Límites que importan | ¿Alcanza? |
| --- | --- | --- | --- |
| Web (lo que se instala en el móvil) | Vercel Hobby | 100 GB de transferencia al mes; solo uso no comercial | De sobra |
| Base de datos, acceso y fotos | Supabase, plan Free | 0,5 GB de base de datos, 1 GB de fotos, 5 GB de tráfico. Se pausa tras una semana sin actividad | Sí, con los cuidados de abajo |
| Funciones del servidor | Supabase Edge Functions | 500.000 llamadas al mes | De sobra |
| IA de visión (portadas) | API de Gemini, plan gratuito (clave desde Google AI Studio) | Límites por minuto y por día según el modelo, consultables en AI Studio | Sí, para uso personal |
| IA de respaldo (opcional) | Cloudflare Workers AI, modelo de visión Llama 3.2 | 10.000 "neuronas" al día | Para cuando se agote Gemini |
| Datos por ISBN | Google Books, Open Library, AniList | Gratis | Sí |

**Cuidados para no quedarse sin servicio:**

- **Pausa de Supabase:** usar la app ya genera actividad. Además, un GitHub Action gratuito hará una consulta pequeña cada 3 días. Si aun así se pausa, se reactiva desde el panel de Supabase, y mientras tanto la copia local del móvil sigue funcionando.
- **Fotos:** guardar solo una miniatura de unos 400 px (unos 40 KB). Así 1 GB da para más de 20.000 portadas. Si Google Books tiene la portada, se guarda su enlace en vez de la foto.
- **Privacidad de Gemini gratis:** Google solo garantiza que no usa los datos para mejorar sus productos en el plan de pago, así que en el gratuito puede usarlos. Por eso solo se envían fotos de portadas, nunca datos personales.
- **Cuota de IA agotada:** se muestra un aviso, se ofrece entrada manual o el escaneo del ISBN, y opcionalmente se prueba con Workers AI.
- **Dirección web:** se usa la gratuita de Vercel (algo como `hondana.vercel.app`). No hace falta comprar dominio.

Fuentes: [Supabase, precios](https://supabase.com/docs/pricing) · [Supabase, pausa de proyectos](https://supabase.com/docs/guides/platform/free-project-pausing) · [Vercel, plan Hobby](https://vercel.com/docs/plans/hobby) · [Gemini API, facturación](https://ai.google.dev/gemini-api/docs/billing) · [Workers AI, precios](https://developers.cloudflare.com/workers-ai/platform/pricing/)

## Pantallas

En el móvil, la app tiene una barra inferior con cuatro pestañas: Buscar, Escanear, Colección y Estanterías. Los ajustes, las estadísticas, los préstamos y la exportación se abren desde el botón de perfil, arriba a la derecha. Se diseña primero para el móvil y se usa con una mano.

Las capturas de cada pantalla están en `diseno/capturas/`.

1. **Buscar (pantalla de inicio)** · `1-Buscar.png`: un campo de búsqueda con el foco puesto al abrir. Al escribir "berserk 23" muestra al momento "YA LO TIENES" en verde o "No lo tienes" en coral, en letra grande, con la edición, la ubicación ("Estantería 1 · Balda 2 →") y cuántos faltan de la serie. Debajo, un botón grande de escanear y los añadidos recientes.
2. **Escanear** · `2-Escanear.png`: cámara a pantalla completa, un selector ISBN / Portada, la ubicación "Guardando en…" y el contador de la sesión, con opción de deshacer el último.
3. **Confirmar tomo** · `3-Confirmar.png`: ficha que aparece desde abajo tras reconocer un tomo, con serie, número (botones − y +), editorial, estado y leído. Si la IA duda, el campo se marca en ámbar con una pista ("Tienes del 1 al 9: este sería el siguiente").
4. **Colección** · `4-Coleccion.png`: cuadrícula de series con su portada y una barra "18/24". Se puede filtrar por completas, incompletas, sigo comprando, editorial y no leídas, y ordenar por título, última compra o huecos.
5. **Ficha de serie** · `5-Serie.png`: datos de la serie y la rejilla de tomos numerados. Los que tengo van rellenos, los que faltan con borde discontinuo coral, los pedidos en ámbar y los prestados con un punto azul. Al tocar un tomo se edita. Tiene un botón "Copiar huecos" para llevar la lista a la tienda.
6. **Estanterías** · `6-Estanterias.png`: dibujo frontal de cada estantería con sus baldas y los lomos coloreados por serie. Al tocar una balda se ve lo que contiene. También se abre desde "Ver dónde está" en la búsqueda, con el tomo resaltado.
7. **Me faltan** · `7-MeFaltan.png`: la lista para llevar a la tienda. Huecos agrupados por serie, como chips con borde discontinuo ("17", "27–42") y los pedidos en ámbar. Por defecto muestra solo las series que sigo comprando, con la opción de ver todas. Tocar un número lo marca como comprado, y un botón fijo abajo copia la lista como texto. Se abre desde "faltan 18" en el resultado de búsqueda y desde el perfil.
8. **Perfil y ajustes:** estadísticas, préstamos, exportar e importar, color de acento y cerrar sesión. Sin diseño propio.

**Versión de escritorio (Decidido):** es la misma app, adaptada a pantalla ancha. Por debajo de unos 800 px de ancho usa las pantallas de móvil con la barra inferior. Por encima, la barra inferior se sustituye por un menú lateral fijo (Inicio, Colección, Estanterías, Me faltan, Estadísticas, Préstamos) y un botón "Escanear con la webcam".

- **Inicio** · `web-1-Inicio.png`: buscador grande (atajo Ctrl+K), el resultado con botones para ver la ubicación y la serie, "Añadidos hace poco" en 6 columnas y, a la derecha, el resumen (tomos, series, completas, huecos) y "Siguientes a comprar".
- **Colección** · `web-2-Coleccion.png`: cuadrícula adaptable de unas 6 columnas, con filtros, orden y la ubicación de cada serie bajo su portada.
- **Estanterías** · `web-3-Estanterias.png`: tres columnas: la lista de estanterías, el dibujo grande de las baldas y un panel con el contenido y la ocupación de la balda elegida.
- **Ficha de serie** · `web-4-Serie.png`: portada grande, datos, selector de edición, resumen (tengo, me faltan, leídos, pedido), la rejilla de tomos en 14 columnas y, debajo, "Dónde están" (baldas y préstamos) y "Huecos".
- La confirmación de tomo se abre como ventana, con el mismo contenido que en el móvil.

Aspecto visual: oscuro por defecto (con opción clara), con las portadas como protagonistas. **A criterio del constructor** los detalles no dibujados, siempre que las pantallas Buscar y Escanear sean muy rápidas.

## Guía de diseño

La app debe verse como el diseño de referencia: oscura, sobria, con las portadas como protagonistas y un único acento ámbar. En `diseno/capturas/` hay una imagen PNG de cada pantalla, que es la referencia visual principal: siete de móvil y cuatro de escritorio (las que empiezan por `web-`). En `diseno/html/` está el HTML de cada una. Úsalo como referencia exacta de medidas, colores y textos, no como código para copiar, porque usa un formato propio del editor de diseño. En el diseño, las portadas son bloques de color provisionales y los datos (series, números, estanterías) son de ejemplo.

**Colores (Decidido):**

| Nombre | Valor | Uso |
| --- | --- | --- |
| Fondo | `#0E0E11` | Fondo general |
| Fondo de cámara | `#050507` | Pantallas de escaneo y confirmación |
| Superficie | `#17171C` | Tarjetas, botones secundarios |
| Superficie elevada | `#1F1F26` / campos `#1A1A20` | Filas destacadas, campos de formulario |
| Barra inferior y menú lateral | `#121216` | Barra de pestañas, menú lateral y hojas inferiores |
| Borde | `#2A2A33` | Bordes de 1 px |
| Texto | `#F4F4F5` | Texto principal |
| Texto secundario | `#C4C4CC` / `#A1A1AA` | Detalles y etiquetas |
| Acento | `#FFB224`, texto encima `#16120A` | Botón principal, pestaña activa, resaltados |
| Lo tengo | `#3DD68C`, fondo al 10 % | Aviso "YA LO TIENES", serie completa |
| Falta | `#FF8A6B` | Tomos que faltan (borde discontinuo) |
| Revisar | `#FFC857` | Baja confianza de la IA |
| Prestado | `#7C9CFF` | Punto en los tomos prestados |

El acento debe ser una variable única, para poder cambiarlo desde ajustes. El estado nunca se indica solo con color: siempre va acompañado de texto, icono o estilo de borde.

**Icono de la app:** en la carpeta `icono/` hay versiones de 512, 192, 180 (iPhone) y 32 px (favicon), y una `icon-maskable-512.png` para Android. Representa tomos de colores en una balda, con los colores de la app. Úsalos en el manifiesto de la PWA.

**Tipografía:** Space Grotesk 700 para títulos (22–30 px, interletrado −0,02 em) y para los números de tomo. Inter 400–700 para el resto (13–17 px). Las dos son de Google Fonts.

**Formas y medidas:**

- Móvil: margen lateral de 20 px y separación entre bloques de 14–20 px. Escritorio: menú lateral de unos 248 px y contenido con 40 px de margen.
- Radios: 8 px en portadas y celdas de tomo, 12 px en campos y botones secundarios, 14–16 px en botones principales y tarjetas, 20–24 px en la tarjeta de resultado y las hojas inferiores, y forma de píldora en chips y selectores.
- Toda zona táctil mide al menos 44 px. Los botones principales del móvil miden 56–60 px de alto.
- Iconos de trazo de 1,8–2 px (por ejemplo, la librería Lucide). Nada de emojis.

**Componentes:**

- **Botón principal:** fondo ámbar, texto oscuro en negrita.
- **Botón secundario:** transparente con borde `#2A2A33`.
- **Chips de filtro y control segmentado:** la opción activa va con fondo blanco y texto oscuro, y las demás con borde.
- **Portada:** imagen con proporción aproximada de 2:3 y radio de 8 px. Si no hay foto, un bloque de color con el título y el número.
- **Barra de progreso:** 4 px de alto, en ámbar, o en verde si la serie está completa.
- **Celda de tomo:** rejilla de 7 columnas y 52 px de alto en el móvil. Rellena si lo tengo, con borde discontinuo coral si falta, en ámbar si está pedido y con un punto azul si está prestado.
- **Dibujo de estantería:** cada balda es una fila de lomos finos del color de la serie, con un pequeño hueco entre series. La balda activa va con borde ámbar y el tomo buscado resaltado con brillo ámbar.
- **Navegación:** barra inferior de cuatro pestañas en el móvil y menú lateral en escritorio, con la opción activa en ámbar.

**Detalles de experiencia que hay que respetar:**

- En Buscar, el campo tiene el foco al abrir y el resultado aparece mientras escribo, sin pulsar nada.
- Al escanear, la cámara se abre ya activa, y la ubicación "Guardando en…" y el contador de la sesión están siempre visibles.
- En la ficha de confirmación, si la IA duda, el campo dudoso se marca en ámbar y aparece una pista útil.
- Tras guardar un tomo hay opción de deshacer durante unos segundos.

## Plan de trabajo por fases

Son seis fases y cada una termina con algo que puedo usar de verdad. La IA no empieza una fase hasta que yo doy por buena la anterior.

0. **Preparación:** proyecto creado dentro de Docker (Dockerfile, docker-compose.yml y Supabase local), Supabase conectado, acceso con mi email, app desplegada e instalable en el móvil.
   - *Aceptación:* con Docker Desktop instalado y nada más, ejecuto `docker compose up` y la app arranca en local. Abro la URL publicada en el móvil, la instalo, entro con mi email y veo una pantalla vacía con el nombre Hondana.
1. **Colección manual:** series, ediciones y tomos con alta, edición y borrado a mano; rejilla de huecos; búsqueda "¿lo tengo?" con copia local; estanterías y baldas, ubicación de cada tomo y vista visual de las estanterías; exportar e importar en JSON y CSV; versión de móvil y de escritorio.
   - *Aceptación:* doy de alta 3 series y unos 20 tomos repartidos en 2 baldas, y los veo en su sitio en la vista de estanterías. En modo avión, la búsqueda responde bien en menos de 1 segundo. Exporto, borro todo, importo y no se pierde nada.
2. **Escaneo de ISBN:** lector de código de barras, aviso "YA LO TIENES", búsqueda en fuentes externas, ficha de confirmación y "Guardando en…".
   - *Aceptación:* escaneo 10 tomos reales en Android e iPhone. Los repetidos se detectan siempre y los nuevos se dan de alta en menos de 10 segundos cada uno.
3. **Reconocimiento de portada y modo ráfaga:** función en el servidor con IA de visión, uso de mis series como contexto, confianza y modo ráfaga.
   - *Aceptación:* con 20 portadas sin ISBN legible, la serie se acierta en 18 o más y el número se acierta o se corrige con un toque. Ningún tomo se guarda sin mi confirmación.
4. **Foto de estantería:** una foto de los lomos devuelve una lista de tomos detectados que reviso, marco y guardo de golpe.
   - *Aceptación:* en un estante de unos 15 tomos detecta la mayoría y los que tienen dudas quedan marcados.
5. **Extras:** préstamos, estadísticas, lista "Me faltan" compartible y, de forma opcional, avisos de novedades.

En cada fase la IA incluye pruebas automáticas de la lógica principal (cálculo de huecos, detección de repetidos, validación de la respuesta de la IA) y un README con cómo desplegar.

## Riesgos y decisiones abiertas

| Riesgo | Qué hacer |
| --- | --- |
| Las fuentes por ISBN no conocen muchas ediciones españolas | Pasar a la foto de portada y guardar el ISBN tras confirmar, para que la base propia crezca |
| La IA confunde el número de tomo | Ficha de confirmación obligatoria y número editable con botones de más y menos |
| La cámara web va mal en iPhone | Probar en Safari de iOS desde la fase 2. Si falla, añadir un botón para subir una foto de la galería |
| Pérdida de datos | Exportación con un toque y aviso si hace más de 30 días de la última copia |
| Se agota la cuota gratuita de la IA | Aviso en pantalla, entrada manual o ISBN como alternativa y, opcionalmente, Workers AI como respaldo |

**Decisiones abiertas (me las pregunta la IA antes de la fase que las necesita):**

- [ ] ¿Guardo precio y fecha de compra de cada tomo, o sobra?
- [ ] ¿Cuántos tomos tengo aproximadamente? (afecta a la carga inicial y a la fase 4)
- [ ] ¿Quiero avisos de novedades (fase 5)?
