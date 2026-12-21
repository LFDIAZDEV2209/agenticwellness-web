/**
 * Contenido de la página de membresía en ES/EN. La legalidad ES se conserva
 * del documento de referencia "Membresía Agentic Wellness AI"; EN es su traducción.
 */

export interface ModuleContent {
  name: string;
  description: string;
}

export const membershipContent = {
  es: {
    metaTitle: "Membresía Agentic Wellness AI | Programa de bienestar",
    metaDescription:
      "Membresía Agentic Wellness AI: un solo plan con acompañamiento de IA 24/7, nutrición inteligente, control de medicamentos, SOS y comunidad. Paga mes a mes o ahorra 50 % con el plan anual.",
    home: "Ir al inicio",
    backSite: "Volver a la web",
    close: "Cerrar",
    language: "Cambiar a inglés",
    light: "Activar modo claro",
    dark: "Activar modo oscuro",
    eyebrow: "PROGRAMA AGENTIC WELLNESS AI",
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
        "El monitoreo inteligente depende de los dispositivos médicos o de bienestar compatibles de cada persona. Agentic Wellness AI solo extrae y organiza esos datos; no mide por sí misma.",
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
          "Reúne en la app los datos de tus dispositivos médicos o de bienestar compatibles. Agentic Wellness AI solo extrae la información.",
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
      secure: "Conexión segura. Aún no te pedimos datos de tarjeta.",
      demo: "Modo demostración: integramos la pasarela de pago próximamente; hoy no se procesan cargos reales.",
    },
    checkout: {
      eyebrow: "PASO 2",
      title: "Pago seguro",
      description:
        "Revisa tu membresía y completa los datos de la tarjeta. Demostración: nada sale de esta página.",
      contactTitle: "Tus datos",
      name: "Nombre completo",
      email: "Correo electrónico",
      cardTitle: "Datos de pago",
      cardNumber: "Número de tarjeta",
      cardName: "Nombre que aparece en la tarjeta",
      expiry: "Vencimiento",
      csc: "Código de seguridad",
      numberHint: "Formato: 1234 5678 9012 3456",
      expiryHint: "Formato: MM/AA",
      cscHint: "3 o 4 dígitos",
      pay: "Pagar",
      back: "Volver a mi plan",
      processing: "Procesando pago…",
      errorCard:
        "El número de tarjeta no es válido. Revísalo e inténtalo de nuevo.",
      errorForm: "Completa los campos marcados.",
      whatsapp: "¿Prefieres ayuda humana? Continuar en WhatsApp",
      recap: { title: "Recibo de tu membresía" },
      secureNote: "Cifrado en tránsito. Demostración: los datos no se envían.",
      progress: "campos listos",
      cardPreview: "Vista previa de la tarjeta",
      cardHolder: "Titular",
      cardExpires: "Vence",
      vita: {
        idle: "Estoy aquí mientras completas tus datos.",
        listening: "Te sigo. Escribe con calma.",
        caring: "Revisemos juntos los campos marcados.",
        ready: "¡Todo listo! Ya puedes confirmar.",
        paying: "Procesando, dame un momento…",
      },
    },
    liveWelcome: {
      continue: "Continuar a la demostración",
      checkoutTitle: "Pago de demostración",
      description:
        "Esta es una demostración. Confirma el pago simulado con tu correo para recibir el enlace de bienvenida. No se realizará ningún cobro.",
      confirm: "Confirmar pago simulado",
      secureNote:
        "Usa la tarjeta de prueba 4242 4242 4242 4242, 12/34, CVC 123. Guardamos tu nombre de contacto y correo para ayudarte. Los datos de la tarjeta no se envían.",
      supportReference: "Referencia de soporte",
      receiptTitle: "Revisa tu correo",
      receiptHint:
        "Solicitamos el correo de bienvenida. Cuando llegue, abre el enlace en tu teléfono para continuar en la app.",
      recipientNotEnabled: "Este correo no está habilitado para esta prueba.",
      rate: "Espera un momento e intenta de nuevo.",
      paymentError: "No pudimos confirmar el pago simulado. Intenta de nuevo.",
      emailError: "Escribe un correo válido.",
      emailInUse: "Este correo ya está en uso.",
      checkRetry:
        "No pudimos comprobar el correo. Lo intentaremos de nuevo en un momento.",
    },
    whop: {
      checkoutTitle: "Pago seguro",
      description:
        "Confirma tus datos y paga con tarjeta, Apple Pay o PayPal. El cobro lo procesa Whop; no guardamos los datos de tu tarjeta.",
      continue: "Continuar al pago",
      preparing: "Preparando tu pago seguro…",
      paymentTitle: "Datos de pago",
      editDetails: "Cambiar mis datos",
      loading: "Cargando el formulario de pago…",
      loadError: "No pudimos cargar el formulario de pago. Revisa tu conexión e inténtalo de nuevo.",
      retry: "Reintentar",
      secureNote: "Pago procesado por Whop. Los impuestos se calculan según tu ubicación antes de pagar.",
      testChip: "PRUEBA",
      testNote: "Modo de prueba · no se cobra dinero real",
      testCard: "Usa esta tarjeta con cualquier fecha futura y CVC:",
      unavailable: "El pago no está disponible en este momento. Inténtalo de nuevo en unos minutos.",
      error: "No pudimos preparar el pago. Inténtalo de nuevo.",
      failed: "El pago no se completó. Puedes intentarlo de nuevo con el mismo u otro método.",
      canceled: "Cancelaste la verificación del pago. Puedes intentarlo de nuevo cuando quieras.",
      processingTitle: "Confirmando tu pago",
      processingSteps: [
        "Pago enviado",
        "Confirmación del procesador de pagos",
        "Activación de tu membresía",
      ],
      processingNote: "Puede tardar unos segundos. No cierres esta página.",
      slow: "Tu pago está tardando más de lo normal. Te enviaremos un correo en cuanto se confirme; puedes cerrar esta página.",
      review: "Recibimos tu pago, pero necesitamos revisarlo antes de activar tu membresía. Te escribiremos pronto.",
      lost: "No encontramos esta compra. Si se te hizo un cargo, escríbenos y lo resolvemos.",
      doneTitle: "¡Te damos la bienvenida!",
      doneHint: "Tu pago está confirmado. Te enviamos un correo con el enlace para activar tu cuenta en la app.",
      activate: "Activar mi cuenta",
      manageNote: "Whop te envió el recibo. Desde ese correo puedes gestionar o cancelar tu suscripción.",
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
      "Agentic Wellness AI es un programa de bienestar y acompañamiento; no diagnostica, trata ni previene enfermedades ni reemplaza la atención médica. Por ahora la plataforma no cuenta con profesionales de la salud atendiendo: los planes nutricionales son sugerencias o recomendaciones del programa y deben ser validados por un profesional de la salud avalado y de tu elección antes de seguirlos. El control de medicamentos es un registro informativo; no prescribe ni modifica tratamientos y sus alertas no sustituyen el criterio de tu médico o farmacéutico. Los impuestos de venta se calculan al pagar según tu estado. Los servicios de emergencia (SOS) dependen de cobertura y de acuerdos con terceros y no sustituyen el 911. Precios en dólares (USD).",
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
    metaDescription:
      "Agentic Wellness AI membership: one plan with 24/7 AI guidance, smart nutrition, medication tracking, SOS and community. Pay monthly or save 50 % with the annual plan.",
    home: "Go to home",
    backSite: "Back to site",
    close: "Close",
    language: "Switch to Spanish",
    light: "Switch to light mode",
    dark: "Switch to dark mode",
    eyebrow: "AGENTIC WELLNESS AI PROGRAM",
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
        "Smart monitoring depends on each person's compatible medical or wellness devices. Agentic Wellness AI only extracts and organizes that data; it does not measure on its own.",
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
          "Brings your compatible medical or wellness device data into the app. Agentic Wellness AI only extracts the information.",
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
      secure: "Secure connection. We don't ask for card details yet.",
      demo: "Demo mode: the payment gateway will be integrated soon; no real charges are processed today.",
    },
    checkout: {
      eyebrow: "STEP 2",
      title: "Secure payment",
      description:
        "Review your membership and complete the card details. Demonstration: nothing leaves this page.",
      contactTitle: "Your details",
      name: "Full name",
      email: "Email address",
      cardTitle: "Payment details",
      cardNumber: "Card number",
      cardName: "Name on card",
      expiry: "Expiration",
      csc: "Security code",
      numberHint: "Format: 1234 5678 9012 3456",
      expiryHint: "Format: MM/YY",
      cscHint: "3 or 4 digits",
      pay: "Pay",
      back: "Back to my plan",
      processing: "Processing payment…",
      errorCard: "The card number is not valid. Check it and try again.",
      errorForm: "Please complete the marked fields.",
      whatsapp: "Rather talk to a person? Continue on WhatsApp",
      recap: { title: "Membership receipt" },
      secureNote: "Encrypted in transit. Demonstration: data is not sent.",
      progress: "fields ready",
      cardPreview: "Card preview",
      cardHolder: "Cardholder",
      cardExpires: "Expires",
      vita: {
        idle: "I'm here while you fill in your details.",
        listening: "Got it. Take your time.",
        caring: "Let's review the marked fields together.",
        ready: "All set! You can confirm now.",
        paying: "Processing, give me a moment…",
      },
    },
    liveWelcome: {
      continue: "Continue to the demo",
      checkoutTitle: "Demo payment",
      description:
        "This is a demo. Confirm the simulated payment with your email to receive the welcome link. You won’t be charged.",
      confirm: "Confirm simulated payment",
      secureNote:
        "Use test card 4242 4242 4242 4242, 12/34, CVC 123. We save your contact name and email to help you. Card details are not sent.",
      supportReference: "Support reference",
      receiptTitle: "Check your email",
      receiptHint:
        "We requested your welcome email. When it arrives, open the link on your phone to continue in the app.",
      recipientNotEnabled: "This email address isn’t enabled for this test.",
      rate: "Wait a moment and try again.",
      paymentError: "We couldn’t confirm the simulated payment. Try again.",
      emailError: "Enter a valid email address.",
      emailInUse: "This email is already in use.",
      checkRetry: "We couldn’t check this email. We’ll try again in a moment.",
    },
    whop: {
      checkoutTitle: "Secure payment",
      description:
        "Confirm your details and pay by card, Apple Pay or PayPal. Payment is processed by Whop; we never store your card details.",
      continue: "Continue to payment",
      preparing: "Preparing your secure payment…",
      paymentTitle: "Payment details",
      editDetails: "Change my details",
      loading: "Loading the payment form…",
      loadError: "We couldn't load the payment form. Check your connection and try again.",
      retry: "Try again",
      secureNote: "Payment processed by Whop. Taxes are calculated for your location before you pay.",
      testChip: "TEST",
      testNote: "Test mode · no real money is charged",
      testCard: "Use this card with any future date and CVC:",
      unavailable: "Payment isn't available right now. Please try again in a few minutes.",
      error: "We couldn't prepare the payment. Please try again.",
      failed: "The payment didn't go through. You can try again with the same or another method.",
      canceled: "You canceled the payment verification. You can try again whenever you like.",
      processingTitle: "Confirming your payment",
      processingSteps: [
        "Payment sent",
        "Payment processor confirmation",
        "Membership activation",
      ],
      processingNote: "This can take a few seconds. Please keep this page open.",
      slow: "Your payment is taking longer than usual. We'll email you as soon as it's confirmed; you can close this page.",
      review: "We received your payment, but we need to review it before activating your membership. We'll be in touch soon.",
      lost: "We couldn't find this purchase. If you were charged, contact us and we'll sort it out.",
      doneTitle: "Welcome aboard!",
      doneHint: "Your payment is confirmed. We emailed you the link to activate your account in the app.",
      activate: "Activate my account",
      manageNote: "Whop sent you the receipt. You can manage or cancel your subscription from that email.",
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
      "Agentic Wellness AI is a wellbeing and support program; it does not diagnose, treat or prevent disease and it does not replace medical care. For now the platform does not have health professionals on staff: nutrition plans are suggestions or recommendations from the program and must be validated by a qualified health professional of your choice before you follow them. Medication tracking is an informational record; it does not prescribe or change treatments and its alerts do not replace your doctor's or pharmacist's judgement. Sales taxes are calculated at checkout based on your state. Emergency services (SOS) depend on coverage and third-party agreements and do not replace 911. Prices in US dollars (USD).",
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
