/**
 * Contenido de la página de membresía en ES/EN. La legalidad ES se conserva
 * del documento de referencia "Membresía COPP-ADRESD"; EN es su traducción.
 */

export interface ModuleContent {
  name: string;
  description: string;
}

export const membershipContent = {
  es: {
    metaTitle: "Membresía Agentic Wellness AI | Programa de bienestar",
    home: "Ir al inicio",
    backSite: "Volver a la web",
    close: "Cerrar",
    language: "Cambiar a inglés",
    light: "Activar modo claro",
    dark: "Activar modo oscuro",
    eyebrow: "PROGRAMA Agentic Wellness AI",
    hero: {
      title: ["Una membresía.", "Todo el acompañamiento."],
      description:
        "Un solo plan con todo incluido: acompañamiento con IA 24/7, control de medicamentos, nutrición inteligente, gamificación, SOS y comunidad. Paga mes a mes o ahorra pagando el año completo. Precios en USD.",
      facts: [
        "Acompañamiento con IA 24/7",
        "Un solo plan con todo incluido",
        "Ahorra 50 % pagando el año",
      ],
      scrollHint: "Configura tu plan",
    },
    stepper: ["Tu plan", "Pago seguro", "Confirmación"],
    heroNote:
      "Precios en dólares (USD). Cancela cuando quieras; los servicios incluidos son de un solo miembro.",
    sections: {
      plan: "Cómo quieres pagar",
      included: "Todo esto está incluido",
      includedHint:
        "El monitoreo inteligente depende de los dispositivos compatibles de cada persona. Agentic Wellness AI extrae y organiza sus datos. La app no realiza mediciones.",
      includedTag: "Incluido",
      recurring: "al año",
      recurringMonth: "por mes",
    },
    plans: {
      annual: {
        name: "Anual",
        note: "El año completo por un solo pago",
        badge: "Ahorra 50 %",
      },
      monthly: {
        name: "Mensual",
        note: "Mismo programa, pago mes a mes",
        badge: "$239.52 al año",
      },
      perMonth: "/mes",
    },
    core: [
      {
        id: "agent",
        icon: "sparkles",
        name: "Agente inteligente 24/7",
        description: "Acompañamiento de IA permanente.",
      },
      {
        id: "monitoring",
        icon: "pulse",
        name: "Monitoreo inteligente",
        description:
          "Reúne en la app los datos de tus dispositivos compatibles. Agentic Wellness AI extrae la información de esos dispositivos.",
      },
      {
        id: "medication",
        icon: "capsule",
        name: "Control de medicamentos",
        description:
          "Escanea o busca tu medicina, programa horarios, recibe recordatorios, controla tu inventario y registra efectos secundarios.",
      },
      {
        id: "nutrition",
        icon: "bowl",
        name: "Nutrición inteligente con IA",
        description:
          "Planes de 30 días como sugerencia del programa, que debes validar con un profesional de la salud avalado.",
      },
      {
        id: "gamification",
        icon: "star",
        name: "Gamificación",
        description:
          "Metas, retos personales, puntos y logros para mantener la constancia.",
      },
      {
        id: "sos",
        icon: "shield",
        name: "SOS y protección familiar",
        description: "Botón de ayuda y avisos a contactos de confianza.",
      },
      {
        id: "community",
        icon: "users",
        name: "Comunidad",
        description:
          "Clubes por interés, interacción entre miembros y publicaciones para compartir avances y apoyo.",
      },
    ],
    summary: {
      title: "Tu resumen",
      planAnnual: "Plan anual",
      planMonthly: "Plan mensual",
      equivalentRow: "Equivalente mensual",
      monthlyYearRow: "Total al año pagando mensual",
      annualRow: "Pagando anual serían",
      taxesRow: "Impuestos",
      taxesHint: "se calculan al pagar",
      dueAnnual: "el plan por un año",
      dueMonthly: "el mes en curso",
      savingsRow: "Tu ahorro",
      continue: "Continuar al pago seguro",
      secure: "Conexión segura. Este paso nunca pide datos de tarjeta.",
      demo: "Modo demostración: integramos la pasarela de pago próximamente; hoy no se procesan cargos reales.",
    },
    checkout: {
      eyebrow: "PASO 2",
      title: "Pago seguro",
      description:
        "Revisa tu membresía. Te llevaremos al proveedor de pagos para ingresar tu tarjeta; este sitio no la recibe.",
      contactTitle: "Tus datos",
      name: "Nombre completo",
      email: "Correo electrónico",
      emailPlaceholder: "nombre@example.com",
      cardTitle: "Datos de pago",
      cardNumber: "Número de tarjeta",
      cardName: "Nombre que aparece en la tarjeta",
      expiry: "Vencimiento",
      csc: "Código de seguridad",
      numberHint: "Formato: 1234 5678 9012 3456",
      expiryHint: "Formato: MM/AA",
      expiryPlaceholder: "MM/AA",
      cscHint: "3 o 4 dígitos",
      demoCard:
        "Demostración: usa la tarjeta de prueba publicada 4242 4242 4242 4242, vencimiento 12/34 y código 123. No ingreses una tarjeta real; los datos no se guardan ni se envían.",
      pay: "Pagar",
      back: "Volver a mi plan",
      processing: "Procesando pago…",
      errorCard:
        "El número de tarjeta no es válido. Revísalo e inténtalo de nuevo.",
      errorForm: "Completa los campos marcados.",
      whatsapp: "¿Prefieres ayuda humana? Continuar en WhatsApp",
      recap: { title: "Recibo de tu membresía" },
      secureNote: "El proveedor de pagos recibe tu tarjeta en su propia página; aquí solo enviamos el plan elegido.",
    },
    processing: {
      title: "Activando tu membresía",
      steps: [
        "Validando tu información",
        "Contactando al procesador de pagos",
        "Activando tu programa",
      ],
      note: "Demostración: ninguna tarjeta será cargada.",
    },
    simulation: {
      continue: "Continuar a la demostración",
      checkoutTitle: "Pago de demostración",
      checkoutDescription: "Prueba la activación, renovación, vencimiento y cancelación de una membresía de ejemplo.",
      pay: "Simular pago",
      receiptTitle: "Membresía de demostración",
      statusLabel: "Estado de la membresía de demostración",
      statusCaption: "Estado",
      status: { active: "Activa", expired: "Vencida", canceled: "Cancelada" },
      expires: "Fin del período simulado",
      renew: "Simular renovación",
      expire: "Simular vencimiento",
      cancel: "Simular cancelación",
      disclaimer: "La simulación se guarda solo en este navegador. No hay cobros, correos ni acceso a la app.",
      steps: ["Revisando el plan elegido", "Simulando la aprobación", "Activando la membresía de ejemplo"],
    },
    paidDemo: {
      description: "Confirma un pago simulado con un correo del buzón de pruebas. No se realizará ningún cobro.",
      stagingDescription: "Confirma un pago simulado con tu correo habilitado para esta prueba. No se realizará ningún cobro.",
      recipientNotEnabled: "Este correo no está habilitado para la prueba de staging.",
      email: "Correo electrónico",
      confirm: "Confirmar pago simulado",
      startTrial: "Iniciar prueba de demostración",
      trialStatus: "En prueba",
      inactiveHint: "Esta membresía de demostración no tiene acceso al contenido premium. No se hizo ningún cargo real.",
      eventError: "No pudimos actualizar la membresía. Intenta de nuevo.",
      eventConflict: "La membresía cambió. Revisa el estado actualizado antes de continuar.",
      receiptTitle: "Revisa tu correo",
      receiptHint: "Solicitamos un enlace de bienvenida al buzón de pruebas. Ábrelo para continuar la activación.",
      stagingReceiptHint: "Solicitamos el correo de bienvenida. Cuando llegue, abre el enlace en tu teléfono para continuar en la app.",
      receiptAmount: "Monto confirmado",
      recovering: "Buscando tu comprobante…",
      resend: "Reenviar correo de bienvenida",
      resent: "Solicitamos otro correo de bienvenida.",
      paymentError: "No pudimos confirmar el pago simulado. Intenta de nuevo.",
      resendError: "No pudimos solicitar otro correo. Intenta de nuevo.",
      rate: "Espera un momento e intenta de nuevo.",
    },
    publicCheckout: {
      description: "Esta es una demostración. Escribe tu nombre y tu correo, y confirma el pago simulado para recibir el enlace de bienvenida. No se realizará ningún cobro.",
      confirm: "Confirmar pago simulado",
      supportReference: "Referencia de soporte",
      receiptTitle: "Revisa tu correo",
      receiptHint: "Solicitamos el correo de bienvenida. Cuando llegue, abre el enlace en tu teléfono para continuar en la app.",
      recipientNotEnabled: "Este correo no está habilitado para esta prueba.",
      rate: "Espera un momento e intenta de nuevo.",
      paymentError: "No pudimos confirmar el pago simulado. Intenta de nuevo.",
      emailError: "Escribe un correo válido.",
      emailInUse: "Este correo ya está en uso.",
      checkRetry: "No pudimos comprobar el correo. Lo intentaremos de nuevo en un momento.",
    },
    done: {
      eyebrow: "PASO 3",
      title: "¡Tu membresía está lista!",
      description:
        "Reservamos la configuración que elegiste. En la versión real, este paso confirmaría el cobro y activaría tu cuenta al instante.",
      reference: "Referencia",
      nextTitle: "Esto pasa al finalizar el pago",
      next: [
        "Recibes el comprobante con el detalle de tu suscripción.",
        "El equipo de bienestar te prepara el onboarding en la app.",
        "Tu programa queda activo desde la primera semana.",
      ],
      again: "Configurar otra vez",
      home: "Volver al inicio",
      whatsapp: "Hablar con un asesor",
      disclaimer:
        "Modo demostración. Ninguna tarjeta fue cargada y tus datos no fueron enviados ni guardados.",
    },
    legalTitle: "Sobre este programa",
    legal:
      "Agentic Wellness AI ofrece información general de bienestar y acompañamiento. Actualmente la plataforma no cuenta con profesionales de la salud que atiendan directamente. Antes de seguir las sugerencias de alimentación, revísalas con un profesional de la salud habilitado de tu elección. El registro y sus alertas son informativos. Consulta a tu profesional de la salud o farmacéutico antes de cambiar tu plan. Los impuestos de venta se calculan al pagar según tu estado. La disponibilidad del servicio SOS depende de la cobertura y de acuerdos con terceros. En una emergencia llama al 911. Precios en dólares (USD).",
    whatsappMessage(selection: string, amount: string): string {
      return `Hola, quiero contratar la membresía Agentic Wellness AI: ${selection}. Cargo estimado hoy: ${amount}.`;
    },
    aria: {
      dueToday: "Cargo de hoy",
    },
    currency: "USD",
  },
  en: {
    metaTitle: "Agentic Wellness AI Membership | Wellbeing program",
    home: "Go to home",
    backSite: "Back to site",
    close: "Close",
    language: "Switch to Spanish",
    light: "Switch to light mode",
    dark: "Switch to dark mode",
    eyebrow: "Agentic Wellness AI PROGRAM",
    hero: {
      title: ["One membership.", "Complete guidance."],
      description:
        "A single plan with everything included: 24/7 AI guidance, medication tracking, smart nutrition, gamification, SOS and community. Pay month to month or save by paying for the full year. Prices in USD.",
      facts: [
        "24/7 AI companion",
        "A single plan with everything included",
        "Save 50 % with the annual plan",
      ],
      scrollHint: "Configure your plan",
    },
    stepper: ["Your plan", "Secure payment", "Confirmation"],
    heroNote:
      "Prices in US dollars (USD). Cancel anytime; each membership covers one member.",
    sections: {
      plan: "How would you like to pay",
      included: "Everything included",
      includedHint:
        "Smart monitoring depends on each person's compatible devices. Agentic Wellness AI extracts and organizes their data. The app does not take measurements.",
      includedTag: "Included",
      recurring: "a year",
      recurringMonth: "per month",
    },
    plans: {
      annual: {
        name: "Annual",
        note: "The whole year with a single payment",
        badge: "Save 50 %",
      },
      monthly: {
        name: "Monthly",
        note: "Same program, month to month",
        badge: "$239.52 a year",
      },
      perMonth: "/month",
    },
    core: [
      {
        id: "agent",
        icon: "sparkles",
        name: "Intelligent agent 24/7",
        description: "Always-on AI companionship.",
      },
      {
        id: "monitoring",
        icon: "pulse",
        name: "Smart monitoring",
        description:
          "Brings data from your compatible devices into the app. Agentic Wellness AI extracts that data from your devices.",
      },
      {
        id: "medication",
        icon: "capsule",
        name: "Medication tracking",
        description:
          "Scan or search your medicine, schedule doses, get reminders, track your supply and log side effects.",
      },
      {
        id: "nutrition",
        icon: "bowl",
        name: "AI smart nutrition",
        description:
          "30-day plans suggested by the program, which you must validate with a qualified health professional.",
      },
      {
        id: "gamification",
        icon: "star",
        name: "Gamification",
        description:
          "Goals, personal challenges, points and achievements to keep consistency.",
      },
      {
        id: "sos",
        icon: "shield",
        name: "SOS and family protection",
        description: "Help button and alerts to trusted contacts.",
      },
      {
        id: "community",
        icon: "users",
        name: "Community",
        description:
          "Interest clubs, interaction between members and posts to share progress and support.",
      },
    ],
    summary: {
      title: "Your summary",
      planAnnual: "Annual plan",
      planMonthly: "Monthly plan",
      equivalentRow: "Monthly equivalent",
      monthlyYearRow: "Total per year paying monthly",
      annualRow: "Paying annually would be",
      taxesRow: "Taxes",
      taxesHint: "calculated at checkout",
      dueAnnual: "one year of the plan",
      dueMonthly: "the current month",
      savingsRow: "Your savings",
      continue: "Continue to secure payment",
      secure: "Secure connection. This step never asks for card details.",
      demo: "Demo mode: the payment gateway will be integrated soon; no real charges are processed today.",
    },
    checkout: {
      eyebrow: "STEP 2",
      title: "Secure payment",
      description:
        "Review your membership. We’ll take you to the payment provider to enter your card; this site never receives it.",
      contactTitle: "Your details",
      name: "Full name",
      email: "Email address",
      emailPlaceholder: "name@example.com",
      cardTitle: "Payment details",
      cardNumber: "Card number",
      cardName: "Name on card",
      expiry: "Expiration",
      csc: "Security code",
      numberHint: "Format: 1234 5678 9012 3456",
      expiryHint: "Format: MM/YY",
      expiryPlaceholder: "MM/YY",
      cscHint: "3 or 4 digits",
      demoCard:
        "Demonstration: use the published test card 4242 4242 4242 4242, expiration 12/34 and code 123. Don’t enter a real card; the details aren’t saved or sent.",
      pay: "Pay",
      back: "Back to my plan",
      processing: "Processing payment…",
      errorCard: "The card number is not valid. Check it and try again.",
      errorForm: "Please complete the marked fields.",
      whatsapp: "Rather talk to a person? Continue on WhatsApp",
      recap: { title: "Membership receipt" },
      secureNote: "The payment provider collects your card on its own page; we only send the plan you chose.",
    },
    processing: {
      title: "Activating your membership",
      steps: [
        "Validating your information",
        "Contacting the payment processor",
        "Activating your program",
      ],
      note: "Demonstration: no card will be charged.",
    },
    simulation: {
      continue: "Continue to the demo",
      checkoutTitle: "Demo payment",
      checkoutDescription: "Try activating, renewing, expiring, and canceling a sample membership.",
      pay: "Simulate payment",
      receiptTitle: "Demo membership",
      statusLabel: "Demo membership status",
      statusCaption: "Status",
      status: { active: "Active", expired: "Expired", canceled: "Canceled" },
      expires: "End of simulated period",
      renew: "Simulate renewal",
      expire: "Simulate expiration",
      cancel: "Simulate cancellation",
      disclaimer: "The simulation is saved in this browser only. No charges, emails, or app access.",
      steps: ["Reviewing the selected plan", "Simulating approval", "Activating the sample membership"],
    },
    paidDemo: {
      description: "Confirm a simulated payment with an address from the test inbox. No charge will be made.",
      stagingDescription: "Confirm a simulated payment with the email address approved for this test. You won’t be charged.",
      recipientNotEnabled: "This email address isn’t enabled for the staging test.",
      email: "Email",
      confirm: "Confirm simulated payment",
      startTrial: "Start demo trial",
      trialStatus: "Trial",
      inactiveHint: "This demo membership does not have access to premium content. No real charge was made.",
      eventError: "We couldn’t update the membership. Try again.",
      eventConflict: "The membership changed. Check the latest status before continuing.",
      receiptTitle: "Check your email",
      receiptHint: "We requested a welcome link for the test inbox. Open it to continue activation.",
      stagingReceiptHint: "We requested your welcome email. When it arrives, open the link on your phone to continue in the app.",
      receiptAmount: "Confirmed amount",
      recovering: "Finding your receipt…",
      resend: "Resend welcome email",
      resent: "We requested another welcome email.",
      paymentError: "We couldn’t confirm the simulated payment. Try again.",
      resendError: "We couldn’t request another email. Try again.",
      rate: "Wait a moment and try again.",
    },
    publicCheckout: {
      description: "This is a demo. Enter your name and email, then confirm the simulated payment to receive the welcome link. You won’t be charged.",
      confirm: "Confirm simulated payment",
      supportReference: "Support reference",
      receiptTitle: "Check your email",
      receiptHint: "We requested your welcome email. When it arrives, open the link on your phone to continue in the app.",
      recipientNotEnabled: "This email address isn’t enabled for this test.",
      rate: "Wait a moment and try again.",
      paymentError: "We couldn’t confirm the simulated payment. Try again.",
      emailError: "Enter a valid email address.",
      emailInUse: "This email is already in use.",
      checkRetry: "We couldn’t check this email. We’ll try again in a moment.",
    },
    done: {
      eyebrow: "STEP 3",
      title: "Your membership is ready!",
      description:
        "We have reserved the configuration you chose. In the real flow, this step confirms the charge and activates your account instantly.",
      reference: "Reference",
      nextTitle: "What happens after checkout",
      next: [
        "You receive the receipt with your subscription details.",
        "The wellbeing team prepares your app onboarding.",
        "Your program is active from the first week.",
      ],
      again: "Configure again",
      home: "Back to home",
      whatsapp: "Talk to an advisor",
      disclaimer:
        "Demo mode. No card was charged and your data was not sent or stored.",
    },
    legalTitle: "About this program",
    legal:
      "Agentic Wellness AI offers general wellness information and support. The platform currently has no health professionals providing direct care. Before following the eating suggestions, review them with a qualified health professional of your choice. The record and its alerts are informational. Check with your health professional or pharmacist before changing your plan. Sales taxes are calculated at checkout based on your state. SOS availability depends on coverage and third-party agreements. In an emergency, call 911. Prices in US dollars (USD).",
    whatsappMessage(selection: string, amount: string): string {
      return `Hi, I would like to join the Agentic Wellness AI membership: ${selection}. Estimated charge today: ${amount}.`;
    },
    aria: {
      dueToday: "Charge today",
    },
    currency: "USD",
  },
} as const;

export type MembershipContent = (typeof membershipContent)["es"];
