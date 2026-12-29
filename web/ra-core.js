/**
 * ra-core.js
 * Motor compartido de reglas de negocio de Recién Abierto para Web App V2.1.
 * Portado fielmente desde la aplicación móvil:
 * - app/utils/categories.ts
 * - app/utils/markers.ts
 * - app/utils/bizDisplay.ts
 * - app/utils/dates.ts
 * - app/utils/discoverFiltering.ts
 * - app/utils/mapClustering.ts
 * - app/constants/zones.ts
 * - app/components/DiscoverSection.tsx
 * - app/components/ClubSection.tsx
 */
(function (global) {
  'use strict';

  // =========================================================================
  // 1. CATEGORÍAS MACRO (app/utils/categories.ts)
  // =========================================================================
  const CATEGORY_DEFS = {
    restauracion: { label: 'Restauración', emoji: '🍽️', color: '#FF4757' },
    salud: { label: 'Salud', emoji: '🏥', color: '#00B894' },
    automovil: { label: 'Automóvil', emoji: '🚗', color: '#4A5568' },
    supermercado: { label: 'Supermercado', emoji: '🛒', color: '#F39C12' },
    tecnologia: { label: 'Tecnología', emoji: '💻', color: '#2D3436' },
    belleza: { label: 'Belleza', emoji: '💅', color: '#FD79A8' },
    mascotas: { label: 'Mascotas', emoji: '🐾', color: '#E17055' },
    hogar: { label: 'Hogar', emoji: '🏠', color: '#0984E3' },
    ocio: { label: 'Ocio y cultura', emoji: '🎉', color: '#6C5CE7' },
    deporte: { label: 'Deporte', emoji: '🏋️', color: '#00CEC9' },
    educacion: { label: 'Educación', emoji: '🎓', color: '#A29BFE' },
    servicios: { label: 'Servicios', emoji: '📃', color: '#636E72' },
    inmobiliaria: { label: 'Inmobiliaria', emoji: '🏘️', color: '#2F3640' },
    alojamiento: { label: 'Alojamiento', emoji: '🏨', color: '#6366F1' },
    comercio: { label: 'Comercio', emoji: '🛍️', color: '#0EA5E9' },
    moda_y_complementos: { label: 'Moda y complementos', emoji: '👗', color: '#FD79A8' },
    otros: { label: 'Otros', emoji: '🧰', color: '#64748B' },
  };

  // =========================================================================
  // 2. MICROCATEGORÍAS Y MARCADORES EXACTOS (app/utils/markers.ts)
  // =========================================================================
  const MARKER_DEFS = {
    // Restauración
    default_restauracion: { label: 'Restauración', emoji: '🍽️', cat: 'restauracion' },
    pizza: { label: 'Pizzería', emoji: '🍕', cat: 'restauracion' },
    burger: { label: 'Hamburguesería', emoji: '🍔', cat: 'restauracion' },
    bar_cerveceria: { label: 'Bar / Cervecería', emoji: '🍺', cat: 'restauracion' },
    cafeteria: { label: 'Cafetería', emoji: '☕', cat: 'restauracion' },
    sushi: { label: 'Sushi', emoji: '🍣', cat: 'restauracion' },
    mex: { label: 'Mexicano', emoji: '🌮', cat: 'restauracion' },
    pasteleria: { label: 'Pastelería', emoji: '🍰', cat: 'restauracion' },
    panaderia: { label: 'Panadería', emoji: '🥖', cat: 'restauracion' },
    heladeria: { label: 'Heladería', emoji: '🍦', cat: 'restauracion' },
    healthy: { label: 'Saludable', emoji: '🥗', cat: 'restauracion' },
    bubble_tea: { label: 'Bubble Tea', emoji: '🧋', cat: 'restauracion' },
    kebab: { label: 'Wraps / Kebab', emoji: '🌯', cat: 'restauracion' },

    // Salud
    dental: { label: 'Dental', emoji: '🦷', cat: 'salud' },
    optica: { label: 'Óptica', emoji: '👓', cat: 'salud' },
    fisio: { label: 'Fisioterapia', emoji: '💆', cat: 'salud' },
    psicologia: { label: 'Psicología', emoji: '🧠', cat: 'salud' },
    clinica: { label: 'Clínica', emoji: '🩺', cat: 'salud' },
    farmacia: { label: 'Farmacia', emoji: '💊', cat: 'salud' },
    salud_infantil: { label: 'Infantil y salud mental', emoji: '🧸', cat: 'salud' },
    herbolisteria: { label: 'Herbolistería', emoji: '🌿', cat: 'salud' },
    suplementacion: { label: 'Suplementación', emoji: '💊', cat: 'salud' },

    // Automóvil
    taller: { label: 'Taller', emoji: '🛠️', cat: 'automovil' },
    gasolinera: { label: 'Gasolinera', emoji: '⛽', cat: 'automovil' },
    lavadero: { label: 'Lavadero', emoji: '🧼', cat: 'automovil' },
    concesionario: { label: 'Concesionario', emoji: '🚘', cat: 'automovil' },
    compraventa: { label: 'Compraventa', emoji: '🚙', cat: 'automovil' },
    moto: { label: 'Moto', emoji: '🏍️', cat: 'automovil' },
    caravaning: { label: 'Caravaning', emoji: '🚐', cat: 'automovil' },

    // Tecnología
    moviles: { label: 'Móviles', emoji: '📱', cat: 'tecnologia' },
    informatica: { label: 'Informática', emoji: '🖥️', cat: 'tecnologia' },
    gaming: { label: 'Gaming', emoji: '🎮', cat: 'tecnologia' },
    reparacion: { label: 'Reparación Tech', emoji: '🔧', cat: 'tecnologia' },
    it: { label: 'IT / Consultoría', emoji: '🧑‍💻', cat: 'tecnologia' },

    // Belleza
    peluqueria: { label: 'Peluquería', emoji: '💇', cat: 'belleza' },
    barberia: { label: 'Barbería', emoji: '💈', cat: 'belleza' },
    unas: { label: 'Uñas', emoji: '💅', cat: 'belleza' },
    estetica: { label: 'Estética', emoji: '💆', cat: 'belleza' },
    cejas_pestanas: { label: 'Cejas y pestañas', emoji: '👁️', cat: 'belleza' },
    maquillaje: { label: 'Maquillaje', emoji: '💄', cat: 'belleza' },
    cosmetica: { label: 'Cosmética', emoji: '🌿', cat: 'belleza' },

    // Mascotas
    tienda_mascotas: { label: 'Tienda mascotas', emoji: '🐶', cat: 'mascotas' },
    veterinario: { label: 'Veterinario', emoji: '🩺', cat: 'mascotas' },
    peluqueria_canina: { label: 'Peluquería canina', emoji: '✂️', cat: 'mascotas' },
    adiestramiento: { label: 'Adiestramiento', emoji: '🐕‍🦺', cat: 'mascotas' },

    // Hogar
    muebles_deco: { label: 'Muebles y decoración', emoji: '🛋️', cat: 'hogar' },
    reformas: { label: 'Reformas', emoji: '🧰', cat: 'hogar' },
    pintura: { label: 'Pintura', emoji: '🎨', cat: 'hogar' },
    electricidad: { label: 'Electricidad', emoji: '🔌', cat: 'hogar' },
    fontaneria: { label: 'Fontanería', emoji: '🚰', cat: 'hogar' },
    jardineria: { label: 'Jardinería', emoji: '🪴', cat: 'hogar' },

    // Ocio y cultura
    arcade: { label: 'Arcade', emoji: '🎮', cat: 'ocio' },
    bolera: { label: 'Bolera', emoji: '🎳', cat: 'ocio' },
    cine_sala: { label: 'Cine / Sala', emoji: '🎬', cat: 'ocio' },
    karaoke: { label: 'Concierto', emoji: '🎤', cat: 'ocio' },
    eventos: { label: 'Eventos', emoji: '🎟️', cat: 'ocio' },
    fiesta: { label: 'Fiesta', emoji: '🎉', cat: 'ocio' },
    feria: { label: 'Feria', emoji: '🎡', cat: 'ocio' },
    escape: { label: 'Juegos y experiencias', emoji: '🧩', cat: 'ocio' },
    games_experiences: { label: 'Juegos y experiencias', emoji: '🧩', cat: 'ocio' },
    taurine_events: { label: 'Festejos taurinos', emoji: '🐂', cat: 'ocio' },
    parque_indoor: { label: 'Parque Indoor', emoji: '🛝', cat: 'ocio' },
    fire: { label: 'Hoguera', emoji: '🔥', cat: 'ocio' },
    infantil: { label: 'Infantil', emoji: '🧸', cat: 'ocio' },

    // Deporte
    gym: { label: 'Gimnasio', emoji: '👟', cat: 'deporte' },
    crossfit: { label: 'CrossFit', emoji: '🏋️‍♂️', cat: 'deporte' },
    fight: { label: 'Fight Club', emoji: '🥊', cat: 'deporte' },
    yoga: { label: 'Yoga', emoji: '🧘', cat: 'deporte' },
    pilates: { label: 'Pilates', emoji: '🤸', cat: 'deporte' },
    padel: { label: 'Pádel', emoji: '🎾', cat: 'deporte' },
    futbol: { label: 'Fútbol', emoji: '⚽', cat: 'deporte' },
    deportes_acuaticos: { label: 'Deportes acuáticos', emoji: '🌊', cat: 'deporte' },

    // Educación
    academia: { label: 'Academia', emoji: '📚', cat: 'educacion' },
    idiomas: { label: 'Idiomas', emoji: '🗣️', cat: 'educacion' },
    musica: { label: 'Música', emoji: '🎹', cat: 'educacion' },
    cocina: { label: 'Cocina', emoji: '🧑‍🍳', cat: 'educacion' },

    // Servicios
    limpieza: { label: 'Limpieza', emoji: '🧹', cat: 'servicios' },
    mensajeria: { label: 'Mensajería', emoji: '📦', cat: 'servicios' },
    legal: { label: 'Legal / Abogados', emoji: '🧑‍⚖️', cat: 'servicios' },
    gestoria: { label: 'Gestoría', emoji: '📊', cat: 'servicios' },
    seguros: { label: 'Seguros', emoji: '🛡️', cat: 'servicios' },
    agencia_viajes: { label: 'Agencia de viajes', emoji: '🧳', cat: 'servicios' },

    // Inmobiliaria
    agencia: { label: 'Agencia inmobiliaria', emoji: '🏢', cat: 'inmobiliaria' },
    alquiler: { label: 'Alquiler', emoji: '🔑', cat: 'inmobiliaria' },
    promotora: { label: 'Promotora', emoji: '🏗️', cat: 'inmobiliaria' },

    // Moda y complementos
    fashion_ropa: { label: 'Ropa', emoji: '👕', cat: 'moda_y_complementos' },
    fashion_calzado: { label: 'Calzado', emoji: '👞', cat: 'moda_y_complementos' },
    fashion_bolsos: { label: 'Bolsos', emoji: '👜', cat: 'moda_y_complementos' },
    fashion_joyeria: { label: 'Joyería', emoji: '💍', cat: 'moda_y_complementos' },
    fashion_relojeria: { label: 'Relojería', emoji: '⌚', cat: 'moda_y_complementos' },

    // Comercio
    tienda: { label: 'Tienda / Retail', emoji: '🛍️', cat: 'comercio' },
    libreria: { label: 'Librería / Papelería', emoji: '📚', cat: 'comercio' },
    regalos: { label: 'Regalos / Souvenirs', emoji: '🎁', cat: 'comercio' },
    bazar: { label: 'Bazar / Variedad', emoji: '🏬', cat: 'comercio' },
    jugueteria: { label: 'Juguetería', emoji: '🧸', cat: 'comercio' },
    floristeria: { label: 'Floristería', emoji: '💐', cat: 'comercio' },

    // Alojamiento
    hotel: { label: 'Hotel / Hostal', emoji: '🏨', cat: 'alojamiento' },
    casa_rural: { label: 'Casa Rural / Villa', emoji: '🏡', cat: 'alojamiento' },
    apartamento_turistico: { label: 'Apartamento turístico', emoji: '🔑', cat: 'alojamiento' },
    camping: { label: 'Camping / Glamping', emoji: '⛺', cat: 'alojamiento' },

    // Supermercado
    supermercado: { label: 'Supermercado', emoji: '🛒', cat: 'supermercado' },
  };

  // =========================================================================
  // 3. ZONAS Y PROXIMIDAD (app/constants/zones.ts)
  // =========================================================================
  const SUGGESTED_ZONES = [
    { slug: 'castellon', name: 'Castellón', displayName: 'Castelló de la Plana', lat: 39.9864, lng: -0.0513, province: 'Castellón' },
    { slug: 'vila-real', name: 'Vila-real', displayName: 'Vila-real', lat: 39.9378, lng: -0.1011, province: 'Castellón' },
    { slug: 'almassora', name: 'Almassora', displayName: 'Almassora', lat: 39.9442, lng: -0.0631, province: 'Castellón' },
    { slug: 'burriana', name: 'Burriana', displayName: 'Burriana', lat: 39.9042, lng: -0.0842, province: 'Castellón' },
    { slug: 'benicassim', name: 'Benicàssim', displayName: 'Benicàssim', lat: 40.0544, lng: 0.0637, province: 'Castellón' },
    { slug: 'oropesa-del-mar', name: 'Oropesa del Mar', displayName: 'Oropesa del Mar', lat: 40.0924, lng: 0.1355, province: 'Castellón' },
    { slug: 'onda', name: 'Onda', displayName: 'Onda', lat: 39.9647, lng: -0.2619, province: 'Castellón' },
    { slug: 'la-vall-duixo', name: "La Vall d'Uixó", displayName: "La Vall d'Uixó", lat: 39.8242, lng: -0.2311, province: 'Castellón' },
    { slug: 'segorbe', name: 'Segorbe', displayName: 'Segorbe', lat: 39.8519, lng: -0.4892, province: 'Castellón' },
    { slug: 'peniscola', name: 'Peñíscola', displayName: 'Peñíscola', lat: 40.3582, lng: 0.4069, province: 'Castellón' },
    { slug: 'vinaros', name: 'Vinaròs', displayName: 'Vinaròs', lat: 40.4705, lng: 0.4754, province: 'Castellón' },
    { slug: 'benicarlo', name: 'Benicarló', displayName: 'Benicarló', lat: 40.4165, lng: 0.4271, province: 'Castellón' },
    { slug: 'valencia', name: 'Valencia', displayName: 'Valencia', lat: 39.4699, lng: -0.3763, province: 'Valencia' },
  ];

  const MIN_ZONE_CONTENT = 6;
  const ADAPTIVE_RADII_KM = [10, 25, 40];

  // =========================================================================
  // 4. «¿QUÉ TE APETECE DESCUBRIR?» — 6 ACCESOS EXACTOS (DiscoverSection.tsx)
  // =========================================================================
  const DISCOVER_ACCESS_ITEMS = [
    {
      id: 'familia',
      slug: 'en-familia',
      title: 'En familia',
      subtitle: 'Planes y ocio infantil',
      color: '#0D9488',
      badgeBg: '#CCFBF1',
    },
    {
      id: 'comer',
      slug: 'comer-y-tomar-algo',
      title: 'Comer y tomar algo',
      subtitle: 'Restaurantes, cafés y dulces',
      color: '#EA580C',
      badgeBg: '#FFEDD5',
    },
    {
      id: 'ocio',
      slug: 'ocio-y-eventos',
      title: 'Ocio y eventos',
      subtitle: 'Experiencias, rutas y fechas',
      color: '#7C3AED',
      badgeBg: '#EDE9FE',
    },
    {
      id: 'premios',
      slug: 'premios-por-volver',
      title: 'Premios por volver',
      subtitle: 'Ventajas Club RA y sorteos',
      color: '#8A6500',
      badgeBg: '#FFF8E1',
      isClub: true,
    },
    {
      id: 'nuevos',
      slug: 'nuevos-locales',
      title: 'Nuevos locales',
      subtitle: 'Aperturas recientes y próximas',
      color: '#0284C7',
      badgeBg: '#E0F2FE',
    },
    {
      id: 'valorados',
      slug: 'los-mas-destacados',
      title: 'Los más destacados',
      subtitle: 'Nuestra selección y valorados',
      color: '#D97706',
      badgeBg: '#FEF3C7',
    },
  ];

  const GASTRO_FILTER_LABELS = {
    all: 'Todos',
    restaurantes: 'Restaurantes',
    cafeterias: 'Cafeterías',
    dulces: 'Panaderías y dulces',
  };

  const FAMILY_FILTER_LABELS = {
    all: 'Todos',
    ninos: 'Con niños',
    ferias: 'Ferias y atracciones',
    espectaculos: 'Espectáculos familiares',
    juegos: 'Juegos y experiencias',
    gastronomia: 'Gastronomía',
  };

  // =========================================================================
  // 5. UTILIDADES DE TEXTO, FECHA (Europe/Madrid) Y GEOLOCALIZACIÓN
  // =========================================================================
  function stripAccents(str) {
    return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function cleanText(s, keepNewlines) {
    if (!s) return '';
    let out = String(s)
      .replace(/\uFFFD+/g, ' · ')
      .replace(/\s*·\s*·+\s*/g, ' · ');
    if (keepNewlines) {
      out = out.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    } else {
      out = out.replace(/\s+/g, ' ').trim();
    }
    return out;
  }

  function getMadridTodayYmd(referenceDate) {
    const now = referenceDate instanceof Date ? referenceDate : new Date();
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(now);
      const y = parts.find(p => p.type === 'year')?.value;
      const m = parts.find(p => p.type === 'month')?.value;
      const d = parts.find(p => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch (_) {}
    return now.toISOString().slice(0, 10);
  }

  function parseYmd(val) {
    if (!val) return null;
    if (val instanceof Date) {
      return isNaN(val.getTime()) ? null : new Date(val.getFullYear(), val.getMonth(), val.getDate());
    }
    const str = String(val).trim();
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (iso) {
      const d = new Date(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10));
      return isNaN(d.getTime()) ? null : d;
    }
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(str);
    if (dmy) {
      const d = new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
      return isNaN(d.getTime()) ? null : d;
    }
    const dt = new Date(str);
    return isNaN(dt.getTime()) ? null : new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  }

  function fmtDDMMYYYY(val) {
    const d = parseYmd(val);
    if (!d) return '';
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  }

  function diffCalendarDays(fromVal, toVal) {
    const a = parseYmd(fromVal);
    const b = parseYmd(toVal);
    if (!a || !b) return null;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function normalizeCategory(input) {
    if (!input) return 'otros';
    const clean = stripAccents(String(input).trim().toLowerCase());
    if (CATEGORY_DEFS[clean]) return clean;
    if (clean === 'automocion') return 'automovil';
    if (/restaur|cafet|pizza|burger|bar|gastro|hostel|helad|pastel|panad|sushi|tapas/.test(clean)) return 'restauracion';
    if (/salud|dental|clinic|farmac|optic|fisio|psicolog|herbol/.test(clean)) return 'salud';
    if (/automov|taller|concesion|moto|caravan|gasolin|lavad/.test(clean)) return 'automovil';
    if (/supermerc|aliment|frut|carnic|pescad/.test(clean)) return 'supermercado';
    if (/tecnolog|inform|movil|gaming|software|electron/.test(clean)) return 'tecnologia';
    if (/bellez|peluq|barber|estetic|unas|maquill|cosmet/.test(clean)) return 'belleza';
    if (/mascot|veterin|canin/.test(clean)) return 'mascotas';
    if (/hogar|muebl|decor|reform|pintur|electr|fontan|jardin|ferret/.test(clean)) return 'hogar';
    if (/ocio|cultur|event|fiest|feria|cine|teatr|boler|arcade|escape|taur|hoguer/.test(clean)) return 'ocio';
    if (/deport|gym|gimnas|crossfit|yoga|pilat|padel|futbol|fitness/.test(clean)) return 'deporte';
    if (/educac|academ|idiom|autoesc|music|formac/.test(clean)) return 'educacion';
    if (/inmobil|alquil|promot/.test(clean)) return 'inmobiliaria';
    if (/alojam|hotel|hostal|rural|camping|apartament/.test(clean)) return 'alojamiento';
    if (/moda|ropa|calzad|zapat|bolso|joyer|reloj|boutique/.test(clean)) return 'moda_y_complementos';
    if (/comerc|tiend|retail|bazar|librer|papeler|regal|souvenir|jugueter|florister/.test(clean)) return 'comercio';
    if (/servic|limpiez|mensaj|legal|abogad|gestor|segur|viaje|imprent/.test(clean)) return 'servicios';
    return 'otros';
  }

  function getMarkerKey(biz) {
    if (!biz) return null;
    const raw = biz.marker_key || biz.markerKey || null;
    if (!raw) return null;
    const k = String(raw).trim().toLowerCase();
    return MARKER_DEFS[k] ? k : null;
  }

  function getEffectiveCategory(biz) {
    const mk = getMarkerKey(biz);
    if (mk && MARKER_DEFS[mk] && MARKER_DEFS[mk].cat) {
      return MARKER_DEFS[mk].cat;
    }
    return normalizeCategory(biz && biz.category);
  }

  function getBizEmoji(biz) {
    if (!biz) return '📍';
    const mk = getMarkerKey(biz);
    if (mk && MARKER_DEFS[mk]) return MARKER_DEFS[mk].emoji;
    const cat = getEffectiveCategory(biz);
    if (cat === 'restauracion' || cat === 'otros') {
      const n = String(biz.name || '').toLowerCase();
      if (n.includes('pizza')) return '🍕';
      if (n.includes('burger') || n.includes('hamburg')) return '🍔';
      if (n.includes('cafe') || n.includes('cafeter')) return '☕';
      if (n.includes('sushi')) return '🍣';
      if (n.includes('helad')) return '🍦';
      if (n.includes('panad')) return '🥖';
    }
    return (CATEGORY_DEFS[cat] && CATEGORY_DEFS[cat].emoji) || '📍';
  }

  function getBizLabel(biz) {
    if (!biz) return 'Comercio local';
    const mk = getMarkerKey(biz);
    if (mk && MARKER_DEFS[mk]) return MARKER_DEFS[mk].label;
    const cat = getEffectiveCategory(biz);
    return (CATEGORY_DEFS[cat] && CATEGORY_DEFS[cat].label) || 'Comercio local';
  }

  function getCategoryLabel(catKey) {
    const k = normalizeCategory(catKey);
    return (CATEGORY_DEFS[k] && CATEGORY_DEFS[k].label) || 'Otros';
  }

  function normalizeMunicipalityDisplay(biz) {
    const m = cleanText((biz && (biz.municipality || biz.city)) || '');
    if (!m) return 'Castellón';
    const low = stripAccents(m.toLowerCase());
    if (low === 'castellon' || low === 'castello' || low === 'castellon de la plana' || low === 'castello de la plana') {
      return 'Castelló de la Plana';
    }
    if (low === 'orpesa' || low === 'oropesa') return 'Oropesa del Mar';
    if (low === 'benicasim' || low === 'benicassim') return 'Benicàssim';
    if (low === 'villarreal' || low === 'vila real' || low === 'vila-real') return 'Vila-real';
    if (low === 'almazora' || low === 'almassora') return 'Almassora';
    return m;
  }

  function isValidCoord(lat, lng) {
    return typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng) && Math.abs(lat) > 0.1 && Math.abs(lng) <= 180;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    if (!isValidCoord(lat1, lng1) || !isValidCoord(lat2, lng2)) return null;
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function fmtDist(km) {
    if (km == null || isNaN(km)) return '';
    return km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(1).replace('.', ',') + ' km';
  }

  // =========================================================================
  // 6. ESTADO DE APERTURA, EVENTOS Y REGLA DE 12 MESES (bizDisplay.ts)
  // =========================================================================
  function getOpeningDays(biz, todayYmd) {
    if (!biz) return null;
    const today = todayYmd || getMadridTodayYmd();
    const dateStr = biz.opening_date || biz.opening_date_planned || biz.start_date || biz.temp_start || null;
    if (!dateStr) return null;
    return diffCalendarDays(today, dateStr);
  }

  function isFinishedItem(biz, todayYmd) {
    if (!biz) return false;
    const today = todayYmd || getMadridTodayYmd();
    const isEventOrTemp = !!(biz.is_event || biz.is_temporary);
    if (!isEventOrTemp) return false;
    const end = biz.end_date || biz.temp_end || biz.start_date || biz.temp_start || null;
    if (!end) return false;
    const diff = diffCalendarDays(today, end);
    return diff !== null && diff < 0;
  }

  function isEventActiveToday(biz, todayYmd) {
    const today = todayYmd || getMadridTodayYmd();
    const start = biz.start_date || biz.temp_start || biz.opening_date || null;
    const end = biz.end_date || biz.temp_end || start;
    if (!start) return false;
    const dStart = diffCalendarDays(today, start);
    const dEnd = diffCalendarDays(today, end);
    return dStart !== null && dEnd !== null && dStart <= 0 && dEnd >= 0;
  }

  function getBannerStatus(biz, todayYmd) {
    const today = todayYmd || getMadridTodayYmd();
    if (!biz) return { status: 'open', shortTag: 'Abierto', stateLabel: 'Establecimiento abierto', dateLine: 'Abierto', mapState: 'state-open' };

    const isRoute = biz.map_geometry_type === 'route' || (biz.map_geometry && biz.map_geometry.type === 'LineString');
    if (biz.is_event || biz.is_temporary) {
      const s = biz.start_date || biz.temp_start || biz.opening_date || null;
      const e = biz.end_date || biz.temp_end || null;
      const dStart = s ? diffCalendarDays(today, s) : null;
      const activeToday = isEventActiveToday(biz, today);
      let stateLabel = isRoute ? 'Recorrido programado' : 'Evento';
      let shortTag = isRoute ? 'Recorrido' : 'Evento';
      if (activeToday) {
        stateLabel = isRoute ? 'Recorrido hoy' : 'Evento en curso';
        shortTag = isRoute ? 'Recorrido hoy' : 'En curso';
      } else if (dStart !== null && dStart > 0) {
        stateLabel = (isRoute ? 'Recorrido en ' : 'Evento en ') + (dStart === 1 ? '1 día' : dStart + ' días');
        shortTag = isRoute ? 'Recorrido' : (dStart <= 7 ? 'En ' + dStart + ' d' : 'Próximo evento');
      }
      const dateLine = (s && e && s !== e)
        ? 'Del ' + fmtDDMMYYYY(s) + ' al ' + fmtDDMMYYYY(e)
        : (s ? 'Fecha: ' + fmtDDMMYYYY(s) : (isRoute ? 'Recorrido oficial' : 'Evento activo'));
      return {
        status: 'event',
        isRoute,
        activeToday,
        days: dStart,
        shortTag,
        stateLabel,
        dateLine,
        mapState: activeToday ? 'state-recent' : 'state-soon-date',
      };
    }

    const diffDays = getOpeningDays(biz, today);
    const st = String(biz.opening_status || '').toLowerCase();

    if (diffDays !== null) {
      if (diffDays > 0) {
        const plannedDate = biz.opening_date || biz.opening_date_planned;
        return {
          status: 'soon',
          days: diffDays,
          shortTag: diffDays === 1 ? 'Abre mañana' : 'En ' + diffDays + ' días',
          stateLabel: diffDays === 1 ? 'Próxima apertura: mañana' : 'Próxima apertura en ' + diffDays + ' días',
          dateLine: biz.opening_date ? 'Abre el ' + fmtDDMMYYYY(biz.opening_date) : 'Próxima apertura el ' + fmtDDMMYYYY(plannedDate),
          mapState: 'state-soon-date',
        };
      }
      if (diffDays >= -89) {
        const abs = Math.abs(diffDays);
        const isFirstWeek = abs <= 6;
        return {
          status: 'recently_opened',
          days: abs,
          isFirstWeek,
          shortTag: abs <= 14 ? 'Recién abierto' : 'Abierto',
          stateLabel: abs === 0 ? 'Recién abierto hoy' : 'Recién abierto · Hace ' + abs + ' días',
          dateLine: biz.opening_date ? 'Abierto el ' + fmtDDMMYYYY(biz.opening_date) : 'Abierto recientemente',
          mapState: isFirstWeek ? 'state-recent' : 'state-open',
        };
      }
      return {
        status: 'open',
        days: Math.abs(diffDays),
        isFirstWeek: false,
        shortTag: 'Abierto',
        stateLabel: 'Establecimiento abierto',
        dateLine: biz.opening_date ? 'Abierto el ' + fmtDDMMYYYY(biz.opening_date) : 'Abierto',
        mapState: 'state-open',
      };
    }

    if (st === 'soon' || st === 'opening_soon' || st === 'upcoming' || st === 'coming_soon') {
      return {
        status: 'soon',
        days: null,
        shortTag: 'Próxima apertura',
        stateLabel: 'Próxima apertura',
        dateLine: 'Próxima apertura · Fecha por confirmar',
        mapState: 'state-soon-nodate',
      };
    }

    return {
      status: 'open',
      days: null,
      shortTag: 'Abierto',
      stateLabel: 'Establecimiento abierto',
      dateLine: 'Abierto',
      mapState: 'state-open',
    };
  }

  function isOpeningWithin12Months(biz, todayYmd) {
    if (!biz) return false;
    const raw = biz.opening_date || biz.opening_date_planned || null;
    if (raw) {
      const target = parseYmd(raw);
      const ref = parseYmd(todayYmd || getMadridTodayYmd());
      if (!target || !ref) return false;
      const cutoffY = ref.getFullYear() - 1;
      const cutoffM = ref.getMonth();
      const maxDay = new Date(cutoffY, cutoffM + 1, 0).getDate();
      const cutoff = new Date(cutoffY, cutoffM, Math.min(ref.getDate(), maxDay));
      return target.getTime() >= cutoff.getTime();
    }
    const st = String(biz.opening_status || '').toLowerCase();
    return st === 'soon' || st === 'opening_soon' || st === 'upcoming' || st === 'coming_soon';
  }

  function isBusinessOpeningSoon(biz, todayYmd) {
    if (!biz || biz.is_event || biz.is_temporary) return false;
    return getBannerStatus(biz, todayYmd).status === 'soon';
  }

  function isEligibleForGeneralHome(biz, todayYmd) {
    if (!biz) return false;
    if (biz.is_event || biz.is_temporary) return false;
    if (biz.club || biz.is_featured) return true;
    const hasCampaign = Array.isArray(biz.campaign_slugs) && biz.campaign_slugs.length > 0;
    if (hasCampaign) {
      return isOpeningWithin12Months(biz, todayYmd);
    }
    return isOpeningWithin12Months(biz, todayYmd) || !biz.opening_date;
  }

  // =========================================================================
  // 7. CLUB RA — ALCANCE Y ELEGIBILIDAD EXACTA (ClubSection.tsx)
  // =========================================================================
  function getClubItemReachRadius(club) {
    if (!club) return 25;
    if (typeof club.reach_radius_km === 'number' && club.reach_radius_km > 0) return club.reach_radius_km;
    if (club.reach_level === 'exceptional') return 80;
    if (club.reach_level === 'featured') return 60;
    return 25;
  }

  function isClubBusinessVisible(biz, focalCoord) {
    if (!biz || !biz.club) return false;
    const c = biz.club;
    if (c.is_discoverable === false) return false;
    if (c.club_status && c.club_status !== 'active') return false;
    if (c.promotion_status && c.promotion_status !== 'active') return false;
    const now = Date.now();
    if (c.starts_at && new Date(c.starts_at).getTime() > now) return false;
    if (c.ends_at && new Date(c.ends_at).getTime() <= now) return false;
    if (!focalCoord || !isValidCoord(focalCoord.lat, focalCoord.lng)) return true;
    if (!isValidCoord(biz.lat, biz.lng)) return true;
    const dist = haversineKm(focalCoord.lat, focalCoord.lng, biz.lat, biz.lng);
    return dist <= getClubItemReachRadius(c);
  }

  // =========================================================================
  // 8. «¿QUÉ TE APETECE DESCUBRIR?» — CLASIFICACIÓN Y AGRUPACIÓN (discoverFiltering.ts)
  // =========================================================================
  const GASTRO_MARKERS = new Set(['default_restauracion','pizza','burger','bar_cerveceria','cafeteria','sushi','mex','healthy','bubble_tea','kebab','pasteleria','panaderia','heladeria']);
  const LEISURE_MARKERS = new Set(['arcade','bolera','cine_sala','karaoke','eventos','fiesta','feria','escape','games_experiences','taurine_events','parque_indoor','fire']);
  const FAMILY_PERMANENT_MARKERS = new Set(['parque_indoor','bolera','arcade','escape','games_experiences','cine_sala']);
  const FAMILY_EXCLUDED_CATS = new Set(['salud','mascotas','automovil','hogar','servicios','inmobiliaria','supermercado','belleza','comercio','educacion','moda_y_complementos']);
  const ADULT_EXCLUSION_RE = /\b(\+16|\+18|18\+|16\+|mayores de (?:16|18)|solo adultos|sólo adultos|adultos únicamente|exclusivo adultos|🔞)\b/i;
  const NIGHTLIFE_EXCLUSION_RE = /\b(0[1-6]:00\s*h?|madrugada|sesión dj|sesion dj|afro house|latin house|discoteca|pub nocturno)\b/i;
  const POSITIVE_FAMILY_RE = /\b(para toda la familia|en familia|ambiente familiar|público familiar|publico familiar|festival infantil|festival familiar|actividades familiares|planes familiares|ocio familiar|planes con niños|para niños|para los peques|público infantil|talleres infantiles|teatro infantil|espectáculo infantil|parque infantil|ludoteca|chiquipark|cuentacuentos|marionetas|títeres|circo|circense|cabalgata|reyes magos|navidad en familia)\b/i;

  function getGastroSubfilter(b) {
    const mk = getMarkerKey(b);
    const n = String(b.name || '').toLowerCase();
    if (mk === 'pasteleria' || mk === 'panaderia' || mk === 'heladeria' || /\b(pastel|panader|helader|obrador|reposter|cheesecake|cookie|dulce|croissant|churrer)\b/i.test(n)) return 'dulces';
    if (mk === 'cafeteria' || mk === 'bubble_tea' || /\b(cafeter|cafe|coffee|brunch|desayun|teter|bubble tea)\b/i.test(n)) return 'cafeterias';
    return 'restaurantes';
  }

  function isFamilyEligible(b, todayYmd) {
    if (!b || isFinishedItem(b, todayYmd)) return false;
    const isEv = !!(b.is_event || b.is_temporary);
    if (!isEv && isBusinessOpeningSoon(b, todayYmd)) return false;
    const cat = getEffectiveCategory(b);
    const mk = getMarkerKey(b);
    if (FAMILY_EXCLUDED_CATS.has(cat)) return false;
    const text = (b.name || '') + ' ' + (b.description || '');
    if (ADULT_EXCLUSION_RE.test(text) || NIGHTLIFE_EXCLUSION_RE.test(text)) return false;
    if (!isEv && mk && FAMILY_PERMANENT_MARKERS.has(mk)) return true;
    if (mk === 'infantil') return true;
    if (POSITIVE_FAMILY_RE.test(text)) return true;
    return false;
  }

  function getFamilySubfilters(b, todayYmd) {
    if (!isFamilyEligible(b, todayYmd)) return [];
    const mk = getMarkerKey(b);
    const text = (b.name || '') + ' ' + (b.description || '');
    const res = [];
    if (mk === 'infantil' || mk === 'parque_indoor' || /\b(niñ|infantil|peques|ludoteca|circo|cabalgata|reyes|taller infantil|cuentacuentos)\b/i.test(text)) res.push('ninos');
    if (mk === 'feria' || /\b(feria|mercadillo|mercado navideño|atracciones|carrusel)\b/i.test(text)) res.push('ferias');
    if (mk === 'cine_sala' || /\b(espectáculo|teatro|magia|circo|musical|títeres|cabalgata)\b/i.test(text)) res.push('espectaculos');
    if (FAMILY_PERMANENT_MARKERS.has(mk) || /\b(bolera|arcade|escape|gaming|juegos)\b/i.test(text)) res.push('juegos');
    if (getEffectiveCategory(b) === 'restauracion' || /\b(minichef|taller de cocina|gastronom)\b/i.test(text)) res.push('gastronomia');
    return res;
  }

  const RETAIL_SHOWCASE_ONLY_CATS = new Set(['comercio', 'moda_y_complementos', 'tecnologia', 'hogar', 'mascotas', 'salud', 'belleza', 'servicios', 'automovil', 'supermercado', 'inmobiliaria', 'educacion']);

  // Regla real de «Planes y eventos»: eventos/actividades/rutas/experiencias vigentes + ocio permanente,
  // excluyendo tiendas comerciales cuyo único vínculo de evento es un concurso de escaparates (ya accesible en su campaña).
  function isPlanOrEventCandidate(b, todayYmd) {
    if (!b) return false;
    const today = todayYmd || getMadridTodayYmd();
    if (isFinishedItem(b, today)) return false;
    const isEv = !!(b.is_event || b.is_temporary);
    const cat = getEffectiveCategory(b);
    const mk = getMarkerKey(b);
    const slugs = getBusinessCampaignSlugs(b);
    const isOnlyEscaparatesRetail =
      isEv &&
      slugs.length > 0 &&
      slugs.every(s => s === 'concurso-escaparates-navidad-castellon-2026') &&
      RETAIL_SHOWCASE_ONLY_CATS.has(cat) &&
      !(b.map_geometry && b.map_geometry.type === 'LineString');

    if (isOnlyEscaparatesRetail) return false;
    if (isEv) return true;
    if (!isBusinessOpeningSoon(b, today) && (cat === 'ocio' || (mk && LEISURE_MARKERS.has(mk)))) return true;
    return false;
  }

  function filterDiscoverCandidates(businesses, accessId, todayYmd, focalCoord) {
    const today = todayYmd || getMadridTodayYmd();
    return (businesses || []).filter(b => {
      if (!b) return false;
      const isEv = !!(b.is_event || b.is_temporary);
      const isSoon = isBusinessOpeningSoon(b, today);
      const cat = getEffectiveCategory(b);
      const mk = getMarkerKey(b);
      switch (accessId) {
        case 'familia':
          return isFamilyEligible(b, today);
        case 'comer':
          return !isSoon && !isEv && (cat === 'restauracion' || (mk && GASTRO_MARKERS.has(mk)));
        case 'ocio':
          return isPlanOrEventCandidate(b, today);
        case 'premios':
          return !isSoon && (isClubBusinessVisible(b, focalCoord) || !!b.promo || b.has_active_promotion === true);
        case 'nuevos':
          return isEligibleForGeneralHome(b, today);
        case 'valorados':
          // Paridad exacta con discoverFiltering.ts: admite destacados editoriales (is_featured)
          // y establecimientos/experiencias con valoraciones reales (avg_rating > 0 && reviews_count > 0), no próximas aperturas ni finalizados.
          return !isSoon && !isFinishedItem(b, today) && (b.is_featured === true || (b.avg_rating > 0 && b.reviews_count > 0));
        default:
          return true;
      }
    });
  }

  function groupAndSortDiscoverResults(items, accessId, todayYmd, focalCoord) {
    const today = todayYmd || getMadridTodayYmd();
    const withDist = items.map(b => ({
      ...b,
      _distKm: focalCoord ? haversineKm(focalCoord.lat, focalCoord.lng, b.lat, b.lng) : null,
    }));
    const byFeatDist = (a, b) => (Number(b.is_featured) - Number(a.is_featured)) || ((a._distKm ?? 9999) - (b._distKm ?? 9999));

    if (accessId === 'familia' || accessId === 'ocio') {
      const todayEv = [], upcomingEv = [], permanent = [];
      withDist.forEach(b => {
        if (b.is_event || b.is_temporary) {
          if (isEventActiveToday(b, today)) todayEv.push(b);
          else upcomingEv.push(b);
        } else {
          permanent.push(b);
        }
      });
      todayEv.sort(byFeatDist);
      upcomingEv.sort((a, b) => ((parseYmd(a.start_date || a.temp_start)?.getTime() || Infinity) - (parseYmd(b.start_date || b.temp_start)?.getTime() || Infinity)));
      permanent.sort(byFeatDist);
      const groups = [];
      if (todayEv.length) groups.push({ key: 'today', title: 'Disponibles hoy', items: todayEv });
      if (upcomingEv.length) groups.push({ key: 'upcoming', title: 'Próximos eventos y fechas', items: upcomingEv });
      if (permanent.length) groups.push({ key: 'permanent', title: 'Espacios y planes permanentes', items: permanent });
      return groups;
    }

    if (accessId === 'comer') {
      withDist.sort(byFeatDist);
      return withDist.length ? [{ key: 'restaurants', title: 'Dónde comer o tomar algo', items: withDist }] : [];
    }

    if (accessId === 'premios') {
      const clubItems = withDist.filter(b => isClubBusinessVisible(b, focalCoord)).sort((a, b) => ((a._distKm ?? 9999) - (b._distKm ?? 9999)) || ((b.avg_rating || 0) - (a.avg_rating || 0)));
      const promoItems = withDist.filter(b => !b.club && (b.promo || b.has_active_promotion)).sort(byFeatDist);
      const groups = [];
      if (clubItems.length) groups.push({ key: 'club_rewards', title: 'Ventajas del Club Recién Abierto', subtitle: 'Recompensas activas cerca de ti', isClub: true, items: clubItems });
      if (promoItems.length) groups.push({ key: 'giveaways', title: 'Sorteos y promociones activas', items: promoItems });
      return groups;
    }

    if (accessId === 'nuevos') {
      const open = withDist.filter(b => !isBusinessOpeningSoon(b, today)).sort((a, b) => ((parseYmd(b.opening_date)?.getTime() || 0) - (parseYmd(a.opening_date)?.getTime() || 0)) || ((a._distKm ?? 9999) - (b._distKm ?? 9999)));
      const soon = withDist.filter(b => isBusinessOpeningSoon(b, today)).sort((a, b) => ((getOpeningDays(a, today) ?? 99999) - (getOpeningDays(b, today) ?? 99999)) || ((a._distKm ?? 9999) - (b._distKm ?? 9999)));
      const groups = [];
      if (open.length) groups.push({ key: 'recent_openings', title: 'Nuevas aperturas recientes', items: open });
      if (soon.length) groups.push({ key: 'soon_openings', title: 'Próximas aperturas', items: soon });
      return groups;
    }

    if (accessId === 'valorados') {
      // Paridad exacta con app/utils/discoverFiltering.ts:
      // 1. Destacados por Recién Abierto (selección editorial is_featured === true, ordenados por prioridad y cercanía)
      // 2. Mejor valorados por la comunidad (opiniones reales avg_rating > 0 && reviews_count > 0)
      const featured = withDist
        .filter(b => b.is_featured === true)
        .sort((a, b) => {
          const prioDiff = Number(b.campaign_map_priority || 0) - Number(a.campaign_map_priority || 0);
          if (prioDiff !== 0) return prioDiff;
          const rA = Number(a.avg_rating || 0);
          const rB = Number(b.avg_rating || 0);
          if (rA > 0 && rB > 0 && rB !== rA) return rB - rA;
          return (a._distKm ?? 9999) - (b._distKm ?? 9999);
        });
      const rated = withDist
        .filter(b => b.is_featured !== true && b.avg_rating > 0 && b.reviews_count > 0)
        .sort((a, b) => ((b.avg_rating || 0) - (a.avg_rating || 0)) || ((b.reviews_count || 0) - (a.reviews_count || 0)) || ((a._distKm ?? 9999) - (b._distKm ?? 9999)));
      const groups = [];
      if (featured.length) groups.push({ key: 'featured', title: 'Destacados por Recién Abierto', subtitle: 'Selección editorial de negocios y planes recomendados', items: featured });
      if (rated.length) groups.push({ key: 'rated', title: 'Mejor valorados por la comunidad', subtitle: 'Establecimientos ordenados por opiniones y valoraciones reales', items: rated });
      return groups;
    }

    return [{ key: 'all', title: 'Resultados', items: withDist }];
  }

  // =========================================================================
  // 9. MOTOR EXACTO DE VISIBILIDAD, SPOTLIGHT Y AGRUPACIÓN DEL MAPA
  //    Portado 1:1 desde app/utils/mapClustering.ts y app/screens/MapWebView.tsx
  //    - Respeta general_map_visibility_mode (all / spotlight / none)
  //    - Respeta general_map_unselected_mode y exclusión de no seleccionados
  //    - Respeta general_map_spotlight_group_same_location (dirección o <=20m)
  //    - Respeta regla estricta de 12 meses + excepciones activas
  //    - La prioridad visual NUNCA otorga derecho a aparecer fuera de alcance
  // =========================================================================
  function parseCalendarDate(value) {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(trimmed);
    if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    return null;
  }

  function parseCampaignCalendarDate(value) {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    let isoStr = trimmed;
    if (/^\d{4}-\d{2}-\d{2}\s/.test(isoStr)) isoStr = isoStr.replace(' ', 'T');
    if (/[+-]\d{2}$/.test(isoStr)) isoStr += ':00';
    const dt = new Date(isoStr);
    if (isNaN(dt.getTime())) return parseCalendarDate(trimmed);
    return getMadridTodayYmd(dt);
  }

  function addCalendarDays(dateStr, days) {
    const parsed = parseCalendarDate(dateStr);
    if (!parsed) return dateStr;
    const [y, m, d] = parsed.split('-').map(Number);
    const res = new Date(Date.UTC(y, m - 1, d) + days * 86400000);
    return `${res.getUTCFullYear()}-${String(res.getUTCMonth() + 1).padStart(2, '0')}-${String(res.getUTCDate()).padStart(2, '0')}`;
  }

  function normalizeMapMunicipality(value) {
    if (typeof value !== 'string') return '';
    let s = stripAccents(value.trim().toLowerCase()).replace(/[-_–—]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (s === 'castello' || s === 'castello de la plana' || s === 'castellon de la plana') return 'castellon';
    return s;
  }

  function hasValidBrandMarker(b) {
    return b && b.brand_marker_enabled === true && typeof b.marker_logo_url === 'string' && b.marker_logo_url.trim().length > 0;
  }

  function isOrdinaryBusinessRecentlyOpened(b, today) {
    if (!b || b.is_event === true || b.is_temporary === true) return false;
    const raw = b.opening_date || b.openingDate;
    if (!raw) return false;
    const diff = diffCalendarDays(raw, today);
    return diff !== null && diff >= 0 && diff <= 6;
  }

  function isTemporaryActiveToday(b, today) {
    if (!b || b.is_temporary !== true) return false;
    const s = parseCalendarDate(b.temp_start);
    const e = parseCalendarDate(b.temp_end);
    if (s && e) return s <= today && today <= e;
    if (s && !e) return s === today;
    return false;
  }

  function isStrictEventActiveToday(b, today) {
    if (!b || b.is_event !== true) return false;
    const s = parseCalendarDate(b.start_date || b.startDate);
    const e = parseCalendarDate(b.end_date || b.endDate);
    if (s && e) return s <= today && today <= e;
    if (s && !e) return s === today;
    return false;
  }

  function getDeterministicDaySeed(slug, todayStr) {
    const parsed = parseCalendarDate(todayStr);
    let epochDays = 0;
    if (parsed) {
      const [y, m, d] = parsed.split('-').map(Number);
      epochDays = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
    }
    let slugHash = 0;
    for (let i = 0; i < slug.length; i++) {
      slugHash = (slugHash << 5) - slugHash + slug.charCodeAt(i);
      slugHash |= 0;
    }
    return (Math.abs(slugHash) + epochDays) >>> 0;
  }

  function sortAndRotateSpotlightCandidates(candidates, slug, today) {
    if (candidates.length <= 1) return [...candidates];
    const items = [...candidates].sort((a, b) => {
      const idA = a.id || '';
      const idB = b.id || '';
      if (idA !== idB) return idA.localeCompare(idB);
      return (a.name || '').localeCompare(b.name || '');
    });
    const offset = getDeterministicDaySeed(slug, today) % items.length;
    const result = [];
    for (let i = 0; i < items.length; i++) {
      result.push(items[(i + offset) % items.length]);
    }
    return result;
  }

  function normalizeLocationAddress(addr) {
    if (!addr || typeof addr !== 'string') return '';
    return stripAccents(addr.toLowerCase()).replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function isSameLocation(a, b) {
    const addrA = normalizeLocationAddress(a.address);
    const addrB = normalizeLocationAddress(b.address);
    if (addrA.length > 0 && addrB.length > 0 && addrA === addrB) return true;
    if (isValidCoord(a.lat, a.lng) && isValidCoord(b.lat, b.lng)) {
      const dKm = haversineKm(a.lat, a.lng, b.lat, b.lng);
      if (dKm !== null && dKm <= 0.020001) return true;
    }
    return false;
  }

  function compareLocationGroupCandidates(a, b, slug, today) {
    const aActive = isStrictEventActiveToday(a, today) || isTemporaryActiveToday(a, today);
    const bActive = isStrictEventActiveToday(b, today) || isTemporaryActiveToday(b, today);
    if (aActive !== bActive) return aActive ? -1 : 1;

    const getUpcoming = (item) => {
      const dates = [item.start_date, item.opening_date, item.opening_date_planned, item.temp_start]
        .map(parseCalendarDate).filter(d => d && d >= today).sort();
      return dates[0] || null;
    };
    const uA = getUpcoming(a);
    const uB = getUpcoming(b);
    if (uA && !uB) return -1;
    if (!uA && uB) return 1;
    if (uA && uB && uA !== uB) return uA.localeCompare(uB);

    const partA = (a.campaign_participations || []).find(p => p && p.campaign_slug === slug);
    const partB = (b.campaign_participations || []).find(p => p && p.campaign_slug === slug);
    const pA = typeof partA?.campaign_map_priority === 'number' ? partA.campaign_map_priority : (a.campaign_map_priority || 0);
    const pB = typeof partB?.campaign_map_priority === 'number' ? partB.campaign_map_priority : (b.campaign_map_priority || 0);
    if (pB !== pA) return pB - pA;

    const dOrdA = typeof partA?.display_order === 'number' ? partA.display_order : Infinity;
    const dOrdB = typeof partB?.display_order === 'number' ? partB.display_order : Infinity;
    if (dOrdA !== dOrdB) return dOrdA - dOrdB;

    return String(a.id || '').localeCompare(String(b.id || ''));
  }

  function groupCandidatesByLocation(candidates, slug, today) {
    if (candidates.length <= 1) return { representatives: [...candidates], nonRepresentatives: [] };
    const sorted = [...candidates].sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
    const n = sorted.length;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (i) => {
      let r = i;
      while (r !== parent[r]) r = parent[r];
      let c = i;
      while (c !== r) { const nx = parent[c]; parent[c] = r; c = nx; }
      return r;
    };
    const union = (i, j) => {
      const ri = find(i), rj = find(j);
      if (ri !== rj) { if (ri < rj) parent[rj] = ri; else parent[ri] = rj; }
    };
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (isSameLocation(sorted[i], sorted[j])) union(i, j);
      }
    }
    const groupsByRoot = new Map();
    for (let i = 0; i < n; i++) {
      const r = find(i);
      const arr = groupsByRoot.get(r) || [];
      arr.push(sorted[i]);
      groupsByRoot.set(r, arr);
    }
    const representatives = [];
    const nonRepresentatives = [];
    for (const group of groupsByRoot.values()) {
      if (group.length === 1) {
        representatives.push(group[0]);
      } else {
        group.sort((a, b) => compareLocationGroupCandidates(a, b, slug, today));
        representatives.push(group[0]);
        for (let k = 1; k < group.length; k++) nonRepresentatives.push(group[k]);
      }
    }
    return { representatives, nonRepresentatives };
  }

  function getBusinessCampaignSlugs(b) {
    if (!b) return [];
    if (Array.isArray(b.campaign_slugs) && b.campaign_slugs.length > 0) return b.campaign_slugs;
    if (Array.isArray(b.campaign_participations) && b.campaign_participations.length > 0) {
      return b.campaign_participations.map(p => p && p.campaign_slug).filter(Boolean);
    }
    return b.campaign_slug ? [b.campaign_slug] : [];
  }

  function isAllowedInMapReach(biz, options) {
    const opts = options || {};
    const today = opts.today || getMadridTodayYmd();
    if (!biz || !isValidCoord(biz.lat, biz.lng)) return false;
    if (isFinishedItem(biz, today)) return false;

    // Si hay radio geográfico activo, se respeta estrictamente para TODOS los elementos
    if (opts.focalCoord && opts.radiusKm && opts.radiusKm < 500) {
      const d = haversineKm(opts.focalCoord.lat, opts.focalCoord.lng, biz.lat, biz.lng);
      if (d !== null && d > opts.radiusKm) {
        if (biz.club && opts.filter === 'club') {
          return d <= getClubItemReachRadius(biz.club);
        }
        return false;
      }
    }

    if (opts.filter === 'club') {
      return isClubBusinessVisible(biz, opts.focalCoord);
    }

    return true;
  }

  function buildMapClusteringPlan(businesses, options) {
    const opts = options || {};
    const today = parseCalendarDate(opts.today) || getMadridTodayYmd();

    // Lista de campañas activas (incluyendo ventajas-recien-abierto si está disponible)
    let activeCampaigns = [];
    if (Array.isArray(opts.allActiveCampaigns)) activeCampaigns = opts.allActiveCampaigns;
    else if (opts.allCampaignsBySlug && typeof opts.allCampaignsBySlug.values === 'function') activeCampaigns = Array.from(opts.allCampaignsBySlug.values());
    else if (opts.campaignsBySlug && typeof opts.campaignsBySlug.values === 'function') activeCampaigns = Array.from(opts.campaignsBySlug.values());

    // Filtrado base por alcance geográfico y elementos finalizados (MapWebView.tsx pasos 3b, 4, 5)
    let base = (businesses || []).filter(b => isAllowedInMapReach(b, opts));

    // En modo campaña seleccionada (o filtros específicos que no son mapa general ordinario)
    if (opts.selectedCampaignSlug) {
      return {
        alwaysVisible: base,
        clusterable: [],
        reasonByBusinessId: Object.fromEntries(base.map(b => [b.id, 'campaign_all'])),
        campaignSpotlightBusinessIds: base.map(b => b.id),
        effectiveCampaignSlugByBusinessId: Object.fromEntries(base.map(b => [b.id, opts.selectedCampaignSlug])),
        hiddenUnselectedBusinessIds: [],
      };
    }

    // Paso 1: Recopilar campañas activas elegibles en mapa general (visMode !== 'none', no caducadas)
    const activeCampaignsBySlug = new Map();
    for (const c of activeCampaigns) {
      if (!c || !c.slug || c.is_active === false) continue;
      const visMode = c.general_map_visibility_mode || (c.map_spotlight_enabled ? 'spotlight' : 'all');
      if (visMode === 'none') continue;
      const endDate = parseCampaignCalendarDate(c.end_date);
      if (endDate && endDate < today) continue;
      activeCampaignsBySlug.set(c.slug, c);
    }

    // Paso 3b de MapWebView.tsx: en mapa general ordinario, negocios >12 meses solo pasan si
    // son eventos/temporales o participan en una campaña activa con visibilidad 'all' o 'spotlight'
    base = base.filter(b => {
      if (isOpeningWithin12Months(b, today)) return true;
      if (b.is_event === true || b.is_temporary === true) return true;
      const slugs = getBusinessCampaignSlugs(b);
      return slugs.some(s => activeCampaignsBySlug.has(s));
    });

    // Paso 2: Cada campaña evalúa y otorga presencia en mapa general (exacto a mapClustering.ts)
    const grantsByBusinessId = new Map();
    const hiddenUnselectedBusinessIds = new Set();

    for (const [slug, campaign] of activeCampaignsBySlug.entries()) {
      const rawCandidates = base.filter(b => !isFinishedItem(b, today) && getBusinessCampaignSlugs(b).includes(slug));
      if (rawCandidates.length === 0) continue;

      const visMode = campaign.general_map_visibility_mode || (campaign.map_spotlight_enabled ? 'spotlight' : 'all');

      if (visMode === 'all') {
        for (const candidate of rawCandidates) {
          const list = grantsByBusinessId.get(candidate.id) || [];
          list.push({ campaign, reason: 'campaign_all' });
          grantsByBusinessId.set(candidate.id, list);
        }
      } else if (visMode === 'spotlight') {
        const groupSameLocation = campaign.general_map_spotlight_group_same_location === true;
        const rawLimit = campaign.general_map_spotlight_limit ?? campaign.map_spotlight_limit;
        const limit = (typeof rawLimit === 'number' && Number.isInteger(rawLimit) && rawLimit > 0) ? rawLimit : 10;

        let pool = rawCandidates;
        let nonReps = [];
        if (groupSameLocation) {
          const grouped = groupCandidatesByLocation(rawCandidates, slug, today);
          pool = grouped.representatives;
          nonReps = grouped.nonRepresentatives;
        }

        const rotated = sortAndRotateSpotlightCandidates(pool, slug, today);
        for (let i = 0; i < rotated.length; i++) {
          const candidate = rotated[i];
          if (i < limit) {
            const list = grantsByBusinessId.get(candidate.id) || [];
            list.push({ campaign, reason: 'campaign_spotlight' });
            grantsByBusinessId.set(candidate.id, list);
          } else {
            hiddenUnselectedBusinessIds.add(candidate.id);
          }
        }
        for (const nr of nonReps) hiddenUnselectedBusinessIds.add(nr.id);
      }
    }

    // Paso 3: Asignación única sin duplicados + descarte de no seleccionados de spotlight
    const alwaysVisible = [];
    const clusterable = [];
    const reasonByBusinessId = {};
    const campaignSpotlightBusinessIds = [];
    const effectiveCampaignSlugByBusinessId = {};
    const standardCandidates = [];

    for (const business of base) {
      const grants = grantsByBusinessId.get(business.id);
      if (grants && grants.length > 0) {
        alwaysVisible.push(business);
        campaignSpotlightBusinessIds.push(business.id);
        if (grants.length === 1) {
          reasonByBusinessId[business.id] = grants[0].reason;
          effectiveCampaignSlugByBusinessId[business.id] = grants[0].campaign.slug;
        } else {
          grants.sort((gA, gB) => {
            const partA = (business.campaign_participations || []).find(p => p && p.campaign_slug === gA.campaign.slug);
            const partB = (business.campaign_participations || []).find(p => p && p.campaign_slug === gB.campaign.slug);
            const pA = partA?.campaign_map_priority ?? (business.campaign_map_priority || 0);
            const pB = partB?.campaign_map_priority ?? (business.campaign_map_priority || 0);
            if (pB !== pA) return pB - pA;
            const cpA = typeof gA.campaign.priority === 'number' ? gA.campaign.priority : 0;
            const cpB = typeof gB.campaign.priority === 'number' ? gB.campaign.priority : 0;
            if (cpB !== cpA) return cpB - cpA;
            return String(gA.campaign.slug || '').localeCompare(String(gB.campaign.slug || ''));
          });
          reasonByBusinessId[business.id] = grants[0].reason;
          effectiveCampaignSlugByBusinessId[business.id] = grants[0].campaign.slug;
        }
      } else {
        if (hiddenUnselectedBusinessIds.has(business.id)) continue;
        standardCandidates.push(business);
      }
    }

    // Paso 4: Evaluación estándar (regla absoluta de 12 meses + privilegios de clustering)
    for (const business of standardCandidates) {
      if (business.is_event === true) {
        if (isStrictEventActiveToday(business, today)) {
          reasonByBusinessId[business.id] = 'active_today';
          alwaysVisible.push(business);
        } else if (!isFinishedItem(business, today)) {
          reasonByBusinessId[business.id] = 'clustered';
          clusterable.push(business);
        }
        continue;
      }
      if (business.is_temporary === true) {
        if (isTemporaryActiveToday(business, today)) {
          reasonByBusinessId[business.id] = 'active_today';
          alwaysVisible.push(business);
        } else if (!isFinishedItem(business, today)) {
          reasonByBusinessId[business.id] = 'clustered';
          clusterable.push(business);
        }
        continue;
      }

      if (!isOpeningWithin12Months(business, today)) continue;

      if (business.has_active_club_reward === true || !!business.club) {
        reasonByBusinessId[business.id] = 'club_member';
        alwaysVisible.push(business);
        continue;
      }
      const mode = business.map_cluster_mode || 'auto';
      if (mode === 'always_visible') {
        reasonByBusinessId[business.id] = 'manual_always_visible';
        alwaysVisible.push(business);
        continue;
      }
      if (mode === 'always_clustered') {
        reasonByBusinessId[business.id] = 'manual_always_clustered';
        clusterable.push(business);
        continue;
      }
      if (business.is_featured === true) {
        reasonByBusinessId[business.id] = 'featured';
        alwaysVisible.push(business);
        continue;
      }
      if (hasValidBrandMarker(business)) {
        reasonByBusinessId[business.id] = 'brand_marker';
        alwaysVisible.push(business);
        continue;
      }
      if (isOrdinaryBusinessRecentlyOpened(business, today)) {
        reasonByBusinessId[business.id] = 'recently_opened';
        alwaysVisible.push(business);
        continue;
      }

      reasonByBusinessId[business.id] = 'clustered';
      clusterable.push(business);
    }

    return {
      alwaysVisible,
      clusterable,
      reasonByBusinessId,
      campaignSpotlightBusinessIds,
      effectiveCampaignSlugByBusinessId,
      hiddenUnselectedBusinessIds: Array.from(hiddenUnselectedBusinessIds),
    };
  }

  // Marcadores territoriales de campaña a zoom alejado (z <= 11), portado de MapWebView.tsx
  function computeTerritorialCampaignMarkers(businesses, activeCampaigns, todayStr) {
    const today = parseCalendarDate(todayStr) || getMadridTodayYmd();
    const result = [];
    const territorialCampaigns = (activeCampaigns || []).filter(c => {
      if (!c || !c.slug || c.is_active === false) return false;
      if (c.general_map_keep_visible_at_distance !== true) return false;
      const visMode = c.general_map_visibility_mode || (c.map_spotlight_enabled ? 'spotlight' : 'all');
      if (visMode === 'none') return false;
      const endDate = parseCampaignCalendarDate(c.end_date);
      if (endDate && endDate < today) return false;
      return true;
    });

    for (const camp of territorialCampaigns) {
      const participants = (businesses || []).filter(b =>
        getBusinessCampaignSlugs(b).includes(camp.slug) &&
        !isFinishedItem(b, today) &&
        isValidCoord(b.lat, b.lng)
      );
      if (!participants.length) continue;

      const byMuni = new Map();
      for (const b of participants) {
        const key = normalizeMapMunicipality(b.municipality || b.city || '') || `geo_${b.lat.toFixed(1)}_${b.lng.toFixed(1)}`;
        if (!byMuni.has(key)) byMuni.set(key, []);
        byMuni.get(key).push(b);
      }

      for (const [muniKey, group] of byMuni.entries()) {
        const sorted = [...group].sort((a, b) => compareLocationGroupCandidates(a, b, camp.slug, today));
        const anchor = sorted[0];
        if (!anchor) continue;
        const logoUrl = (camp.campaign_marker_logo_url && camp.campaign_marker_logo_url.trim()) || anchor.marker_logo_url || null;
        result.push({
          campaign_slug: camp.slug,
          campaign_name: camp.name,
          municipality_key: muniKey,
          anchor_business_id: anchor.id,
          anchor_keep_visible: anchor.general_map_keep_visible_at_distance === true,
          lat: anchor.lat,
          lng: anchor.lng,
          marker_logo_url: logoUrl,
          marker_shape: logoUrl ? (camp.campaign_marker_shape || 'circle') : 'standard',
          marker_border_color: camp.campaign_marker_border_color || null,
          emoji: anchor.emoji || '🎉',
          priority: Number(camp.priority || 0),
          participants_count: group.length,
        });
      }
    }
    return result;
  }

  global.RACore = {
    CATEGORY_DEFS,
    MARKER_DEFS,
    SUGGESTED_ZONES,
    MIN_ZONE_CONTENT,
    ADAPTIVE_RADII_KM,
    DISCOVER_ACCESS_ITEMS,
    GASTRO_FILTER_LABELS,
    FAMILY_FILTER_LABELS,
    stripAccents,
    cleanText,
    getMadridTodayYmd,
    parseYmd,
    parseCalendarDate,
    parseCampaignCalendarDate,
    addCalendarDays,
    fmtDDMMYYYY,
    diffCalendarDays,
    normalizeCategory,
    normalizeMapMunicipality,
    getMarkerKey,
    getEffectiveCategory,
    getBizEmoji,
    getBizLabel,
    getCategoryLabel,
    normalizeMunicipalityDisplay,
    isValidCoord,
    haversineKm,
    fmtDist,
    getOpeningDays,
    isFinishedItem,
    isEventActiveToday,
    getBannerStatus,
    isOpeningWithin12Months,
    isBusinessOpeningSoon,
    isEligibleForGeneralHome,
    getClubItemReachRadius,
    isClubBusinessVisible,
    getGastroSubfilter,
    isFamilyEligible,
    getFamilySubfilters,
    isPlanOrEventCandidate,
    filterDiscoverCandidates,
    groupAndSortDiscoverResults,
    isAllowedInMapReach,
    buildMapClusteringPlan,
    computeTerritorialCampaignMarkers,
    isSameLocation,
    groupCandidatesByLocation,
    getBusinessCampaignSlugs,
  };
})(window);
