# Bienvenida de demostración en la web pública

- Con `VITE_PUBLIC_DEMO_WELCOME=true`, `/membresia` confirma un pago simulado sin código privado e indica que no hay cobro. Auth debe tener habilitado `PaidActivationDemo__PublicCheckoutEnabled=true` antes de desplegar ese build web.
- Sin ese flag web, la página habitual conserva el pago de demostración en el navegador. No cobra ni solicita correos.
- La prueba autorizada comienza en la misma ruta con un fragmento privado de la forma `/membresia#checkout-test=<clave>`. La clave es de 32 bytes en Base64url sin relleno. No debe pasar por repositorios, analítica ni parámetros de búsqueda.
- La vista quita el fragmento antes de montarse y mantiene la clave solo en memoria. El comprobante, la dirección de correo y la clave de reintento se envían al Auth del mismo origen. El formulario no transmite el nombre ni los datos de tarjeta. Un reintento del mismo correo y plan reutiliza el identificador de pago.
- La confirmación indica que se solicitó el correo, no que llegó. Auth debe validar la autorización y el destinatario. La prueba web no debe usar datos de tarjetas reales.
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

## Asociación iOS

El archivo en `public/.well-known/apple-app-site-association` limita el App
ID `XZSSM34MU6.com.coppadresd.mobile` a las dos rutas del correo. El deploy lo
publica como JSON. En CloudFront, `agenticwellness-spa-rewriter` debe ejecutar
la versión de `ops/spa-rewriter.js` para servir ese archivo sin enviarlo al SPA.
Verifica con `node scripts/check-ios-association.mjs`. La asociación no habilita
el alta nativa ni cambia el checkout.
