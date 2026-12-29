/**
 * ra-map.js
 * Motor cartográfico de Recién Abierto Web App V2.1.
 * - Cartografía oficial: MapTiler Streets (idéntica a MapWebView.tsx de la app móvil)
 *   + conmutador Satélite (Esri) + respaldo transparente OpenStreetMap si hay error de red/cuota.
 * - Marcadores exactos de sector (MARKER_DEFS con emoji + aros de estado de la app):
 *   · state-open: aro verde discontinuo (#43A047)
 *   · state-recent (<= 7 días): aro verde sólido + halo suave
 *   · state-soon-date: aro naranja discontinuo (#FB8C00)
 *   · state-soon-nodate: aro rojo punteado (#E53935)
 *   · state-featured: aro dorado (#FFD700)
 *   · Club RA: insignia dorada ★ (#D4A017)
 * - Logotipos de marca sin recortes ni deformaciones (circle / rounded_rect / free_logo).
 * - Agrupación MarkerCluster + capa prioritaria respetando estrictamente el alcance permitido.
 * - Recorridos GeoJSON (LineString/Polygon) con salida/llegada y visor ampliable.
 */
(function (global) {
  'use strict';

  const MAPTILER_KEY = 'tumYBZr1VyojXA9oJsXv';
  const MAPTILER_STREETS_URL = `https://api.maptiler.com/maps/streets/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`;
  const OSM_FALLBACK_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const ESRI_SAT_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{x}/{y}';

  let activeMaps = [];
  let modalMapInstance = null;
  let lastUserPosition = null; // { lat, lng, accuracy, updatedAt } — independiente de la zona de búsqueda

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function showLocateFeedback(msg) {
    if (typeof global.RAShowToast === 'function') {
      global.RAShowToast(msg);
      return;
    }
    const el = document.getElementById('toast');
    if (el) {
      el.textContent = msg;
      el.style.display = 'block';
      clearTimeout(global.__raToastTimer);
      global.__raToastTimer = setTimeout(() => { el.style.display = 'none'; }, 3600);
    }
  }

  function setKnownUserPosition(lat, lng, accuracy) {
    const la = Number(lat);
    const ln = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(ln)) return;
    lastUserPosition = {
      lat: la,
      lng: ln,
      accuracy: Number.isFinite(Number(accuracy)) ? Number(accuracy) : 35,
      updatedAt: Date.now(),
    };
  }

  /**
   * Botón flotante de geolocalización y recentrado del mapa.
   * - Disponible en todos los mapas interactivos (general, campaña, ficha y recorrido ampliado).
   * - Muestra la posición real del usuario (punto azul + halo de precisión) y recentra la vista.
   * - NO modifica filtros, zona de búsqueda seleccionada ni recorridos activos.
   * - Gestiona permisos denegados, timeout y navegadores sin geolocalización.
   */
  function addUserLocateControl(map, opts) {
    const options = opts || {};
    const userLocLayer = L.layerGroup().addTo(map);
    let btnEl = null;
    let isLocating = false;

    const renderUserDot = (pos) => {
      userLocLayer.clearLayers();
      if (!pos || !Number.isFinite(pos.lat) || !Number.isFinite(pos.lng)) return;
      const radiusMeters = Math.min(Math.max(pos.accuracy || 35, 18), 350);
      L.circle([pos.lat, pos.lng], {
        radius: radiusMeters,
        color: '#2563eb',
        weight: 1.2,
        opacity: 0.45,
        fillColor: '#3b82f6',
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(userLocLayer);

      const dotIcon = L.divIcon({
        className: 'ra-user-loc-icon',
        html: '<div class="ra-user-dot" aria-hidden="true"><span class="ra-user-pulse"></span></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      });
      L.marker([pos.lat, pos.lng], {
        icon: dotIcon,
        interactive: false,
        keyboard: false,
        zIndexOffset: 1200,
      }).addTo(userLocLayer);
    };

    if (lastUserPosition) {
      renderUserDot(lastUserPosition);
    }

    const centerOnUser = (pos) => {
      renderUserDot(pos);
      if (typeof options.onBeforeRecenter === 'function') {
        options.onBeforeRecenter();
      }
      const targetZoom = Math.max(map.getZoom(), options.locateZoom || 15);
      const reducedMotion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) {
        map.setView([pos.lat, pos.lng], targetZoom, { animate: false });
      } else {
        map.flyTo([pos.lat, pos.lng], targetZoom, { duration: 0.65 });
      }
      if (btnEl) {
        btnEl.classList.remove('is-loading');
        btnEl.classList.add('is-centered');
      }
    };

    const handleLocateClick = () => {
      if (isLocating) return;
      if (!navigator.geolocation) {
        showLocateFeedback('Tu navegador no admite geolocalización en este dispositivo.');
        return;
      }

      isLocating = true;
      if (btnEl) {
        btnEl.classList.add('is-loading');
        btnEl.setAttribute('aria-busy', 'true');
      }

      navigator.geolocation.getCurrentPosition(
        (geoPos) => {
          isLocating = false;
          if (btnEl) btnEl.removeAttribute('aria-busy');
          const pos = {
            lat: geoPos.coords.latitude,
            lng: geoPos.coords.longitude,
            accuracy: geoPos.coords.accuracy || 35,
            updatedAt: Date.now(),
          };
          lastUserPosition = pos;
          centerOnUser(pos);
          showLocateFeedback('Mapa centrado en tu ubicación actual');
        },
        (err) => {
          isLocating = false;
          if (btnEl) {
            btnEl.classList.remove('is-loading');
            btnEl.removeAttribute('aria-busy');
          }
          const code = err && typeof err.code === 'number' ? err.code : 0;
          if (code === 1) {
            showLocateFeedback('Permiso de ubicación denegado. Actívalo en tu navegador para centrar el mapa en tu posición.');
          } else if (code === 3) {
            showLocateFeedback('Tiempo de espera agotado al obtener tu ubicación. Pulsa de nuevo para reintentar.');
          } else {
            showLocateFeedback('No se pudo determinar tu ubicación actual. Comprueba el GPS e inténtalo de nuevo.');
          }
        },
        { enableHighAccuracy: true, timeout: 9000, maximumAge: 15000 }
      );
    };

    const LocateControl = L.Control.extend({
      options: { position: 'bottomright' },
      onAdd: function () {
        const container = L.DomUtil.create('div', 'leaflet-control ra-locate-control');
        const btn = L.DomUtil.create('button', 'ra-locate-btn', container);
        btn.type = 'button';
        btn.setAttribute('aria-label', 'Centrar mapa en mi ubicación actual');
        btn.setAttribute('title', 'Centrar en mi ubicación actual');
        btn.setAttribute('data-map-locate', 'true');
        btn.innerHTML =
          '<svg class="ra-locate-svg" viewBox="0 0 24 24" aria-hidden="true">' +
          '<circle cx="12" cy="12" r="3.2"/>' +
          '<circle cx="12" cy="12" r="7.5"/>' +
          '<line x1="12" y1="1.8" x2="12" y2="4.5"/>' +
          '<line x1="12" y1="19.5" x2="12" y2="22.2"/>' +
          '<line x1="1.8" y1="12" x2="4.5" y2="12"/>' +
          '<line x1="19.5" y1="12" x2="22.2" y2="12"/>' +
          '</svg>';

        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);
        L.DomEvent.on(btn, 'click', (ev) => {
          L.DomEvent.preventDefault(ev);
          L.DomEvent.stopPropagation(ev);
          handleLocateClick();
        });

        btnEl = btn;
        return container;
      },
    });

    new LocateControl().addTo(map);

    map.on('dragstart', () => {
      if (btnEl) btnEl.classList.remove('is-centered');
    });

    return { userLocLayer, renderUserDot, handleLocateClick };
  }

  function cleanupMaps() {
    activeMaps.forEach(m => { try { m.remove(); } catch (_) {} });
    activeMaps = [];
  }

  function addMapTilerBaseLayers(map, includeLayerControl) {
    let fellBackToOsm = false;
    const streets = L.tileLayer(MAPTILER_STREETS_URL, {
      maxZoom: 19,
      tileSize: 512,
      zoomOffset: -1,
      attribution: '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noopener">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    });

    streets.on('tileerror', () => {
      if (fellBackToOsm) return;
      fellBackToOsm = true;
      if (map.hasLayer(streets)) {
        map.removeLayer(streets);
        L.tileLayer(OSM_FALLBACK_URL, {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors',
        }).addTo(map);
      }
    });

    streets.addTo(map);

    if (includeLayerControl) {
      const satellite = L.tileLayer(ESRI_SAT_URL, {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri',
      });
      L.control.layers({ 'Mapa': streets, 'Satélite': satellite }, null, { position: 'topright' }).addTo(map);
    }
  }

  /**
   * Resuelve el marcador exacto según contexto (Mapa General vs Mapa de Campaña)
   * replicando 1:1 app/screens/MapWebView.tsx (líneas 578-648):
   * - En Mapa de Campaña (`options.selectedCampaign`): respeta `campaign_map_marker_mode` /
   *   `campaign_map_default_marker_mode`.
   * - En Mapa General (`options.winningCampaign` otorgada por `buildMapClusteringPlan`):
   *   respeta `general_map_marker_mode` / `general_map_default_marker_mode`:
   *   · 'campaign_marker' -> conserva el logotipo de la campaña al acercar y alejar el mapa.
   *   · 'custom' -> conserva `general_map_custom_logo_url`.
   *   · 'business_marker' (o negocio sin campaña ganadora) -> conserva el marcador propio del
   *     establecimiento (logotipo de marca si `brand_marker_enabled`, o marcador de sector `MARKER_DEFS` + Club RA).
   */
  function resolveContextualMarkerVisual(biz, options) {
    const opts = options || {};
    const selectedCamp = opts.selectedCampaign || null;
    const winningCamp = !selectedCamp ? (opts.winningCampaign || null) : null;
    let logoUrl = (biz.brand_marker_enabled && biz.marker_logo_url) ? biz.marker_logo_url : null;
    let shape = biz.brand_marker_shape || 'rounded_rect';
    let borderColor = biz.brand_marker_border_color || '';
    let bgColor = biz.brand_marker_background_color || '#ffffff';
    let isCampaignMarker = false;
    let showStateIndicator = true;

    if (selectedCamp) {
      showStateIndicator = selectedCamp.campaign_map_show_state_indicator !== false;
      const part = (biz.campaign_participations || []).find(p => p && p.campaign_slug === selectedCamp.slug);
      const mode = (part && part.campaign_map_marker_mode && part.campaign_map_marker_mode !== 'inherit')
        ? part.campaign_map_marker_mode
        : (selectedCamp.campaign_map_default_marker_mode || 'campaign_marker');

      if (mode === 'campaign_marker') {
        const campLogo = selectedCamp.campaign_marker_logo_url && selectedCamp.campaign_marker_logo_url.trim();
        if (campLogo) {
          logoUrl = campLogo;
          shape = selectedCamp.campaign_marker_shape || 'circle';
          borderColor = selectedCamp.campaign_marker_border_color || '';
          isCampaignMarker = true;
        }
      } else if (mode === 'custom' && part && part.campaign_map_custom_logo_url) {
        logoUrl = part.campaign_map_custom_logo_url;
        shape = selectedCamp.campaign_marker_shape || 'circle';
        isCampaignMarker = true;
      }
    } else if (winningCamp) {
      showStateIndicator = winningCamp.general_map_show_state_indicator !== false;
      const part = (biz.campaign_participations || []).find(p => p && p.campaign_slug === winningCamp.slug);
      const genMode = (part && part.general_map_marker_mode && part.general_map_marker_mode !== 'inherit')
        ? part.general_map_marker_mode
        : (winningCamp.general_map_default_marker_mode || 'business_marker');

      if (genMode === 'campaign_marker') {
        const campLogo = winningCamp.campaign_marker_logo_url && winningCamp.campaign_marker_logo_url.trim();
        if (campLogo) {
          logoUrl = campLogo;
          shape = winningCamp.campaign_marker_shape || 'circle';
          borderColor = winningCamp.campaign_marker_border_color || '';
          isCampaignMarker = true;
        }
      } else if (genMode === 'custom' && part && part.general_map_custom_logo_url) {
        logoUrl = part.general_map_custom_logo_url;
        shape = winningCamp.campaign_marker_shape || 'circle';
        isCampaignMarker = true;
      }
    }

    return { logoUrl, shape, borderColor, bgColor, isCampaignMarker, showStateIndicator };
  }

  function getZoomTier(z) {
    if (z >= 14) return 'detail';
    if (z >= 12) return 'medium';
    if (z >= 10) return 'clean';
    return 'territorial';
  }

  function createAppMarkerIcon(biz, opts) {
    const options = opts || {};
    const banner = biz.banner || global.RACore.getBannerStatus(biz);
    const stateClass = biz.is_featured ? 'state-featured' : (banner.mapState || 'state-open');
    const isClub = !!biz.club || biz.has_active_club_reward === true;
    const visual = resolveContextualMarkerVisual(biz, options);

    if (visual.logoUrl) {
      const shape = visual.shape || 'rounded_rect';
      const borderColor = visual.borderColor || '';
      const bgColor = visual.bgColor || '#ffffff';

      // Dimensiones seguras y proporcionadas para que NINGÚN logotipo se recorte ni deforme
      let w = 58;
      let h = 34;
      if (shape === 'circle') {
        w = biz.brand_marker_width && !visual.isCampaignMarker ? Math.min(54, Math.max(36, biz.brand_marker_width)) : 40;
        h = w;
      } else if (shape === 'free_logo') {
        w = biz.brand_marker_width && !visual.isCampaignMarker ? Math.min(72, Math.max(46, biz.brand_marker_width)) : 44;
        h = biz.brand_marker_height && !visual.isCampaignMarker ? Math.min(48, Math.max(32, biz.brand_marker_height)) : 44;
      } else {
        w = biz.brand_marker_width && !visual.isCampaignMarker ? Math.min(74, Math.max(48, biz.brand_marker_width)) : 60;
        h = biz.brand_marker_height && !visual.isCampaignMarker ? Math.min(44, Math.max(28, biz.brand_marker_height)) : 34;
      }

      const inlineBoxStyle = shape === 'free_logo'
        ? 'background:transparent;border:none;box-shadow:none;padding:0;'
        : `background:${esc(bgColor)};${borderColor ? `box-shadow:inset 0 0 0 2px ${esc(borderColor)}, 0 3px 10px rgba(15,23,42,0.22);` : 'box-shadow:0 3px 10px rgba(15,23,42,0.22);'}padding:3px;`;

      const html = `
        <div class="ra-marker-wrap ${stateClass} brand-marker ${visual.isCampaignMarker ? 'campaign-context-marker' : ''} shape-${esc(shape)}">
          <div class="marker-inner brand-marker-logo shape-${esc(shape)}" style="${inlineBoxStyle}">
            <img src="${esc(visual.logoUrl)}" alt="${esc(biz.name)}" class="brand-logo-img" onerror="this.parentElement.innerHTML='${esc(biz.emoji || '📍')}'" />
          </div>
          ${isClub ? '<span class="marker-club-dot" title="Club Recién Abierto">★</span>' : ''}
        </div>
      `;
      return L.divIcon({
        className: 'biz-marker-icon',
        html,
        iconSize: [w, h],
        iconAnchor: [w / 2, h / 2],
      });
    }

    const size = biz.is_featured ? 38 : (isClub ? 36 : 34);
    const eventRing = biz.isEvent ? 'state-event' : '';
    const clubRing = isClub ? 'state-club' : '';
    const html = `
      <div class="ra-marker-wrap ${stateClass} ${eventRing} ${clubRing}">
        <div class="marker-inner">
          <span class="marker-emoji" aria-hidden="true">${esc(biz.emoji || '📍')}</span>
        </div>
        ${isClub ? '<span class="marker-club-dot" title="Club Recién Abierto">★</span>' : ''}
      </div>
    `;
    return L.divIcon({
      className: 'biz-marker-icon',
      html,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  }

  function createTerritorialIcon(camp) {
    if (camp.marker_logo_url) {
      const shape = camp.marker_shape || 'free_logo';
      const w = shape === 'rounded_rect' ? 54 : 38;
      const h = shape === 'rounded_rect' ? 34 : 38;
      const box = shape === 'free_logo'
        ? 'background:transparent;border:none;box-shadow:none;padding:0;'
        : `background:#fff;box-shadow:0 3px 10px rgba(15,23,42,0.28);padding:3px;`;
      const html = `
        <div class="ra-marker-wrap brand-marker territorial-campaign-marker shape-${esc(shape)}" title="${esc(camp.campaign_name)}">
          <div class="marker-inner brand-marker-logo shape-${esc(shape)}" style="${box}">
            <img src="${esc(camp.marker_logo_url)}" alt="${esc(camp.campaign_name)}" class="brand-logo-img" />
          </div>
        </div>
      `;
      return L.divIcon({ className: 'biz-marker-icon', html, iconSize: [w, h], iconAnchor: [w / 2, h / 2] });
    }
    const html = `<div class="ra-marker-wrap state-event"><div class="marker-inner"><span class="marker-emoji">${esc(camp.emoji || '🎉')}</span></div></div>`;
    return L.divIcon({ className: 'biz-marker-icon', html, iconSize: [34, 34], iconAnchor: [17, 17] });
  }

  function hasValidGeometry(biz) {
    return !!(
      biz &&
      (biz.map_geometry_type === 'route' || biz.map_geometry_type === 'area') &&
      biz.map_geometry &&
      (biz.map_geometry.type === 'LineString' || biz.map_geometry.type === 'Polygon') &&
      Array.isArray(biz.map_geometry.coordinates) &&
      biz.map_geometry.coordinates.length > 0
    );
  }

  function buildPopupHtml(biz) {
    const b = biz.banner || global.RACore.getBannerStatus(biz);
    const color = biz.isEvent ? '#6d28d9' : (biz.isSoon ? '#d95d16' : '#0f8b8d');
    const href = `/negocio/${encodeURIComponent(biz.id)}`;
    const routeHint = hasValidGeometry(biz)
      ? `<div style="font-size:11px;font-weight:600;color:#6d28d9;margin-bottom:5px;">Recorrido oficial visible en el mapa</div>`
      : '';
    return `
      <div class="ra-map-popup">
        <div class="ra-popup-status" style="color:${color};">${esc(b.dateLine)}</div>
        <div class="ra-popup-title">${esc(biz.name)}</div>
        <div class="ra-popup-meta">${esc(biz.emoji || '')} ${esc(biz.sector_label)} · ${esc(biz.municipality)}</div>
        ${biz.club ? `<div class="ra-popup-club">★ Club RA: ${esc(biz.club.reward_title)}</div>` : ''}
        ${routeHint}
        <a href="${href}" class="ra-popup-btn" data-spa-link="true">Ver ficha completa →</a>
      </div>
    `;
  }

  function drawActiveGeometryOnLayer(biz, layer, map) {
    layer.clearLayers();
    if (!hasValidGeometry(biz)) return null;
    const g = biz.map_geometry;
    let geoObj = null;

    if (g.type === 'LineString' && g.coordinates.length > 1) {
      const pts = g.coordinates.map(p => [p[1], p[0]]);
      geoObj = L.polyline(pts, {
        color: '#6d28d9',
        weight: 4.5,
        opacity: 0.9,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(layer);
      L.circleMarker(pts[0], { radius: 6.5, fillColor: '#16a34a', color: '#fff', weight: 2, fillOpacity: 1 })
        .addTo(layer).bindTooltip('Salida', { direction: 'top' });
      L.circleMarker(pts[pts.length - 1], { radius: 6.5, fillColor: '#dc2626', color: '#fff', weight: 2, fillOpacity: 1 })
        .addTo(layer).bindTooltip('Llegada', { direction: 'top' });
    } else if (g.type === 'Polygon' && Array.isArray(g.coordinates[0])) {
      const ring = g.coordinates[0].map(p => [p[1], p[0]]);
      geoObj = L.polygon(ring, {
        color: '#0f8b8d',
        weight: 2.5,
        fillColor: '#0f8b8d',
        fillOpacity: 0.16,
      }).addTo(layer);
    }

    if (geoObj && map && typeof geoObj.getBounds === 'function') {
      const bds = geoObj.getBounds();
      if (bds && bds.isValid()) {
        const cur = map.getBounds();
        if (!cur || !cur.contains(bds) || map.getZoom() < 14) {
          map.fitBounds(bds, { padding: [54, 54], maxZoom: 15, animate: true });
        }
      }
    }
    return geoObj;
  }

  function renderMainMap(containerId, businesses, options) {
    if (typeof L === 'undefined') return null;
    const opts = options || {};
    const el = document.getElementById(containerId);
    if (!el) return null;

    const isCampaignMode = !!opts.selectedCampaignSlug;
    const selectedCampaign = isCampaignMode
      ? ((opts.allCampaignsBySlug && opts.allCampaignsBySlug.get(opts.selectedCampaignSlug)) ||
         (opts.campaignsBySlug && opts.campaignsBySlug.get(opts.selectedCampaignSlug)) || null)
      : null;

    const center = opts.focalCoord ? [opts.focalCoord.lat, opts.focalCoord.lng] : [39.9864, -0.0513];
    const isDiscoverMode = !!opts.discoverMode;
    // Paridad con MapWebView.tsx: en vista provincial general iniciamos en z=11 para mostrar
    // marcadores territoriales representativos de campaña agrupados (Reyes Magos, Escaparates, etc.)
    // y al ampliar (z>=12) se expanden los marcadores individuales por sector/marca/Club RA.
    const initialZoom = opts.initialZoom || (isCampaignMode ? 13 : (isDiscoverMode ? 12 : (opts.focalCoord ? 12.5 : (opts.filter && opts.filter !== 'all' ? 12 : 11))));
    const map = L.map(containerId, { zoomControl: true, zoomSnap: 0.5 }).setView(center, initialZoom);
    addMapTilerBaseLayers(map, true);
    activeMaps.push(map);

    const plan = opts.precomputedPlan || (isDiscoverMode
      ? { alwaysVisible: businesses || [], clusterable: [], reasonByBusinessId: {}, effectiveCampaignSlugByBusinessId: {}, hiddenUnselectedBusinessIds: [] }
      : global.RACore.buildMapClusteringPlan(businesses, {
          today: opts.today,
          focalCoord: opts.focalCoord,
          radiusKm: opts.radiusKm,
          filter: opts.filter,
          selectedCampaignSlug: opts.selectedCampaignSlug,
          allActiveCampaigns: opts.allActiveCampaigns,
          allCampaignsBySlug: opts.allCampaignsBySlug,
          campaignsBySlug: opts.campaignsBySlug,
        }));

    // Agrupación adaptativa exacta a MapWebView.tsx (lines 2763-2777)
    const clusterGroup = typeof L.markerClusterGroup === 'function'
      ? L.markerClusterGroup({
          showCoverageOnHover: false,
          zoomToBoundsOnClick: true,
          spiderfyOnMaxZoom: true,
          disableClusteringAtZoom: 16,
          maxClusterRadius: function (zoom) {
            if (zoom <= 9) return 95;
            if (zoom <= 11) return 75;
            return 50;
          },
          animate: false,
        })
      : L.layerGroup();

    const priorityLayer = L.layerGroup().addTo(map);
    const territorialLayer = L.layerGroup().addTo(map);
    const activeGeometryLayer = L.layerGroup().addTo(map);
    const markersById = {};
    const bizById = {};
    const markerRegistry = [];
    const bounds = [];

    let activeRouteBizId = null;
    const clearActiveGeometry = () => {
      activeRouteBizId = null;
      activeGeometryLayer.clearLayers();
    };
    const selectBusinessOnMap = (biz, openPopupFlag) => {
      if (!biz) return;
      if (hasValidGeometry(biz)) {
        activeRouteBizId = biz.id;
        drawActiveGeometryOnLayer(biz, activeGeometryLayer, map);
      } else {
        clearActiveGeometry();
      }
      if (openPopupFlag && markersById[biz.id]) {
        const mk = markersById[biz.id];
        if (clusterGroup.hasLayer && clusterGroup.hasLayer(mk) && typeof clusterGroup.zoomToShowLayer === 'function') {
          clusterGroup.zoomToShowLayer(mk, () => mk.openPopup());
        } else {
          mk.openPopup();
        }
      }
    };

    const effectiveCampMap = opts.allCampaignsBySlug || opts.campaignsBySlug || new Map();
    const effectiveSlugByBizId = (plan && plan.effectiveCampaignSlugByBusinessId) || {};

    const addMarker = (biz, isNormallyIndividual) => {
      const winningSlug = !isCampaignMode ? (effectiveSlugByBizId[biz.id] || null) : null;
      const winningCampaign = winningSlug && typeof effectiveCampMap.get === 'function' ? effectiveCampMap.get(winningSlug) : null;
      const icon = createAppMarkerIcon(biz, { selectedCampaign, winningCampaign });
      const mk = L.marker([biz.lat, biz.lng], { icon }).bindPopup(buildPopupHtml(biz));

      // Recorridos bajo demanda (Punto 4): NUNCA se dibujan inicialmente;
      // se muestran al seleccionar el marcador y se retiran al cerrar o cambiar de selección.
      mk.on('popupopen', () => {
        if (hasValidGeometry(biz)) {
          activeRouteBizId = biz.id;
          drawActiveGeometryOnLayer(biz, activeGeometryLayer, map);
        } else {
          clearActiveGeometry();
        }
      });
      mk.on('popupclose', () => {
        if (activeRouteBizId === biz.id) {
          clearActiveGeometry();
        }
      });

      if (isNormallyIndividual) priorityLayer.addLayer(mk);
      else clusterGroup.addLayer(mk);

      markersById[biz.id] = mk;
      bizById[biz.id] = biz;
      markerRegistry.push({
        bizId: biz.id,
        marker: mk,
        isNormallyIndividual,
        keepVisibleAtDistance: biz.general_map_keep_visible_at_distance === true,
      });
      bounds.push([biz.lat, biz.lng]);
    };

    plan.alwaysVisible.forEach(b => addMarker(b, true));
    plan.clusterable.forEach(b => addMarker(b, false));
    map.addLayer(clusterGroup);

    // Al pulsar fondo del mapa, retirar cualquier recorrido activo
    map.on('click', () => {
      clearActiveGeometry();
    });

    // Densidad adaptativa por zoom + marcadores territoriales representativos de campaña a z <= 11
    // con gestión de colisiones y selector de campañas superpuestas (exacto a MapWebView.tsx)
    const isGeneralUnfiltered = !isCampaignMode && !isDiscoverMode && !opts.sectorActive && (!opts.filter || opts.filter === 'all');
    const territorialSource = Array.isArray(opts.allBusinessesForTerritorial)
      ? opts.allBusinessesForTerritorial
      : [...plan.alwaysVisible, ...plan.clusterable];
    const territorialItems = isGeneralUnfiltered && Array.isArray(opts.allActiveCampaigns)
      ? global.RACore.computeTerritorialCampaignMarkers(territorialSource, opts.allActiveCampaigns, opts.today)
      : [];

    const renderTerritorialAtZoom = () => {
      territorialLayer.clearLayers();
      if (!territorialItems.length) return;
      const pts = territorialItems.map(item => {
        const pt = map.latLngToLayerPoint([item.lat, item.lng]);
        return { item, x: pt.x, y: pt.y, grouped: false };
      });
      const groups = [];
      for (let i = 0; i < pts.length; i++) {
        if (pts[i].grouped) continue;
        pts[i].grouped = true;
        const grp = [pts[i]];
        const q = [pts[i]];
        while (q.length) {
          const cur = q.shift();
          for (let j = 0; j < pts.length; j++) {
            if (pts[j].grouped) continue;
            if (Math.abs(cur.x - pts[j].x) < 36 && Math.abs(cur.y - pts[j].y) < 36) {
              pts[j].grouped = true;
              grp.push(pts[j]);
              q.push(pts[j]);
            }
          }
        }
        groups.push(grp);
      }

      groups.forEach(grp => {
        grp.sort((a, b) => (b.item.priority || 0) - (a.item.priority || 0));
        if (grp.length === 1) {
          const tc = grp[0].item;
          const tMk = L.marker([tc.lat, tc.lng], {
            icon: createTerritorialIcon(tc),
            zIndexOffset: 650 + (tc.priority || 0),
          }).bindPopup(`
            <div class="ra-map-popup">
              <div class="ra-popup-status" style="color:#6d28d9;">Campaña destacada</div>
              <div class="ra-popup-title">${esc(tc.campaign_name)}</div>
              <div class="ra-popup-meta">${tc.participants_count} ubicaciones en esta zona</div>
              <a href="/campana/${encodeURIComponent(tc.campaign_slug)}" class="ra-popup-btn" data-spa-link="true">Abrir campaña →</a>
            </div>
          `);
          territorialLayer.addLayer(tMk);
        } else {
          const chooserPopup = `
            <div class="ra-map-popup">
              <div class="ra-popup-status" style="color:#6d28d9;">${grp.length} campañas en esta zona</div>
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
                ${grp.map(g => `
                  <a href="/campana/${encodeURIComponent(g.item.campaign_slug)}" data-spa-link="true" style="display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid #e2e8f0;border-radius:8px;text-decoration:none;color:#0f172a;background:#f8fafc;">
                    ${g.item.marker_logo_url ? `<img src="${esc(g.item.marker_logo_url)}" alt="" style="width:24px;height:24px;object-fit:contain;flex-shrink:0;" />` : `<span>${esc(g.item.emoji || '🎉')}</span>`}
                    <span style="font-size:12px;font-weight:700;line-height:1.2;">${esc(g.item.campaign_name)}<br><span style="font-size:10px;font-weight:500;color:#64748b;">${g.item.participants_count} puntos</span></span>
                  </a>
                `).join('')}
              </div>
            </div>
          `;
          grp.forEach((g, idx) => {
            const tc = g.item;
            const tMk = L.marker([tc.lat, tc.lng], {
              icon: createTerritorialIcon(tc),
              zIndexOffset: 700 + (grp.length - idx) * 20,
            }).bindPopup(chooserPopup);
            territorialLayer.addLayer(tMk);
          });
        }
      });
    };

    let lastClusteredIndividuals = null;
    let lastTerritorialZoom = -1;
    el.classList.add('ra-map-scaled');

    const applyZoomScaleClass = () => {
      const z = map.getZoom();
      const tier = getZoomTier(z);
      el.classList.remove('ra-zoom-detail', 'ra-zoom-medium', 'ra-zoom-clean', 'ra-zoom-territorial');
      el.classList.add('ra-zoom-' + tier);
    };

    const updateAdaptiveZoomDensity = () => {
      applyZoomScaleClass();
      if (!isGeneralUnfiltered) return;
      const z = map.getZoom();
      const shouldClusterIndividuals = z <= 11;
      if (lastClusteredIndividuals !== shouldClusterIndividuals) {
        lastClusteredIndividuals = shouldClusterIndividuals;
        if (shouldClusterIndividuals) {
          const hiddenAnchors = new Set(territorialItems.filter(t => !t.anchor_keep_visible).map(t => t.anchor_business_id));
          markerRegistry.forEach(item => {
            if (hiddenAnchors.has(item.bizId)) {
              if (priorityLayer.hasLayer(item.marker)) priorityLayer.removeLayer(item.marker);
              if (clusterGroup.hasLayer(item.marker)) clusterGroup.removeLayer(item.marker);
            } else if (item.keepVisibleAtDistance) {
              if (clusterGroup.hasLayer(item.marker)) clusterGroup.removeLayer(item.marker);
              if (!priorityLayer.hasLayer(item.marker)) priorityLayer.addLayer(item.marker);
            } else if (item.isNormallyIndividual) {
              if (priorityLayer.hasLayer(item.marker)) priorityLayer.removeLayer(item.marker);
              if (!clusterGroup.hasLayer(item.marker)) clusterGroup.addLayer(item.marker);
            }
          });
        } else {
          territorialLayer.clearLayers();
          lastTerritorialZoom = -1;
          markerRegistry.forEach(item => {
            if (item.isNormallyIndividual) {
              if (clusterGroup.hasLayer(item.marker)) clusterGroup.removeLayer(item.marker);
              if (!priorityLayer.hasLayer(item.marker)) priorityLayer.addLayer(item.marker);
            } else {
              if (!clusterGroup.hasLayer(item.marker)) clusterGroup.addLayer(item.marker);
            }
          });
        }
      }
      if (shouldClusterIndividuals && lastTerritorialZoom !== z) {
        lastTerritorialZoom = z;
        renderTerritorialAtZoom();
      }
    };

    updateAdaptiveZoomDensity();
    map.on('zoomend', updateAdaptiveZoomDensity);

    if (opts.focalCoord && opts.locMode === 'manual') {
      L.circleMarker([opts.focalCoord.lat, opts.focalCoord.lng], {
        radius: 6.5, fillColor: '#0f8b8d', color: '#ffffff', weight: 2.5, fillOpacity: 0.95,
      }).addTo(priorityLayer).bindPopup('<strong>Zona de búsqueda seleccionada</strong>');
    }

    if (opts.autoFit && bounds.length > 1) {
      map.fitBounds(bounds, { padding: [34, 34], maxZoom: 15 });
    }

    let suppressMoveEndUntil = 0;
    addUserLocateControl(map, {
      locateZoom: 15,
      onBeforeRecenter: () => {
        suppressMoveEndUntil = Date.now() + 1200;
      },
    });

    if (typeof opts.onMoveEnd === 'function') {
      let ready = false;
      setTimeout(() => { ready = true; }, 650);
      map.on('moveend', () => {
        if (!ready) return;
        if (Date.now() < suppressMoveEndUntil) return;
        opts.onMoveEnd(map.getBounds());
      });
    }

    return { map, markersById, plan, selectBusinessOnMap, clearActiveGeometry };
  }

  function renderMiniLocationMap(containerId, biz) {
    if (typeof L === 'undefined' || !biz || !global.RACore.isValidCoord(biz.lat, biz.lng)) return null;
    const map = L.map(containerId, { zoomControl: true, scrollWheelZoom: false }).setView([biz.lat, biz.lng], 15);
    addMapTilerBaseLayers(map, false);
    // En la ficha individual del negocio mostrar SIEMPRE su marcador propio (marca o sector), nunca logo de campaña
    const icon = createAppMarkerIcon(biz, { selectedCampaign: null });
    L.marker([biz.lat, biz.lng], { icon }).addTo(map);
    addUserLocateControl(map, { locateZoom: 15 });
    activeMaps.push(map);
    return map;
  }

  function renderRouteDetailMap(containerId, biz, isModal) {
    if (typeof L === 'undefined' || !biz || !biz.map_geometry) return null;
    const g = biz.map_geometry;
    const pts = g.type === 'LineString'
      ? g.coordinates.map(p => [p[1], p[0]])
      : (g.type === 'Polygon' && g.coordinates[0] ? g.coordinates[0].map(p => [p[1], p[0]]) : []);
    if (!pts.length) return null;

    const map = L.map(containerId, { zoomControl: true }).setView(pts[0], 15);
    addMapTilerBaseLayers(map, true);

    if (g.type === 'LineString') {
      const poly = L.polyline(pts, { color: '#6d28d9', weight: 5, opacity: 0.92 }).addTo(map);
      L.circleMarker(pts[0], { radius: 8, fillColor: '#16a34a', color: '#fff', weight: 2.5, fillOpacity: 1 })
        .addTo(map).bindPopup('<strong>Salida</strong> · ' + esc(biz.name));
      L.circleMarker(pts[pts.length - 1], { radius: 8, fillColor: '#dc2626', color: '#fff', weight: 2.5, fillOpacity: 1 })
        .addTo(map).bindPopup('<strong>Llegada</strong> · ' + esc(biz.name));
      map.fitBounds(poly.getBounds(), { padding: [28, 28] });
    } else {
      const poly = L.polygon(pts, { color: '#6d28d9', weight: 3, fillColor: '#6d28d9', fillOpacity: 0.16 }).addTo(map);
      map.fitBounds(poly.getBounds(), { padding: [28, 28] });
    }

    addUserLocateControl(map, { locateZoom: 15 });

    if (isModal) {
      if (modalMapInstance) { try { modalMapInstance.remove(); } catch (_) {} }
      modalMapInstance = map;
    } else {
      activeMaps.push(map);
    }
    return map;
  }

  function closeModalRouteMap() {
    if (modalMapInstance) {
      try { modalMapInstance.remove(); } catch (_) {}
      modalMapInstance = null;
    }
  }

  global.RAMap = {
    MAPTILER_KEY,
    cleanupMaps,
    setKnownUserPosition,
    createAppMarkerIcon,
    renderMainMap,
    renderMiniLocationMap,
    renderRouteDetailMap,
    closeModalRouteMap,
  };
})(window);
