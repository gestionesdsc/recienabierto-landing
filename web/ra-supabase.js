/**
 * ra-supabase.js
 * Cliente público de solo lectura contra Supabase para la Web App de Recién Abierto.
 * - Usa exclusivamente la clave pública `anon` + políticas RLS existentes.
 * - Reutiliza exactamente las tablas y RPCs públicas de la aplicación móvil.
 * - Cache en memoria + deduplicación single-flight para eficiencia y mínimo consumo.
 * - Sin datos estáticos de maqueta: 100 % fuente viva de producción.
 */
(function (global) {
  'use strict';

  const SUPABASE_URL = 'https://ioghcoouqehcpplhspyd.supabase.co';
  const SUPABASE_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvZ2hjb291cWVoY3BwbGhzcHlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk4NTQ1NDksImV4cCI6MjA3NTQzMDU0OX0.4ynUrBlb1eMZA5gptIxjunfveIwTdVDpSRjeF2mc-g0';

  const STORAGE_BASE = `${SUPABASE_URL}/storage/v1/object/public/business-images/`;
  const FALLBACK_IMG = '/placeholder-recien-abierto.jpg';
  const CACHE_TTL_MS = 180_000; // 3 minutos en memoria de sesión

  const HEADERS = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    Accept: 'application/json',
  };

  let catalogPromise = null;
  let catalogCache = null;
  let catalogFetchedAt = 0;
  const reviewsCache = new Map();
  const detailCache = new Map();

  function resolveImgUrl(u) {
    if (!u || typeof u !== 'string') return null;
    const s = u.trim();
    if (!s) return null;
    if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:') || s.startsWith('/')) {
      return s;
    }
    return STORAGE_BASE + s.replace(/^\/+/, '');
  }

  function extractGallery(b) {
    const urls = [];
    const add = (val) => {
      if (!val) return;
      if (Array.isArray(val)) { val.forEach(add); return; }
      if (typeof val === 'object') { add(val.url || val.uri || val.image_url || val.path); return; }
      if (typeof val === 'string') {
        const t = val.trim();
        if (!t) return;
        if (t.startsWith('[') || t.startsWith('{')) {
          try { add(JSON.parse(t)); return; } catch (_) {}
        }
        const resolved = resolveImgUrl(t);
        if (resolved && !urls.includes(resolved)) urls.push(resolved);
      }
    };
    add(b.image_url);
    add(b.gallery_urls);
    add(b.photos);
    return urls.slice(0, 8);
  }

  async function restGet(pathAndQuery) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, { headers: HEADERS });
    if (!res.ok) {
      throw new Error(`Supabase REST ${res.status} on ${pathAndQuery.split('?')[0]}`);
    }
    return res.json();
  }

  async function rpcPost(fnName, body) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: 'POST',
      headers: { ...HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    if (!res.ok) {
      throw new Error(`Supabase RPC ${res.status} on ${fnName}`);
    }
    return res.json();
  }

  const BIZ_V2_PUBLIC_COLS = [
    'id', 'name', 'description', 'category', 'marker_key',
    'municipality', 'city', 'province', 'address',
    'lat', 'lng', 'phone', 'website', 'instagram',
    'image_url', 'gallery_urls', 'photos',
    'opening_date', 'opening_status', 'opening_date_planned',
    'start_date', 'end_date', 'temp_start', 'temp_end',
    'is_featured', 'is_event', 'is_temporary',
    'status', 'is_active', 'avg_rating', 'reviews_count',
    'campaign_slug', 'campaign_slugs', 'campaign_participations',
    'created_at', 'approved_at',
    'marker_type', 'marker_logo_url', 'brand_marker_enabled',
    'brand_marker_border_color', 'brand_marker_priority',
    'brand_marker_shape', 'brand_marker_width', 'brand_marker_height',
    'brand_marker_logo_scale', 'brand_marker_background_color',
    'map_cluster_mode', 'campaign_map_priority', 'general_map_keep_visible_at_distance',
    'map_geometry_type', 'map_geometry',
  ].join(',');

  const BIZ_PUBLIC_COLS = [
    'id', 'name', 'description', 'category', 'marker_key',
    'municipality', 'city', 'province', 'address',
    'lat', 'lng', 'phone', 'website', 'instagram',
    'image_url', 'gallery_urls', 'photos',
    'opening_date', 'opening_status', 'opening_date_planned',
    'start_date', 'end_date', 'temp_start', 'temp_end',
    'is_featured', 'is_event', 'is_temporary',
    'status', 'is_active', 'avg_rating', 'reviews_count',
    'campaign_slug', 'created_at', 'approved_at',
    'marker_type', 'marker_logo_url', 'brand_marker_enabled',
    'brand_marker_border_color', 'brand_marker_priority',
    'brand_marker_shape', 'brand_marker_width', 'brand_marker_height',
    'brand_marker_logo_scale', 'brand_marker_background_color',
    'map_geometry_type', 'map_geometry',
  ].join(',');

  function normalizeBusinessRecord(b, clubByBizId, slugsByBiz, promoByBizId, todayYmd, ventajasCamp) {
    const C = global.RACore;
    const gallery = extractGallery(b);
    const clubRaw = clubByBizId.get(b.id) || null;
    const promoRaw = promoByBizId.get(b.id) || null;
    const extraSlugs = slugsByBiz.get(b.id) || [];
    const baseSlugs = Array.isArray(b.campaign_slugs) ? b.campaign_slugs : [];
    const hasAnyPromo = !!clubRaw || !!promoRaw;

    const slugSet = new Set([...baseSlugs, ...(b.campaign_slug ? [b.campaign_slug] : []), ...extraSlugs]);
    let participations = Array.isArray(b.campaign_participations) ? [...b.campaign_participations] : [];

    // Paridad exacta con app/contexts/business.tsx: incorporación automática a Ventajas Recién Abierto
    if (hasAnyPromo) {
      slugSet.add('ventajas-recien-abierto');
      if (!participations.some(p => p && p.campaign_slug === 'ventajas-recien-abierto')) {
        participations.push({
          campaign_id: ventajasCamp?.id || 'a153ec8c-6295-4561-bcb7-068da2c54f08',
          campaign_slug: 'ventajas-recien-abierto',
          campaign_name: ventajasCamp?.name || 'Ventajas Recién Abierto',
          campaign_map_priority: typeof ventajasCamp?.priority === 'number' ? ventajasCamp.priority : 98,
          general_map_visibility_mode: ventajasCamp?.general_map_visibility_mode || 'all',
          general_map_marker_mode: ventajasCamp?.general_map_default_marker_mode || 'business_marker',
          campaign_map_marker_mode: ventajasCamp?.campaign_map_default_marker_mode || 'campaign_marker',
          display_order: 0,
        });
      }
    } else {
      slugSet.delete('ventajas-recien-abierto');
      participations = participations.filter(p => p && p.campaign_slug !== 'ventajas-recien-abierto');
    }
    const campaignSlugs = Array.from(slugSet);

    const catKey = C.getEffectiveCategory(b);
    const rec = {
      id: b.id,
      name: C.cleanText(b.name),
      description: C.cleanText(b.description, true),
      category: catKey,
      category_label: C.getCategoryLabel(catKey),
      marker_key: C.getMarkerKey(b),
      sector_label: C.getBizLabel(b),
      emoji: C.getBizEmoji(b),
      municipality: C.normalizeMunicipalityDisplay(b),
      address: C.cleanText(b.address),
      province: C.cleanText(b.province || 'Castellón'),
      lat: b.lat != null ? Number(b.lat) : null,
      lng: b.lng != null ? Number(b.lng) : null,
      phone: b.phone || null,
      website: b.website || null,
      instagram: b.instagram || null,
      image_url: gallery[0] || FALLBACK_IMG,
      gallery,
      opening_date: b.opening_date || null,
      opening_date_planned: b.opening_date_planned || null,
      opening_status: b.opening_status || null,
      start_date: b.start_date || null,
      end_date: b.end_date || null,
      temp_start: b.temp_start || null,
      temp_end: b.temp_end || null,
      is_featured: !!b.is_featured,
      is_event: !!b.is_event,
      is_temporary: !!b.is_temporary,
      avg_rating: b.avg_rating != null ? Number(b.avg_rating) : null,
      reviews_count: b.reviews_count != null ? Number(b.reviews_count) : 0,
      campaign_slug: b.campaign_slug || null,
      campaign_slugs: campaignSlugs,
      campaign_participations: participations,
      campaign_map_priority: b.campaign_map_priority != null ? Number(b.campaign_map_priority) : 0,
      map_cluster_mode: b.map_cluster_mode || 'auto',
      general_map_keep_visible_at_distance: b.general_map_keep_visible_at_distance === true,
      has_active_club_reward: !!clubRaw,
      has_active_promotion: !!promoRaw,
      created_at: b.created_at || null,
      brand_marker_enabled: !!(b.brand_marker_enabled && b.marker_logo_url),
      marker_logo_url: b.brand_marker_enabled && b.marker_logo_url ? resolveImgUrl(b.marker_logo_url) : null,
      brand_marker_shape: ['circle', 'rounded_rect', 'free_logo'].includes(b.brand_marker_shape) ? b.brand_marker_shape : 'circle',
      brand_marker_border_color: b.brand_marker_border_color || null,
      brand_marker_background_color: b.brand_marker_background_color || '#ffffff',
      brand_marker_width: b.brand_marker_width != null ? Number(b.brand_marker_width) : null,
      brand_marker_height: b.brand_marker_height != null ? Number(b.brand_marker_height) : null,
      brand_marker_logo_scale: b.brand_marker_logo_scale != null ? Number(b.brand_marker_logo_scale) : 1.0,
      brand_marker_priority: b.brand_marker_priority != null ? Number(b.brand_marker_priority) : 0,
      map_geometry_type: b.map_geometry_type || 'point',
      map_geometry: b.map_geometry || null,
      promo: promoRaw ? {
        id: promoRaw.id,
        title: C.cleanText(promoRaw.title),
        prize: C.cleanText(promoRaw.prize),
        description: C.cleanText(promoRaw.description || '', true),
        image_url: resolveImgUrl(promoRaw.image_url) || gallery[0] || FALLBACK_IMG,
        starts_at: promoRaw.starts_at || null,
        ends_at: promoRaw.ends_at || null,
      } : null,
      club: clubRaw ? {
        promotion_id: clubRaw.promotion_id,
        reward_title: C.cleanText(clubRaw.reward_title),
        reward_description: C.cleanText(clubRaw.reward_description || '', true),
        action_title: C.cleanText(clubRaw.action_title || ''),
        action_description: C.cleanText(clubRaw.action_description || '', true),
        goal_count: Number(clubRaw.goal_count || 5),
        reward_image_url: resolveImgUrl(clubRaw.reward_image_url) || resolveImgUrl(clubRaw.business_image_url) || gallery[0] || FALLBACK_IMG,
        business_image_url: resolveImgUrl(clubRaw.business_image_url) || gallery[0] || FALLBACK_IMG,
        reach_level: clubRaw.reach_level || 'standard',
        reach_radius_km: Number(clubRaw.reach_radius_km || 25),
        starts_at: clubRaw.starts_at || null,
        ends_at: clubRaw.ends_at || null,
        club_status: clubRaw.club_status || 'active',
        promotion_status: clubRaw.promotion_status || 'active',
        is_discoverable: clubRaw.is_discoverable !== false,
      } : null,
    };

    rec.banner = C.getBannerStatus(rec, todayYmd);
    rec.isSoon = rec.banner.status === 'soon';
    rec.isEvent = rec.banner.status === 'event';
    rec.eligibleHome = C.isEligibleForGeneralHome(rec, todayYmd);
    return rec;
  }

  async function fetchLiveCatalog(force) {
    const now = Date.now();
    if (!force && catalogCache && (now - catalogFetchedAt) < CACHE_TTL_MS) {
      return catalogCache;
    }
    if (!force && catalogPromise) return catalogPromise;

    catalogPromise = (async () => {
      const C = global.RACore;
      const todayYmd = C.getMadridTodayYmd();

      const campCols = [
        'id', 'slug', 'name', 'subtitle', 'description', 'banner_text', 'hero_image_url',
        'map_municipality', 'start_date', 'end_date', 'priority', 'is_active',
        'general_map_visibility_mode', 'map_spotlight_enabled', 'map_spotlight_limit',
        'general_map_spotlight_limit', 'general_map_unselected_mode',
        'general_map_spotlight_group_same_location', 'general_map_keep_visible_at_distance',
        'general_map_default_marker_mode', 'campaign_map_default_marker_mode',
        'general_map_show_state_indicator', 'campaign_map_show_state_indicator',
        'campaign_marker_logo_url', 'campaign_marker_border_color',
        'campaign_marker_shape', 'campaign_marker_badge_text',
      ].join(',');

      const [bizRaw, campRaw, campLinksRaw, publicPromosRaw, clubRes] = await Promise.all([
        restGet(`businesses_v2?select=${encodeURIComponent(BIZ_V2_PUBLIC_COLS)}&is_active=eq.true&status=in.(approved,published)&limit=600`)
          .catch(() => restGet(`businesses?select=${encodeURIComponent(BIZ_PUBLIC_COLS)}&is_active=eq.true&status=in.(approved,published)&limit=600`)),
        restGet(`special_campaigns?select=${encodeURIComponent(campCols)}&is_active=eq.true&order=priority.desc,created_at.desc&limit=50`).catch(() => []),
        restGet(`campaign_businesses?select=campaign_id,business_id,display_order&limit=1200`).catch(() => []),
        rpcPost('get_public_promotions', {}).catch(() =>
          restGet(`promotions?select=id,title,prize,description,image_url,starts_at,ends_at,status,is_active,business_id&is_active=eq.true&order=created_at.desc&limit=30`).catch(() => [])
        ),
        rpcPost('rpc_club_get_user_experience_with_reach', {}).catch(() => rpcPost('rpc_club_get_user_experience', {}).catch(() => ({ items: [] }))),
      ]);

      const clubItems = (clubRes && Array.isArray(clubRes.items)) ? clubRes.items : [];
      const clubByBizId = new Map(clubItems.map(c => [c.business_id, c]));

      const allActiveCampaigns = (campRaw || [])
        .filter(c => c && c.slug && c.is_active !== false)
        .filter(c => {
          if (!c.end_date) return true;
          const endYmd = C.parseCampaignCalendarDate(c.end_date);
          return !endYmd || endYmd >= todayYmd;
        })
        .map(c => {
          const rawLimit = Number(c.map_spotlight_limit);
          const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 10;
          const rawGenLimit = Number(c.general_map_spotlight_limit);
          const genLimit = Number.isFinite(rawGenLimit) && rawGenLimit > 0 ? Math.floor(rawGenLimit) : limit;
          return {
            id: c.id,
            slug: c.slug,
            name: C.cleanText(c.name),
            subtitle: C.cleanText(c.subtitle || c.banner_text || 'Agenda, mapa y participantes actualizados'),
            description: C.cleanText(c.description || c.subtitle || '', true),
            hero_image_url: resolveImgUrl(c.hero_image_url) || FALLBACK_IMG,
            municipality: C.cleanText(c.map_municipality || 'Castellón y provincia'),
            start_date: c.start_date || null,
            end_date: c.end_date || null,
            priority: Number(c.priority || 0),
            is_active: c.is_active !== false,
            general_map_visibility_mode: c.general_map_visibility_mode || (c.map_spotlight_enabled ? 'spotlight' : 'all'),
            map_spotlight_enabled: c.map_spotlight_enabled === true,
            map_spotlight_limit: limit,
            general_map_spotlight_limit: genLimit,
            general_map_unselected_mode: c.general_map_unselected_mode === 'hidden' ? 'hidden' : 'normal',
            general_map_spotlight_group_same_location: c.general_map_spotlight_group_same_location === true,
            general_map_keep_visible_at_distance: c.general_map_keep_visible_at_distance === true,
            general_map_default_marker_mode: c.general_map_default_marker_mode || 'business_marker',
            campaign_map_default_marker_mode: c.campaign_map_default_marker_mode || 'campaign_marker',
            general_map_show_state_indicator: c.general_map_show_state_indicator !== false,
            campaign_map_show_state_indicator: c.campaign_map_show_state_indicator !== false,
            campaign_marker_logo_url: resolveImgUrl(c.campaign_marker_logo_url),
            campaign_marker_border_color: c.campaign_marker_border_color || null,
            campaign_marker_shape: ['circle', 'rounded_rect', 'free_logo'].includes(c.campaign_marker_shape) ? c.campaign_marker_shape : 'circle',
            campaign_marker_badge_text: c.campaign_marker_badge_text || null,
          };
        });

      const ventajasCamp = allActiveCampaigns.find(c => c.slug === 'ventajas-recien-abierto') || null;
      const campaigns = allActiveCampaigns.filter(c => c.slug !== 'ventajas-recien-abierto');

      const campById = new Map((campRaw || []).map(c => [c.id, c]));
      const allCampaignsBySlug = new Map(allActiveCampaigns.map(c => [c.slug, c]));
      const campaignsBySlug = new Map(campaigns.map(c => [c.slug, c]));
      const slugsByBiz = new Map();
      for (const ln of (campLinksRaw || [])) {
        const c = campById.get(ln.campaign_id);
        if (!c || !c.slug) continue;
        if (!slugsByBiz.has(ln.business_id)) slugsByBiz.set(ln.business_id, []);
        const arr = slugsByBiz.get(ln.business_id);
        if (!arr.includes(c.slug)) arr.push(c.slug);
      }

      // Mapa rápido de negocios para resolver imágenes/organizadores de sorteos igual que sorteos/index.html
      const rawBizById = new Map((bizRaw || []).map(b => [b.id, b]));
      const nowMs = Date.now();
      const allPromos = (Array.isArray(publicPromosRaw) ? publicPromosRaw : []).map(p => {
        const linkedBiz = p.business_id ? rawBizById.get(p.business_id) : null;
        let finalImg = p.image_url;
        if ((!finalImg || String(finalImg).includes('sndcdn.com')) && linkedBiz && linkedBiz.image_url) {
          finalImg = linkedBiz.image_url;
        }
        finalImg = resolveImgUrl(finalImg || p.prize_image_url || (linkedBiz && linkedBiz.image_url)) || FALLBACK_IMG;
        let organizer = (linkedBiz && linkedBiz.name) ? C.cleanText(linkedBiz.name) : '';
        if (!organizer && p.title) {
          const m = String(p.title).match(/(?:para|con|en)\s+([A-Za-zÁÉÍÓÚáéíóúñÑ0-9\s·]+)/i);
          if (m && m[1]) organizer = m[1].trim();
        }
        if (!organizer) organizer = 'Recién Abierto';
        const startsMs = p.starts_at ? new Date(p.starts_at).getTime() : null;
        const endsMs = p.ends_at ? new Date(p.ends_at).getTime() : null;
        let bucket = 'ended';
        if (p.is_active === true && (!p.status || p.status === 'active')) {
          if (startsMs && startsMs > nowMs) bucket = 'upcoming';
          else if (!endsMs || endsMs >= nowMs) bucket = 'active';
        }
        return {
          id: p.id,
          title: C.cleanText(p.title || 'Sorteo especial'),
          prize: C.cleanText(p.prize || p.title || ''),
          description: C.cleanText(p.description || p.prize || '', true),
          image_url: finalImg,
          organizer,
          starts_at: p.starts_at || null,
          ends_at: p.ends_at || null,
          status: p.status || 'active',
          is_active: p.is_active === true,
          business_id: p.business_id || null,
          bucket,
        };
      });

      const activePromos = allPromos
        .filter(p => p.bucket === 'active')
        .sort((a, b) => (a.ends_at ? new Date(a.ends_at).getTime() : Infinity) - (b.ends_at ? new Date(b.ends_at).getTime() : Infinity));
      const promoByBizId = new Map(activePromos.filter(p => p.business_id).map(p => [p.business_id, p]));

      const businesses = (bizRaw || []).map(b => normalizeBusinessRecord(b, clubByBizId, slugsByBiz, promoByBizId, todayYmd, ventajasCamp));

      // Garantizar presencia de negocios elegibles del Club RA aunque hayan superado los 12 meses de apertura
      for (const c of clubItems) {
        if (!businesses.some(b => b.id === c.business_id)) {
          const synth = normalizeBusinessRecord({
            id: c.business_id,
            name: c.business_name,
            description: c.reward_description || c.action_description || '',
            category: c.business_category || 'otros',
            municipality: c.business_municipality || c.business_city || 'Castelló de la Plana',
            address: c.business_address || '',
            lat: c.business_lat,
            lng: c.business_lng,
            image_url: c.business_image_url,
            opening_date: c.business_opening_date || null,
            opening_status: 'open',
            is_featured: true,
            campaign_slug: 'ventajas-recien-abierto',
          }, clubByBizId, slugsByBiz, promoByBizId, todayYmd, ventajasCamp);
          businesses.push(synth);
        }
      }

      const byId = new Map(businesses.map(b => [b.id, b]));
      const result = {
        todayYmd,
        fetchedAt: Date.now(),
        businesses,
        byId,
        campaigns,
        allActiveCampaigns,
        campaignsBySlug,
        allCampaignsBySlug,
        promos: activePromos,
        allPromos,
      };
      catalogCache = result;
      catalogFetchedAt = Date.now();
      return result;
    })();

    try {
      return await catalogPromise;
    } finally {
      catalogPromise = null;
    }
  }

  async function fetchBusinessById(id) {
    if (!id) return null;
    const catalog = await fetchLiveCatalog();
    if (catalog.byId.has(id)) return catalog.byId.get(id);
    if (detailCache.has(id)) return detailCache.get(id);

    // Consulta directa para fichas activas fuera del límite inicial (nunca devuelve otro negocio por defecto)
    try {
      const rows = await restGet(`businesses?select=${encodeURIComponent(BIZ_PUBLIC_COLS)}&id=eq.${encodeURIComponent(id)}&is_active=eq.true&status=in.(approved,published)&limit=1`);
      if (!Array.isArray(rows) || rows.length === 0) {
        detailCache.set(id, null);
        return null;
      }
      const norm = normalizeBusinessRecord(rows[0], new Map(), new Map(), new Map(), catalog.todayYmd);
      detailCache.set(id, norm);
      return norm;
    } catch (_) {
      return null;
    }
  }

  async function fetchPublicReviews(businessId) {
    if (!businessId) return [];
    if (reviewsCache.has(businessId)) return reviewsCache.get(businessId);
    try {
      const rows = await restGet(`reviews?select=id,business_id,user_id,rating,comment,created_at&business_id=eq.${encodeURIComponent(businessId)}&order=created_at.desc&limit=50`);
      if (!Array.isArray(rows) || rows.length === 0) {
        reviewsCache.set(businessId, []);
        return [];
      }
      const userIds = Array.from(new Set(rows.map(r => r.user_id).filter(Boolean)));
      let nameMap = new Map();
      if (userIds.length > 0) {
        try {
          const inList = userIds.map(u => encodeURIComponent(u)).join(',');
          const profiles = await restGet(`public_profile_names?select=id,full_name&id=in.(${inList})`);
          if (Array.isArray(profiles)) {
            nameMap = new Map(profiles.map(p => [p.id, p.full_name]));
          }
        } catch (_) {}
      }
      const formatted = rows.map(r => ({
        id: r.id,
        rating: Number(r.rating || 0),
        comment: global.RACore.cleanText(r.comment || '', true),
        created_at: r.created_at,
        author_name: global.RACore.cleanText(nameMap.get(r.user_id) || 'Usuario'),
      }));
      reviewsCache.set(businessId, formatted);
      return formatted;
    } catch (_) {
      return [];
    }
  }

  global.RASupabase = {
    SUPABASE_URL,
    FALLBACK_IMG,
    resolveImgUrl,
    fetchLiveCatalog,
    fetchBusinessById,
    fetchPublicReviews,
  };
})(window);
