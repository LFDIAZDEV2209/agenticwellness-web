/**
 * Contenido bilingüe de la página de atención al usuario (canal de WhatsApp).
 *
 * Esta página es la URL declarada en el perfil de WhatsApp Business. Debe
 * explicar el uso asistencial del canal, el opt-in/opt-out y la privacidad,
 * y dejar claro que no es un canal de ventas ni de suplementos.
 */
const es = {
  metaTitle: "Atención al usuario | Agentic Wellness AI",
  metaDescription:
    "Canal oficial de WhatsApp del programa Agentic Wellness AI para el acompañamiento de usuarios inscritos: consentimiento, baja con SALIR/STOP y privacidad.",
  home: "Ir al inicio",
  switchLanguage: "ES, cambiar a inglés",
  darkTheme: "Activar tema oscuro",
  lightTheme: "Activar tema claro",
  title: "Atención al usuario",
  intro:
    "Este es el canal oficial de WhatsApp del programa Agentic Wellness AI para acompañar a usuarios inscritos. Es un canal de seguimiento asistencial y educativo, no un canal de ventas ni de promociones.",
  whatsapp: "Escribir por WhatsApp",
  whatsappMessage:
    "Hola, necesito ayuda con mi programa de Agentic Wellness AI.",
  numberLabel: "WhatsApp oficial",
  emailLabel: "Correo de atención",
  urgentTitle: "Una urgencia no se atiende por WhatsApp",
  urgent:
    "Si tienes dolor en el pecho, dificultad para respirar, desmayo o cualquier signo de emergencia, contacta de inmediato a los servicios de emergencia de tu país. Este canal no es un servicio de urgencias ni de monitoreo en tiempo real.",
  uses: {
    title: "Para qué usamos este canal",
    body: "Solo para el acompañamiento del programa y de los planes aprobados por tu equipo de salud.",
    checkIn:
      "Registro de tu check-in de bienestar y recordatorios del programa.",
    habits: "Seguimiento de hábitos, comidas, mediciones y tareas asignadas.",
    education: "Educación general en salud y ayuda para entender tu plan.",
    notices:
      "Avisos operativos de tu proceso (por ejemplo, una evaluación pendiente).",
  },
  optOut: {
    title: "Tú decides si recibes mensajes",
    body: "Puedes detenerlos en cualquier momento. Responde en el chat con una de estas palabras y el sistema actualiza tu preferencia.",
    or: "o",
    stop: "Detiene los mensajes",
    start: "Vuelves a recibirlos",
    emailBefore: "También puedes escribir a",
    emailAfter: "y lo gestionamos contigo.",
  },
  audience: {
    title: "Quién recibe mensajes",
    body: "Únicamente usuarios con una inscripción activa y consentimiento explícito para recibir mensajes por WhatsApp. El número se vincula una sola vez mediante un código de verificación (OTP) y solo el titular puede usarlo. Nunca escribimos a contactos que no se hayan vinculado.",
  },
  never: {
    title: "Qué no hacemos por este canal",
    items: [
      "No enviamos promociones no solicitadas ni campañas masivas.",
      "No vendemos suplementos, productos ni membresías por WhatsApp.",
      "No compartimos tus datos con terceros ajenos a tu atención.",
      "No sustituimos una consulta, un diagnóstico ni una urgencia médica.",
    ],
  },
  privacy: {
    title: "Tus datos y tu privacidad",
    body: "Los mensajes y datos asociados se tratan únicamente para tu atención dentro del programa, con acceso restringido al equipo autorizado. Puedes consultar cómo eliminar tu cuenta y tus datos en la página de eliminación de cuenta.",
    link: "Eliminar mi cuenta y mis datos",
  },
  legal:
    "Canal oficial del programa Agentic Wellness AI. Titular de la cuenta de WhatsApp Business: Fya Tech SAS. Este sitio y el canal se rigen por las políticas de WhatsApp Business y por nuestras políticas de privacidad.",
  privacyPolicy: "Política de privacidad",
  back: "Volver al inicio",
};

export type UserSupportContent = typeof es;

const en: UserSupportContent = {
  metaTitle: "User support | Agentic Wellness AI",
  metaDescription:
    "Official WhatsApp channel of the Agentic Wellness AI program for enrolled users: consent, opt-out with SALIR/STOP and privacy.",
  home: "Go to home",
  switchLanguage: "EN, switch to Spanish",
  darkTheme: "Turn on dark theme",
  lightTheme: "Turn on light theme",
  title: "User support",
  intro:
    "This is the official WhatsApp channel of the Agentic Wellness AI program for enrolled users. It is a care and education channel, not a sales or promotions channel.",
  whatsapp: "Message us on WhatsApp",
  whatsappMessage: "Hi, I need help with my Agentic Wellness AI program.",
  numberLabel: "Official WhatsApp",
  emailLabel: "Support email",
  urgentTitle: "An emergency is not handled over WhatsApp",
  urgent:
    "If you have chest pain, difficulty breathing, fainting or any emergency sign, contact your local emergency services immediately. This channel is not an emergency service or real-time monitoring.",
  uses: {
    title: "What we use this channel for",
    body: "Only for program support and the plans approved by your care team.",
    checkIn: "Wellbeing check-ins and program reminders.",
    habits: "Follow-up on habits, meals, measurements and assigned tasks.",
    education: "General health education and help understanding your plan.",
    notices:
      "Operational notices about your process (for example, a pending assessment).",
  },
  optOut: {
    title: "You decide whether you get messages",
    body: "You can stop them at any time. Reply in the chat with one of these words and the system updates your preference.",
    or: "or",
    stop: "Stops the messages",
    start: "You receive them again",
    emailBefore: "You can also write to",
    emailAfter: "and we will handle it with you.",
  },
  audience: {
    title: "Who receives messages",
    body: "Only users with an active enrollment and explicit consent to receive WhatsApp messages. The number is linked once through a verification code (OTP) and only its owner can use it. We never message contacts who have not opted in.",
  },
  never: {
    title: "What we never do here",
    items: [
      "We do not send unsolicited promotions or mass campaigns.",
      "We do not sell supplements, products or memberships over WhatsApp.",
      "We do not share your data with third parties outside your care.",
      "We do not replace a consultation, a diagnosis or a medical emergency.",
    ],
  },
  privacy: {
    title: "Your data and privacy",
    body: "Messages and related data are used only for your care within the program, with access restricted to authorized staff. You can review how to delete your account and data on the account deletion page.",
    link: "Delete my account and data",
  },
  legal:
    "Official channel of the Agentic Wellness AI program. WhatsApp Business account holder: Fya Tech SAS. This site and the channel follow the WhatsApp Business policies and our privacy policies.",
  privacyPolicy: "Privacy policy",
  back: "Back to home",
};

export const userSupportContent = { es, en };
