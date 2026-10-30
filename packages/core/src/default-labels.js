// Default button and label texts in the page's language.
// New blocks start with English texts (the field defaults). On a Spanish page (or in its
// Spanish version) a text that is still exactly the English default is shown in Spanish.
// Texts the owner wrote, or translated in "Second language", are never touched.
// To add a language or a text: add it here, keyed by block type and field key.

const LABELS = {
  es: {
    copy: { title: 'Copia mi código', copiedLabel: '¡Copiado!' },
    collection: { title: 'Mi colección' },
    banner: { title: 'Tu gran anuncio' },
    map: { directionsLabel: 'Cómo llegar' },
    contact: { emailLabel: 'Envíame un correo', phoneLabel: 'Llámame', whatsappLabel: 'Escríbeme por WhatsApp' },
    catalog: {
      buttonLabel: 'Catálogo', buyLabel: 'Comprar', addLabel: 'Agregar',
      orderMessage: '¡Hola! Quisiera pedir: {product} ({price})',
      thanks: '¡Gracias! Mantén esta página abierta para ver cuándo tu pedido está listo.',
    },
    events: { todayLabel: 'Hoy', allDayLabel: 'Todo el día', emptyText: 'No hay próximos eventos.' },
    status: {
      openText: 'Abierto ahora', closedText: 'Cerrado', closesText: 'Hasta las {time}',
      opensTodayText: 'Abre hoy a las {time}', opensTomorrowText: 'Abre mañana a las {time}', opensLaterText: 'Abre el {day} a las {time}',
    },
    location: { title: 'Dónde estamos hoy', untilText: 'Hasta las {time}', emptyText: 'Pronto publicaremos la ubicación de hoy.' },
    route: { title: 'Ruta semanal', todayLabel: 'Hoy', nowLabel: 'Aquí ahora' },
    loyalty: { title: 'Tarjeta de fidelidad', reward: 'Una comida gratis', howTo: 'Recibe un sello con cada compra. Muestra esta tarjeta al pagar.' },
    booking: { buttonLabel: 'Reservar una cita', successMessage: '¡Gracias! Tu cita está reservada.' },
    survey: { buttonLabel: 'Responder la encuesta', submitLabel: 'Enviar', successMessage: '¡Gracias por tus respuestas!' },
    reviews: { buttonLabel: 'Opiniones' },
    notify: { title: 'Recibe notificaciones', subtitle: 'Descuentos, novedades y eventos', onLabel: 'Ya estás suscrito' },
    vcard: { label: 'Datos de contacto', downloadLabel: 'Guardar contacto' },
    countdown: { title: 'Algo grande se acerca', doneText: '¡Ya llegó! 🎉' },
    share: { label: 'Compartir esta página' },
  },
};

/**
 * A block's data with its untouched default texts in `lang`.
 * @param {object} mod   block type (with `fields`)
 * @param {object} data  block data
 * @param {string} lang  language being shown ('en', 'es')
 */
export function localDefaults(mod, data, lang) {
  const labels = LABELS[lang]?.[mod?.type];
  if (!labels || !data) return data;
  let out = data;
  for (const f of mod.fields || []) {
    if (!(f.key in labels) || typeof f.default !== 'string') continue;
    const v = data[f.key];
    if (v === undefined || v === f.default) {
      if (out === data) out = { ...data };
      out[f.key] = labels[f.key];
    }
  }
  return out;
}

/** Default text of a field in `lang` (for the editor), or its English default. */
export const defaultLabel = (type, key, lang, fallback) => LABELS[lang]?.[type]?.[key] ?? fallback;
