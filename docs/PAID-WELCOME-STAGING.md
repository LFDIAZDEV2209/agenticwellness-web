# Prueba de bienvenida por correo de Agentic Wellness AI

El checkout público simula el pago en el navegador y **no envía correos**.
Para comprobar el correo, usa un build de staging con
`VITE_PAID_ACTIVATION_DEMO=true` y sin pasarela configurada. En la simulación
usa solo datos de prueba: tarjeta `4242 4242 4242 4242`, vencimiento
`12/34` y código `123`. El navegador valida la tarjeta sin enviarla ni
guardarla. El checkout conectado solicita el correo de bienvenida sin cobrar.

## Configurar el entorno

Compila y sirve el sitio de staging bajo su propio origen HTTPS. Si
`/api/auth/` se enruta al Gateway desde ese mismo host, no es necesario
configurar una URL distinta. Si el Gateway tiene otro origen, define
`VITE_GATEWAY_BASE_URL` como su origen HTTPS y permite el origen web en CORS.

```sh
VITE_PAID_ACTIVATION_DEMO=true npm run build -- --mode staging
```

En **Auth de staging**, configura lo siguiente:

- `PaidActivationDemo__Enabled=true` y `PaidActivationDemo__WebBaseUrl` con
  el origen HTTPS donde se sirven las rutas de bienvenida.
- `PaidActivationDemo__AllowedEmails__0` con la dirección exacta del
  destinatario de la prueba. Agrega índices para otros destinatarios
  aprobados. No se crea un registro de compra para correos no autorizados.
- `Email__Provider=Smtp`, `Email__SmtpHost`, `Email__SmtpPort` (STARTTLS,
  normalmente 587) y `Email__SmtpUseSsl=true`. Configura `Email__From` con el remitente
  verificado, y las credenciales SMTP en el gestor de secretos del backend.
  La web nunca recibe las credenciales SMTP.
- `Email__FromName=Agentic Wellness AI` y
  `Email__Transactional__Name=Agentic Wellness AI` para usar el nombre
  del sitio en el remitente y en el cuerpo.
- `DataProtection__KeyRingPath` como anillo de claves persistente,
  compartido entre las réplicas de Auth del entorno.

Usa Mailpit para el ensayo local. Para probar con tu correo real, usa
el relay SMTP autorizado de staging en vez de Mailpit. No actives el
pago simulado en producción.

## Comprobar la entrega

1. En staging, abre **Membresía**, selecciona un plan y elige **Continuar a la
   demostración**. Confirma un pago simulado con la tarjeta de prueba y el
   correo autorizado.
2. **Revisa tu correo** confirma que Auth aceptó la compra y solicitó el
   envío. La prueba de entrega efectiva es encontrar el mensaje en el
   buzón destinatario, con el asunto **Te damos la bienvenida a Agentic Wellness
   AI** y el botón **Abrir la app**. Para un buzón externo, comprueba también
   spam o cuarentena si el relay aceptó el correo y no aparece en la bandeja.
3. Conserva la pestaña del comprobante si necesitas reenviar. El reenvío
   usa la clave opaca de esa compra e invalida el enlace anterior.
4. Valida el botón en un teléfono con la app instalada y verifica que
   entre al flujo de cuenta y objetivo. Hace falta publicar los archivos
   de asociación de iOS y Android en `.well-known` en ese mismo origen
   y usar builds firmados para ese host. El build genera AASA y genera
   `assetlinks.json` si configuras `PAID_WELCOME_ANDROID_SHA256` con la
   huella de la firma. Sirve ambos como JSON con 200 directo y sin redirección.
5. Si la app no está instalada, se muestra el fallback. Las URL
   `VITE_IOS_APP_STORE_URL` y `VITE_ANDROID_PLAY_STORE_URL` son opcionales
   hasta que existan fichas. No se reenvía el token a ninguna tienda.

`node e2e/paid-welcome-web.mjs` verifica checkout, comprobante, reenvío y
fallback de tiendas. Usa un Gateway simulado en esa prueba web. Para verificar
entrega real vía SMTP en un entorno local, ejecuta el ensayo integrado de la
app `e2e/paid-welcome-integration.mjs` con un checkout conectado, Auth,
API, Gateway, PostgreSQL y Mailpit.

## Checkout público (KAN-195)

Con `VITE_PUBLIC_DEMO_WELCOME=true` el checkout de **Membresía** usa el
formulario original: correo editable y tarjeta de demostración en el mismo
paso, sin código ni enlace previo. Al terminar de escribir un correo válido
(debounce) o al salir del campo, la web llama a `checkout/availability` con
`{ email }`; las solicitudes viejas se abortan. Si el correo ya tiene cuenta o
un pago pendiente de activación se muestra solo «Este correo ya está en uso.»
(sin distinguir el caso); si está disponible no se muestra nada. La
confirmación queda deshabilitada hasta que el correo actual pase la
comprobación, y va a `confirm-public` con el `availabilityToken` (solo en
memoria). Un `409` al confirmar muestra el mismo mensaje sin recibo; un `400
invalid_checkout_availability` repite la comprobación en silencio y espera otro
clic. Plan y tarjeta se conservan. Ningún correo sale antes de una compra
simulada confirmada y la tarjeta nunca se envía. El flag tiene prioridad sobre
la demo conectada de staging y sobre la simulación local; en ese build los
fragmentos `#checkout-test=` y `#checkoutToken=` (enlaces antiguos) se quitan
de la URL y se ignoran. Sin el flag, staging y la simulación local no cambian.

Las llamadas son siempre de mismo origen (`/api/…`): en desarrollo pasan por el
proxy de Vite (`DEV_PROXY_TARGET`), que conserva la cabecera `Origin`. En Auth,
configura `PaidActivationDemo__PublicCheckoutEnabled=true` y
`PaidActivationDemo__WebBaseUrl` con el origen exacto de la web. En un build de
staging con el Gateway en otro origen (`VITE_GATEWAY_BASE_URL`), el checkout
público no usa ese origen: `/api/auth/paid-activation/demo/` debe enrutarse
desde el mismo host de la web.

`node e2e/public-checkout-availability.mjs` cubre debounce y blur, respuestas
viejas, correo en uso, carrera (409), comprobación vencida (400), 429 y red,
móvil, prioridad del flag y los flujos sin flag con un backend simulado.
