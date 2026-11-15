/**
 * promotion-referrals.js
 * Helper independiente y comprobable para gestionar la redirección de enlaces de referidos
 * desde la página intermedia (redirect.html) hacia la app nativa de Recién Abierto.
 *
 * NOTA DE ARQUITECTURA:
 * El registro web de visitas de referidos está DESACTIVADO por diseño.
 * Una visita referral SOLO se contabiliza cuando el enlace llega y es procesado
 * dentro de la APP de Recién Abierto. La página web intermedia no envía peticiones
 * de registro a la Edge Function de referidos para proteger contra bots y rastreadores.
 */

(function (global) {
  'use strict';

  const STORAGE_KEY = 'ra_referral_visitor_id_v1';
  const PENDING_REFERRAL_KEY = 'ra_pending_referral_v1';
  const TOKEN_REGEX = /^[0-9a-f]{64}$/i;
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const ENDPOINT_URL = 'https://ioghcoouqehcpplhspyd.supabase.co/functions/v1/promotion-referrals';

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
   * Recupera o genera un visitor_key anónimo y estable en localStorage.
   * Si localStorage falla o está bloqueado, devuelve un UUID efímero de manera segura.
   */
  function getVisitorKey(storageObj, generateIdFunc) {
    const storage = getSafeStorage(storageObj);
    const gen = generateIdFunc || generateUuidV4;
    if (storage) {
      try {
        const stored = storage.getItem(STORAGE_KEY);
        if (stored && isValidUuid(stored)) {
          return stored.toLowerCase();
        }
        const newId = gen();
        if (!newId || !isValidUuid(newId)) return null;
        storage.setItem(STORAGE_KEY, newId.toLowerCase());
        return newId.toLowerCase();
      } catch (e) {
        // Bloqueo de privacidad, modo incógnito o QuotaExceededError -> continuar sin bloquear
      }
    }
    // Identidad efímera para esta carga
    const ephemeralId = gen();
    return (ephemeralId && isValidUuid(ephemeralId)) ? ephemeralId.toLowerCase() : null;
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
          // Si no se especifica target, se devuelve por compatibilidad
          if (!target) return parsed;

          // Si se especifica target, verificar coincidencia estricta de ruta o identificador
          const targetPath = typeof target === 'string' ? target.replace(/^\/+/, '') : ((target && target.path) ? target.path.replace(/^\/+/, '') : null);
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
    // Se adjunta el nuevo request_id de esta carga de página para preservar la trazabilidad
    if (requestId) {
      params.set('rid', requestId);
    }
    const queryString = params.toString();
    const cleanPath = (path || '').replace(/^\/+/, '');
    return 'recienabierto://' + cleanPath + (queryString ? '?' + queryString : '');
  }

  /**
   * Construye las URLs para las tiendas oficiales (Google Play y App Store).
   * En Android incluye el parámetro &referrer= para habilitar en el futuro
   * el Google Play Install Referrer API.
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
   * Registro web desactivado: la página web intermedia NO debe registrar visitas de referidos.
   * Devuelve siempre una promesa resuelta con false sin realizar peticiones de red.
   */
  function sendVisitRequest(referralToken, visitorKey, requestId, fetchFunc) {
    // Registro web desactivado: 0 llamadas de red al endpoint desde la web
    return Promise.resolve(false);
  }

  /**
   * Flujo principal de procesamiento y redirección a la app nativa.
   * Construye el esquema recienabierto://... con ref y rid, persiste el estado en
   * localStorage y resuelve de forma inmediata para permitir la apertura de la app.
   */
  function processAndRedirect(urlInput, options) {
    const opts = options || {};
    const storage = opts.storage || null;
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

    // Si no tiene ref o el token es inválido, abrir ruta limpia original sin rid ni registro
    if (!parsed.valid) {
      const cleanScheme = (parsed.path)
        ? buildCustomSchemeUrl(parsed.path, parsed.searchParams, null)
        : getFallbackScheme();

      return Promise.resolve({
        called: false,
        schemeUrl: cleanScheme,
        requestId: null,
      });
    }

    // 1. Identidad web para trazabilidad
    const visitorKey = getVisitorKey(storage, generateId);

    // 2. Generar un request_id único para esta carga de página
    const rawRequestId = generateId();
    const requestId = rawRequestId && isValidUuid(rawRequestId) ? rawRequestId.toLowerCase() : null;

    // Si la generación falla, abrir normalmente la app con el esquema fallback
    if (!requestId) {
      return Promise.resolve({
        called: false,
        schemeUrl: getFallbackScheme(),
        requestId: null,
      });
    }

    // 3. Construir URL nativa con el mismo request_id como rid y token en minúsculas
    const schemeUrl = buildCustomSchemeUrl(parsed.path, parsed.searchParams, requestId);

    // 4. Guardar invitación pendiente en almacenamiento seguro para recuperación tras instalación
    savePendingReferral(storage, {
      token: parsed.referralToken,
      businessId: parsed.businessId,
      promoId: parsed.promoId,
      targetType: parsed.targetType,
      path: parsed.path,
      schemeUrl: schemeUrl,
      rawUrl: typeof urlInput === 'string' ? urlInput : (urlInput.href || '')
    });

    // 5. Registro web desactivado: resolver inmediatamente sin peticiones de red
    // La visita se registrará única y exclusivamente dentro de la APP al abrir la ficha
    return Promise.resolve({
      called: false,
      schemeUrl: schemeUrl,
      requestId: requestId,
      raceResult: 'web_registration_disabled',
    });
  }

  const exported = {
    STORAGE_KEY: STORAGE_KEY,
    PENDING_REFERRAL_KEY: PENDING_REFERRAL_KEY,
    ENDPOINT_URL: ENDPOINT_URL,
    getSafeStorage: getSafeStorage,
    generateUuidV4: generateUuidV4,
    isValidUuid: isValidUuid,
    isValidToken: isValidToken,
    getVisitorKey: getVisitorKey,
    savePendingReferral: savePendingReferral,
    getPendingReferral: getPendingReferral,
    clearPendingReferral: clearPendingReferral,
    parseWebUrl: parseWebUrl,
    buildCustomSchemeUrl: buildCustomSchemeUrl,
    buildStoreUrls: buildStoreUrls,
    sendVisitRequest: sendVisitRequest,
    processAndRedirect: processAndRedirect,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    global.PromotionReferrals = exported;
  }
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
