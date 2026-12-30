/**
 * ra-app.js
 * Controlador principal de la Web App pública de Recién Abierto (V2.1).
 * - Datos 100 % vivos desde Supabase (via RASupabase) y lógica compartida de la app (via RACore).
 * - Rutas limpias rastreables (History API) + metadatos SEO/JSON-LD dinámicos.
 * - Preserva íntegramente /sorteos, /descargar, referidos (?ref=), modales legales (#privacy, #eliminar-cuenta)
 *   y bloqueo antifraude de sorteos desde navegador.
 */
(function (global) {
  'use strict';

  const C = global.RACore;
  const API = global.RASupabase;
  const MAP = global.RAMap;

  const LOC_STORAGE_KEY = 'ra_web_location_v1';
  const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.recienabierto.recienabierto';
  const APP_STORE_URL = 'https://apps.apple.com/es/app/recien-abierto/id6766087032';
  const DOWNLOAD_PAGE_URL = '/descargar';

  const PLAY_ICON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3c-.28 0-.56.08-.81.25-.53.3-.85.86-.85 1.47v14.56c0,.61.32 1.17.85 1.47.25.17.53.25.81.25.26,0,.52-.07.75-.2L18.42 12.7c.48-.28.78-.8.78-1.35s-.3-1.07-.78-1.35L5.75 3.2c-.23-.13-.49-.2-.75-.2Z"/></svg>';
  const APPLE_ICON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 4.17c.66-.81 1.11-1.93.99-3.06-.96.04-2.13.64-2.82 1.45-.6.69-1.12 1.83-.98 2.94 1.07.08 2.16-.52 2.81-1.33z"/></svg>';

  function detectDevicePlatform() {
    const ua = navigator.userAgent || '';
    const isIOS = (/iPad|iPhone|iPod/i.test(ua) && !window.MSStream) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }

  function openAppDownloadModal(opts) {
    const cfg = opts || {};
    const body = document.getElementById('appDownloadModalBody');
    const modalEl = document.getElementById('appDownloadModal');
    if (!body || !modalEl) return;

    const platform = detectDevicePlatform();
    const isMobile = platform === 'ios' || platform === 'android';
    const badge = cfg.badge || 'App gratuita · Android e iPhone';
    const badgeCls = cfg.badgeCls || 'teal';
    const title = cfg.title || 'Descarga Recién Abierto gratis';
    const desc = cfg.desc || 'Lleva en tu móvil las nuevas aperturas, avisos personalizados, sorteos gratuitos y recompensas del Club Recién Abierto.';
    const deepLink = cfg.deepLink || 'recienabierto://';
    const openLabel = cfg.openLabel || 'Ya tengo la app · Abrir ahora →';
    const webUrl = cfg.webUrl || '';

    const primaryStoreUrl = platform === 'ios' ? APP_STORE_URL : PLAY_STORE_URL;
    const primaryStoreLabel = platform === 'ios' ? 'Descargar gratis en App Store' : 'Descargar gratis en Google Play';
    const primaryStoreIcon = platform === 'ios' ? APPLE_ICON_SVG : PLAY_ICON_SVG;
    const primaryStoreCls = platform === 'ios' ? 'btn-store-ios dark' : 'btn-store-play';
    const secondaryStoreUrl = platform === 'ios' ? PLAY_STORE_URL : APP_STORE_URL;
    const secondaryStoreLabel = platform === 'ios' ? 'También en Google Play' : 'También en App Store';

    const storeButtonsHtml = isMobile ? `
      <div class="app-store-stack">
        ${cfg.deepLink ? `<a href="${esc(deepLink)}" class="btn-primary" style="width:100%; padding:10px 14px;">${esc(openLabel)}</a>` : ''}
        <a href="${esc(primaryStoreUrl)}" target="_blank" rel="noopener noreferrer" class="${primaryStoreCls}" style="width:100%; padding:10px 14px;">
          ${primaryStoreIcon}
          <span>${esc(primaryStoreLabel)}</span>
        </a>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-top:2px;">
          <a href="${esc(secondaryStoreUrl)}" target="_blank" rel="noopener noreferrer" class="link-more" style="font-size:0.76rem; padding:3px 4px;">${esc(secondaryStoreLabel)} →</a>
          <a href="${DOWNLOAD_PAGE_URL}" class="link-more" style="font-size:0.76rem; padding:3px 4px; color:var(--ink-muted);">Página oficial /descargar</a>
        </div>
      </div>
    ` : `
      <div class="app-store-stack">
        <div class="app-store-row">
          <a href="${PLAY_STORE_URL}" target="_blank" rel="noopener noreferrer" class="btn-store-play">
            ${PLAY_ICON_SVG}
            <span>Google Play</span>
          </a>
          <a href="${APP_STORE_URL}" target="_blank" rel="noopener noreferrer" class="btn-store-ios dark">
            ${APPLE_ICON_SVG}
            <span>App Store</span>
          </a>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-top:2px;">
          ${webUrl ? `<button type="button" class="link-more" style="font-size:0.76rem; padding:3px 4px;" data-copy-link="${esc(webUrl)}">Copiar enlace para abrir en tu móvil</button>` : `<a href="${DOWNLOAD_PAGE_URL}" class="link-more" style="font-size:0.76rem; padding:3px 4px;">Ir a recienabierto.com/descargar →</a>`}
          ${webUrl ? `<a href="${DOWNLOAD_PAGE_URL}" class="link-more" style="font-size:0.74rem; padding:3px 4px; color:var(--ink-muted);">/descargar</a>` : ''}
        </div>
      </div>
    `;

    body.innerHTML = `
      <div class="modal-head">
        <div>
          <span class="chip ${esc(badgeCls)}" style="margin-bottom:5px;">${esc(badge)}</span>
          <h3>${esc(title)}</h3>
        </div>
        <button type="button" class="btn-outline" style="padding:4px 9px;" data-close-modal="appDownloadModal">Cerrar</button>
      </div>
      <div class="app-modal-layout">
        <div>
          <p style="font-size:0.84rem; color:var(--ink-secondary); line-height:1.5;">${esc(desc)}</p>
          <ul class="app-modal-benefits">
            <li><svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span>Avisos de nuevas aperturas y planes en tu zona</span></li>
            <li><svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg><span>Seguimiento de tus negocios y próximas inauguraciones</span></li>
            <li><svg class="icon icon-xs" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg><span>Sorteos gratuitos y estrellas con QR en el Club RA</span></li>
          </ul>
          ${storeButtonsHtml}
        </div>
        <div class="app-qr-panel">
          <img src="/assets/qr-descargar-app.svg" alt="Código QR para descargar Recién Abierto" width="128" height="128" />
          <strong>Escanea con tu móvil</strong>
          <span>Descarga directa en Android o iPhone</span>
        </div>
      </div>
    `;

    modalEl.setAttribute('aria-label', title);
    modalEl.classList.add('open');
  }

  function renderHomeAppConversionBand() {
    return `
      <section class="home-app-band" aria-label="Descarga la aplicación Recién Abierto">
        <div class="container">
          <div class="home-app-card">
            <div>
              <div class="home-app-kicker">App gratuita · Android e iPhone</div>
              <h2>Lleva Recién Abierto en tu móvil y no te pierdas nada</h2>
              <p class="home-app-lead">La web te ayuda a descubrir qué abre en tu ciudad; la app te avisa primero y desbloquea sorteos, seguimiento de locales y recompensas del Club RA.</p>
              <div class="home-app-perks">
                <div class="home-app-perk">
                  <div class="home-app-perk-ico"><svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></div>
                  <div><strong>Notificaciones</strong><span>Avisos al instante de aperturas y planes</span></div>
                </div>
                <div class="home-app-perk">
                  <div class="home-app-perk-ico"><svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg></div>
                  <div><strong>Sigue negocios</strong><span>Avísame cuando abran y guarda favoritos</span></div>
                </div>
                <div class="home-app-perk">
                  <div class="home-app-perk-ico"><svg class="icon icon-xs" viewBox="0 0 24 24"><path d="M20 12v10H4V12"/><rect width="20" height="5" x="2" y="7"/><line x1="12" x2="12" y1="22" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg></div>
                  <div><strong>Sorteos gratis</strong><span>Participa en segundos en premios locales</span></div>
                </div>
                <div class="home-app-perk">
                  <div class="home-app-perk-ico"><svg class="icon icon-xs" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div>
                  <div><strong>Club RA</strong><span>Acumula estrellas con QR y canjea</span></div>
                </div>
              </div>
              <div class="home-app-actions">
                <a href="${PLAY_STORE_URL}" target="_blank" rel="noopener noreferrer" class="btn-store-play">
                  ${PLAY_ICON_SVG}
                  <span>Google Play</span>
                </a>
                <a href="${APP_STORE_URL}" target="_blank" rel="noopener noreferrer" class="btn-store-ios">
                  ${APPLE_ICON_SVG}
                  <span>App Store</span>
                </a>
                <a href="${DOWNLOAD_PAGE_URL}" class="btn-outline" style="background:rgba(255,255,255,0.1); border-color:rgba(255,255,255,0.28); color:#fff; padding:8px 13px;" data-app-cta="home">
                  Descargar app gratis →
                </a>
              </div>
            </div>
            <div class="home-app-qr">
              <img src="/assets/qr-descargar-app.svg" alt="Código QR oficial para descargar Recién Abierto" width="112" height="112" loading="lazy" />
              <strong>Escanea y descarga</strong>
              <span>Gratis para Android e iPhone</span>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  const STATE = {
    catalog: null,
    loading: true,
    error: null,
    pathname: window.location.pathname || '/',
    cat: 'all',
    q: '',
    locMode: 'all', // 'all' | 'manual' | 'gps'
    locLabel: 'Toda la provincia',
    focalCoord: null,
    manualZoneSlug: '',
    homeOpenLimit: 10,
    openListLimit: 20,
    openSort: 'recent',
    soonSort: 'planned',
    discoverSubfilter: 'all',
    mapFilter: 'all',
    mapDiscoverSlug: null,
    mapDiscoverSub: 'all',
    mapRadiusKm: 999,
    mapSelectedId: null,
    mapBoundsFilter: null,
    pendingMapBounds: null,
    campFilter: 'all',
    eventFilter: 'all',
  };

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(window.__raToastTimer);
    window.__raToastTimer = setTimeout(() => { el.style.display = 'none'; }, 3500);
  }
  global.RAShowToast = toast;

  // =========================================================================
  // 1. PERSISTENCIA SEGURA DE UBICACIÓN (NUNCA ASUME GPS SIN PERMISO)
  // =========================================================================
  function loadSavedLocation() {
    try {
      const raw = localStorage.getItem(LOC_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved && saved.locMode === 'manual' && saved.locLabel && saved.focalCoord) {
        STATE.locMode = 'manual';
        STATE.locLabel = saved.locLabel;
        STATE.manualZoneSlug = saved.manualZoneSlug || '';
        STATE.focalCoord = saved.focalCoord;
      }
    } catch (_) {}
  }

  function saveLocationState() {
    try {
      if (STATE.locMode === 'manual') {
        localStorage.setItem(LOC_STORAGE_KEY, JSON.stringify({
          locMode: 'manual',
          locLabel: STATE.locLabel,
          manualZoneSlug: STATE.manualZoneSlug,
          focalCoord: STATE.focalCoord,
        }));
      } else {
        localStorage.removeItem(LOC_STORAGE_KEY);
      }
    } catch (_) {}
  }

  function getDistKm(biz) {
    if (!STATE.focalCoord || !biz) return null;
    return C.haversineKm(STATE.focalCoord.lat, STATE.focalCoord.lng, biz.lat, biz.lng);
  }

  function updateLocUI() {
    const desktopTxt = document.getElementById('desktopLocText');
    const mobileTxt = document.getElementById('mobileLocText');
    const desktopBtn = document.getElementById('desktopLocBtn');
    const mobileBtn = document.getElementById('mobileLocBtn');
    const gpsBtn = document.getElementById('gpsQuickBtn');
    const gpsTxt = document.getElementById('gpsQuickText');

    const label = STATE.locMode === 'gps' ? 'Tu ubicación (GPS)' : (STATE.locMode === 'manual' ? STATE.locLabel : 'Toda la provincia');
    if (desktopTxt) desktopTxt.textContent = label;
    if (mobileTxt) mobileTxt.textContent = STATE.locMode === 'all' ? 'Elegir zona' : STATE.locLabel;
    if (desktopBtn) desktopBtn.classList.toggle('gps', STATE.locMode === 'gps');
    if (mobileBtn) mobileBtn.classList.toggle('gps', STATE.locMode === 'gps');
    if (gpsBtn) gpsBtn.classList.toggle('active', STATE.locMode === 'gps');
    if (gpsTxt) gpsTxt.textContent = STATE.locMode === 'gps' ? 'GPS activo' : 'Usar mi ubicación';
  }

  function openLocationModal() {
    const grid = document.getElementById('zoneGrid');
    if (grid) {
      grid.innerHTML = C.SUGGESTED_ZONES.map(z => `
        <button type="button" class="zone-btn ${STATE.locMode === 'manual' && STATE.manualZoneSlug === z.slug ? 'active' : ''}" data-select-zone="${esc(z.slug)}">
          ${esc(z.name)}
        </button>
      `).join('');
    }
    const modal = document.getElementById('locationModal');
    if (modal) modal.classList.add('open');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
    if (id === 'routeMapModal') MAP.closeModalRouteMap();
  }

  function selectZoneBySlug(slug) {
    if (!slug) { clearLocation(); return; }
    const z = C.SUGGESTED_ZONES.find(x => x.slug === slug);
    if (!z) return;
    STATE.locMode = 'manual';
    STATE.locLabel = z.name;
    STATE.manualZoneSlug = z.slug;
    STATE.focalCoord = { lat: z.lat, lng: z.lng };
    STATE.mapBoundsFilter = null;
    saveLocationState();
    updateLocUI();
    closeModal('locationModal');
    toast(`Zona seleccionada: ${z.name}`);
    renderCurrentRoute();
  }

  function clearLocation() {
    STATE.locMode = 'all';
    STATE.locLabel = 'Toda la provincia';
    STATE.manualZoneSlug = '';
    STATE.focalCoord = null;
    STATE.mapBoundsFilter = null;
    saveLocationState();
    updateLocUI();
    closeModal('locationModal');
    renderCurrentRoute();
  }

  function requestRealGps() {
    const msgEl = document.getElementById('gpsStatusMsg');
    if (!navigator.geolocation) {
      if (msgEl) msgEl.textContent = 'Tu navegador no dispone de geolocalización. Elige un municipio manualmente.';
      openLocationModal();
      return;
    }
    if (msgEl) msgEl.textContent = 'Solicitando permiso de ubicación al navegador…';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        STATE.locMode = 'gps';
        STATE.locLabel = 'Cerca de ti';
        STATE.manualZoneSlug = '';
        STATE.focalCoord = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (MAP && typeof MAP.setKnownUserPosition === 'function') {
          MAP.setKnownUserPosition(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        }
        STATE.mapBoundsFilter = null;
        saveLocationState();
        updateLocUI();
        closeModal('locationModal');
        toast('Ubicación real activada · Ordenando por cercanía');
        renderCurrentRoute();
      },
      () => {
        if (msgEl) msgEl.textContent = 'Permiso denegado o no disponible. Selecciona manualmente cualquier municipio para descubrir locales cercanos.';
        openLocationModal();
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  }

  // =========================================================================
  // 2. SEO Y DATOS ESTRUCTURADOS DINÁMICOS (JSON-LD + CANONICAL)
  // =========================================================================
  function updatePageSeo({ title, description, canonicalPath, jsonLd, robots }) {
    document.title = title;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', description);

    const canonicalUrl = 'https://www.recienabierto.com' + (canonicalPath || '/');
    let canonLink = document.querySelector('link[rel="canonical"]');
    if (!canonLink) {
      canonLink = document.createElement('link');
      canonLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonLink);
    }
    canonLink.setAttribute('href', canonicalUrl);

    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (robots) {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.setAttribute('name', 'robots');
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.setAttribute('content', robots);
    } else if (robotsMeta) {
      robotsMeta.setAttribute('content', 'index,follow');
    }

    let ldScript = document.getElementById('ra-jsonld');
    if (jsonLd) {
      if (!ldScript) {
        ldScript = document.createElement('script');
        ldScript.id = 'ra-jsonld';
        ldScript.type = 'application/ld+json';
        document.head.appendChild(ldScript);
      }
      ldScript.textContent = JSON.stringify(jsonLd);
    } else if (ldScript) {
      ldScript.remove();
    }
  }

  // =========================================================================
  // 3. CHIPS DE CATEGORÍA («TODO» Y «CLUB RA» FIJOS + RESTO DESLIZANTE SUAVE)
  // =========================================================================
  const PINNED_TABS = [
    { id: 'all', label: 'Todo', svg: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>' },
    { id: 'club', label: 'Club RA', isClub: true, href: '/club', svg: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>' },
  ];

  const SECTOR_TABS = [
    { id: 'restauracion', label: 'Restauración', svg: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>' },
    { id: 'comercio', label: 'Comercio', svg: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/>' },
    { id: 'ocio', label: 'Ocio y cultura', svg: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/>' },
    { id: 'salud', label: 'Salud', svg: '<path d="M11 2a2 2 0 0 0-2 2v5H4a2 2 0 0 0-2 2v2c0 1.1.9 2 2 2h5v5c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2v-5h5a2 2 0 0 0 2-2v-2a2 2 0 0 0-2-2h-5V4a2 2 0 0 0-2-2h-2z"/>' },
    { id: 'hogar', label: 'Hogar', svg: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>' },
    { id: 'supermercado', label: 'Supermercado', svg: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>' },
    { id: 'belleza', label: 'Belleza', svg: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>' },
    { id: 'moda_y_complementos', label: 'Moda', svg: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23Z"/>' },
    { id: 'deporte', label: 'Deporte', svg: '<path d="m6.5 6.5 11 11"/><path d="m21 21-1-1"/><path d="m3 3 1 1"/><path d="m18 22 4-4"/><path d="m2 6 4-4"/>' },
    { id: 'tecnologia', label: 'Tecnología', svg: '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/>' },
    { id: 'servicios', label: 'Servicios', svg: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>' },
    { id: 'educacion', label: 'Educación', svg: '<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>' },
    { id: 'mascotas', label: 'Mascotas', svg: '<circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/><path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z"/>' },
    { id: 'automovil', label: 'Automoción', svg: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>' },
    { id: 'inmobiliaria', label: 'Inmobiliaria', svg: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>' },
    { id: 'alojamiento', label: 'Alojamiento', svg: '<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>' },
  ];

  let catAutoScrollRaf = null;
  let catPausedUntil = 0;
  let catHovering = false;
  let catFocused = false;
  let catTouching = false;
  let catLastFrameTs = 0;
  let catScrollCarry = 0;

  function stopCatAutoScroll() {
    if (catAutoScrollRaf) {
      cancelAnimationFrame(catAutoScrollRaf);
      catAutoScrollRaf = null;
    }
  }

  function startCatAutoScroll(viewport) {
    stopCatAutoScroll();
    if (!viewport) return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const SPEED_PX_PER_SEC = 20; // Suave, constante y no intrusivo
    catLastFrameTs = performance.now();
    catScrollCarry = 0;

    const tick = (now) => {
      if (!document.body.contains(viewport)) { stopCatAutoScroll(); return; }
      const dt = Math.min(0.05, Math.max(0, (now - catLastFrameTs) / 1000));
      catLastFrameTs = now;

      const isVisible = viewport.offsetParent !== null;
      const half = viewport.scrollWidth / 2;
      if (isVisible && half > viewport.clientWidth + 10 && !catHovering && !catFocused && !catTouching && now >= catPausedUntil) {
        catScrollCarry += SPEED_PX_PER_SEC * dt;
        if (catScrollCarry >= 1) {
          const step = Math.floor(catScrollCarry);
          catScrollCarry -= step;
          let next = viewport.scrollLeft + step;
          if (next >= half) next -= half;
          viewport.scrollLeft = next;
        }
      }
      catAutoScrollRaf = requestAnimationFrame(tick);
    };
    catAutoScrollRaf = requestAnimationFrame(tick);
  }

  function renderCatTabs() {
    const el = document.getElementById('catTabs');
    if (!el) return;
    const prevScroll = el.querySelector('.cat-scroll-viewport')?.scrollLeft || 0;

    const renderBtn = (t, isDup) => `
      <button type="button" class="cat-tab ${t.isClub ? 'club-chip' : ''} ${STATE.cat === t.id ? 'active' : ''}" data-cat-id="${t.id}" ${isDup ? 'aria-hidden="true" tabindex="-1"' : ''}>
        <svg class="icon icon-sm" viewBox="0 0 24 24">${t.svg}</svg>
        ${t.label}
      </button>
    `;

    el.innerHTML = `
      <div class="cat-pinned">
        ${PINNED_TABS.map(t => renderBtn(t, false)).join('')}
      </div>
      <div class="cat-scroll-viewport" id="catScrollViewport" aria-label="Sectores y categorías">
        <div class="cat-scroll-track">
          ${SECTOR_TABS.map(t => renderBtn(t, false)).join('')}
          ${SECTOR_TABS.map(t => renderBtn(t, true)).join('')}
        </div>
      </div>
    `;

    const vp = document.getElementById('catScrollViewport');
    if (vp) {
      if (prevScroll > 0) vp.scrollLeft = prevScroll;
      const pauseFor = (ms) => { catPausedUntil = Math.max(catPausedUntil, performance.now() + ms); };
      vp.addEventListener('mouseenter', () => { catHovering = true; });
      vp.addEventListener('mouseleave', () => { catHovering = false; pauseFor(1200); });
      vp.addEventListener('pointerdown', () => { catTouching = true; pauseFor(3500); });
      vp.addEventListener('pointerup', () => { catTouching = false; pauseFor(3000); });
      vp.addEventListener('touchstart', () => { catTouching = true; pauseFor(4000); }, { passive: true });
      vp.addEventListener('touchend', () => { catTouching = false; pauseFor(3500); }, { passive: true });
      vp.addEventListener('wheel', () => { pauseFor(3500); }, { passive: true });
      vp.addEventListener('focusin', () => { catFocused = true; });
      vp.addEventListener('focusout', () => { catFocused = false; pauseFor(2000); });
      startCatAutoScroll(vp);
    }
  }

  function getActiveSectorLabel() {
    if (!STATE.cat || STATE.cat === 'all' || STATE.cat === 'club') return null;
    const found = SECTOR_TABS.find(t => t.id === STATE.cat);
    return found ? found.label : C.getCategoryLabel(STATE.cat);
  }

  function renderSectorBadgeHtml() {
    const lbl = getActiveSectorLabel();
    if (!lbl) return '<span class="chip">Todos los sectores</span>';
    return `<button type="button" class="sector-active-pill" data-clear-cat="true" title="Quitar filtro de sector">Sector: ${esc(lbl)} <span class="x-mark" aria-hidden="true">×</span></button>`;
  }

  function applyCommonFilters(list, options) {
    const opts = options || {};
    return (list || []).filter(b => {
      if (!opts.ignoreCat) {
        if (STATE.cat === 'club') {
          if (!C.isClubBusinessVisible(b, STATE.focalCoord)) return false;
        } else if (STATE.cat !== 'all') {
          if (b.category !== STATE.cat) return false;
        }
      }
      if (!opts.ignoreZone && STATE.locMode === 'manual' && STATE.manualZoneSlug) {
        const zone = C.SUGGESTED_ZONES.find(z => z.slug === STATE.manualZoneSlug);
        if (zone) {
          const zNorm = C.stripAccents(zone.name.toLowerCase());
          const hayLoc = C.stripAccents((b.municipality + ' ' + b.address).toLowerCase());
          const dist = getDistKm(b);
          const matchName = hayLoc.includes(zNorm) || (zNorm === 'castellon' && hayLoc.includes('castello'));
          if (!matchName && (dist === null || dist > 15)) return false;
        }
      }
      if (STATE.q) {
        const clubTxt = b.club ? (b.club.reward_title + ' ' + b.club.action_description) : '';
        const hay = C.stripAccents((b.name + ' ' + b.sector_label + ' ' + b.category_label + ' ' + b.municipality + ' ' + b.address + ' ' + clubTxt).toLowerCase());
        if (!hay.includes(C.stripAccents(STATE.q))) return false;
      }
      return true;
    });
  }

  // =========================================================================
  // 4. COMPONENTES REUTILIZABLES (TARJETAS NEGOCIO, CLUB RA Y DESCUBRIR)
  // =========================================================================
  const DISCOVER_SVGS = {
    familia: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" x2="9.01" y1="9" y2="9"/><line x1="15" x2="15.01" y1="9" y2="9"/>',
    comer: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2v0a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    ocio: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/>',
    premios: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    nuevos: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    valorados: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
  };

  function renderDiscoverSectionHtml() {
    return `
      <section class="discover-band" aria-label="¿Qué te apetece descubrir?">
        <div class="container">
          <div class="discover-head">
            <h2>¿Qué te apetece descubrir?</h2>
            <a href="/explorar" class="link-more" data-spa-link="true">Explorar en el mapa →</a>
          </div>
          <div class="discover-grid">
            ${C.DISCOVER_ACCESS_ITEMS.map(item => `
              <a href="/descubrir/${item.slug}" class="discover-card ${item.isClub ? 'is-club' : ''}" data-spa-link="true">
                <div class="discover-icon" style="background:${item.badgeBg}; color:${item.color};">
                  <svg class="icon icon-sm" viewBox="0 0 24 24">${DISCOVER_SVGS[item.id] || ''}</svg>
                </div>
                <div class="discover-text">
                  <div class="discover-title">${esc(item.title)}</div>
                  <div class="discover-sub">${esc(item.subtitle)}</div>
                </div>
              </a>
            `).join('')}
          </div>
        </div>
      </section>
    `;
  }

  function renderBizCard(b) {
    const isSoon = b.isSoon;
    const isEvent = b.isEvent;
    const isRecent = !isSoon && !isEvent && b.banner.status === 'recently_opened' && (b.banner.days ?? 99) <= 14;
    const tagClass = isEvent ? 'event' : (isSoon ? 'soon' : (isRecent ? 'recent' : ''));
    const cardRing = isSoon ? 'soon-ring' : (isRecent ? 'recent-ring' : '');
    const dateClass = isEvent ? 'event' : (isSoon ? 'soon' : (isRecent ? 'recent' : ''));
    const dist = getDistKm(b);
    const hasRating = b.avg_rating && b.avg_rating > 0 && b.reviews_count > 0;
    const href = `/negocio/${encodeURIComponent(b.id)}`;
    const calIcon = '<svg class="icon icon-xs" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>';

    return `
      <a href="${href}" class="biz-card ${cardRing}" data-spa-link="true">
        <div class="biz-media">
          <img src="${esc(b.image_url)}" alt="${esc(b.name)}" loading="lazy" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
          <span class="badge-tl ${tagClass}"><span class="dot"></span>${esc(b.banner.shortTag)}</span>
          ${hasRating ? `<span class="badge-tr" title="Valoración de clientes">★ ${b.avg_rating.toFixed(1).replace('.', ',')} (${b.reviews_count})</span>` : (b.is_featured ? '<span class="badge-tr">★ Destacado</span>' : '')}
          ${b.club ? `<span class="badge-bl-club">Club RA · ${esc(b.club.reward_title)}</span>` : ''}
        </div>
        <div class="biz-body">
          <div class="biz-top-meta">
            <span class="biz-sector">${esc(b.sector_label)}</span>
            ${dist != null ? `<span>${C.fmtDist(dist)}</span>` : ''}
          </div>
          <div class="biz-name">${esc(b.name)}</div>
          <div class="biz-loc">${esc(b.municipality)}${b.address ? ' · ' + esc(b.address) : ''}</div>
          <div class="biz-date-row ${dateClass}">
            ${calIcon}
            <span>${esc(b.banner.dateLine)}</span>
          </div>
        </div>
      </a>
    `;
  }

  function renderClubShowcaseCard(b) {
    const c = b.club;
    const dist = getDistKm(b);
    const hasRating = b.avg_rating && b.avg_rating > 0 && b.reviews_count > 0;
    const validTxt = c.ends_at ? 'Disponible hasta el ' + C.fmtDDMMYYYY(c.ends_at) : 'Ventaja activa';
    const href = `/negocio/${encodeURIComponent(b.id)}`;
    const stampDots = Array.from({ length: Math.min(c.goal_count, 8) }, (_, i) => `<span class="stamp-circle">${i + 1}</span>`).join('');

    return `
      <article class="club-card">
        <a href="${href}" class="club-card-hero" data-spa-link="true">
          <img src="${esc(c.reward_image_url || b.image_url)}" alt="${esc(b.name)}" loading="lazy" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
          <div class="club-hero-scrim">
            <div class="club-hero-top">
              <span class="club-gold-pill">CLUB RECIÉN ABIERTO</span>
              ${hasRating ? `<span class="club-rating-pill" title="Valoración de clientes">★ ${b.avg_rating.toFixed(1).replace('.', ',')} (${b.reviews_count})</span>` : ''}
            </div>
            <div class="club-reward-overlay">
              <div class="lbl">Recompensa activa</div>
              <h3>${esc(c.reward_title)}</h3>
            </div>
          </div>
        </a>
        <div class="club-card-body">
          <div class="club-biz-row">
            <a href="${href}" class="club-biz-name" data-spa-link="true">${esc(b.name)}</a>
            ${dist != null ? `<span style="font-size:0.74rem; color:var(--brand-teal); font-weight:600; white-space:nowrap;">a ${C.fmtDist(dist)}</span>` : ''}
          </div>
          <div class="club-biz-loc">${esc(b.municipality)}${b.address ? ' · ' + esc(b.address) : ''}</div>

          <div class="stamps-goal-box" aria-label="Objetivo del Club: ${c.goal_count} estrellas">
            <span class="stamps-label">Objetivo: ${c.goal_count} estrellas</span>
            <span class="stamps-dots" aria-hidden="true">${stampDots}${c.goal_count > 8 ? `<span style="font-size:0.7rem;color:var(--club-gold-dark);font-weight:700;">+${c.goal_count - 8}</span>` : ''}</span>
          </div>

          <p class="club-action-desc">${esc(c.action_description || c.reward_description || 'Suma estrellas en tus visitas escaneando tu QR en la app y desbloquea tu premio.')}</p>

          <div class="club-card-footer">
            <span class="club-valid-until">${esc(validTxt)}</span>
            <div style="display:flex; gap:6px;">
              <button type="button" class="btn-outline" style="padding:5px 9px; font-size:0.74rem;" data-club-cond="${esc(b.id)}">Condiciones</button>
              <a href="${href}" class="btn-gold" style="padding:5px 10px; font-size:0.74rem;" data-spa-link="true">Ver ficha</a>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function openClubConditionsModal(bizId) {
    const b = STATE.catalog && STATE.catalog.byId.get(bizId);
    if (!b || !b.club) return;
    const c = b.club;
    const body = document.getElementById('clubModalBody');
    if (!body) return;
    const href = `/negocio/${encodeURIComponent(b.id)}`;
    body.innerHTML = `
      <div class="modal-head">
        <div>
          <div class="club-emblem" style="margin-bottom:4px;">Club Recién Abierto</div>
          <h3>${esc(c.reward_title)}</h3>
        </div>
        <button type="button" class="btn-outline" style="padding:4px 9px;" data-close-modal="clubModal">Cerrar</button>
      </div>
      <div style="font-size:0.86rem; font-weight:600; color:var(--ink); margin-bottom:10px;">${esc(b.name)} · ${esc(b.municipality)}</div>
      <div class="stamps-goal-box" style="margin-bottom:12px;">
        <span class="stamps-label">Objetivo de fidelización: ${c.goal_count} estrellas</span>
        <span style="font-size:0.75rem;color:var(--club-gold-dark);font-weight:600;">${c.ends_at ? 'Hasta el ' + C.fmtDDMMYYYY(c.ends_at) : 'Activa'}</span>
      </div>
      <div style="font-size:0.83rem; color:var(--ink-secondary); display:flex; flex-direction:column; gap:10px; margin-bottom:14px;">
        ${c.action_description ? `<div><strong style="color:var(--ink); display:block; margin-bottom:2px;">Cómo acumular tus estrellas</strong>${esc(c.action_description)}</div>` : ''}
        ${c.reward_description ? `<div><strong style="color:var(--ink); display:block; margin-bottom:2px;">Cómo disfrutar tu recompensa</strong>${esc(c.reward_description)}</div>` : ''}
      </div>
      <div style="background:var(--surface); border:1px solid var(--line); border-radius:9px; padding:10px 12px; font-size:0.78rem; color:var(--ink-secondary); margin-bottom:14px;">
        Para sumar estrellas, generar tu código QR personal y canjear el premio en el establecimiento, abre esta ficha desde la aplicación móvil de Recién Abierto.
      </div>
      <div style="display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap;">
        <a href="${href}" class="btn-outline" data-spa-link="true" data-close-modal="clubModal">Ir a la ficha del local</a>
        <a href="recienabierto://negocio/${encodeURIComponent(b.id)}" class="btn-gold" data-app-cta="club-biz" data-app-deeplink="recienabierto://negocio/${encodeURIComponent(b.id)}" data-app-title="Acumula estrellas en ${esc(b.name)}" data-app-weburl="https://www.recienabierto.com/negocio/${encodeURIComponent(b.id)}">Acumula estrellas y consigue recompensas</a>
      </div>
    `;
    document.getElementById('clubModal').classList.add('open');
  }

  function renderClubB2BBanner() {
    return `
      <div class="club-b2b-banner">
        <div>
          <h3>¿Tienes un establecimiento y quieres formar parte del Club Recién Abierto?</h3>
          <p>Fideliza a tus clientes con recompensas propias, visibilidad destacada en el mapa y presencia editorial en web y app.</p>
        </div>
        <a href="mailto:info@recienabierto.com?subject=Informaci%C3%B3n%20Club%20Reci%C3%A9n%20Abierto%20para%20mi%20negocio" class="btn-outline">
          Solicitar información para negocios →
        </a>
      </div>
    `;
  }

  // =========================================================================
  // 5. VISTA HOME (/)
  // =========================================================================
  function renderHome() {
    const cat = STATE.catalog;
    const today = cat.todayYmd;
    const allOpen = cat.businesses.filter(b => b.eligibleHome && !b.isSoon)
      .sort((a, b) => ((C.parseYmd(b.opening_date)?.getTime() || 0) - (C.parseYmd(a.opening_date)?.getTime() || 0)) || ((getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999)));
    const allSoon = cat.businesses.filter(b => b.eligibleHome && b.isSoon)
      .sort((a, b) => ((a.banner.days ?? 99999) - (b.banner.days ?? 99999)) || ((getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999)));
    const allClub = cat.businesses.filter(b => C.isClubBusinessVisible(b, STATE.focalCoord))
      .sort((a, b) => ((getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999)) || ((b.avg_rating || 0) - (a.avg_rating || 0)));
    const allEvents = cat.businesses.filter(b => C.isPlanOrEventCandidate(b, today))
      .sort((a, b) => ((C.parseYmd(a.start_date || a.temp_start)?.getTime() || Infinity) - (C.parseYmd(b.start_date || b.temp_start)?.getTime() || Infinity)));

    const openFiltered = applyCommonFilters(allOpen);
    const soonFiltered = applyCommonFilters(allSoon);
    const openShown = openFiltered.slice(0, STATE.homeOpenLimit);

    const featCamp = cat.campaigns.find(c => c.slug === 'reyes-magos-castellon-2027') || cat.campaigns[0];
    const featPromo = cat.promos[0];

    updatePageSeo({
      title: 'Recién Abierto · Nuevas aperturas, próximas aperturas, eventos y Club RA',
      description: 'Descubre negocios recién abiertos, próximas aperturas, eventos locales, recorridos, sorteos y ventajas del Club Recién Abierto en Castellón y tu zona.',
      canonicalPath: '/',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Recién Abierto',
        url: 'https://www.recienabierto.com/',
        potentialAction: {
          '@type': 'SearchAction',
          target: 'https://www.recienabierto.com/nuevas-aperturas?q={search_term_string}',
          'query-input': 'required name=search_term_string',
        },
      },
    });

    // Búsqueda unificada en vivo: negocios, campañas, eventos y ventajas Club RA
    let searchExtrasHtml = '';
    if (STATE.q) {
      const qNorm = C.stripAccents(STATE.q);
      const matchCamps = cat.campaigns.filter(c => C.stripAccents((c.name + ' ' + c.subtitle + ' ' + c.municipality).toLowerCase()).includes(qNorm));
      const matchEvents = allEvents.filter(b => C.stripAccents((b.name + ' ' + b.description + ' ' + b.municipality).toLowerCase()).includes(qNorm));
      const matchClub = allClub.filter(b => C.stripAccents((b.name + ' ' + b.club.reward_title + ' ' + b.club.action_description).toLowerCase()).includes(qNorm));
      if (matchCamps.length || matchEvents.length || matchClub.length) {
        searchExtrasHtml = `
          <section class="section first" style="background:var(--surface);">
            <div class="container">
              <div class="section-head">
                <h2>Resultados en Club RA, eventos y campañas para «${esc(STATE.q)}»</h2>
                <button type="button" class="btn-outline" id="clearSearchBtn">Limpiar búsqueda</button>
              </div>
              ${matchClub.length ? `<div style="margin-bottom:14px;"><div class="chip gold" style="margin-bottom:8px;">Ventajas Club RA (${matchClub.length})</div><div class="club-cards-grid">${matchClub.slice(0, 3).map(renderClubShowcaseCard).join('')}</div></div>` : ''}
              ${matchEvents.length ? `<div style="margin-bottom:14px;"><div class="chip purple" style="margin-bottom:8px;">Eventos y recorridos (${matchEvents.length})</div><div class="biz-grid">${matchEvents.slice(0, 5).map(renderBizCard).join('')}</div></div>` : ''}
              ${matchCamps.length ? `<div><div class="chip teal" style="margin-bottom:8px;">Campañas (${matchCamps.length})</div><div class="campaigns-grid">${matchCamps.slice(0, 3).map(c => `<a href="/campana/${encodeURIComponent(c.slug)}" class="camp-card" data-spa-link="true"><div class="camp-media"><img src="${esc(c.hero_image_url)}" alt="${esc(c.name)}" /></div><div class="camp-body"><h3>${esc(c.name)}</h3><p>${esc(c.subtitle)}</p></div></a>`).join('')}</div></div>` : ''}
            </div>
          </section>
        `;
      }
    }

    document.getElementById('appRoot').innerHTML = `
      ${searchExtrasHtml}

      <!-- BLOQUE SUPERIOR COMPACTO: CAMPAÑA + SORTEOS + CLUB RA + ACCESOS MÓVIL -->
      <section class="section ${searchExtrasHtml ? '' : 'first'}" style="padding-bottom:14px;">
        <div class="container">
          <div class="top-strip-grid">
            ${featCamp ? `
              <a href="/campana/${encodeURIComponent(featCamp.slug)}" class="hero-compact" data-spa-link="true">
                <img src="${esc(featCamp.hero_image_url)}" alt="${esc(featCamp.name)}" />
                <div class="hero-scrim">
                  <div class="eyebrow">Campaña destacada</div>
                  <h2>${esc(featCamp.name)}</h2>
                  <span>Ver horarios, mapa y recorridos →</span>
                </div>
              </a>
            ` : ''}

            ${featPromo ? `
              <a href="/sorteos" class="promo-top-card" data-spa-link="true">
                <img src="${esc(featPromo.image_url)}" alt="${esc(featPromo.title)}" />
                <div class="hero-scrim">
                  <div class="eyebrow" style="color:#E9D5FF;">Sorteo activo${featPromo.ends_at ? ' · Hasta ' + C.fmtDDMMYYYY(featPromo.ends_at) : ''}</div>
                  <h2>${esc(featPromo.title.replace(/^[^A-Za-zÁÉÍÓÚÑ¡]+/, ''))}</h2>
                  <span>Participa gratis en la app →</span>
                </div>
              </a>
            ` : `
              <a href="/sorteos" class="promo-top-card" data-spa-link="true" style="background:linear-gradient(135deg,#311068,#6d28d9);">
                <div class="hero-scrim" style="background:none;">
                  <div class="eyebrow" style="color:#E9D5FF;">Sorteos Recién Abierto</div>
                  <h2>Premios y experiencias locales</h2>
                  <span>Participa gratis en la app →</span>
                </div>
              </a>
            `}

            <a href="/club" class="club-top-spotlight" data-spa-link="true">
              <div>
                <div class="gold-kicker">Club Recién Abierto · ${allClub.length} ventajas activas</div>
                <h3>Consigue recompensas en tus locales favoritos</h3>
                <p>Acumula estrellas con tu código QR en la app y canjea descuentos y regalos directos.</p>
              </div>
              <div class="club-mini-avatars">
                <div class="avatar-stack">
                  ${allClub.slice(0, 4).map(b => `<img src="${esc(b.image_url)}" alt="" />`).join('')}
                </div>
                <span style="font-size:0.78rem; font-weight:700; color:#FACC15;">Acumula estrellas y consigue recompensas →</span>
              </div>
            </a>
          </div>

          <!-- Accesos rápidos en móvil (Sorteos, Próximas aperturas, Club RA y Eventos) -->
          <div class="mobile-shortcuts" aria-label="Accesos rápidos">
            <a href="/sorteos" class="m-shortcut sorteos" data-spa-link="true">Sorteos (${cat.promos.length})</a>
            <a href="/proximas-aperturas" class="m-shortcut soon" data-spa-link="true">Próximas aperturas (${allSoon.length})</a>
            <a href="/club" class="m-shortcut club" data-spa-link="true">Club RA (${allClub.length})</a>
            <a href="/eventos" class="m-shortcut" data-spa-link="true">Planes (${allEvents.length})</a>
          </div>
        </div>
      </section>

      <!-- HERRAMIENTA PRINCIPAL DE DESCUBRIMIENTO: «¿QUÉ TE APETECE DESCUBRIR?» -->
      ${renderDiscoverSectionHtml()}

      <!-- 1. NUEVAS APERTURAS (PROTAGONISMO INMEDIATO CON CARGA PROGRESIVA) -->
      <section class="section" style="padding-top:16px;">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-title-row">
                <h1>Nuevas aperturas${getActiveSectorLabel() ? ' · ' + esc(getActiveSectorLabel()) : ''}</h1>
                <span class="chip teal">${openFiltered.length}</span>
                ${renderSectorBadgeHtml()}
              </div>
              <p class="section-sub">${getActiveSectorLabel()
                ? `Establecimientos recién abiertos del sector ${esc(getActiveSectorLabel())}${STATE.focalCoord ? ' en esta zona' : ''}.`
                : 'Establecimientos abiertos recientemente en todos los sectores, ordenados por fecha real de inauguración.'}</p>
            </div>
            <div style="display:flex; gap:6px; align-items:center;">
              <a href="/proximas-aperturas" class="btn-outline" style="padding:5px 10px; font-size:0.77rem;" data-spa-link="true">Próximas aperturas (${soonFiltered.length})</a>
              <a href="/nuevas-aperturas" class="link-more" data-spa-link="true">Ver listado →</a>
            </div>
          </div>

          ${openShown.length
            ? `<div class="biz-grid">${openShown.map(renderBizCard).join('')}</div>`
            : `<div style="padding:16px 0; color:var(--ink-muted); font-size:0.86rem;">No hay nuevas aperturas${getActiveSectorLabel() ? ' de ' + esc(getActiveSectorLabel()) : ''} que coincidan con los filtros seleccionados. ${getActiveSectorLabel() ? '<button type="button" class="link-more" data-clear-cat="true">Ver todos los sectores</button>' : ''}</div>`}

          ${openFiltered.length > openShown.length ? `
            <div style="display:flex; justify-content:center; margin-top:14px;">
              <button type="button" class="btn-outline" id="loadMoreHomeOpenBtn">
                Cargar más aperturas (${openShown.length} de ${openFiltered.length})
              </button>
            </div>
          ` : ''}
        </div>
      </section>

      <!-- BLOQUE COMPACTO DE CONVERSIÓN A LA APP (BENEFICIOS EXCLUSIVOS + QR EN ESCRITORIO) -->
      ${renderHomeAppConversionBand()}

      <!-- 2. ESCAPARATE DORADO CLUB RECIÉN ABIERTO -->
      <section class="club-showcase-band" id="sec-club">
        <div class="container">
          <div class="section-head" style="margin-bottom:14px;">
            <div>
              <div class="club-emblem">Club Recién Abierto</div>
              <h2 style="font-size:1.3rem;">Recompensas activas en negocios locales</h2>
              <p class="section-sub">Descubre qué premia cada comercio. Acumula estrellas y canjea con tu QR desde la aplicación.</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <a href="recienabierto://campana/ventajas-recien-abierto" class="btn-gold" data-app-cta="club" data-app-deeplink="recienabierto://campana/ventajas-recien-abierto" data-app-weburl="https://www.recienabierto.com/club">Acumula estrellas y consigue recompensas</a>
              <a href="/club" class="btn-outline" data-spa-link="true">Ver todo el Club (${allClub.length}) →</a>
            </div>
          </div>

          <div class="club-cards-grid">
            ${allClub.slice(0, 6).map(renderClubShowcaseCard).join('')}
          </div>

          ${renderClubB2BBanner()}
        </div>
      </section>

      <!-- 3. PRÓXIMAS APERTURAS (PROTAGONISMO INDEPENDIENTE) -->
      <section class="section" style="background:var(--surface);">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-title-row">
                <h2>Próximas aperturas${getActiveSectorLabel() ? ' · ' + esc(getActiveSectorLabel()) : ''}</h2>
                <span class="chip orange">${soonFiltered.length}</span>
                ${getActiveSectorLabel() ? renderSectorBadgeHtml() : ''}
              </div>
              <p class="section-sub">${getActiveSectorLabel() ? `Nuevos locales anunciados de ${esc(getActiveSectorLabel())}.` : 'Nuevos locales anunciados antes de abrir sus puertas.'}</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <a href="/descargar" class="btn-orange" style="padding:6px 12px; font-size:0.78rem;" data-app-cta="soon" data-app-deeplink="recienabierto://" data-app-weburl="https://www.recienabierto.com/proximas-aperturas">Avísame cuando abra</a>
              <a href="/proximas-aperturas" class="link-more" style="color:var(--brand-orange);" data-spa-link="true">Ver todas las próximas aperturas →</a>
            </div>
          </div>
          ${soonFiltered.length
            ? `<div class="biz-grid">${soonFiltered.slice(0, 10).map(renderBizCard).join('')}</div>`
            : `<p style="color:var(--ink-muted); padding:10px 0; font-size:0.84rem;">No hay próximas aperturas${getActiveSectorLabel() ? ' de ' + esc(getActiveSectorLabel()) : ''} anunciadas en este momento.</p>`}
        </div>
      </section>

      <!-- 4. SORTEOS ACTIVOS (CONSULTA PÚBLICA + BLOQUEO ANTIFRAUDE EN NAVEGADOR) -->
      ${cat.promos.length ? `
        <section class="section">
          <div class="container">
            <div class="section-head">
              <div>
                <div class="section-title-row">
                  <h2>Sorteos activos</h2>
                  <span class="chip purple">${cat.promos.length} en curso</span>
                </div>
                <p class="section-sub">Consulta premios y plazos aquí. La participación es gratuita y exclusiva desde la app de Recién Abierto.</p>
              </div>
              <a href="/sorteos" class="link-more" style="color:var(--event-purple);" data-spa-link="true">Ver todos los sorteos →</a>
            </div>
            <div class="promos-grid">
              ${cat.promos.map(p => `
                <article class="promo-card">
                  <img src="${esc(p.image_url)}" alt="${esc(p.title)}" loading="lazy" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
                  <div class="promo-card-body">
                    <span class="chip purple" style="align-self:flex-start;">${p.ends_at ? 'Hasta el ' + C.fmtDDMMYYYY(p.ends_at) : 'Sorteo activo'}</span>
                    <h3>${esc(p.title)}</h3>
                    <p>${esc(p.prize)}</p>
                    <div class="promo-card-foot">
                      <span style="font-size:0.74rem; color:var(--ink-muted);">Participación exclusiva desde la app</span>
                      <a href="/sorteos/${encodeURIComponent(p.id)}" class="btn-purple" style="padding:6px 11px; font-size:0.77rem;" data-spa-link="true">Participa gratis en la app →</a>
                    </div>
                  </div>
                </article>
              `).join('')}
            </div>
          </div>
        </section>
      ` : ''}

      <!-- 5. PLANES Y EVENTOS + CAMPAÑAS -->
      <section class="section">
        <div class="container">
          <div class="section-head">
            <div>
              <div class="section-title-row">
                <h2>Planes y eventos</h2>
                <span class="chip purple">${allEvents.length} planes activos</span>
              </div>
              <p class="section-sub">Campañas especiales, conciertos, rutas, mercados y experiencias vigentes cerca de ti.</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <a href="/descargar" class="btn-outline" style="padding:6px 11px; font-size:0.77rem; border-color:rgba(109,40,217,0.34); color:var(--event-purple);" data-app-cta="plans" data-app-deeplink="recienabierto://" data-app-weburl="https://www.recienabierto.com/eventos">Recibir avisos de planes en la app</a>
              <a href="/eventos" class="link-more" style="color:var(--event-purple);" data-spa-link="true">Ver todos los planes y eventos →</a>
            </div>
          </div>
          <div class="campaigns-grid">
            ${cat.campaigns.slice(0, 6).map(c => {
              const cnt = cat.businesses.filter(b => b.campaign_slugs.includes(c.slug)).length;
              return `
                <a href="/campana/${encodeURIComponent(c.slug)}" class="camp-card" data-spa-link="true">
                  <div class="camp-media">
                    <img src="${esc(c.hero_image_url)}" alt="${esc(c.name)}" loading="lazy" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
                    ${cnt > 0 ? `<span class="camp-count-badge">${cnt} puntos</span>` : ''}
                  </div>
                  <div class="camp-body">
                    <div class="camp-meta">${esc(c.municipality)}</div>
                    <h3>${esc(c.name)}</h3>
                    <p>${esc(c.subtitle)}</p>
                  </div>
                </a>
              `;
            }).join('')}
          </div>
        </div>
      </section>
    `;

    const lm = document.getElementById('loadMoreHomeOpenBtn');
    if (lm) lm.addEventListener('click', () => { STATE.homeOpenLimit += 10; renderHome(); });
    const clr = document.getElementById('clearSearchBtn');
    if (clr) clr.addEventListener('click', () => {
      document.getElementById('globalSearch').value = '';
      STATE.q = '';
      renderHome();
    });
  }

  // =========================================================================
  // 6. LISTADO NUEVAS APERTURAS (/nuevas-aperturas)
  // =========================================================================
  function renderOpenList() {
    const cat = STATE.catalog;
    let list = applyCommonFilters(cat.businesses.filter(b => b.eligibleHome && !b.isSoon));
    if (STATE.openSort === 'distance' && STATE.focalCoord) {
      list.sort((a, b) => (getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999));
    } else if (STATE.openSort === 'featured') {
      list.sort((a, b) => (Number(b.is_featured) - Number(a.is_featured)) || ((C.parseYmd(b.opening_date)?.getTime() || 0) - (C.parseYmd(a.opening_date)?.getTime() || 0)));
    } else if (STATE.openSort === 'rating') {
      list.sort((a, b) => ((b.avg_rating || 0) - (a.avg_rating || 0)) || ((b.reviews_count || 0) - (a.reviews_count || 0)));
    } else {
      list.sort((a, b) => ((C.parseYmd(b.opening_date)?.getTime() || 0) - (C.parseYmd(a.opening_date)?.getTime() || 0)) || ((getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999)));
    }

    const sector = getActiveSectorLabel();
    const shown = list.slice(0, STATE.openListLimit);
    updatePageSeo({
      title: `Nuevas aperturas${sector ? ' · ' + sector : ''} · Recién Abierto`,
      description: 'Listado actualizado de establecimientos recién abiertos en Castellón y alrededores, con fecha real de inauguración y ubicación en mapa.',
      canonicalPath: '/nuevas-aperturas',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: `Nuevas aperturas${sector ? ' · ' + sector : ''} en Recién Abierto`,
        numberOfItems: list.length,
      },
    });

    document.getElementById('appRoot').innerHTML = `
      <section class="section first">
        <div class="container">
          <div class="breadcrumb"><a href="/" data-spa-link="true">Inicio</a> / <strong>Nuevas aperturas${sector ? ' · ' + esc(sector) : ''}</strong></div>
          <div class="section-head">
            <div>
              <div class="section-title-row">
                <h1>Nuevas aperturas${sector ? ' · ' + esc(sector) : ''}</h1>
                <span class="chip teal">${list.length} resultados${sector ? ' de ' + esc(sector) : ''}</span>
                ${renderSectorBadgeHtml()}
              </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <a href="/proximas-aperturas" class="btn-outline" data-spa-link="true">Ver Próximas aperturas</a>
              <a href="/explorar?filtro=open" class="btn-primary" data-spa-link="true">Ver aperturas en el mapa</a>
            </div>
          </div>

          <div class="filter-toolbar">
            <div class="pill-group">
              <button type="button" class="pill ${STATE.openSort === 'recent' ? 'active-teal' : ''}" data-open-sort="recent">Apertura más reciente</button>
              <button type="button" class="pill ${STATE.openSort === 'distance' ? 'active-teal' : ''}" data-open-sort="distance">Más cercanos</button>
              <button type="button" class="pill ${STATE.openSort === 'featured' ? 'active-teal' : ''}" data-open-sort="featured">Destacados</button>
              <button type="button" class="pill ${STATE.openSort === 'rating' ? 'active-teal' : ''}" data-open-sort="rating">Mejor valorados</button>
            </div>
            <span style="font-size:0.78rem; color:var(--ink-muted);">Mostrando ${shown.length} de ${list.length}${sector ? ' en ' + esc(sector) : ' (todos los sectores)'}</span>
          </div>

          ${shown.length
            ? `<div class="biz-grid">${shown.map(renderBizCard).join('')}</div>`
            : `<div class="empty-state"><h2>Sin nuevas aperturas${sector ? ' de ' + esc(sector) : ''}</h2><p>No hay establecimientos recién abiertos con este filtro en la zona actual.</p>${sector ? '<button type="button" class="btn-primary" data-clear-cat="true">Ver todos los sectores</button>' : ''}</div>`}

          ${list.length > shown.length ? `
            <div style="display:flex; justify-content:center; margin-top:16px;">
              <button type="button" class="btn-outline" id="loadMoreOpenListBtn">Cargar 20 establecimientos más (${shown.length} de ${list.length})</button>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    document.querySelectorAll('[data-open-sort]').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = btn.getAttribute('data-open-sort');
        if (s === 'distance' && !STATE.focalCoord) { openLocationModal(); return; }
        STATE.openSort = s;
        renderOpenList();
      });
    });
    const lm = document.getElementById('loadMoreOpenListBtn');
    if (lm) lm.addEventListener('click', () => { STATE.openListLimit += 20; renderOpenList(); });
  }

  // =========================================================================
  // 7. LISTADO PRÓXIMAS APERTURAS (/proximas-aperturas)
  // =========================================================================
  function renderSoonList() {
    const cat = STATE.catalog;
    let list = applyCommonFilters(cat.businesses.filter(b => b.eligibleHome && b.isSoon));
    if (STATE.soonSort === 'distance' && STATE.focalCoord) {
      list.sort((a, b) => (getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999));
    } else {
      list.sort((a, b) => ((a.banner.days ?? 99999) - (b.banner.days ?? 99999)) || ((getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999)));
    }

    const sector = getActiveSectorLabel();
    updatePageSeo({
      title: `Próximas aperturas${sector ? ' · ' + sector : ''} · Recién Abierto`,
      description: 'Descubre qué negocios van a abrir próximamente cerca de ti, con su fecha prevista confirmada y ubicación exacta.',
      canonicalPath: '/proximas-aperturas',
    });

    document.getElementById('appRoot').innerHTML = `
      <section class="section first">
        <div class="container">
          <div class="breadcrumb"><a href="/" data-spa-link="true">Inicio</a> / <strong>Próximas aperturas${sector ? ' · ' + esc(sector) : ''}</strong></div>
          <div class="section-head">
            <div>
              <div class="section-title-row">
                <h1>Próximas aperturas${sector ? ' · ' + esc(sector) : ''}</h1>
                <span class="chip orange">${list.length} anunciadas</span>
                ${renderSectorBadgeHtml()}
              </div>
              <p class="section-sub">${sector ? `Próximas inauguraciones confirmadas del sector ${esc(sector)}.` : 'Establecimientos detectados antes de su inauguración. Solo indicamos fecha cuando está confirmada.'}</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <a href="/nuevas-aperturas" class="btn-outline" data-spa-link="true">Ver Nuevas aperturas</a>
              <a href="/explorar?filtro=soon" class="btn-orange" data-spa-link="true">Ver próximas en el mapa</a>
            </div>
          </div>

          <div class="context-cta-strip soon">
            <div class="context-cta-copy">
              <div class="context-cta-ico"><svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></div>
              <div>
                <strong>¿Quieres enterarte el día que abran?</strong>
                <span>Activa el seguimiento en la app gratuita y recibe un aviso en tu móvil cuando se inaugure cada local.</span>
              </div>
            </div>
            <a href="/descargar" class="btn-orange" data-app-cta="soon" data-app-deeplink="recienabierto://" data-app-weburl="https://www.recienabierto.com/proximas-aperturas">Avísame cuando abra</a>
          </div>

          <div class="filter-toolbar">
            <div class="pill-group">
              <button type="button" class="pill ${STATE.soonSort === 'planned' ? 'active-orange' : ''}" data-soon-sort="planned">Fecha prevista más cercana</button>
              <button type="button" class="pill ${STATE.soonSort === 'distance' ? 'active-orange' : ''}" data-soon-sort="distance">Más cercanos</button>
            </div>
            <span style="font-size:0.78rem; color:var(--ink-muted);">${list.length} resultados${sector ? ' de ' + esc(sector) : ' · Todos los sectores'}</span>
          </div>

          ${list.length
            ? `<div class="biz-grid">${list.map(renderBizCard).join('')}</div>`
            : `<div class="empty-state"><h2>Sin próximas aperturas${sector ? ' de ' + esc(sector) : ''}</h2><p>No hay próximas aperturas anunciadas con este filtro ahora mismo.</p>${sector ? '<button type="button" class="btn-primary" data-clear-cat="true">Ver todos los sectores</button>' : ''}</div>`}
        </div>
      </section>
    `;

    document.querySelectorAll('[data-soon-sort]').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = btn.getAttribute('data-soon-sort');
        if (s === 'distance' && !STATE.focalCoord) { openLocationModal(); return; }
        STATE.soonSort = s;
        renderSoonList();
      });
    });
  }

  // =========================================================================
  // 8. CLUB RECIÉN ABIERTO (/club)
  // =========================================================================
  function renderClubPage() {
    const cat = STATE.catalog;
    const list = applyCommonFilters(
      cat.businesses.filter(b => C.isClubBusinessVisible(b, STATE.focalCoord)),
      { ignoreCat: true }
    ).sort((a, b) => ((getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999)) || ((b.avg_rating || 0) - (a.avg_rating || 0)));

    updatePageSeo({
      title: 'Club Recién Abierto · Ventajas y recompensas en negocios locales',
      description: 'Descubre las recompensas activas del Club Recién Abierto en comercios y restaurantes locales. Acumula estrellas con QR en la app.',
      canonicalPath: '/club',
    });

    document.getElementById('appRoot').innerHTML = `
      <section class="club-showcase-band" style="border-top:none;">
        <div class="container">
          <div class="breadcrumb"><a href="/" data-spa-link="true">Inicio</a> / <strong>Club Recién Abierto</strong></div>
          <div class="section-head" style="margin-bottom:16px;">
            <div>
              <div class="club-emblem">Club Recién Abierto</div>
              <h1>Recompensas exclusivas en negocios locales</h1>
              <p class="section-sub">Explora las ventajas vigentes cerca de ti. Suma estrellas y canjea tu recompensa con el código QR desde la app.</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <a href="recienabierto://campana/ventajas-recien-abierto" class="btn-gold" data-app-cta="club" data-app-deeplink="recienabierto://campana/ventajas-recien-abierto" data-app-weburl="https://www.recienabierto.com/club">Acumula estrellas y consigue recompensas</a>
              <a href="/explorar?filtro=club" class="btn-primary" data-spa-link="true">Ver Club RA en el mapa</a>
            </div>
          </div>

          <div class="context-cta-strip club">
            <div class="context-cta-copy">
              <div class="context-cta-ico"><svg class="icon icon-sm" viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div>
              <div>
                <strong>Suma estrellas en cada visita con tu QR personal</strong>
                <span>Abre el Club Recién Abierto en la app para mostrar tu código QR en tienda, ver tu progreso y canjear premios directos.</span>
              </div>
            </div>
            <a href="recienabierto://campana/ventajas-recien-abierto" class="btn-gold" data-app-cta="club" data-app-deeplink="recienabierto://campana/ventajas-recien-abierto" data-app-weburl="https://www.recienabierto.com/club">Acumula estrellas y consigue recompensas</a>
          </div>

          ${list.length
            ? `<div class="club-cards-grid">${list.map(renderClubShowcaseCard).join('')}</div>`
            : '<p style="color:var(--ink-muted); padding:20px 0;">No hay recompensas activas del Club Recién Abierto en el radio seleccionado. Prueba a ampliar la zona.</p>'}

          ${renderClubB2BBanner()}
        </div>
      </section>
    `;
  }

  // =========================================================================
  // 9. PLANES Y EVENTOS (/eventos — URL preservada por SEO y compatibilidad)
  // =========================================================================
  function renderEventsPage() {
    const cat = STATE.catalog;
    const today = cat.todayYmd;
    const allPlans = cat.businesses
      .filter(b => C.isPlanOrEventCandidate(b, today))
      .sort((a, b) => {
        // Priorizar planes/eventos activos hoy, luego próximos con fecha, luego ocio permanente
        const aToday = a.isEvent && a.banner.activeToday ? 1 : 0;
        const bToday = b.isEvent && b.banner.activeToday ? 1 : 0;
        if (bToday !== aToday) return bToday - aToday;
        const aEv = a.isEvent ? 1 : 0;
        const bEv = b.isEvent ? 1 : 0;
        if (bEv !== aEv) return bEv - aEv;
        if (aEv && bEv) {
          const tA = C.parseYmd(a.start_date || a.temp_start)?.getTime() || Infinity;
          const tB = C.parseYmd(b.start_date || b.temp_start)?.getTime() || Infinity;
          if (tA !== tB) return tA - tB;
        }
        return (Number(b.is_featured) - Number(a.is_featured)) || ((getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999));
      });

    let filteredPlans = applyCommonFilters(allPlans, { ignoreCat: true });
    if (STATE.eventFilter === 'today') filteredPlans = filteredPlans.filter(b => b.isEvent && b.banner.activeToday);
    else if (STATE.eventFilter === 'routes') filteredPlans = filteredPlans.filter(b => b.banner.isRoute);
    else if (STATE.eventFilter === 'leisure') filteredPlans = filteredPlans.filter(b => !b.isEvent);

    const todayCount = applyCommonFilters(allPlans, { ignoreCat: true }).filter(b => b.isEvent && b.banner.activeToday).length;
    const routesCount = applyCommonFilters(allPlans, { ignoreCat: true }).filter(b => b.banner.isRoute).length;
    const leisureCount = applyCommonFilters(allPlans, { ignoreCat: true }).filter(b => !b.isEvent).length;

    updatePageSeo({
      title: 'Planes y eventos · Recién Abierto',
      description: 'Descubre planes, eventos, campañas especiales, rutas, conciertos, mercados y experiencias activas en Castellón y tu zona.',
      canonicalPath: '/eventos',
    });

    document.getElementById('appRoot').innerHTML = `
      <section class="section first">
        <div class="container">
          <div class="breadcrumb"><a href="/" data-spa-link="true">Inicio</a> / <strong>Planes y eventos</strong></div>
          <div class="section-head">
            <div>
              <div class="section-title-row"><h1>Planes y eventos</h1><span class="chip purple">${filteredPlans.length} planes activos</span></div>
              <p class="section-sub">Campañas especiales, conciertos, fiestas, mercados, recorridos y experiencias de ocio vigentes.</p>
            </div>
            <a href="/explorar?filtro=plans" class="btn-purple" data-spa-link="true">Ver planes en el mapa</a>
          </div>

          <div class="context-cta-strip purple">
            <div class="context-cta-copy">
              <div class="context-cta-ico"><svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg></div>
              <div>
                <strong>Descubre nuevos planes y recibe avisos antes que nadie</strong>
                <span>Activa las notificaciones en la app gratuita para enterarte de campañas especiales, rutas, conciertos y mercados en tu zona.</span>
              </div>
            </div>
            <a href="/descargar" class="btn-purple" data-app-cta="plans" data-app-deeplink="recienabierto://" data-app-weburl="https://www.recienabierto.com/eventos">Descubrir planes y activar avisos en la app</a>
          </div>

          <div style="margin-bottom:8px; font-size:0.86rem; font-weight:700; color:var(--ink);">Campañas, rutas y especiales activos</div>
          <div class="campaigns-grid" style="margin-bottom:22px;">
            ${cat.campaigns.map(c => {
              const cnt = cat.businesses.filter(b => b.campaign_slugs.includes(c.slug)).length;
              return `
                <a href="/campana/${encodeURIComponent(c.slug)}" class="camp-card" data-spa-link="true">
                  <div class="camp-media">
                    <img src="${esc(c.hero_image_url)}" alt="${esc(c.name)}" loading="lazy" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
                    ${cnt > 0 ? `<span class="camp-count-badge">${cnt} puntos</span>` : ''}
                  </div>
                  <div class="camp-body">
                    <div class="camp-meta">${esc(c.municipality)}</div>
                    <h3>${esc(c.name)}</h3>
                    <p>${esc(c.subtitle)}</p>
                  </div>
                </a>
              `;
            }).join('')}
          </div>

          <div class="filter-toolbar">
            <div class="pill-group">
              <button type="button" class="pill ${STATE.eventFilter === 'all' ? 'active-purple' : ''}" data-ev-filter="all">Todos los planes (${applyCommonFilters(allPlans, { ignoreCat: true }).length})</button>
              ${todayCount ? `<button type="button" class="pill ${STATE.eventFilter === 'today' ? 'active-purple' : ''}" data-ev-filter="today">Hoy y en curso (${todayCount})</button>` : ''}
              ${routesCount ? `<button type="button" class="pill ${STATE.eventFilter === 'routes' ? 'active-purple' : ''}" data-ev-filter="routes">Rutas y recorridos (${routesCount})</button>` : ''}
              ${leisureCount ? `<button type="button" class="pill ${STATE.eventFilter === 'leisure' ? 'active-purple' : ''}" data-ev-filter="leisure">Ocio y experiencias (${leisureCount})</button>` : ''}
            </div>
          </div>

          ${filteredPlans.length
            ? `<div class="biz-grid">${filteredPlans.slice(0, 36).map(renderBizCard).join('')}</div>`
            : '<p style="color:var(--ink-muted); padding:18px 0;">No hay planes activos con los filtros actuales en esta zona.</p>'}
        </div>
      </section>
    `;

    document.querySelectorAll('[data-ev-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        STATE.eventFilter = btn.getAttribute('data-ev-filter');
        renderEventsPage();
      });
    });
  }

  // =========================================================================
  // 10. SELECCIONES TEMÁTICAS «¿QUÉ TE APETECE DESCUBRIR?» (/descubrir/:slug)
  // =========================================================================
  function getDiscoverSelectionItems(item, subfilter) {
    const cat = STATE.catalog;
    let candidates = C.filterDiscoverCandidates(cat.businesses, item.id, cat.todayYmd, STATE.focalCoord);
    candidates = applyCommonFilters(candidates, { ignoreCat: true });
    if (item.id === 'comer' && subfilter && subfilter !== 'all') {
      candidates = candidates.filter(b => C.getGastroSubfilter(b) === subfilter);
    } else if (item.id === 'familia' && subfilter && subfilter !== 'all') {
      candidates = candidates.filter(b => C.getFamilySubfilters(b, cat.todayYmd).includes(subfilter));
    }
    // Deduplicación estricta por ID (ej. Los más destacados combina Destacados editoriales + Mejor valorados)
    const seen = new Set();
    return candidates.filter(b => {
      if (!b || !b.id || seen.has(b.id)) return false;
      seen.add(b.id);
      return true;
    });
  }

  function renderDiscoverPage(slug) {
    const item = C.DISCOVER_ACCESS_ITEMS.find(x => x.slug === slug || x.id === slug) || C.DISCOVER_ACCESS_ITEMS[0];
    const cat = STATE.catalog;
    const candidates = getDiscoverSelectionItems(item, STATE.discoverSubfilter);
    global.RAWebAnalytics?.view('discover', item.slug);

    let subfiltersHtml = '';
    if (item.id === 'comer') {
      subfiltersHtml = `
        <div class="filter-toolbar">
          <div class="pill-group">
            ${Object.entries(C.GASTRO_FILTER_LABELS).map(([k, lbl]) => `
              <button type="button" class="pill ${STATE.discoverSubfilter === k ? 'active-teal' : ''}" data-disc-sub="${k}">${lbl}</button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (item.id === 'familia') {
      subfiltersHtml = `
        <div class="filter-toolbar">
          <div class="pill-group">
            ${Object.entries(C.FAMILY_FILTER_LABELS).map(([k, lbl]) => `
              <button type="button" class="pill ${STATE.discoverSubfilter === k ? 'active-teal' : ''}" data-disc-sub="${k}">${lbl}</button>
            `).join('')}
          </div>
        </div>
      `;
    }

    const groups = C.groupAndSortDiscoverResults(candidates, item.id, cat.todayYmd, STATE.focalCoord);
    const mapParams = new URLSearchParams();
    mapParams.set('descubrir', item.slug);
    if (STATE.discoverSubfilter && STATE.discoverSubfilter !== 'all') {
      mapParams.set('sub', STATE.discoverSubfilter);
    }
    const mapHref = `/explorar?${mapParams.toString()}`;
    const hasMappable = candidates.some(b => C.isValidCoord(b.lat, b.lng));

    updatePageSeo({
      title: `${item.title} · Descubrir en Recién Abierto`,
      description: `${item.subtitle}. Explora los mejores locales, planes y ventajas en Recién Abierto.`,
      canonicalPath: `/descubrir/${item.slug}`,
    });

    document.getElementById('appRoot').innerHTML = `
      <section class="section first">
        <div class="container">
          <div class="breadcrumb"><a href="/" data-spa-link="true">Inicio</a> / <span>Descubrir</span> / <strong>${esc(item.title)}</strong></div>
          <div class="section-head">
            <div>
              <div class="section-title-row"><h1>${esc(item.title)}</h1><span class="chip teal">${candidates.length} resultados</span></div>
              <p class="section-sub">${esc(item.subtitle)}</p>
            </div>
            ${hasMappable ? `<a href="${esc(mapHref)}" class="btn-primary" data-spa-link="true">Ver en mapa</a>` : ''}
          </div>

          ${subfiltersHtml}

          ${groups.length ? groups.map(g => `
            <div style="margin-bottom:24px;">
              <div class="section-head" style="margin-bottom:10px;">
                <div>
                  <h2 style="font-size:1.08rem;">${esc(g.title)}</h2>
                  ${g.subtitle ? `<p class="section-sub">${esc(g.subtitle)}</p>` : ''}
                </div>
                <span class="chip">${g.items.length}</span>
              </div>
              ${g.isClub
                ? `<div class="club-cards-grid">${g.items.map(renderClubShowcaseCard).join('')}</div>`
                : `<div class="biz-grid">${g.items.slice(0, 24).map(renderBizCard).join('')}</div>`}
            </div>
          `).join('') : '<p style="color:var(--ink-muted); padding:20px 0;">No hay resultados disponibles para esta selección en este momento.</p>'}
        </div>
      </section>
    `;

    document.querySelectorAll('[data-disc-sub]').forEach(btn => {
      btn.addEventListener('click', () => {
        STATE.discoverSubfilter = btn.getAttribute('data-disc-sub');
        renderDiscoverPage(item.slug);
      });
    });
  }

  // =========================================================================
  // 11. PÁGINA GEO POR MUNICIPIO (/municipio/:slug)
  // =========================================================================
  function renderMunicipalityPage(slug) {
    const zone = C.SUGGESTED_ZONES.find(z => z.slug === slug);
    if (!zone) { renderNotFound('Municipio no encontrado', 'No disponemos de una guía específica para esta localidad.'); return; }
    global.RAWebAnalytics?.view('municipality', zone.slug);

    const cat = STATE.catalog;
    const zNorm = C.stripAccents(zone.name.toLowerCase());
    const matchBiz = (b) => {
      const hay = C.stripAccents((b.municipality + ' ' + b.address).toLowerCase());
      if (hay.includes(zNorm) || (zNorm === 'castellon' && hay.includes('castello'))) return true;
      const d = C.haversineKm(zone.lat, zone.lng, b.lat, b.lng);
      return d !== null && d <= 8;
    };

    const open = cat.businesses.filter(b => b.eligibleHome && !b.isSoon && matchBiz(b))
      .sort((a, b) => (C.parseYmd(b.opening_date)?.getTime() || 0) - (C.parseYmd(a.opening_date)?.getTime() || 0));
    const soon = cat.businesses.filter(b => b.eligibleHome && b.isSoon && matchBiz(b));
    const club = cat.businesses.filter(b => C.isClubBusinessVisible(b, { lat: zone.lat, lng: zone.lng }));
    const events = cat.businesses.filter(b => b.isEvent && !C.isFinishedItem(b, cat.todayYmd) && matchBiz(b));

    updatePageSeo({
      title: `Qué ha abierto en ${zone.displayName} · Nuevas aperturas y planes · Recién Abierto`,
      description: `Descubre ${open.length} nuevas aperturas, ${soon.length} próximas inauguraciones, eventos y ventajas del Club Recién Abierto en ${zone.displayName}.`,
      canonicalPath: `/municipio/${zone.slug}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: `Nuevas aperturas y planes en ${zone.displayName}`,
        url: `https://www.recienabierto.com/municipio/${zone.slug}`,
      },
    });

    document.getElementById('appRoot').innerHTML = `
      <section class="section first">
        <div class="container">
          <div class="breadcrumb"><a href="/" data-spa-link="true">Inicio</a> / <span>Municipios</span> / <strong>${esc(zone.displayName)}</strong></div>
          <div class="section-head">
            <div>
              <div class="section-title-row">
                <h1>Qué hay de nuevo en ${esc(zone.displayName)}</h1>
                <span class="chip teal">${open.length} aperturas</span>
                ${soon.length ? `<span class="chip orange">${soon.length} próximas</span>` : ''}
                ${events.length ? `<span class="chip purple">${events.length} eventos</span>` : ''}
              </div>
              <p class="section-sub">Guía local actualizada en tiempo real con negocios recién abiertos, próximas aperturas, eventos y Club RA.</p>
            </div>
            <button type="button" class="btn-primary" data-select-zone="${esc(zone.slug)}" data-goto-map="true">Ver ${esc(zone.name)} en el mapa</button>
          </div>

          ${open.length ? `
            <div style="margin-bottom:24px;">
              <h2 style="font-size:1.1rem; margin-bottom:10px;">Nuevas aperturas en ${esc(zone.displayName)}</h2>
              <div class="biz-grid">${open.slice(0, 20).map(renderBizCard).join('')}</div>
            </div>
          ` : ''}

          ${soon.length ? `
            <div style="margin-bottom:24px;">
              <h2 style="font-size:1.1rem; margin-bottom:10px;">Próximas aperturas en ${esc(zone.displayName)}</h2>
              <div class="biz-grid">${soon.map(renderBizCard).join('')}</div>
            </div>
          ` : ''}

          ${events.length ? `
            <div style="margin-bottom:24px;">
              <h2 style="font-size:1.1rem; margin-bottom:10px;">Eventos y planes en ${esc(zone.displayName)}</h2>
              <div class="biz-grid">${events.slice(0, 12).map(renderBizCard).join('')}</div>
            </div>
          ` : ''}

          ${club.length ? `
            <div>
              <h2 style="font-size:1.1rem; margin-bottom:10px;">Ventajas del Club Recién Abierto cerca de ${esc(zone.displayName)}</h2>
              <div class="club-cards-grid">${club.slice(0, 6).map(renderClubShowcaseCard).join('')}</div>
            </div>
          ` : ''}
        </div>
      </section>
    `;
  }

  // =========================================================================
  // 12. FICHA DETALLADA (/negocio/:id) — NEGOCIO, PRÓXIMA APERTURA O EVENTO CON RECORRIDO
  //     NUNCA devuelve otro negocio por defecto si el ID no existe (muestra 404 limpio).
  // =========================================================================
  async function renderBusinessDetail(id) {
    const root = document.getElementById('appRoot');
    root.innerHTML = `<section class="section first"><div class="container"><div class="skeleton-grid"><div class="skeleton-card"></div><div class="skeleton-card"></div></div></div></section>`;

    const biz = await API.fetchBusinessById(id);
    if (!biz) {
      renderNotFound(
        'Este contenido no está disponible',
        'El establecimiento o evento que buscas ha sido retirado, no existe o ha finalizado su ciclo en Recién Abierto.'
      );
      return;
    }

    const reviews = await API.fetchPublicReviews(biz.id);
    const isEvent = biz.isEvent;
    const isSoon = biz.isSoon;
    const routeNow = resolveRoute(STATE.pathname);
    if (routeNow.name === 'negocio' && String(routeNow.param).toLowerCase() === String(biz.id).toLowerCase()) {
      global.RAWebAnalytics?.view(isEvent ? 'event' : 'business', biz.id);
    }
    const isRecent = !isEvent && !isSoon && biz.banner.status === 'recently_opened';
    const hasRoute = !!(biz.map_geometry && (biz.map_geometry.type === 'LineString' || biz.map_geometry.type === 'Polygon') && Array.isArray(biz.map_geometry.coordinates));
    const dist = getDistKm(biz);
    const linkedCamp = biz.campaign_slugs.length ? STATE.catalog.campaignsBySlug.get(biz.campaign_slugs[0]) : null;

    const parentHref = isEvent && linkedCamp ? `/campana/${encodeURIComponent(linkedCamp.slug)}` : (isSoon ? '/proximas-aperturas' : '/nuevas-aperturas');
    const parentLabel = isEvent && linkedCamp ? linkedCamp.name : (isSoon ? 'Próximas aperturas' : 'Nuevas aperturas');
    const bannerCls = isEvent ? 'event' : (isSoon ? 'soon' : (isRecent ? 'recent' : ''));

    const schemaType = isEvent ? 'Event' : 'LocalBusiness';
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': schemaType,
      name: biz.name,
      description: biz.description || `${biz.name} en ${biz.municipality}`,
      image: biz.image_url,
      url: `https://www.recienabierto.com/negocio/${encodeURIComponent(biz.id)}`,
      address: {
        '@type': 'PostalAddress',
        streetAddress: biz.address || undefined,
        addressLocality: biz.municipality,
        addressRegion: biz.province || 'Castellón',
        addressCountry: 'ES',
      },
    };
    if (isEvent && (biz.start_date || biz.temp_start)) {
      jsonLd.startDate = biz.start_date || biz.temp_start;
      if (biz.end_date || biz.temp_end) jsonLd.endDate = biz.end_date || biz.temp_end;
    }
    if (!isEvent && biz.avg_rating > 0 && biz.reviews_count > 0) {
      jsonLd.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: Number(biz.avg_rating.toFixed(1)),
        reviewCount: biz.reviews_count,
      };
    }

    updatePageSeo({
      title: `${biz.name} · ${biz.municipality} · Recién Abierto`,
      description: C.cleanText(biz.description || `${biz.name} (${biz.sector_label}) en ${biz.municipality}. ${biz.banner.dateLine}.`).slice(0, 160),
      canonicalPath: `/negocio/${encodeURIComponent(biz.id)}`,
      jsonLd,
    });

    const mapsDirectionsUrl = C.isValidCoord(biz.lat, biz.lng)
      ? `https://www.google.com/maps/dir/?api=1&destination=${biz.lat},${biz.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(biz.name + ' ' + biz.municipality)}`;
    const appDeepLink = `recienabierto://negocio/${encodeURIComponent(biz.id)}`;
    const igHref = biz.instagram
      ? (biz.instagram.startsWith('http') ? biz.instagram : 'https://instagram.com/' + biz.instagram.replace(/^@/, ''))
      : null;

    root.innerHTML = `
      <section class="section first">
        <div class="container">
          <nav class="breadcrumb" aria-label="Migas de pan">
            <a href="/" data-spa-link="true">Inicio</a> /
            <a href="${parentHref}" data-spa-link="true">${esc(parentLabel)}</a> /
            <strong>${esc(biz.name)}</strong>
          </nav>

          <div class="status-banner ${bannerCls}">
            <div class="status-banner-title"><span class="dot"></span>${esc(biz.banner.stateLabel)}</div>
            <div class="status-banner-date">${esc(biz.banner.dateLine)}</div>
          </div>

          <div class="detail-top-grid">
            <div>
              <div class="detail-hero-wrap">
                <img id="detailMainImg" src="${esc(biz.image_url)}" alt="${esc(biz.name)}" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
              </div>
              ${biz.gallery && biz.gallery.length > 1 ? `
                <div class="detail-thumbs">
                  ${biz.gallery.map((u, idx) => `<button type="button" class="detail-thumb ${idx === 0 ? 'active' : ''}" data-thumb-src="${esc(u)}"><img src="${esc(u)}" alt="Foto ${idx + 1} de ${esc(biz.name)}" /></button>`).join('')}
                </div>
              ` : ''}

              <div style="margin-top:14px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
                  <span class="chip ${isEvent ? 'purple' : (isSoon ? 'orange' : 'teal')}">${esc(isEvent ? (hasRoute ? 'Recorrido oficial' : 'Evento') : biz.sector_label)}</span>
                  ${!isEvent && biz.sector_label !== biz.category_label ? `<span class="chip">${esc(biz.category_label)}</span>` : ''}
                  ${linkedCamp ? `<a href="/campana/${encodeURIComponent(linkedCamp.slug)}" class="chip purple" data-spa-link="true">Campaña: ${esc(linkedCamp.name)} →</a>` : ''}
                  ${biz.avg_rating > 0 && biz.reviews_count > 0 ? `<span class="chip gold">★ ${biz.avg_rating.toFixed(1).replace('.', ',')} (${biz.reviews_count} reseñas)</span>` : ''}
                </div>

                <h1 style="font-size:clamp(1.4rem,2.2vw,1.76rem); font-weight:700; letter-spacing:-0.025em; margin-bottom:8px;">${esc(biz.name)}</h1>

                <div style="font-size:0.9rem; color:var(--ink-secondary); line-height:1.62; white-space:pre-line; margin-bottom:14px;">${esc(biz.description || 'Información verificada en Recién Abierto.')}</div>
              </div>
            </div>

            <aside>
              <div class="detail-card">
                <h3>${isEvent ? 'Detalles del evento' : 'Información del establecimiento'}</h3>
                <div class="info-list">
                  <div class="info-row">
                    <svg class="icon icon-sm" style="color:${isEvent ? 'var(--event-purple)' : (isSoon ? 'var(--brand-orange)' : 'var(--brand-teal)')}; margin-top:2px;" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>
                    <div>
                      <div style="font-weight:600; color:var(--ink);">${esc(biz.banner.dateLine)}</div>
                      <div style="font-size:0.76rem; color:var(--ink-muted);">${esc(biz.banner.stateLabel)}</div>
                    </div>
                  </div>
                  <div class="info-row">
                    <svg class="icon icon-sm" style="color:var(--ink-muted); margin-top:2px;" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                    <div>
                      <div style="font-weight:500; color:var(--ink);">${esc(biz.address || biz.municipality)}</div>
                      <div style="font-size:0.76rem; color:var(--ink-muted);">${esc(biz.municipality)}${dist != null ? ' · a ' + C.fmtDist(dist) : ''}</div>
                    </div>
                  </div>
                  ${biz.phone ? `<div class="info-row"><svg class="icon icon-sm" style="color:var(--ink-muted);" viewBox="0 0 24 24"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg><a href="tel:${esc(biz.phone)}" data-ra-analytics="phone_click" style="color:var(--brand-teal);font-weight:500;">${esc(biz.phone)}</a></div>` : ''}
                  ${igHref ? `<div class="info-row"><svg class="icon icon-sm" style="color:var(--ink-muted);" viewBox="0 0 24 24"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/></svg><a href="${esc(igHref)}" data-ra-analytics="instagram_click" target="_blank" rel="noopener noreferrer" style="color:var(--brand-teal);font-weight:500;">${esc(biz.instagram)}</a></div>` : ''}
                  ${biz.website ? `<div class="info-row"><svg class="icon icon-sm" style="color:var(--ink-muted);" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><line x1="2" x2="22" y1="12" y2="12"/></svg><a href="${esc(biz.website.startsWith('http') ? biz.website : 'https://' + biz.website)}" data-ra-analytics="website_click" target="_blank" rel="noopener noreferrer" style="color:var(--brand-teal);font-weight:500;">${esc(biz.website)}</a></div>` : ''}
                </div>

                ${!hasRoute && C.isValidCoord(biz.lat, biz.lng) ? '<div id="detailMiniMap" class="mini-map"></div>' : ''}

                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:12px;">
                  <a href="${esc(mapsDirectionsUrl)}" data-ra-analytics="directions_click" target="_blank" rel="noopener noreferrer" class="btn-primary">Cómo llegar</a>
                  <button type="button" class="btn-outline" id="shareDetailBtn">Compartir</button>
                </div>

                <div class="detail-app-box ${isSoon ? 'soon' : (isEvent ? 'event' : '')}">
                  <div class="detail-app-box-title">
                    <svg class="icon icon-sm" viewBox="0 0 24 24">${isSoon
                      ? '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>'
                      : (isEvent
                        ? '<rect width="18" height="18" x="3" y="4" rx="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/>'
                        : '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>')}</svg>
                    <span>${isSoon ? 'Recibe el aviso de inauguración' : (isEvent ? 'No te pierdas ningún plan en tu zona' : 'Mantente al día con este local')}</span>
                  </div>
                  <p class="detail-app-box-desc">${isSoon
                    ? `Activa el aviso en la app gratuita y te notificaremos cuando ${esc(biz.name)} abra sus puertas.`
                    : (isEvent
                      ? `Abre ${esc(biz.name)} en la app para consultar novedades y recibir avisos de nuevos planes y eventos cerca de ti.`
                      : `Sigue a ${esc(biz.name)} en la app gratuita para recibir novedades, promociones y sorteos.`)}</p>
                  <a href="${esc(appDeepLink)}"
                    class="${isSoon ? 'btn-orange' : (isEvent ? 'btn-purple' : 'btn-primary')}"
                    style="width:100%;"
                    id="openInAppBtn"
                    data-app-cta="${isSoon ? 'soon-detail' : (isEvent ? 'event-detail' : 'follow-biz')}"
                    data-app-deeplink="${esc(appDeepLink)}"
                    data-app-title="${isSoon ? 'Avísame cuando abra · ' + esc(biz.name) : (isEvent ? esc(biz.name) + ' en la app' : 'Sigue a ' + esc(biz.name) + ' en la app')}"
                    data-app-weburl="https://www.recienabierto.com/negocio/${encodeURIComponent(biz.id)}">
                    ${isSoon ? 'Avísame cuando abra' : (isEvent ? 'Ver plan y recibir avisos en la app' : 'Sigue este negocio en la app')}
                  </a>
                </div>
              </div>

              ${biz.club ? `
                <div class="detail-card" style="background:var(--club-gold-soft); border-color:rgba(212,160,23,0.45);">
                  <div class="club-emblem" style="margin-bottom:6px;">Club Recién Abierto</div>
                  <h3 style="margin-bottom:4px;">${esc(biz.club.reward_title)}</h3>
                  <div class="stamps-goal-box" style="background:#fff; margin-bottom:9px;">
                    <span class="stamps-label">Objetivo: ${biz.club.goal_count} estrellas</span>
                    <span style="font-size:0.74rem;color:var(--club-gold-dark);font-weight:600;">${biz.club.ends_at ? 'Hasta ' + C.fmtDDMMYYYY(biz.club.ends_at) : 'Activa'}</span>
                  </div>
                  <p style="font-size:0.8rem; color:var(--ink-secondary); margin-bottom:10px;">${esc(biz.club.action_description || biz.club.reward_description)}</p>
                  <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <a href="${esc(appDeepLink)}" class="btn-gold" style="flex:1;" data-app-cta="club-biz" data-app-deeplink="${esc(appDeepLink)}" data-app-title="Acumula estrellas en ${esc(biz.name)}" data-app-weburl="https://www.recienabierto.com/negocio/${encodeURIComponent(biz.id)}">Acumula estrellas y consigue recompensas</a>
                    <button type="button" class="btn-outline" data-club-cond="${esc(biz.id)}">Condiciones</button>
                  </div>
                </div>
              ` : ''}

              ${biz.promo ? `
                <div class="detail-card" style="background:var(--event-purple-soft); border-color:rgba(109,40,217,0.3);">
                  <span class="chip purple" style="margin-bottom:6px;">Sorteo activo</span>
                  <h3 style="margin-bottom:4px;">${esc(biz.promo.title)}</h3>
                  <p style="font-size:0.8rem; color:var(--ink-secondary); margin-bottom:10px;">${esc(biz.promo.prize)}</p>
                  <a href="/sorteos/${encodeURIComponent(biz.promo.id)}" class="btn-purple" style="width:100%;" data-spa-link="true">Participa gratis en la app</a>
                </div>
              ` : ''}
            </aside>
          </div>

          ${hasRoute ? `
            <div class="detail-card" style="border-color:rgba(109,40,217,0.32);">
              <h3>
                <span>Recorrido oficial completo${biz.map_geometry.type === 'LineString' ? ' (' + biz.map_geometry.coordinates.length + ' puntos trazados)' : ''}</span>
                <button type="button" class="btn-purple" style="padding:6px 12px; font-size:0.78rem;" id="expandRouteMapBtn">
                  <svg class="icon icon-xs" viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/></svg>
                  Ampliar mapa
                </button>
              </h3>
              <div id="eventRouteMap" class="event-route-map"></div>
              <div style="display:flex; gap:14px; flex-wrap:wrap; margin-top:8px; font-size:0.77rem; color:var(--ink-muted);">
                <span class="legend-item"><span class="legend-ring" style="background:#16a34a;"></span>Salida</span>
                <span class="legend-item"><span class="legend-ring" style="background:#6d28d9;"></span>Trazado oficial</span>
                <span class="legend-item"><span class="legend-ring" style="background:#dc2626;"></span>Llegada</span>
              </div>
            </div>
          ` : ''}

          <div class="detail-card">
            <h3>
              <span>Valoraciones y reseñas públicas${reviews.length ? ' (' + reviews.length + ')' : ''}</span>
              ${biz.avg_rating > 0 ? `<span class="chip gold">★ ${biz.avg_rating.toFixed(1).replace('.', ',')} / 5</span>` : ''}
            </h3>
            ${reviews.length ? `
              <div class="reviews-grid">
                ${reviews.map(r => `
                  <article class="review-card">
                    <div class="review-head">
                      <span class="review-author">${esc(r.author_name)}</span>
                      <span class="review-stars">${'★'.repeat(Math.round(r.rating))}${'☆'.repeat(Math.max(0, 5 - Math.round(r.rating)))}</span>
                    </div>
                    <div class="review-date">${C.fmtDDMMYYYY(r.created_at)}</div>
                    ${r.comment ? `<div class="review-text">${esc(r.comment)}</div>` : '<div class="review-text" style="color:var(--ink-muted); font-style:italic;">Valoración verificada sin comentario escrito.</div>'}
                  </article>
                `).join('')}
              </div>
            ` : `<p style="font-size:0.84rem; color:var(--ink-muted);">Todavía no hay reseñas públicas para este ${isEvent ? 'evento' : 'establecimiento'}. Puedes valorarlo desde la aplicación móvil.</p>`}
          </div>
        </div>
      </section>
    `;

    // Bind gallery thumbnails
    document.querySelectorAll('[data-thumb-src]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('detailMainImg').src = btn.getAttribute('data-thumb-src');
        document.querySelectorAll('[data-thumb-src]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    // Share action
    const shareBtn = document.getElementById('shareDetailBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        const shareUrl = `https://www.recienabierto.com/negocio/${encodeURIComponent(biz.id)}`;
        if (navigator.share) {
          try { await navigator.share({ title: biz.name, text: `${biz.name} en Recién Abierto`, url: shareUrl }); return; } catch (_) {}
        }
        try { await navigator.clipboard.writeText(shareUrl); toast('Enlace copiado al portapapeles'); }
        catch (_) { toast(shareUrl); }
      });
    }

    // Maps
    if (hasRoute) {
      MAP.renderRouteDetailMap('eventRouteMap', biz, false);
      const expBtn = document.getElementById('expandRouteMapBtn');
      if (expBtn) {
        expBtn.addEventListener('click', () => {
          document.getElementById('routeModalTitle').textContent = `${biz.name} · Recorrido oficial`;
          document.getElementById('routeMapModal').classList.add('open');
          setTimeout(() => MAP.renderRouteDetailMap('fullscreenRouteMap', biz, true), 120);
        });
      }
    } else if (C.isValidCoord(biz.lat, biz.lng)) {
      MAP.renderMiniLocationMap('detailMiniMap', biz);
    }
  }

  // =========================================================================
  // 13. MAPA COMPLETO (/explorar) — SIMPLIFICADO, PARIDAD DE ZOOM Y MODO DESCUBRIR
  // =========================================================================
  function renderMapPage() {
    const cat = STATE.catalog;
    const discoverItem = STATE.mapDiscoverSlug
      ? C.DISCOVER_ACCESS_ITEMS.find(x => x.slug === STATE.mapDiscoverSlug || x.id === STATE.mapDiscoverSlug)
      : null;

    let visibleAll = [];
    let plan = null;

    if (discoverItem) {
      // Modo mapa temático desde «¿Qué te apetece descubrir?» (sincronizado 1:1 con /descubrir/:slug, 0 duplicados)
      let candidates = getDiscoverSelectionItems(discoverItem, STATE.mapDiscoverSub)
        .filter(b => C.isValidCoord(b.lat, b.lng))
        .filter(b => C.isAllowedInMapReach(b, { today: cat.todayYmd, focalCoord: STATE.focalCoord, radiusKm: STATE.mapRadiusKm }));
      if (STATE.mapBoundsFilter) {
        candidates = candidates.filter(b => STATE.mapBoundsFilter.contains([b.lat, b.lng]));
      }
      const seenIds = new Set();
      visibleAll = candidates.filter(b => {
        if (!b || !b.id || seenIds.has(b.id)) return false;
        seenIds.add(b.id);
        return true;
      });
      if (STATE.focalCoord) {
        visibleAll.sort((a, b) => (getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999));
      }
      plan = { alwaysVisible: visibleAll, clusterable: [], reasonByBusinessId: {}, effectiveCampaignSlugByBusinessId: {}, hiddenUnselectedBusinessIds: [] };
    } else {
      let candidates = cat.businesses.filter(b => C.isValidCoord(b.lat, b.lng));
      const activeFilter = STATE.mapFilter === 'events' ? 'plans' : STATE.mapFilter;

      if (activeFilter === 'open') candidates = candidates.filter(b => b.eligibleHome && !b.isSoon);
      else if (activeFilter === 'soon') candidates = candidates.filter(b => b.eligibleHome && b.isSoon);
      else if (activeFilter === 'club') candidates = candidates.filter(b => C.isClubBusinessVisible(b, STATE.focalCoord));
      else if (activeFilter === 'plans') candidates = candidates.filter(b => C.isPlanOrEventCandidate(b, cat.todayYmd));

      candidates = applyCommonFilters(candidates, { ignoreZone: !!STATE.mapBoundsFilter });

      if (STATE.mapBoundsFilter) {
        candidates = candidates.filter(b => STATE.mapBoundsFilter.contains([b.lat, b.lng]));
      }

      plan = C.buildMapClusteringPlan(candidates, {
        today: cat.todayYmd,
        focalCoord: STATE.focalCoord,
        radiusKm: STATE.mapRadiusKm,
        filter: activeFilter,
        allActiveCampaigns: cat.allActiveCampaigns,
        allCampaignsBySlug: cat.allCampaignsBySlug,
        campaignsBySlug: cat.campaignsBySlug,
      });
      visibleAll = [...plan.alwaysVisible, ...plan.clusterable];
      if (STATE.focalCoord) {
        visibleAll.sort((a, b) => (getDistKm(a) ?? 9999) - (getDistKm(b) ?? 9999));
      }
    }

    const activeFilterNorm = STATE.mapFilter === 'events' ? 'plans' : STATE.mapFilter;
    const activeSector = !discoverItem ? getActiveSectorLabel() : null;
    const clubCount = visibleAll.filter(b => !!b.club).length;
    const subLabel = discoverItem
      ? (discoverItem.id === 'comer' ? C.GASTRO_FILTER_LABELS[STATE.mapDiscoverSub] : (discoverItem.id === 'familia' ? C.FAMILY_FILTER_LABELS[STATE.mapDiscoverSub] : ''))
      : '';
    const discoverBannerSub = subLabel && STATE.mapDiscoverSub !== 'all' ? ` · ${subLabel}` : '';

    updatePageSeo({
      title: discoverItem
        ? `${discoverItem.title}${discoverBannerSub} en el mapa · Recién Abierto`
        : `Mapa${activeSector ? ' · ' + activeSector : ' interactivo'} · Recién Abierto`,
      description: discoverItem
        ? `Explora en el mapa los resultados de ${discoverItem.title}${discoverBannerSub} en tu zona.`
        : 'Explora en el mapa las nuevas aperturas, próximas aperturas, planes y ventajas del Club Recién Abierto.',
      canonicalPath: discoverItem ? `/explorar?descubrir=${encodeURIComponent(discoverItem.slug)}` : '/explorar',
    });

    document.getElementById('appRoot').innerHTML = `
      <section class="map-page-wrap">
        <div class="container">
          <div class="section-head" style="margin-bottom:10px;">
            <div>
              <div class="section-title-row">
                <h1>${discoverItem ? esc(discoverItem.title) + ' en el mapa' : (activeSector ? 'Mapa · ' + esc(activeSector) : 'Mapa interactivo')}</h1>
                <span class="chip teal">${visibleAll.length} ubicaciones</span>
                ${clubCount ? `<span class="chip gold">${clubCount} Club RA</span>` : ''}
                ${!discoverItem ? renderSectorBadgeHtml() : ''}
              </div>
              <p class="section-sub">${discoverItem
                ? `${esc(discoverItem.subtitle)}${discoverBannerSub ? esc(discoverBannerSub) : ''}.`
                : (activeSector
                  ? `Mostrando establecimientos y actividad del sector ${esc(activeSector)} en el mapa.`
                  : 'Explora aperturas, planes y ventajas del Club RA cerca de ti.')}</p>
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              ${STATE.mapBoundsFilter ? '<button type="button" class="btn-outline" style="padding:5px 10px; font-size:0.76rem;" id="clearMapBoundsBtn">Quitar filtro de zona visible</button>' : ''}
              <select class="sort-select" id="mapRadiusSelect" aria-label="Radio de búsqueda">
                <option value="999" ${STATE.mapRadiusKm === 999 ? 'selected' : ''}>Todo el alcance</option>
                <option value="10" ${STATE.mapRadiusKm === 10 ? 'selected' : ''}>Radio 10 km</option>
                <option value="25" ${STATE.mapRadiusKm === 25 ? 'selected' : ''}>Radio 25 km</option>
                <option value="40" ${STATE.mapRadiusKm === 40 ? 'selected' : ''}>Radio 40 km</option>
              </select>
            </div>
          </div>

          ${discoverItem ? `
            <div class="map-discover-banner">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <span class="chip teal">Selección activa</span>
                <strong>${esc(discoverItem.title)}${esc(discoverBannerSub)}</strong>
                <span style="font-size:0.78rem; color:var(--ink-secondary);">(${visibleAll.length} resultados sincronizados con el mapa)</span>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <a href="/descubrir/${encodeURIComponent(discoverItem.slug)}" class="btn-outline" style="padding:5px 10px; font-size:0.77rem;" data-spa-link="true">← Volver al listado</a>
                <a href="/explorar" class="btn-primary" style="padding:5px 10px; font-size:0.77rem;" data-spa-link="true">Ver todo el mapa</a>
              </div>
            </div>
          ` : `
            <div class="filter-toolbar">
              <div class="pill-group">
                <button type="button" class="pill ${activeFilterNorm === 'all' ? 'active' : ''}" data-map-filter="all">Todo el mapa</button>
                <button type="button" class="pill ${activeFilterNorm === 'open' ? 'active-teal' : ''}" data-map-filter="open">Nuevas aperturas</button>
                <button type="button" class="pill ${activeFilterNorm === 'soon' ? 'active-orange' : ''}" data-map-filter="soon">Próximas aperturas</button>
                <button type="button" class="pill ${activeFilterNorm === 'club' ? 'active-gold' : ''}" data-map-filter="club">Club RA</button>
                <button type="button" class="pill ${activeFilterNorm === 'plans' ? 'active-purple' : ''}" data-map-filter="plans">Planes</button>
              </div>
            </div>
          `}

          <div class="map-split">
            <div class="map-sidebar">
              <div class="map-sidebar-head">
                <span style="font-size:0.79rem; font-weight:600;">${visibleAll.length} resultados${activeSector ? ' de ' + esc(activeSector) : ''} ${STATE.focalCoord ? 'en esta zona' : 'en esta vista'}</span>
                ${activeSector ? '<button type="button" class="link-more" style="padding:2px 6px; font-size:0.73rem;" data-clear-cat="true">Quitar filtro</button>' : ''}
              </div>
              <div class="map-list">
                ${visibleAll.length ? visibleAll.slice(0, 120).map(b => {
                  const d = getDistKm(b);
                  return `
                    <div class="map-list-item ${STATE.mapSelectedId === b.id ? 'selected' : ''}" data-focus-biz="${esc(b.id)}">
                      <img src="${esc(b.image_url)}" alt="${esc(b.name)}" loading="lazy" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
                      <div style="min-width:0;">
                        <h4>${esc(b.emoji)} ${esc(b.name)}</h4>
                        <div class="sub">${esc(b.sector_label)} · ${esc(b.municipality)}${d != null ? ' · ' + C.fmtDist(d) : ''}</div>
                        <div class="dt ${b.isEvent ? 'event' : (b.isSoon ? 'soon' : '')}">${esc(b.banner.dateLine)}</div>
                      </div>
                    </div>
                  `;
                }).join('') : '<p style="padding:14px; font-size:0.82rem; color:var(--ink-muted);">No hay ubicaciones disponibles para esta selección en la zona actual.</p>'}
              </div>
            </div>

            <div class="map-canvas-wrap">
              <button type="button" class="search-area-btn" id="searchAreaBtn">
                <svg class="icon icon-xs" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                Buscar en esta zona
              </button>
              <div id="mainLeafletMap"></div>
              <div class="map-legend">
                <span class="legend-item"><span class="legend-ring" style="border:2px solid #43A047;"></span>Recién abierto</span>
                <span class="legend-item"><span class="legend-ring" style="border:2px dashed #43A047;"></span>Abierto</span>
                <span class="legend-item"><span class="legend-ring" style="border:2px dashed #FB8C00;"></span>Próxima (fecha)</span>
                <span class="legend-item"><span class="legend-ring" style="border:2px dotted #E53935;"></span>Próxima (sin fecha)</span>
                <span class="legend-item"><span class="legend-ring" style="border:2px solid #D4A017;"></span>Club RA / Destacado</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;

    const rendered = MAP.renderMainMap('mainLeafletMap', visibleAll, {
      today: cat.todayYmd,
      focalCoord: STATE.focalCoord,
      locMode: STATE.locMode,
      radiusKm: STATE.mapRadiusKm,
      filter: activeFilterNorm,
      sectorActive: !!activeSector,
      discoverMode: !!discoverItem,
      precomputedPlan: plan,
      allActiveCampaigns: cat.allActiveCampaigns,
      allCampaignsBySlug: cat.allCampaignsBySlug,
      campaignsBySlug: cat.campaignsBySlug,
      allBusinessesForTerritorial: cat.businesses,
      autoFit: !STATE.mapBoundsFilter && (!!discoverItem || ['soon', 'club'].includes(activeFilterNorm)),
      onMoveEnd: (bounds) => {
        STATE.pendingMapBounds = bounds;
        const btn = document.getElementById('searchAreaBtn');
        if (btn) btn.classList.add('visible');
      },
    });

    const searchAreaBtn = document.getElementById('searchAreaBtn');
    if (searchAreaBtn) {
      searchAreaBtn.addEventListener('click', () => {
        if (STATE.pendingMapBounds) {
          STATE.mapBoundsFilter = STATE.pendingMapBounds;
          renderMapPage();
        }
      });
    }
    const clearBoundsBtn = document.getElementById('clearMapBoundsBtn');
    if (clearBoundsBtn) clearBoundsBtn.addEventListener('click', () => { STATE.mapBoundsFilter = null; renderMapPage(); });

    const radSel = document.getElementById('mapRadiusSelect');
    if (radSel) {
      radSel.addEventListener('change', () => {
        const val = Number(radSel.value);
        if (val < 500 && !STATE.focalCoord) { openLocationModal(); return; }
        STATE.mapRadiusKm = val;
        STATE.mapBoundsFilter = null;
        renderMapPage();
      });
    }

    document.querySelectorAll('[data-map-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        STATE.mapFilter = btn.getAttribute('data-map-filter');
        STATE.mapDiscoverSlug = null;
        STATE.mapDiscoverSub = 'all';
        STATE.mapBoundsFilter = null;
        renderMapPage();
      });
    });

    document.querySelectorAll('[data-focus-biz]').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.getAttribute('data-focus-biz');
        STATE.mapSelectedId = id;
        document.querySelectorAll('[data-focus-biz]').forEach(r => r.classList.toggle('selected', r === row));
        const b = cat.byId.get(id);
        if (b && rendered && typeof rendered.selectBusinessOnMap === 'function') {
          rendered.selectBusinessOnMap(b, true);
        }
      });
    });
  }

  // =========================================================================
  // 14. PÁGINA DE CAMPAÑA (/campana/:slug)
  // =========================================================================
  function renderCampaignPage(slug) {
    const cat = STATE.catalog;
    const normSlug = slug ? String(slug).trim().toLowerCase() : null;
    if (normSlug === 'ventajas-recien-abierto') {
      global.RAWebAnalytics?.view('campaign', normSlug);
      renderClubPage();
      return;
    }
    const camp = normSlug
      ? (cat.campaignsBySlug.get(normSlug) || cat.allCampaignsBySlug.get(normSlug))
      : cat.campaigns[0];
    if (!camp) {
      renderNotFound('Campaña no disponible', 'Esta campaña ha finalizado o no se encuentra activa actualmente en Recién Abierto.');
      return;
    }

    global.RAWebAnalytics?.view('campaign', camp.slug);
    const allItems = cat.businesses.filter(b => b.campaign_slugs.includes(camp.slug));
    const routeItems = allItems.filter(b => b.map_geometry && b.map_geometry.type === 'LineString');
    const filtered = STATE.campFilter === 'routes' ? routeItems : allItems;

    updatePageSeo({
      title: `${camp.name} · Campaña en Recién Abierto`,
      description: C.cleanText(camp.description || camp.subtitle).slice(0, 160),
      canonicalPath: `/campana/${encodeURIComponent(camp.slug)}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'EventSeries',
        name: camp.name,
        description: camp.description || camp.subtitle,
        image: camp.hero_image_url,
        url: `https://www.recienabierto.com/campana/${encodeURIComponent(camp.slug)}`,
      },
    });

    document.getElementById('appRoot').innerHTML = `
      <section class="section first">
        <div class="container">
          <div class="breadcrumb"><a href="/" data-spa-link="true">Inicio</a> / <a href="/eventos" data-spa-link="true">Eventos y planes</a> / <strong>${esc(camp.name)}</strong></div>

          <div class="camp-hero-box">
            <img src="${esc(camp.hero_image_url)}" alt="${esc(camp.name)}" class="camp-hero-img" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
            <div class="camp-hero-info">
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <span class="chip teal">${esc(camp.municipality)}</span>
                <span class="chip">${allItems.length} puntos y participantes</span>
                ${routeItems.length ? `<span class="chip purple">${routeItems.length} recorridos oficiales</span>` : ''}
              </div>
              <h1>${esc(camp.name)}</h1>
              <p>${esc(camp.description || camp.subtitle)}</p>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <a href="recienabierto://campana/${encodeURIComponent(camp.slug)}"
                  class="btn-purple"
                  data-app-cta="campaign"
                  data-app-deeplink="recienabierto://campana/${encodeURIComponent(camp.slug)}"
                  data-app-title="${esc(camp.name)} en la app"
                  data-app-weburl="https://www.recienabierto.com/campana/${encodeURIComponent(camp.slug)}">Seguir campaña y recibir avisos en la app</a>
                <button type="button" class="btn-outline" id="shareCampBtn">Compartir campaña</button>
              </div>
            </div>
          </div>

          <div class="filter-toolbar">
            <div class="pill-group">
              <button type="button" class="pill ${STATE.campFilter === 'all' ? 'active-teal' : ''}" data-camp-filter="all">Todos (${allItems.length})</button>
              ${routeItems.length ? `<button type="button" class="pill ${STATE.campFilter === 'routes' ? 'active-purple' : ''}" data-camp-filter="routes">Solo recorridos (${routeItems.length})</button>` : ''}
            </div>
            <select class="sort-select" id="switchCampaignSelect" aria-label="Cambiar campaña">
              ${cat.campaigns.map(c => `<option value="${esc(c.slug)}" ${c.slug === camp.slug ? 'selected' : ''}>Cambiar campaña: ${esc(c.name)}</option>`).join('')}
            </select>
          </div>

          ${filtered.some(b => C.isValidCoord(b.lat, b.lng)) ? '<div id="campaignLeafletMap"></div>' : ''}

          <div class="biz-grid">${filtered.map(renderBizCard).join('')}</div>
        </div>
      </section>
    `;

    if (filtered.some(b => C.isValidCoord(b.lat, b.lng))) {
      MAP.renderMainMap('campaignLeafletMap', filtered, {
        today: cat.todayYmd,
        selectedCampaignSlug: camp.slug,
        allActiveCampaigns: cat.allActiveCampaigns,
        allCampaignsBySlug: cat.allCampaignsBySlug,
        campaignsBySlug: cat.campaignsBySlug,
        autoFit: true,
        initialZoom: 12,
      });
    }

    document.querySelectorAll('[data-camp-filter]').forEach(btn => {
      btn.addEventListener('click', () => { STATE.campFilter = btn.getAttribute('data-camp-filter'); renderCampaignPage(camp.slug); });
    });
    const sel = document.getElementById('switchCampaignSelect');
    if (sel) sel.addEventListener('change', () => { STATE.campFilter = 'all'; navigate(`/campana/${encodeURIComponent(sel.value)}`); });
    const sh = document.getElementById('shareCampBtn');
    if (sh) sh.addEventListener('click', async () => {
      const url = `https://www.recienabierto.com/campana/${encodeURIComponent(camp.slug)}`;
      try { await navigator.clipboard.writeText(url); toast('Enlace de campaña copiado'); } catch (_) { toast(url); }
    });
  }

  // =========================================================================
  // 14B. PÁGINA INTEGRADA DE SORTEOS (/sorteos y /sorteos/:id)
  //      Mantiene intacta la protección antifraude (0 participaciones desde web),
  //      los enlaces de referidos (?ref= / ?rid=) y la navegación completa de la Web App.
  // =========================================================================
  function openPromoAppModal(promo) {
    if (!promo) return;
    const platform = detectDevicePlatform();
    const isMobile = platform === 'ios' || platform === 'android';
    const appSchemeUrl = `recienabierto://sorteos/${encodeURIComponent(promo.id)}`;
    const primaryStoreUrl = platform === 'ios' ? APP_STORE_URL : PLAY_STORE_URL;
    const primaryStoreLabel = platform === 'ios' ? 'Descargar gratis en App Store' : 'Descargar gratis en Google Play';
    const primaryStoreIcon = platform === 'ios' ? APPLE_ICON_SVG : PLAY_ICON_SVG;
    const primaryStoreCls = platform === 'ios' ? 'btn-store-ios dark' : 'btn-store-play';
    const secondaryStoreUrl = platform === 'ios' ? PLAY_STORE_URL : APP_STORE_URL;
    const secondaryStoreLabel = platform === 'ios' ? 'También en Google Play' : 'También en App Store';

    const body = document.getElementById('clubModalBody');
    if (!body) return;
    body.innerHTML = `
      <div class="modal-head">
        <div>
          <span class="chip purple" style="margin-bottom:5px;">Sorteo oficial Recién Abierto</span>
          <h3>${esc(promo.title)}</h3>
        </div>
        <button type="button" class="btn-outline" style="padding:4px 9px;" data-close-modal="clubModal">Cerrar</button>
      </div>
      <div style="border-radius:12px; overflow:hidden; margin-bottom:12px; aspect-ratio:16/9; background:var(--surface);">
        <img src="${esc(promo.image_url)}" alt="${esc(promo.title)}" style="width:100%; height:100%; object-fit:cover;" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
      </div>
      <div class="app-modal-layout" style="margin-top:0;">
        <div>
          <p style="font-size:0.86rem; color:var(--ink-secondary); margin-bottom:8px;">
            <strong>Premio:</strong> ${esc(promo.prize || promo.title)}
          </p>
          ${promo.description && promo.description !== promo.prize ? `<p style="font-size:0.8rem; color:var(--ink-secondary); margin-bottom:10px; white-space:pre-line;">${esc(promo.description)}</p>` : ''}
          <div style="background:var(--event-purple-soft); border:1px solid rgba(109,40,217,0.22); border-radius:10px; padding:9px 11px; font-size:0.78rem; color:#4c1d95; margin-bottom:12px;">
            Por seguridad antifraude, las participaciones y la verificación de visitas referidas se realizan exclusivamente dentro de la aplicación móvil de Recién Abierto.
          </div>
          ${isMobile ? `
            <div class="app-store-stack">
              <a href="${esc(appSchemeUrl)}" class="btn-purple" style="width:100%; padding:10px 14px;">Ya tengo la app · Participa gratis →</a>
              <a href="${esc(primaryStoreUrl)}" target="_blank" rel="noopener noreferrer" class="${primaryStoreCls}" style="width:100%; padding:10px 14px;">
                ${primaryStoreIcon}
                <span>${esc(primaryStoreLabel)}</span>
              </a>
              <a href="${esc(secondaryStoreUrl)}" target="_blank" rel="noopener noreferrer" class="link-more" style="font-size:0.75rem; justify-content:center;">${esc(secondaryStoreLabel)} →</a>
            </div>
          ` : `
            <div class="app-store-stack">
              <div class="app-store-row">
                <a href="${PLAY_STORE_URL}" target="_blank" rel="noopener noreferrer" class="btn-store-play">${PLAY_ICON_SVG}<span>Google Play</span></a>
                <a href="${APP_STORE_URL}" target="_blank" rel="noopener noreferrer" class="btn-store-ios dark">${APPLE_ICON_SVG}<span>App Store</span></a>
              </div>
              <button type="button" class="link-more" style="font-size:0.76rem; justify-content:center;" data-copy-link="https://www.recienabierto.com/sorteos/${encodeURIComponent(promo.id)}">Copiar enlace del sorteo para tu móvil</button>
            </div>
          `}
        </div>
        <div class="app-qr-panel">
          <img src="/assets/qr-descargar-app.svg" alt="Código QR para descargar Recién Abierto y participar en el sorteo" width="128" height="128" />
          <strong>Participa desde tu móvil</strong>
          <span>Escanea para descargar gratis</span>
        </div>
      </div>
      ${promo.business_id ? `<div style="margin-top:10px; text-align:center;"><a href="/negocio/${encodeURIComponent(promo.business_id)}" class="link-more" data-spa-link="true" data-close-modal="clubModal">Ver ficha del establecimiento o evento →</a></div>` : ''}
    `;
    const modalEl = document.getElementById('clubModal');
    if (modalEl) {
      modalEl.setAttribute('aria-label', `Sorteo: ${promo.title}`);
      modalEl.classList.add('open');
    }
  }

  function renderSorteosPage(targetPromoId) {
    const cat = STATE.catalog;
    const allPromos = Array.isArray(cat.allPromos) ? cat.allPromos : (cat.promos || []);
    const active = allPromos.filter(p => p.bucket === 'active')
      .sort((a, b) => (a.ends_at ? new Date(a.ends_at).getTime() : Infinity) - (b.ends_at ? new Date(b.ends_at).getTime() : Infinity));
    const upcoming = allPromos.filter(p => p.bucket === 'upcoming');
    const ended = allPromos.filter(p => p.bucket === 'ended').slice(0, 6);

    const focusedPromo = targetPromoId
      ? allPromos.find(p => String(p.id).toLowerCase() === String(targetPromoId).toLowerCase())
      : null;
    global.RAWebAnalytics?.view(focusedPromo ? 'raffle' : 'raffles', focusedPromo?.id);

    updatePageSeo({
      title: focusedPromo ? `${focusedPromo.title} · Sorteos · Recién Abierto` : 'Sorteos activos y premios · Recién Abierto',
      description: focusedPromo
        ? `Participa gratis desde la app en ${focusedPromo.title}: ${focusedPromo.prize}.`
        : 'Consulta todos los sorteos activos, próximos y anteriores de Recién Abierto. Participación gratuita y exclusiva desde la aplicación móvil.',
      canonicalPath: focusedPromo ? `/sorteos/${encodeURIComponent(focusedPromo.id)}` : '/sorteos',
    });

    const renderCard = (p, kind) => {
      const badge = kind === 'active'
        ? `<span class="chip purple">${p.ends_at ? 'Hasta el ' + C.fmtDDMMYYYY(p.ends_at) : 'Activo'}</span>`
        : (kind === 'upcoming'
          ? `<span class="chip orange">${p.starts_at ? 'Empieza el ' + C.fmtDDMMYYYY(p.starts_at) : 'Próximamente'}</span>`
          : `<span class="chip">Finalizado</span>`);
      return `
        <article class="promo-card" style="${kind === 'ended' ? 'opacity:0.78;' : ''}">
          <img src="${esc(p.image_url)}" alt="${esc(p.title)}" loading="lazy" onerror="this.onerror=null;this.src='/placeholder-recien-abierto.jpg'" />
          <div class="promo-card-body">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
              ${badge}
              <span style="font-size:0.74rem; color:var(--brand-teal); font-weight:600;">${esc(p.organizer || 'Recién Abierto')}</span>
            </div>
            <h3>${esc(p.title)}</h3>
            <p>${esc(p.prize || p.description)}</p>
            <div class="promo-card-foot">
              ${kind === 'ended'
                ? '<span style="font-size:0.76rem; color:var(--ink-muted); font-weight:600;">Sorteo finalizado</span>'
                : `<button type="button" class="btn-purple" style="padding:7px 12px; font-size:0.78rem;" data-open-promo="${esc(p.id)}">Participa gratis en la app →</button>`}
              ${p.business_id ? `<a href="/negocio/${encodeURIComponent(p.business_id)}" class="link-more" data-spa-link="true">Ver ficha</a>` : ''}
            </div>
          </div>
        </article>
      `;
    };

    document.getElementById('appRoot').innerHTML = `
      <section class="section first">
        <div class="container">
          <div class="breadcrumb"><a href="/" data-spa-link="true">Inicio</a> / <strong>Sorteos</strong></div>
          <div class="section-head" style="margin-bottom:14px;">
            <div>
              <div class="section-title-row">
                <h1>Sorteos y premios locales</h1>
                <span class="chip purple">${active.length} activos</span>
              </div>
              <p class="section-sub">Consulta todos los premios y fechas en vivo. Por seguridad antifraude, las participaciones se gestionan exclusivamente desde la app de Recién Abierto.</p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn-outline" data-open-modal="sorteosBasesModal">Bases legales</button>
              <a href="recienabierto://sorteos" class="btn-purple" data-app-cta="sorteos" data-app-deeplink="recienabierto://sorteos" data-app-weburl="https://www.recienabierto.com/sorteos">Participa gratis en la app</a>
            </div>
          </div>

          <div class="context-cta-strip purple">
            <div class="context-cta-copy">
              <div class="context-cta-ico"><svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M20 12v10H4V12"/><rect width="20" height="5" x="2" y="7"/><line x1="12" x2="12" y1="22" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg></div>
              <div>
                <strong>Participación gratuita y verificación segura solo en la app</strong>
                <span>Abre la pestaña de Sorteos en Recién Abierto para conseguir participaciones y activar avisos cuando lancemos nuevos premios.</span>
              </div>
            </div>
            <a href="recienabierto://sorteos" class="btn-purple" data-app-cta="sorteos" data-app-deeplink="recienabierto://sorteos" data-app-weburl="https://www.recienabierto.com/sorteos">Participa gratis en la app</a>
          </div>

          ${active.length
            ? `<div class="promos-grid" style="margin-bottom:24px;">${active.map(p => renderCard(p, 'active')).join('')}</div>`
            : `<div class="empty-state" style="margin-bottom:24px;"><h2>Pronto anunciaremos nuevos sorteos</h2><p>Descarga la app para recibir avisos cuando se active el próximo sorteo.</p><a href="/descargar" class="btn-primary">Descargar Recién Abierto</a></div>`}

          ${upcoming.length ? `
            <div style="margin-bottom:24px;">
              <h2 style="font-size:1.1rem; margin-bottom:10px;">Próximamente (${upcoming.length})</h2>
              <div class="promos-grid">${upcoming.map(p => renderCard(p, 'upcoming')).join('')}</div>
            </div>
          ` : ''}

          ${ended.length ? `
            <div>
              <h2 style="font-size:1.05rem; margin-bottom:10px; color:var(--ink-secondary);">Sorteos anteriores (${ended.length})</h2>
              <div class="promos-grid">${ended.map(p => renderCard(p, 'ended')).join('')}</div>
            </div>
          ` : ''}
        </div>
      </section>
    `;

    document.querySelectorAll('[data-open-promo]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-open-promo');
        const found = allPromos.find(x => String(x.id) === String(pid));
        if (found) openPromoAppModal(found);
      });
    });

    if (focusedPromo) {
      openPromoAppModal(focusedPromo);
    }
  }

  // =========================================================================
  // 15. PANTALLA 404 REAL (NUNCA MUESTRA OTRO NEGOCIO POR DEFECTO)
  // =========================================================================
  function renderNotFound(title, subtitle) {
    global.RAWebAnalytics?.view('not_found');
    updatePageSeo({
      title: `${title} · Recién Abierto`,
      description: subtitle,
      canonicalPath: window.location.pathname,
      robots: 'noindex,follow',
    });
    document.getElementById('appRoot').innerHTML = `
      <section class="section first">
        <div class="container">
          <div class="empty-state">
            <h1>${esc(title)}</h1>
            <p>${esc(subtitle)}</p>
            <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
              <a href="/" class="btn-primary" data-spa-link="true">Volver al inicio</a>
              <a href="/nuevas-aperturas" class="btn-outline" data-spa-link="true">Ver nuevas aperturas</a>
              <a href="/explorar" class="btn-outline" data-spa-link="true">Abrir mapa</a>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  // =========================================================================
  // 16. ENRUTADOR HISTORY API + MODALES LEGALES PRESERVADOS
  // =========================================================================
  function resolveRoute(pathname) {
    const clean = (pathname || '/').replace(/\/+$/, '') || '/';
    if (clean === '/' || clean === '/index.html') return { name: 'home' };
    if (clean === '/nuevas-aperturas') return { name: 'nuevas' };
    if (clean === '/proximas-aperturas') return { name: 'proximas' };
    if (clean === '/club') return { name: 'club' };
    if (clean === '/eventos') return { name: 'eventos' };
    if (clean === '/explorar' || clean === '/mapa') return { name: 'mapa' };
    if (clean === '/sorteos' || clean === '/sorteo') return { name: 'sorteos', param: null };
    let m;
    if ((m = clean.match(/^\/sorteos?\/([^/]+)$/i))) return { name: 'sorteos', param: decodeURIComponent(m[1]) };
    if ((m = clean.match(/^\/descubrir\/([^/]+)$/i))) return { name: 'descubrir', param: decodeURIComponent(m[1]) };
    if ((m = clean.match(/^\/municipio\/([^/]+)$/i))) return { name: 'municipio', param: decodeURIComponent(m[1]).toLowerCase() };
    if ((m = clean.match(/^\/negocio\/([^/]+)$/i))) return { name: 'negocio', param: decodeURIComponent(m[1]) };
    if ((m = clean.match(/^\/(?:campana|campa%C3%B1a|campaña)(?:\/([^/]+))?$/i))) return { name: 'campana', param: m[1] ? decodeURIComponent(m[1]) : null };
    return { name: 'notfound' };
  }

  function syncActiveNav(routeName) {
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.classList.toggle('active', el.getAttribute('data-nav') === routeName);
    });
    const catStrip = document.getElementById('catStrip');
    if (catStrip) {
      catStrip.style.display = ['home', 'nuevas', 'proximas', 'club', 'mapa'].includes(routeName) ? 'block' : 'none';
    }
  }

  function renderCurrentRoute() {
    MAP.cleanupMaps();
    if (!STATE.catalog) return;
    const r = resolveRoute(STATE.pathname);
    syncActiveNav(r.name);

    const urlParams = new URLSearchParams(window.location.search);
    if (r.name === 'mapa') {
      const descParam = urlParams.get('descubrir');
      if (descParam) {
        STATE.mapDiscoverSlug = descParam;
        STATE.mapDiscoverSub = urlParams.get('sub') || 'all';
        STATE.mapBoundsFilter = null;
      } else {
        STATE.mapDiscoverSlug = null;
        STATE.mapDiscoverSub = 'all';
        const fParam = urlParams.get('filtro');
        if (fParam) {
          STATE.mapFilter = (fParam === 'events') ? 'plans' : fParam;
        } else {
          STATE.mapFilter = 'all';
        }
      }
    }

    if (r.name === 'home') renderHome();
    else if (r.name === 'nuevas') renderOpenList();
    else if (r.name === 'proximas') renderSoonList();
    else if (r.name === 'club') renderClubPage();
    else if (r.name === 'eventos') renderEventsPage();
    else if (r.name === 'mapa') renderMapPage();
    else if (r.name === 'sorteos') renderSorteosPage(r.param || urlParams.get('promo') || urlParams.get('id'));
    else if (r.name === 'descubrir') { STATE.discoverSubfilter = 'all'; renderDiscoverPage(r.param); }
    else if (r.name === 'municipio') renderMunicipalityPage(r.param);
    else if (r.name === 'negocio') renderBusinessDetail(r.param);
    else if (r.name === 'campana') renderCampaignPage(r.param);
    else renderNotFound('Página no encontrada', 'La dirección que buscas no existe en Recién Abierto.');
    const analyticsKind = {home:'home',nuevas:'new_openings',proximas:'upcoming',club:'club',eventos:'plans',mapa:'map'}[r.name];
    if (analyticsKind) global.RAWebAnalytics?.view(analyticsKind);
  }

  function navigate(href) {
    const u = new URL(href, window.location.origin);
    // Preservar salida intacta para /descargar y enlaces con parámetros de referido (?ref= / ?rid=)
    if (u.pathname.startsWith('/descargar') || u.searchParams.has('ref') || u.searchParams.has('rid')) {
      window.location.href = u.pathname + u.search + u.hash;
      return;
    }
    STATE.pathname = u.pathname;
    history.pushState(null, '', u.pathname + u.search + u.hash);
    renderCurrentRoute();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function handleLegalHash() {
    const h = (window.location.hash || '').toLowerCase();
    if (h === '#privacy' || h === '#privacidad') document.getElementById('privacyModal')?.classList.add('open');
    else if (h === '#eliminar-cuenta') document.getElementById('deletionModal')?.classList.add('open');
    else if (h === '#aviso-legal') document.getElementById('legalModal')?.classList.add('open');
    else if (h === '#cookies') document.getElementById('cookiesModal')?.classList.add('open');
    else if (h === '#bases-sorteos') document.getElementById('sorteosBasesModal')?.classList.add('open');
  }

  function bindGlobalEvents() {
    // Respaldo corporativo global ante cualquier imagen rota (ej. archivos ausentes en Storage)
    document.addEventListener('error', (e) => {
      const img = e.target;
      if (!img || img.tagName !== 'IMG') return;
      if (img.classList.contains('leaflet-tile') || img.classList.contains('brand-logo-img')) return;
      const stage = Number(img.dataset.raFallback || 0);
      if (stage === 0) {
        img.dataset.raFallback = '1';
        img.src = '/placeholder-recien-abierto.jpg';
      } else if (stage === 1) {
        img.dataset.raFallback = '2';
        img.src = '/og-recien-abierto.jpg';
      }
    }, true);

    // Delegación limpia de enlaces SPA, modales y acciones
    document.addEventListener('click', (e) => {
      const closeBtn = e.target.closest('[data-close-modal]');
      if (closeBtn) {
        closeModal(closeBtn.getAttribute('data-close-modal'));
      }

      const copyLinkBtn = e.target.closest('[data-copy-link]');
      if (copyLinkBtn) {
        e.preventDefault();
        const link = copyLinkBtn.getAttribute('data-copy-link');
        if (link && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(link).then(() => toast('Enlace copiado · Ábrelo desde tu móvil')).catch(() => toast(link));
        } else if (link) {
          toast(link);
        }
        return;
      }

      const appCta = e.target.closest('[data-app-cta]');
      if (appCta && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        const kind = appCta.getAttribute('data-app-cta');
        const platform = detectDevicePlatform();
        const isMobile = platform === 'ios' || platform === 'android';

        // En móvil, «Descargar app gratis» en cabecera/home usa directamente el flujo oficial /descargar -> Google Play / App Store
        if (isMobile && (kind === 'header' || kind === 'home')) {
          return;
        }

        e.preventDefault();
        closeModal('clubModal');
        const deepLink = appCta.getAttribute('data-app-deeplink') || 'recienabierto://';
        const customTitle = appCta.getAttribute('data-app-title') || '';
        const webUrl = appCta.getAttribute('data-app-weburl') || '';

        const PRESETS = {
          header: {
            badge: 'App gratuita · Android e iPhone',
            badgeCls: 'teal',
            title: 'Descarga Recién Abierto gratis',
            desc: 'Escanea el código QR o elige tu tienda para recibir avisos de nuevas aperturas, seguir locales, participar en sorteos y sumar estrellas del Club RA.',
            openLabel: 'Ya tengo la app · Abrir Recién Abierto →',
          },
          home: {
            badge: 'App gratuita · Android e iPhone',
            badgeCls: 'teal',
            title: 'Lleva Recién Abierto en tu bolsillo',
            desc: 'Descarga la app gratis para activar notificaciones de aperturas y planes, seguir negocios y disfrutar de sorteos y recompensas Club RA.',
            openLabel: 'Ya tengo la app · Abrir Recién Abierto →',
          },
          soon: {
            badge: 'Próximas aperturas · Avisos en app',
            badgeCls: 'orange',
            title: customTitle || 'Avísame cuando abra',
            desc: 'Descarga Recién Abierto gratis y activa el seguimiento de próximas aperturas para recibir una notificación el día de su inauguración.',
            openLabel: 'Ya tengo la app · Activar aviso →',
          },
          'soon-detail': {
            badge: 'Próxima apertura · Aviso de inauguración',
            badgeCls: 'orange',
            title: customTitle || 'Avísame cuando abra',
            desc: 'Abre esta ficha en la aplicación móvil de Recién Abierto para seguir la apertura y recibir una notificación en cuanto abra sus puertas.',
            openLabel: 'Ya tengo la app · Abrir ficha y activar aviso →',
          },
          'follow-biz': {
            badge: 'Seguimiento de negocio en la app',
            badgeCls: 'teal',
            title: customTitle || 'Sigue este negocio en la app',
            desc: 'Abre esta ficha en Recién Abierto para seguir el establecimiento, guardar tus favoritos y recibir avisos de sus novedades y promociones.',
            openLabel: 'Ya tengo la app · Abrir ficha del negocio →',
          },
          club: {
            badge: 'Club Recién Abierto · Fidelización con QR',
            badgeCls: 'gold',
            title: customTitle || 'Acumula estrellas y consigue recompensas',
            desc: 'Abre el Club Recién Abierto en la aplicación móvil para generar tu código QR personal, acumular estrellas en cada visita y canjear premios.',
            openLabel: 'Ya tengo la app · Abrir Club RA →',
          },
          'club-biz': {
            badge: 'Club Recién Abierto · Recompensa activa',
            badgeCls: 'gold',
            title: customTitle || 'Acumula estrellas y consigue recompensas',
            desc: 'Abre este establecimiento en la app de Recién Abierto para mostrar tu código QR, sumar estrellas y canjear tu recompensa.',
            openLabel: 'Ya tengo la app · Abrir ficha Club RA →',
          },
          sorteos: {
            badge: 'Sorteos gratuitos · Exclusivo en app',
            badgeCls: 'purple',
            title: customTitle || 'Participa gratis en la app',
            desc: 'Por seguridad antifraude, las participaciones y la validación de invitaciones se realizan únicamente dentro de la aplicación móvil de Recién Abierto.',
            openLabel: 'Ya tengo la app · Ir a Sorteos →',
          },
          plans: {
            badge: 'Planes y eventos · Notificaciones locales',
            badgeCls: 'purple',
            title: customTitle || 'Descubre nuevos planes y activa avisos',
            desc: 'Con la app gratuita de Recién Abierto descubrirás conciertos, rutas, mercados y campañas antes que nadie con avisos en tu zona.',
            openLabel: 'Ya tengo la app · Abrir Recién Abierto →',
          },
          campaign: {
            badge: 'Campaña especial en la app',
            badgeCls: 'purple',
            title: customTitle || 'Seguir campaña en la app',
            desc: 'Abre esta campaña directamente en la app para consultar su mapa interactivo, guardar favoritos y recibir avisos de novedades.',
            openLabel: 'Ya tengo la app · Abrir campaña →',
          },
          'event-detail': {
            badge: 'Plan y evento · Avisos en app',
            badgeCls: 'purple',
            title: customTitle || 'Ver plan y recibir avisos en la app',
            desc: 'Abre este evento en Recién Abierto para consultar su recorrido en directo y activar avisos de nuevos planes en tu zona.',
            openLabel: 'Ya tengo la app · Abrir evento →',
          },
        };

        const preset = PRESETS[kind] || PRESETS.header;
        openAppDownloadModal({
          ...preset,
          deepLink,
          webUrl,
        });
        return;
      }

      const clubCond = e.target.closest('[data-club-cond]');
      if (clubCond) {
        e.preventDefault();
        openClubConditionsModal(clubCond.getAttribute('data-club-cond'));
        return;
      }

      const legalTrigger = e.target.closest('[data-open-modal]');
      if (legalTrigger) {
        e.preventDefault();
        const id = legalTrigger.getAttribute('data-open-modal');
        document.getElementById(id)?.classList.add('open');
        return;
      }

      const zoneBtn = e.target.closest('[data-select-zone]');
      if (zoneBtn) {
        e.preventDefault();
        const slug = zoneBtn.getAttribute('data-select-zone');
        selectZoneBySlug(slug);
        if (zoneBtn.getAttribute('data-goto-map') === 'true') navigate('/explorar');
        return;
      }

      const clearCat = e.target.closest('[data-clear-cat]');
      if (clearCat) {
        e.preventDefault();
        STATE.cat = 'all';
        renderCatTabs();
        renderCurrentRoute();
        return;
      }

      const catBtn = e.target.closest('[data-cat-id]');
      if (catBtn) {
        const id = catBtn.getAttribute('data-cat-id');
        STATE.cat = id;
        STATE.mapDiscoverSlug = null;
        STATE.mapDiscoverSub = 'all';
        renderCatTabs();
        if (id === 'club') { navigate('/club'); return; }
        renderCurrentRoute();
        return;
      }

      const spaLink = e.target.closest('a[data-spa-link="true"]');
      if (spaLink && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        navigate(spaLink.getAttribute('href'));
      }
    });

    // Cierre de modales al pulsar fondo o Escape
    document.querySelectorAll('.modal-backdrop').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach(m => closeModal(m.id));
      }
    });

    // Controles de cabecera
    document.getElementById('desktopLocBtn')?.addEventListener('click', openLocationModal);
    document.getElementById('mobileLocBtn')?.addEventListener('click', openLocationModal);
    document.getElementById('gpsQuickBtn')?.addEventListener('click', requestRealGps);
    document.getElementById('modalGpsBtn')?.addEventListener('click', requestRealGps);
    document.getElementById('modalClearLocBtn')?.addEventListener('click', clearLocation);

    const searchInput = document.getElementById('globalSearch');
    const searchForm = document.getElementById('globalSearchForm');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        STATE.q = (searchInput.value || '').trim().toLowerCase();
        renderCurrentRoute();
      });
    }
    if (searchForm) {
      searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        STATE.q = (searchInput?.value || '').trim().toLowerCase();
        const r = resolveRoute(STATE.pathname);
        if (!['home', 'nuevas', 'proximas', 'mapa', 'eventos'].includes(r.name)) {
          navigate('/');
        } else {
          renderCurrentRoute();
        }
      });
    }

    window.addEventListener('popstate', () => {
      STATE.pathname = window.location.pathname || '/';
      renderCurrentRoute();
      handleLegalHash();
    });
    window.addEventListener('hashchange', handleLegalHash);
  }

  async function init() {
    loadSavedLocation();
    renderCatTabs();
    updateLocUI();
    bindGlobalEvents();
    handleLegalHash();

    const yearEl = document.getElementById('footerYear');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
    const dateStr = new Date().toLocaleDateString('es-ES');
    ['privacyDate', 'deletionDate'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = dateStr;
    });

    // Leer posible búsqueda por URL (?q=)
    const qParam = new URLSearchParams(window.location.search).get('q');
    if (qParam) {
      STATE.q = qParam.trim().toLowerCase();
      const inp = document.getElementById('globalSearch');
      if (inp) inp.value = qParam.trim();
    }

    const root = document.getElementById('appRoot');
    if (root && !root.querySelector('.biz-grid')) {
      root.innerHTML = `<section class="section first"><div class="container"><div class="skeleton-grid">${'<div class="skeleton-card"></div>'.repeat(8)}</div></div></section>`;
    }

    try {
      STATE.catalog = await API.fetchLiveCatalog(false);
      STATE.loading = false;
      renderCurrentRoute();
    } catch (err) {
      STATE.loading = false;
      STATE.error = err;
      root.innerHTML = `
        <section class="section first">
          <div class="container">
            <div class="empty-state">
              <h1>No hemos podido cargar el catálogo en este momento</h1>
              <p>Comprueba tu conexión a internet o vuelve a intentarlo en unos segundos.</p>
              <button type="button" class="btn-primary" onclick="location.reload()">Reintentar</button>
            </div>
          </div>
        </section>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);

