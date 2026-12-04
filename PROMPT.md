# Prompt para empezar

Copia el texto de abajo en la IA de programación y adjunta (o deja en la carpeta del proyecto) `PLAN.md` y la carpeta `diseno/`.

```text
Vas a construir Hondana, una app personal para gestionar mi colección de manga, siguiendo el plan de PLAN.md.

Reglas:
- Sigue las fases en orden (0 a 5). Al terminar cada fase, para, dime cómo probarla y espera mi visto bueno.
- Lo marcado como "Decidido" no se cambia sin preguntarme. Lo marcado como "A criterio del constructor" lo decides tú y me lo explicas en una línea.
- Antes de usar cada API externa, comprueba que existe, cómo se usa hoy y sus límites.
- Las claves de API nunca van en el código del navegador: solo en funciones del servidor.
- Si algo del plan es ambiguo o imposible, pregúntame en vez de inventar.
- Escribe la interfaz en español.
- Todo debe funcionar en planes gratuitos sin tarjeta (Cloudflare Pages, Supabase Free, Gemini gratis). No uses ningún servicio de pago.
- Todo el proyecto se crea y se ejecuta dentro de contenedores Docker (ver "Desarrollo dentro de Docker" en PLAN.md). No me pidas instalar Node ni otras herramientas en mi ordenador: solo Docker Desktop.
- La interfaz debe parecerse lo más posible a las capturas de diseno/capturas/ (móvil y escritorio), siguiendo la "Guía de diseño" del plan. El HTML de diseno/html/ sirve para consultar medidas y colores exactos.

Empieza por la fase 0: dime qué cuentas gratuitas necesito crear (Cloudflare, Supabase, Google AI Studio, GitHub), qué tengo que instalar (solo Docker Desktop) y qué datos tienes que pedirme.
```
