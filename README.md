# Agentic Wellness — Web pública

Web pública de **Agentic Wellness** (`https://agenticwellness.ai/`), construida con React 19,
TypeScript 6 y Vite 8. Incluye la landing, membresía, atención al usuario y flujos públicos de
cuenta disponibles en esta rama.

## Identidad vigente — obligatoria

- El producto activo es **Agentic Wellness**. CoppAddresd/coppadresd es una marca separada con
  corte `coppadresd-final-2026-11-22`; no copies sus logotipos, colores, textos ni decisiones de
  diseño para trabajo nuevo.
- Los nombres históricos de la carpeta, del paquete y de recursos AWS (`coppadresdWeb`,
  `copp-adresd-web`, `cooppadresd-*`) son identificadores técnicos, no la marca del producto.
- La infraestructura `coppadresd-prod-*` y los repos `coppadresd-archive-*` pertenecen al producto
  separado. Nunca los uses para desplegar o probar Agentic Wellness.
- El correo de atención al usuario es `info@antaresbiohacking.com` (`src/config/contact.ts`), por
  decisión del owner (21-12-2026). El buzón está pendiente de crear.
- La página vive en `/atencion-al-usuario`. `/atencion-al-paciente` redirige a ella porque sigue
  declarada en enlaces publicados (perfil de WhatsApp Business); no retires esa redirección.
- `vision-reviewer` y `@vision` están retirados. La revisión visual se realiza con Playwright MCP,
  capturas, consola/red y el criterio del agente ejecutor + orquestador.

## Comandos

```sh
npm ci
npm run dev        # http://127.0.0.1:5174
npm run check      # TypeScript
npm run build      # build de producción en dist/
npm run check:seo  # metadata, sitemap, robots, JSON-LD y marca del build
npm run preview    # http://127.0.0.1:4174
```

Los servidores de desarrollo y preview se ejecutan siempre en background y se cierran por PID
verificado al terminar. El repo usa npm y `package-lock.json`; no mezcles gestores ni edites el
`yarn.lock` histórico desde otro checkout.

## Estructura

- `src/landing/`: landing, contenido bilingüe y componentes de la experiencia principal.
- `src/membership/`: membresía y checkout de demostración. No procesa cargos reales.
- `src/account/`, `src/user-support/`: páginas públicas de cuenta y atención al usuario.
- `src/seo/usePageMeta.ts`: título, descripción, canonical y metadatos sociales por ruta.
- `src/styles/brand.css`: acción primaria Agentic Wellness y estados compartidos del CTA.
- `public/`: favicon, símbolo, robots, sitemap, portada social y variantes estáticas del hero.
- `scripts/check-seo.mjs`: verificación sin dependencias del contenido de `dist/`.

## Reglas de producto

- Conserva ES/EN, tema claro/oscuro, WCAG 2.2 AA, navegación por teclado y
  `prefers-reduced-motion`.
- No añadas claims clínicos, métricas, reseñas ni datos estructurados `Product/Offer` mientras el
  checkout sea de demostración.
- No cambies precios, pasos, referencias, `CHECKOUT_URL`, `client_reference_id`, tiempos, WhatsApp
  ni textos legales/demo sin una propuesta y aprobación explícitas.
- No actives ni mezcles trabajo de pagos/activación de `origin/dev` en `main`: su promoción se
  integra y valida por separado.

## Imágenes con paralaje

Las fotos editoriales de la landing (hero, teselas de plataforma, wearables y CTA
final) usan `<img-auto-parallax>` con un mapa de profundidad **precompilado**:
el visitante descarga un PNG de decenas de KB, nunca el modelo ONNX de 19 MB.
El efecto solo se activa en equipos con puntero fino, WebGPU, sin
`prefers-reduced-motion` y sin ahorro de datos; en el resto se pinta el `<img>`
original, sin cambios visuales ni de rendimiento.

- Runtime: `public/parallax/` (build CDN 0.3.1 de `img-auto-parallax`, MIT).
  Solo se carga cuando el efecto se activa y no entra en el bundle de Vite.
  Al mejorar, se sirve la variante real del tamaño × DPR (sin `srcset`), para
  que la GPU reciba el bitmap completo y no una versión reducida por densidad.
- Mapas: `*.depth.png` junto a cada foto (hero en `public/media`, fotos en
  `src/assets/aw`). Regenerar tras cambiar una foto:
  `python scripts/generate-depth-maps.py` (requiere Pillow y Node 22+).
- No aplicar a capturas de UI de la app ni a logos: el texto y los bordes se
  deforman y pierden legibilidad.

## QA

Antes de abrir PR:

1. `npm ci && npm run check && npm run build && npm run check:seo`.
2. Playwright MCP en 390/768/1440, ES/EN y claro/oscuro para las rutas afectadas.
3. Teclado, foco, consola/red, reduced motion, overflow y estados de los controles.
4. Si cambia el hero o las imágenes, medir LCP/CLS en build servido con compresión equivalente a
   producción y conservar la evidencia.

### Recuperación de contraseña

`/recuperar-cuenta` (alias `/recover-account`) recibe el enlace de Auth con `userId`, `token` y
`lang` en el fragmento. `main.tsx` lo retira de la URL antes de montar React y la página lo
conserva solo en memoria hasta enviarlo a `POST /api/auth/account/password-reset/confirm` del
mismo origen. La página no usa cookies, `Referer`, almacenamiento ni consola. Prueba con Auth
simulado y sin cuentas reales:

```sh
COP_PLAYWRIGHT_APP_DIR=<directorio con playwright instalado> node e2e/password-reset.mjs
```

Auth usa `https://www.agenticwellness.ai/recuperar-cuenta` como destino del correo.
iOS puede abrir el enlace en una versión de la app que incluya
`applinks:www.agenticwellness.ai` y admita las rutas de recuperación. Las
versiones sin esa asociación y los dispositivos sin la app mantienen el
formulario web. La asociación iOS contiene únicamente las dos rutas de
recuperación y las dos de activación de membresía. Verifica el contrato con
`node scripts/check-ios-association.mjs`. Después del despliegue, comprueba
que el CDN de Apple publica ambas rutas de recuperación para
`www.agenticwellness.ai` antes de probar en el iPhone con la versión actualizada.

## Despliegue

Los cambios llegan por **PR a `main`**, nunca por push directo. El workflow
`.github/workflows/deploy-web.yml` ejecuta TypeScript, build y `check:seo`; después publica en
S3 `agenticwellness-web-prod`, invalida CloudFront `E1ZP9OC19HM5K4` y comprueba la respuesta de
`www.agenticwellness.ai`.

`sitemap.xml`, `robots.txt` y `og-cover.jpg` se versionan en `public/`. El workflow no borra otros
archivos de la raíz del bucket; no reintroduzcas el antiguo sitemap de `coppadresd.com`.

Tras el despliegue se verifican home, membresía, sitemap, robots, portada social, canonical,
consola y el flujo de membresía únicamente hasta el paso de pago, sin completar compras reales.
