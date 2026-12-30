/** First-party, cookieless web audience measurement. No account IDs, raw URLs,
 * referral tokens, search text, location, persistent visitor IDs or app events.
 * A new ephemeral session is created for each document; SPA navigation shares it.
 * Best effort only: analytics never delays or modifies the destination of navigation
 * except retaining non-personal, allowlisted UTM labels on the official download page.
 */
(function (global) {
  'use strict';
  const HOSTS = new Set(['www.recienabierto.com', 'recienabierto.com']);
  const API = 'https://ioghcoouqehcpplhspyd.supabase.co/rest/v1/rpc/track_web_event';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvZ2hjb291cWVoY3BwbGhzcHlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk4NTQ1NDksImV4cCI6MjA3NTQzMDU0OX0.4ynUrBlb1eMZA5gptIxjunfveIwTdVDpSRjeF2mc-g0';
  const PREF = 'ra_web_analytics_disabled_v1';
  const KINDS = new Set(['home','new_openings','upcoming','club','plans','map','campaign','business','event','raffles','raffle','discover','municipality','download','not_found']);
  const ACTIONS = new Set(['app_cta_click','download_click','store_click','store_redirect','open_app_click','directions_click','phone_click','website_click','instagram_click','share_click','route_expand','map_locate_click','search_submit','club_conditions_open','raffle_cta_click','route_filter_click']);
  const DETAILS = new Set(['header','home','soon','soon-detail','follow-biz','club','club-biz','sorteos','plans','campaign','event-detail','google-play','app-store','route','other']);
  const SOURCES = new Set(['direct','mediterraneo','instagram','facebook','google','whatsapp','bing','tiktok','linkedin','qr','external','other','internal','qa_internal']);
  const MEDIA = new Set(['direct','referral','social','organic','email','qr','cpc','paid_social','newsletter','other','internal']);
  const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const SLUG = /^[a-z0-9][a-z0-9_-]{0,99}$/;
  let localDisabled = false, started = false, session = null, lastView = null, current = null, previous = null;
  const doc = global.document;
  const nav = global.navigator || {};
  const params = new URLSearchParams(global.location.search || '');
  const referral = params.has('ref') || params.has('rid');
  const supported = HOSTS.has(global.location.hostname) && global.location.protocol === 'https:' && !referral && !/bot|crawler|spider|preview|facebookexternalhit|slurp|headless/i.test(nav.userAgent || '');
  const privateSignal = nav.globalPrivacyControl === true || nav.doNotTrack === '1' || global.doNotTrack === '1';
  try { localDisabled = global.localStorage.getItem(PREF) === '1'; } catch (_) {}
  function uuid() {
    try {
      if (global.crypto.randomUUID) return global.crypto.randomUUID();
      const a = global.crypto.getRandomValues(new Uint8Array(16)); a[6] = (a[6]&15)|64; a[8] = (a[8]&63)|128;
      const h = Array.from(a, b => b.toString(16).padStart(2,'0')).join('');
      return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
    } catch (_) { return null; }
  }
  function enabled() { return supported && !privateSignal && !localDisabled; }
  function refFor(kind, ref) {
    if (typeof ref !== 'string') return null;
    const v = ref.toLowerCase();
    if (['business','event','raffle'].includes(kind)) return UUID.test(v) ? v : null;
    if (['campaign','discover','municipality'].includes(kind)) return SLUG.test(v) ? v : null;
    return null;
  }
  function route(kind, ref) { return {kind: KINDS.has(kind) ? kind : 'not_found', ref: refFor(kind,ref)}; }
  function inferRoute() {
    const p = (global.location.pathname || '/').replace(/\/+$/, '') || '/';
    const staticRoutes = {'/':'home','/index.html':'home','/nuevas-aperturas':'new_openings','/proximas-aperturas':'upcoming','/club':'club','/eventos':'plans','/mapa':'map','/explorar':'map','/descargar':'download','/descargar/index.html':'download','/sorteos':'raffles','/sorteo':'raffles','/sorteos/index.html':'raffles'};
    if (staticRoutes[p]) {
      if (staticRoutes[p] === 'raffles') { const id=params.get('promo')||params.get('id'); if (id && UUID.test(id)) return route('raffle',id); }
      return route(staticRoutes[p]);
    }
    const m = p.match(/^\/(negocio|campana|sorteos?|descubrir|municipio)\/([^/]+)$/i);
    if (m) { const kind = {negocio:'business',campana:'campaign',sorteo:'raffle',sorteos:'raffle',descubrir:'discover',municipio:'municipality'}[m[1].toLowerCase()]; return route(kind,m[2]); }
    return route('not_found');
  }
  function attribution() {
    const explicit = (params.get('utm_source') || '').toLowerCase().trim().replace(/\s+/g,'-');
    const aliases = {elperiodicomediterraneo:'mediterraneo','el-periodico-mediterraneo':'mediterraneo',periodicomediterraneo:'mediterraneo',ig:'instagram',fb:'facebook',wa:'whatsapp'};
    let source = aliases[explicit] || explicit;
    let medium = (params.get('utm_medium') || '').toLowerCase().trim().replace(/-/g,'_');
    if (!source) {
      let host = '';
      try { host = new URL(doc.referrer).hostname.toLowerCase(); } catch (_) {}
      const is = d => host === d || host.endsWith('.'+d);
      if (!host) source='direct';
      else if (HOSTS.has(host)) source='internal';
      else if (is('elperiodicomediterraneo.com') || is('periodicomediterraneo.com')) source='mediterraneo';
      else if (is('instagram.com')) source='instagram';
      else if (is('facebook.com') || is('fb.com')) source='facebook';
      else if (is('whatsapp.com')) source='whatsapp';
      else if (/^(?:[a-z0-9-]+\.)*google\.[a-z.]+$/.test(host)) source='google';
      else if (is('bing.com')) source='bing';
      else if (is('tiktok.com')) source='tiktok';
      else if (is('linkedin.com')) source='linkedin';
      else source='external';
    }
    if (!SOURCES.has(source)) source='other';
    if (!MEDIA.has(medium)) medium = source==='direct'?'direct':source==='internal'?'internal':source==='qr'?'qr':['instagram','facebook','whatsapp','tiktok','linkedin'].includes(source)?'social':['google','bing'].includes(source)?'organic':'referral';
    let campaign=(params.get('utm_campaign')||'').trim().toLowerCase().replace(/_/g,'-');
    if (!SLUG.test(campaign)) campaign=null;
    return {source,medium,utm_campaign:campaign};
  }
  const entry = attribution();
  current = inferRoute();
  function send(name, page, detail, previousPage) {
    if (!enabled() || !session) return;
    const eventId = uuid(); if (!eventId) return;
    const payload={event_id:eventId,session_id:session,event_name:name,page_kind:page.kind,entity_ref:page.ref,...entry,detail:DETAILS.has(detail)?detail:null,previous_kind:previousPage?.kind||null,previous_ref:previousPage?.ref||null};
    // Never block a navigation or surface a network error to the visitor.
    try {
      Promise.resolve(global.fetch(API,{method:'POST',credentials:'omit',keepalive:true,referrerPolicy:'no-referrer',headers:{apikey:ANON,Authorization:'Bearer '+ANON,'Content-Type':'application/json'},body:JSON.stringify({p_event:payload})})).catch(()=>{});
    } catch (_) {}
  }
  function start() {
    if (started || !enabled()) return;
    session=uuid(); if (!session) return;
    started=true; send('session_start',current,null,null);
  }
  function view(kind, ref) {
    const next=route(kind,ref);
    // No entity detail is fabricated from an unknown URL.
    if (['campaign','business','event','raffle'].includes(next.kind) && !next.ref) return;
    current=next;
    if (!enabled()) return;
    start();
    const key=next.kind+':'+(next.ref||'');
    if (key===lastView) return;
    send('page_view',next,null,previous);
    lastView=key; previous=next;
  }
  function action(name, detail, page) {
    if (!ACTIONS.has(name) || !enabled()) return;
    start(); send(name,page?route(page.kind,page.ref):current,detail,null);
  }
  function preserveDownloadAttribution(a) {
    // No identifier in links: only known source/medium and public campaign label.
    try {
      const u=new URL(a.getAttribute('href'),global.location.origin);
      if (u.origin!==global.location.origin || !/^\/descargar\/?$/.test(u.pathname) || ['direct','internal','other'].includes(entry.source)) return;
      if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source',entry.source);
      if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium',entry.medium);
      if (entry.utm_campaign && !u.searchParams.has('utm_campaign')) u.searchParams.set('utm_campaign',entry.utm_campaign);
      a.setAttribute('href',u.pathname+u.search+u.hash);
    } catch (_) {}
  }
  function bind() {
    doc.addEventListener('click', e=>{
      try {
        const t=e.target?.closest?.('a,button,[data-ra-analytics],[data-app-cta],[data-open-promo]'); if (!t) return;
        if(t.hasAttribute('data-ra-analytics-preference')) { setDisabled(t.getAttribute('data-ra-analytics-preference')==='off'); return; }
        if (!enabled()) return;
        const a=t.closest?.('a[href]');
        if(a) preserveDownloadAttribution(a);
        if(t.hasAttribute('data-app-cta')) { action('app_cta_click',t.getAttribute('data-app-cta')); return; }
        if(t.hasAttribute('data-open-promo')) { action('raffle_cta_click',null,{kind:'raffle',ref:t.getAttribute('data-open-promo')}); return; }
        if(t.hasAttribute('data-club-cond')) { action('club_conditions_open',null,{kind:'business',ref:t.getAttribute('data-club-cond')}); return; }
        const marked=t.getAttribute('data-ra-analytics');
        if(marked && ACTIONS.has(marked)) { action(marked); return; }
        if(t.id==='shareDetailBtn'||t.id==='shareCampBtn') { action('share_click'); return; }
        if(t.id==='expandRouteMapBtn') { action('route_expand','route'); return; }
        if(t.classList.contains('ra-locate-btn') || ['gpsQuickBtn','modalGpsBtn'].includes(t.id)) { action('map_locate_click'); return; }
        if(t.getAttribute('data-camp-filter')==='routes') { action('route_filter_click','route'); return; }
        if (!a) return;
        const href=a.getAttribute('href')||'';
        if (/^recienabierto:\/\//i.test(href)) { action('open_app_click'); return; }
        if (/^itms-apps:\/\//i.test(href)) { action('store_click','app-store'); return; }
        let u; try {u=new URL(href,global.location.origin);} catch(_){return;}
        if(u.hostname==='play.google.com'&&u.searchParams.get('id')==='com.recienabierto.recienabierto') action('store_click','google-play');
        else if(u.hostname==='apps.apple.com'&&u.pathname.includes('id6766087032')) action('store_click','app-store');
        else if(u.origin===global.location.origin&&/^\/descargar\/?$/.test(u.pathname)) action('download_click');
      } catch (_) {}
    },true);
    doc.addEventListener('submit',e=>{ if(e.target?.id==='globalSearchForm') action('search_submit'); },true);
  }
  function updatePreference() {
    const el=doc.getElementById('raWebAnalyticsStatus');
    if(el) el.textContent=privateSignal?'Desactivada por las preferencias de privacidad de tu navegador.':localDisabled?'Medición desactivada.':'Medición de audiencia activa.';
  }
  function setDisabled(value) {
    localDisabled=!!value;
    try { if(localDisabled) global.localStorage.setItem(PREF,'1'); else global.localStorage.removeItem(PREF); } catch(_){}
    if(localDisabled) {started=false;session=null;lastView=null;previous=null;}
    else if(enabled()) {view(current.kind,current.ref);}
    updatePreference();
  }
  global.RAWebAnalytics={view,action,start,setDisabled,updatePreference};
  bind();
  if(doc.readyState==='loading') doc.addEventListener('DOMContentLoaded',()=>{start();updatePreference();},{once:true});
  else {start();updatePreference();}
})(window);
