# Bienvenida de demostración en la web pública

- Con `VITE_PUBLIC_DEMO_WELCOME=true`, `/membresia` confirma un pago simulado sin código privado e indica que no hay cobro. Auth debe tener habilitado `PaidActivationDemo__PublicCheckoutEnabled=true` antes de desplegar ese build web.
- En ese modo, el pago simulado solo aparece tras verificar el correo. La página envía `{ email, language }` a `checkout/start` (respuesta genérica 202; 429 pide reintentar). El correo abre `/membresia` o `/membership` con `#checkoutToken=<opaco>`; la web quita el fragmento con `history.replaceState` antes de montar y guarda el token solo en memoria, sin registros ni almacenamiento.
- `checkout/status` decide la vista: `eligible` abre el pago con el correo verificado en solo lectura (si ya había un plan elegido en esa pestaña se conserva; si no, se vuelve a elegir); `active_membership` impide pagar y ofrece instrucciones de acceso; `activation_pending` impide un segundo pago y ofrece reenviar la activación. Ambas acciones usan `checkout/recover` (202 genérico, 429 reintentar, 409 vuelve a consultar el estado). Un enlace inválido (400 `invalid_checkout_verification`) vuelve a pedir el correo.
- Solo `confirm-public` recibe `verificationToken`. Si responde 409, la membresía cambió: no se muestra recibo y se vuelve a consultar el estado. Si responde 400 `invalid_checkout_verification`, el enlace venció: se descartan el token y el intento y se vuelve a pedir el correo.
- Con el flag público, un fragmento `#checkout-test=` (al cargar, en la misma pestaña o por navegación del SPA) se quita de la URL y se descarta: nunca abre el formulario editable ni se envía al backend. La prueba privada solo existe en builds sin ese flag.
- Sin ese flag web, la página habitual conserva el pago de demostración en el navegador. No cobra ni solicita correos.
- La prueba autorizada comienza en la misma ruta con un fragmento privado de la forma `/membresia#checkout-test=<clave>`. La clave es de 32 bytes en Base64url sin relleno. No debe pasar por repositorios, analítica ni parámetros de búsqueda.
- La vista quita el fragmento antes de montarse y mantiene la clave solo en memoria. El comprobante, el nombre de contacto, el correo y la clave de reintento se envían al Auth del mismo origen. El nombre del titular y los demás datos de la tarjeta no se transmiten. Un reintento del mismo contacto y plan reutiliza el identificador de pago.
- La confirmación muestra la referencia de soporte asignada por Auth y dice que se solicitó el correo, no que llegó. La misma referencia aparece en el correo y se puede buscar en Suscripciones del ERP.
- Los enlaces del correo usan `/activar-membresia` o `/activate-membership`. Si el SO no abre la app, la web elimina el fragmento y muestra el respaldo sin canjear el token. No se publica una asociación nativa por defecto. Hasta contar con las fichas reales, el respaldo indica **Próximamente**.
- Cuando existan fichas reales, el build admite `VITE_IOS_APP_STORE_URL`, `VITE_ANDROID_PLAY_STORE_URL` y `VITE_PAID_WELCOME_ANDROID_PACKAGE`. Solo se aceptan URLs HTTPS de las tiendas oficiales. La ficha de Android debe coincidir con el paquete configurado.

Para comprobar el build de producción en navegador sin llamar a servicios reales, ejecuta `node e2e/live-paid-welcome.mjs`. Puede indicarse el directorio que contiene Playwright mediante `COP_PLAYWRIGHT_APP_DIR`.

`node e2e/public-demo-auth.mjs` comprueba también la persistencia, el correo
capturado en Mailpit y la trazabilidad ERP usando un Auth y PostgreSQL
desechables. Configura `COP_PUBLIC_DEMO_WEB_URL` y
`COP_PUBLIC_DEMO_INBOX_URL` en loopback, y un usuario ERP sintético con
`COP_PUBLIC_DEMO_ADMIN` y `COP_PUBLIC_DEMO_ADMIN_PASSWORD`. En Auth local,
activa `PaidActivationDemo__PublicCheckoutEnabled`, apunta `WebBaseUrl`
al origen del sitio Vite y migra los esquemas Auth y API.
Con `COP_PUBLIC_DEMO_ERP_URL` en loopback, también busca los mismos
registros desde la vista de Suscripciones existente.

## Asociación iOS

El archivo en `public/.well-known/apple-app-site-association` limita el App
ID `XZSSM34MU6.com.coppadresd.mobile` a las dos rutas del correo. El deploy lo
publica como JSON. En CloudFront, `agenticwellness-spa-rewriter` debe ejecutar
la versión de `ops/spa-rewriter.js` para servir ese archivo sin enviarlo al SPA.
Verifica con `node scripts/check-ios-association.mjs`. La asociación no habilita
el alta nativa ni cambia el checkout.
