# Bienvenida de demostración en la web pública

- Con `VITE_PUBLIC_DEMO_WELCOME=true`, `/membresia` confirma un pago simulado sin código privado e indica que no hay cobro. Auth debe tener habilitado `PaidActivationDemo__PublicCheckoutEnabled=true` antes de desplegar ese build web.
- En ese modo, `/membresia` (y `/membership`) mantiene el formulario original: nombre completo, correo y tarjeta de prueba en el mismo paso. Un correo con formato válido se comprueba en línea con `checkout/availability` (solo `{ email }`) tras una pausa al escribir o al salir del campo; las respuestas de un correo anterior se descartan. Un correo con cuenta existente o con pago pendiente muestra el mismo mensaje en línea («Este correo ya está en uso.»); un correo disponible no muestra nada. Un 429 o un error de red se reintenta solo.
- El botón de confirmación queda deshabilitado hasta que el correo actual esté disponible. Solo `confirm-public` recibe el `availabilityToken` (en memoria, nunca en la URL ni en almacenamiento) junto con `memberName`. Un 409 muestra el mismo mensaje en uso, sin recibo, y conserva nombre, plan y tarjeta; un 400 `invalid_checkout_availability` vuelve a comprobar en silencio y espera otro clic.
- Los enlaces antiguos con `#checkoutToken=` se quitan de la URL antes de montar y se ignoran.
- Sin ese flag web, la página habitual conserva el pago de demostración en el navegador. No cobra ni solicita correos.
- La prueba autorizada comienza en la misma ruta con un fragmento privado de la forma `/membresia#checkout-test=<clave>`. La clave es de 32 bytes en Base64url sin relleno. No debe pasar por repositorios, analítica ni parámetros de búsqueda.
- La vista quita el fragmento antes de montarse y mantiene la clave solo en memoria. El comprobante, el nombre de contacto, el correo y la clave de reintento se envían al Auth del mismo origen. El nombre del titular y los demás datos de la tarjeta no se transmiten. Un reintento del mismo contacto y plan reutiliza el identificador de pago.
- La confirmación muestra la referencia de soporte asignada por Auth y dice que se solicitó el correo, no que llegó. La misma referencia aparece en el correo y se puede buscar en Suscripciones del ERP.
- Los enlaces del correo usan `/activar-membresia` o `/activate-membership`. Si el SO no abre la app, la web elimina el fragmento y muestra el respaldo sin canjear el token. La asociación iOS se publica independientemente de las fichas de las tiendas. Hasta contar con las fichas reales, el respaldo indica **Próximamente**.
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
ID `XZSSM34MU6.com.coppadresd.mobile` a las dos rutas de activación y las dos
rutas de recuperación. El deploy lo publica como JSON. En CloudFront,
`agenticwellness-spa-rewriter` debe ejecutar la versión de `ops/spa-rewriter.js`
para servir ese archivo sin enviarlo al SPA.
Verifica con `node scripts/check-ios-association.mjs`. La asociación no habilita
el alta nativa ni cambia el checkout.
