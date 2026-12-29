/**
 * promotion-referrals.js
 * Helper independiente y comprobable para gestionar enlaces de referidos desde la web
 * (redirect.html) hacia la app nativa de Recién Abierto y confirmar visitas web protegidas.
 *
 * NOTA DE ARQUITECTURA:
 * - NO se registran visitas automáticamente al cargar la página (0 llamadas record_visit en load),
 *   protegiendo contra bots y previsualizadores de enlaces (WhatsApp, Instagram, Facebook, Telegram).
 * - Las visitas web legítimas se confirman ÚNICAMENTE tras interacción humana explícita
 *   (botón "Confirmar mi visita sin instalar" o al pulsar "Descargar"), respaldadas por un
 *   reto firmado de un solo uso emitido por servidor (issue_web_challenge) y un dwell mínimo.
 * - Si el usuario confirma en web y además abre la app con el mismo enlace/rid, el mismo
 *   request_id garantiza idempotencia estricta en servidor (nunca cuenta dos veces).
 */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'ra_referral_visitor_id_v1';
  const COOKIE_KEY = 'ra_referral_visitor_id_v1';
  const PENDING_REFERRAL_KEY = 'ra_pending_referral_v1';
  const TOKEN_REGEX = /^[0-9a-f]{64}$/i;
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const ENDPOINT_URL = 'https://ioghcoouqehcpplhspyd.supabase.co/functions/v1/promotion-referrals';
  const DEFAULT_MIN_DWELL_MS = 1100;

  /**
   * Genera un UUID v4 válido utilizando exclusivamente API criptográficas nativas.
   * Elimina cualquier respaldo inseguro (Math.random). Si falla o no está disponible, devuelve null.
   */
  function generateUuidV4(cryptoObj) {
    const c = cryptoObj || (typeof crypto !== 'undefined' ? crypto : null);
    if (!c) {
      return null;
    }
    try {
      if (typeof c.randomUUID === 'function') {
        return c.randomUUID().toLowerCase();
      }
      if (typeof c.getRandomValues === 'function') {
        const bytes = new Uint8Array(16);
        c.getRandomValues(bytes);
        // Configurar bits de versión (4) y variante (8, 9, a, o b)
        bytes[6] = (bytes[6] & 0x0f) | 0x40;
        bytes[8] = (bytes[8] & 0x3f) | 0x80;
        let hex = '';
        for (let i = 0; i < 16; i++) {
          hex += (bytes[i] + 0x100).toString(16).substr(1);
        }
        return [
          hex.substr(0, 8),
          hex.substr(8, 4),
          hex.substr(12, 4),
          hex.substr(16, 4),
          hex.substr(20, 12)
        ].join('-').toLowerCase();
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  /**
   * Valida estrictamente un UUID compatible con backend.
   */
  function isValidUuid(val) {
    if (!val || typeof val !== 'string') return false;
    return UUID_REGEX.test(val.trim());
  }

  /**
   * Valida un referral token hexadecimal de 64 caracteres.
   */
  function isValidToken(val) {
    if (!val || typeof val !== 'string') return false;
    return TOKEN_REGEX.test(val.trim());
  }

  /**
   * Detecta si el cliente parece un bot o previsualizador automático.
   * Permite explícitamente WebViews reales de Instagram, Facebook y WhatsApp.
   */
  function isLikelyBotClient(userAgent, navigatorObj) {
    const nav = navigatorObj || (typeof navigator !== 'undefined' ? navigator : null);
    if (nav && nav.webdriver === true) {
      return true;
    }
    const ua = typeof userAgent === 'string'
      ? userAgent
      : (nav && typeof nav.userAgent === 'string' ? nav.userAgent : '');
    if (!ua || ua.trim().length < 12) {
      return true;
    }
    const lower = ua.toLowerCase();
    const botPatterns = [
      'facebookexternalhit',
      'facebot',
      'meta-externalagent',
      'telegrambot',
      'twitterbot',
      'linkedinbot',
      'slackbot',
      'discordbot',
      'googlebot',
      'bingbot',
      'applebot',
      'duckduckbot',
      'headlesschrome',
      'phantomjs',
      'playwright',
      'puppeteer',
      'selenium',
      'curl/',
      'wget/',
      'python-requests'
    ];
    for (let i = 0; i < botPatterns.length; i++) {
      if (lower.indexOf(botPatterns[i]) !== -1) {
        return true;
      }
    }
    if (lower.indexOf('whatsapp') !== -1 && lower.indexOf('mozilla/5.0') === -1) {
      return true;
    }
    return false;
  }

  /**
   * Detecta navegadores integrados habituales (Instagram, Facebook, WhatsApp, TikTok)
   * donde la apertura automática de esquemas personalizados puede quedar bloqueada.
   */
  function detectInAppBrowser(userAgent) {
    const ua = typeof userAgent === 'string'
      ? userAgent
      : (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '');
    if (/Instagram/i.test(ua)) return 'instagram';
    if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'facebook';
    if (/WhatsApp/i.test(ua)) return 'whatsapp';
    if (/TikTok|BytedanceWebview|musical_ly/i.test(ua)) return 'tiktok';
    return null;
  }

  /**
   * Obtiene un almacenamiento seguro evitando SecurityError en navegadores
   * con almacenamiento restringido (modo incógnito, WebViews de terceros).
   */
  function getSafeStorage(storageObj) {
    if (storageObj) {
      try {
        const testKey = '__ra_storage_test__';
        storageObj.setItem(testKey, '1');
        storageObj.removeItem(testKey);
        return storageObj;
      } catch (e) {
        return null;
      }
    }
    try {
      if (typeof window !== 'undefined' && 'localStorage' in window && window.localStorage !== null) {
        const testKey = '__ra_storage_test__';
        window.localStorage.setItem(testKey, '1');
        window.localStorage.removeItem(testKey);
        return window.localStorage;
      }
    } catch (e) {}
    return null;
  }

  /**
   * Lee visitor_key desde cookie first-party como respaldo estable ante borrados parciales.
   */
  function readCookieVisitorKey(documentObj) {
    const doc = documentObj || (typeof document !== 'undefined' ? document : null);
    if (!doc || typeof doc.cookie !== 'string') return null;
    try {
      const pairs = doc.cookie.split(';');
      for (let i = 0; i < pairs.length; i++) {
        const part = pairs[i].trim();
        if (part.indexOf(COOKIE_KEY + '=') === 0) {
          const val = decodeURIComponent(part.slice(COOKIE_KEY.length + 1)).trim();
          if (isValidUuid(val)) {
            return val.toLowerCase();
          }
        }
      }
    } catch (e) {}
    return null;
  }

  /**
   * Guarda visitor_key en cookie first-party (SameSite=Lax; Secure en HTTPS).
   */
  function writeCookieVisitorKey(documentObj, visitorKey) {
    const doc = documentObj || (typeof document !== 'undefined' ? document : null);
    if (!doc || !isValidUuid(visitorKey)) return false;
    try {
      const isHttps = typeof window !== 'undefined' && window.location && window.location.protocol === 'https:';
      const secureFlag = isHttps ? '; Secure' : '';
      doc.cookie = COOKIE_KEY + '=' + encodeURIComponent(visitorKey.toLowerCase()) +
        '; path=/; max-age=31536000; SameSite=Lax' + secureFlag;
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Recupera o genera un visitor_key anónimo y estable sincronizado entre localStorage y cookie.
   * Si ambos fallan o están bloqueados, devuelve un UUID efímero de manera segura.
   */
  function getVisitorKey(storageObj, generateIdFunc, documentObj) {
    const storage = getSafeStorage(storageObj);
    const gen = generateIdFunc || generateUuidV4;
    let storedId = null;

    if (storage) {
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (raw && isValidUuid(raw)) {
          storedId = raw.toLowerCase();
        }
      } catch (e) {}
    }

    const cookieId = readCookieVisitorKey(documentObj);
    const resolvedId = storedId || cookieId;

    if (resolvedId) {
      if (storage && !storedId) {
        try { storage.setItem(STORAGE_KEY, resolvedId); } catch (e) {}
      }
      if (!cookieId) {
        writeCookieVisitorKey(documentObj, resolvedId);
      }
      return resolvedId;
    }

    const newId = gen();
    if (!newId || !isValidUuid(newId)) return null;
    const normalized = newId.toLowerCase();

    if (storage) {
      try { storage.setItem(STORAGE_KEY, normalized); } catch (e) {}
    }
    writeCookieVisitorKey(documentObj, normalized);
    return normalized;
  }

  /**
   * Guarda de forma persistente los datos del referido en el navegador
   * para recuperarlos si el usuario instala la app y regresa a la página.
   */
  function savePendingReferral(storageObj, data) {
    const storage = getSafeStorage(storageObj);
    if (!storage || !data || !data.token) return false;
    try {
      const payload = {
        token: data.token.toLowerCase(),
        requestId: data.requestId || null,
        webConfirmed: Boolean(data.webConfirmed),
        businessId: data.businessId || null,
        promoId: data.promoId || null,
        targetType: data.targetType || 'negocio',
        path: data.path || null,
        schemeUrl: data.schemeUrl || null,
        rawUrl: data.rawUrl || null,
        timestamp: Date.now()
      };
      storage.setItem(PENDING_REFERRAL_KEY, JSON.stringify(payload));
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Recupera la invitación pendiente guardada en el navegador (vigencia máxima: 48 horas).
   * Si se especifica un destino (target: { path, businessId, promoId } o string), solo se devuelve si coincide.
   */
  function getPendingReferral(storageObj, target) {
    const storage = getSafeStorage(storageObj);
    if (!storage) return null;
    try {
      const raw = storage.getItem(PENDING_REFERRAL_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.timestamp && (Date.now() - parsed.timestamp) < 48 * 3600 * 1000) {
        if (isValidToken(parsed.token)) {
          if (!target) return parsed;

          const targetPath = typeof target === 'string'
            ? target.replace(/^\/+/, '')
            : ((target && target.path) ? target.path.replace(/^\/+/, '') : null);
          const targetBiz = (target && typeof target === 'object') ? target.businessId : null;
          const targetPromo = (target && typeof target === 'object') ? target.promoId : null;

          const pathMatches = Boolean(targetPath && parsed.path && (parsed.path === targetPath));
          const bizMatches = Boolean(targetBiz && parsed.businessId && (parsed.businessId === targetBiz));
          const promoMatches = Boolean(targetPromo && parsed.promoId && (parsed.promoId === targetPromo));

          if (pathMatches || bizMatches || promoMatches) {
            return parsed;
          }
        }
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  /**
   * Elimina la invitación pendiente de almacenamiento de forma segura.
   */
  function clearPendingReferral(storageObj) {
    const storage = getSafeStorage(storageObj);
    if (!storage) return;
    try {
      storage.removeItem(PENDING_REFERRAL_KEY);
    } catch (e) {}
  }

  /**
   * Analiza una URL para comprobar su ruta y verificar si contiene un token de referido.
   * La ruta (path), parámetros y tipo de recurso se conservan SIEMPRE, exista o no ref.
   */
  function parseWebUrl(urlInput) {
    const res = {
      valid: false,
      businessId: null,
      promoId: null,
      targetType: null,
      referralToken: null,
      path: null,
      searchParams: null,
    };

    try {
      let u;
      if (typeof urlInput === 'string') {
        u = new URL(urlInput, 'https://www.recienabierto.com');
      } else if (urlInput && typeof urlInput.pathname === 'string') {
        u = new URL(urlInput.href || ('https://www.recienabierto.com' + urlInput.pathname + (urlInput.search || '')));
      } else {
        return res;
      }

      const pathname = u.pathname || '';
      const cleanPath = pathname.replace(/^\/+/, '');
      res.path = cleanPath || null;
      res.searchParams = new URLSearchParams(u.search);

      // 1. Reconocer /negocio/BUSINESS_ID
      const matchBiz = pathname.match(/^\/negocio\/([^\/?#]+)\/?$/i);
      // 2. Reconocer /sorteos/PROMO_ID o /sorteo/PROMO_ID
      const matchSorteo = pathname.match(/^\/sorteos?\/([^\/?#]+)\/?$/i);
      // 3. Reconocer /campana/SLUG o /campaña/SLUG
      const matchCampana = pathname.match(/^\/(?:campana|campa%C3%B1a)\/([^\/?#]+)\/?$/i);

      if (matchBiz && matchBiz[1]) {
        res.targetType = 'negocio';
        res.businessId = matchBiz[1];
      } else if (matchSorteo && matchSorteo[1]) {
        res.targetType = 'sorteos';
        res.promoId = matchSorteo[1];
      } else if (matchCampana && matchCampana[1]) {
        res.targetType = 'campana';
      }

      const rawRef = res.searchParams.get('ref');

      if (isValidToken(rawRef)) {
        res.valid = true;
        res.referralToken = rawRef.trim().toLowerCase();
      }

      return res;
    } catch (e) {
      return res;
    }
  }

  /**
   * Construye la URL del custom scheme recienabierto://... preservando parámetros
   * de la URL original, normalizando ref a minúsculas y sustituyendo/adjuntando 'rid'.
   */
  function buildCustomSchemeUrl(path, searchParams, requestId) {
    const params = new URLSearchParams(searchParams ? searchParams.toString() : '');
    if (params.has('ref')) {
      const val = params.get('ref');
      if (val) params.set('ref', val.trim().toLowerCase());
    }
    // Se elimina cualquier rid proveniente de la URL web (no confiar en rid de entrada)
    if (params.has('rid')) {
      params.delete('rid');
    }
    // Se adjunta el nuevo request_id de esta carga de página para preservar la trazabilidad e idempotencia
    if (requestId) {
      params.set('rid', requestId);
    }
    const queryString = params.toString();
    const cleanPath = (path || '').replace(/^\/+/, '');
    return 'recienabierto://' + cleanPath + (queryString ? '?' + queryString : '');
  }

  /**
   * Construye las URLs para las tiendas oficiales (Google Play y App Store).
   * En Android incluye el parámetro &referrer= para Google Play Install Referrer.
   */
  function buildStoreUrls(referralToken, requestId, businessId, promoId) {
    let referrer = '';
    if (referralToken) {
      referrer = 'ref=' + encodeURIComponent(referralToken);
      if (requestId) referrer += '&rid=' + encodeURIComponent(requestId);
      if (businessId) referrer += '&biz=' + encodeURIComponent(businessId);
      if (promoId) referrer += '&promo=' + encodeURIComponent(promoId);
    }

    const playWebBase = 'https://play.google.com/store/apps/details?id=com.recienabierto.recienabierto';
    const playIntentBase = 'intent://details?id=com.recienabierto.recienabierto';

    const playWebUrl = referrer ? (playWebBase + '&referrer=' + encodeURIComponent(referrer)) : playWebBase;
    const playIntentUrl = referrer
      ? (playIntentBase + '&referrer=' + encodeURIComponent(referrer) + '#Intent;scheme=market;package=com.android.vending;end')
      : (playIntentBase + '#Intent;scheme=market;package=com.android.vending;end');

    return {
      android: {
        intentUrl: playIntentUrl,
        webUrl: playWebUrl,
        referrerParam: referrer
      },
      ios: {
        appStoreUrl: 'itms-apps://apps.apple.com/app/id6766087032',
        webUrl: 'https://apps.apple.com/es/app/recien-abierto/id6766087032'
      }
    };
  }

  /**
   * Solicita al servidor un reto firmado de un solo uso para habilitar la confirmación
   * manual de visita web. Llamar a esta función NO contabiliza ninguna visita.
   */
  function requestWebChallenge(referralToken, visitorKey, options) {
    const opts = options || {};
    const fetchFn = opts.fetch || (typeof fetch === 'function' ? fetch.bind(global) : null);
    const endpoint = opts.endpointUrl || ENDPOINT_URL;

    if (!fetchFn || !isValidToken(referralToken) || !isValidUuid(visitorKey)) {
      return Promise.resolve({ ok: false, code: 'invalid_parameters' });
    }
    if (isLikelyBotClient(opts.userAgent, opts.navigator)) {
      return Promise.resolve({ ok: false, code: 'bot_filtered' });
    }

    return fetchFn(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'issue_web_challenge',
        referral_token: referralToken.trim().toLowerCase(),
        visitor_key: visitorKey.trim().toLowerCase()
      })
    })
      .then(function (resp) {
        if (!resp || !resp.ok) {
          return { ok: false, code: 'http_error' };
        }
        return resp.json();
      })
      .then(function (data) {
        if (data && data.success && data.challenge_token) {
          return {
            ok: true,
            challengeToken: data.challenge_token,
            expiresAt: data.expires_at || null,
            minDwellMs: typeof data.min_dwell_ms === 'number' ? data.min_dwell_ms : DEFAULT_MIN_DWELL_MS,
            issuedAtLocal: Date.now()
          };
        }
        return { ok: false, code: (data && data.code) || 'challenge_rejected' };
      })
      .catch(function () {
        return { ok: false, code: 'network_error' };
      });
  }

  const inFlightConfirmations = {};

  function waitMs(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  /**
   * Confirma una visita web protegida ÚNICAMENTE tras una interacción humana explícita.
   * Garantiza:
   * - Idempotencia en memoria ante dobles pulsaciones (clave referralToken + requestId).
   * - Reto firmado de un solo uso emitido por servidor + tiempo mínimo de permanencia.
   * - Compatibilidad con keepalive para clics que redirigen a tienda.
   */
  function confirmProtectedWebVisit(options) {
    const opts = options || {};
    const referralToken = typeof opts.referralToken === 'string' ? opts.referralToken.trim().toLowerCase() : '';
    const visitorKey = typeof opts.visitorKey === 'string' ? opts.visitorKey.trim().toLowerCase() : '';
    const requestId = typeof opts.requestId === 'string' ? opts.requestId.trim().toLowerCase() : '';
    const fetchFn = opts.fetch || (typeof fetch === 'function' ? fetch.bind(global) : null);
    const endpoint = opts.endpointUrl || ENDPOINT_URL;

    if (!fetchFn || !isValidToken(referralToken) || !isValidUuid(visitorKey) || !isValidUuid(requestId)) {
      return Promise.resolve({ ok: false, counted: false, code: 'invalid_parameters' });
    }
    if (isLikelyBotClient(opts.userAgent, opts.navigator)) {
      return Promise.resolve({ ok: false, counted: false, code: 'bot_filtered' });
    }

    const dedupeKey = referralToken + ':' + requestId;
    if (inFlightConfirmations[dedupeKey]) {
      return inFlightConfirmations[dedupeKey];
    }

    const challengePromise = (opts.challenge && opts.challenge.ok && opts.challenge.challengeToken)
      ? Promise.resolve(opts.challenge)
      : requestWebChallenge(referralToken, visitorKey, {
          fetch: fetchFn,
          endpointUrl: endpoint,
          userAgent: opts.userAgent,
          navigator: opts.navigator
        });

    const p = challengePromise.then(function (challenge) {
      if (!challenge || !challenge.ok || !challenge.challengeToken) {
        delete inFlightConfirmations[dedupeKey];
        return {
          ok: false,
          counted: false,
          code: (challenge && challenge.code) || 'web_challenge_unavailable'
        };
      }

      const minDwell = Math.max(DEFAULT_MIN_DWELL_MS, Number(challenge.minDwellMs || DEFAULT_MIN_DWELL_MS));
      const elapsed = Date.now() - Number(challenge.issuedAtLocal || 0);
      const remaining = opts.skipDwellWait ? 0 : Math.max(0, minDwell - elapsed);

      return (remaining > 0 ? waitMs(remaining) : Promise.resolve()).then(function () {
        return fetchFn(endpoint, {
          method: 'POST',
          keepalive: Boolean(opts.keepalive),
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'record_visit',
            referral_token: referralToken,
            visitor_type: 'web',
            visitor_key: visitorKey,
            request_id: requestId,
            web_challenge_token: challenge.challengeToken
          })
        });
      });
    })
      .then(function (resp) {
        if (!resp || typeof resp.json !== 'function') {
          return resp;
        }
        if (!resp.ok) {
          delete inFlightConfirmations[dedupeKey];
          return { ok: false, counted: false, code: 'http_error' };
        }
        return resp.json().then(function (data) {
          return {
            ok: Boolean(data && data.success),
            counted: Boolean(data && data.counted),
            idempotent: Boolean(data && data.idempotent),
            rejectionReason: (data && data.rejection_reason) || null,
            code: (data && data.code) || null,
            data: data || null
          };
        });
      })
      .catch(function () {
        delete inFlightConfirmations[dedupeKey];
        return { ok: false, counted: false, code: 'network_error' };
      });

    inFlightConfirmations[dedupeKey] = p;
    return p;
  }

  /**
   * El registro automático sin interacción sigue DESACTIVADO por diseño para bloquear bots.
   * Devuelve siempre una promesa resuelta con false sin realizar peticiones de red.
   */
  function sendVisitRequest(referralToken, visitorKey, requestId, fetchFunc) {
    return Promise.resolve(false);
  }

  /**
   * Flujo principal de preparación y redirección a la app nativa.
   * NO envía record_visit automáticamente al cargar; devuelve schemeUrl, requestId y visitorKey
   * para permitir apertura de app o confirmación web protegida tras interacción humana.
   */
  function processAndRedirect(urlInput, options) {
    const opts = options || {};
    const storage = opts.storage || null;
    const documentObj = opts.document || null;
    const generateId = opts.generateUuid || function () { return generateUuidV4(opts.crypto); };

    function getFallbackScheme() {
      let path = '';
      if (typeof urlInput === 'string') {
        try {
          const u = new URL(urlInput, 'https://www.recienabierto.com');
          path = (u.pathname || '').replace(/^\/+/, '') + (u.search || '');
        } catch (e) {}
      } else if (urlInput && typeof urlInput.pathname === 'string') {
        path = (urlInput.pathname || '').replace(/^\/+/, '') + (urlInput.search || '');
      }
      return 'recienabierto://' + (path || 'negocio/default');
    }

    const parsed = parseWebUrl(urlInput);

    if (!parsed.valid) {
      const cleanScheme = (parsed.path)
        ? buildCustomSchemeUrl(parsed.path, parsed.searchParams, null)
        : getFallbackScheme();

      return Promise.resolve({
        called: false,
        schemeUrl: cleanScheme,
        requestId: null,
        visitorKey: null,
      });
    }

    const visitorKey = getVisitorKey(storage, generateId, documentObj);

    const rawRequestId = generateId();
    const requestId = rawRequestId && isValidUuid(rawRequestId) ? rawRequestId.toLowerCase() : null;

    if (!requestId) {
      return Promise.resolve({
        called: false,
        schemeUrl: getFallbackScheme(),
        requestId: null,
        visitorKey: visitorKey,
      });
    }

    const schemeUrl = buildCustomSchemeUrl(parsed.path, parsed.searchParams, requestId);

    savePendingReferral(storage, {
      token: parsed.referralToken,
      requestId: requestId,
      businessId: parsed.businessId,
      promoId: parsed.promoId,
      targetType: parsed.targetType,
      path: parsed.path,
      schemeUrl: schemeUrl,
      rawUrl: typeof urlInput === 'string' ? urlInput : (urlInput.href || '')
    });

    return Promise.resolve({
      called: false,
      schemeUrl: schemeUrl,
      requestId: requestId,
      visitorKey: visitorKey,
      raceResult: 'web_registration_requires_interaction',
    });
  }

  const exported = {
    STORAGE_KEY: STORAGE_KEY,
    COOKIE_KEY: COOKIE_KEY,
    PENDING_REFERRAL_KEY: PENDING_REFERRAL_KEY,
    ENDPOINT_URL: ENDPOINT_URL,
    getSafeStorage: getSafeStorage,
    generateUuidV4: generateUuidV4,
    isValidUuid: isValidUuid,
    isValidToken: isValidToken,
    isLikelyBotClient: isLikelyBotClient,
    detectInAppBrowser: detectInAppBrowser,
    readCookieVisitorKey: readCookieVisitorKey,
    writeCookieVisitorKey: writeCookieVisitorKey,
    getVisitorKey: getVisitorKey,
    savePendingReferral: savePendingReferral,
    getPendingReferral: getPendingReferral,
    clearPendingReferral: clearPendingReferral,
    parseWebUrl: parseWebUrl,
    buildCustomSchemeUrl: buildCustomSchemeUrl,
    buildStoreUrls: buildStoreUrls,
    requestWebChallenge: requestWebChallenge,
    confirmProtectedWebVisit: confirmProtectedWebVisit,
    sendVisitRequest: sendVisitRequest,
    processAndRedirect: processAndRedirect,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    global.PromotionReferrals = exported;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
