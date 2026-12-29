/**
 * tools/test-campaign-og-edge.mjs
 * Suite completa de verificación local para campaign-og-preview (sin despliegues en Netlify
 * ni escrituras en Supabase).
 *
 * Ejecutar con:
 *   node --use-system-ca tools/test-campaign-og-edge.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import {
  CampaignCatalogStore,
  CORPORATE_OG_IMAGE,
  SITE_ORIGIN,
  evaluateCampaignAvailability,
  getMadridDateString,
  handleCampaignRequest,
  parseCampaignPath,
} from '../netlify/edge-functions/lib/campaign-og-core.ts';

let passed = 0;
let failed = 0;
const report = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
    report.push({ name, status: 'PASS' });
    console.log(`✅ [PASS] ${name}`);
  } catch (err) {
    failed++;
    report.push({ name, status: 'FAIL', error: err.message });
    console.error(`❌ [FAIL] ${name}\n   -> ${err.message}`);
  }
}

function countMeta(html, attrName, attrVal) {
  const re = new RegExp(`<meta\\s+[^>]*${attrName}=["']${attrVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>`, 'gi');
  return (html.match(re) || []).length;
}

function getMetaContent(html, attrName, attrVal) {
  const re = new RegExp(`<meta\\s+[^>]*${attrName}=["']${attrVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*content=["']([^"']*)["'][^>]*>`, 'i');
  const m = html.match(re);
  return m ? m[1] : null;
}

function mockCatalogFetch(rows, counter = { count: 0 }, status = 200) {
  return async (url) => {
    counter.count++;
    if (status !== 200) {
      return new Response('Internal Server Error', { status });
    }
    return new Response(JSON.stringify(rows), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
}

const SAMPLE_CAMPAIGNS = [
  {
    slug: 'concurso-escaparates-navidad-castellon-2026',
    name: 'Concurso de Escaparates de Navidad de Castellón',
    subtitle: 'Del 30 nov al 30 dic',
    description: 'Recorre Castelló y el Grau y encuentra los escaparates navideños.',
    banner_text: 'Tus tiendas más guapas, en Navidad',
    hero_image_url: 'https://ioghcoouqehcpplhspyd.supabase.co/storage/v1/object/public/business-images/campaigns/escaparates-castellon-2026/portada-og-202612.jpg',
    is_active: true,
    start_date: '2026-11-29T23:00:00+00:00',
    end_date: '2026-12-30T22:59:59+00:00',
  },
  {
    slug: 'san-silvestres-castellon-2026',
    name: 'San Silvestres de Castellón 2026',
    subtitle: 'Carreras populares',
    description: 'Mapa provincial de carreras populares.',
    banner_text: 'Corre la última del año',
    hero_image_url: 'https://ioghcoouqehcpplhspyd.supabase.co/storage/v1/object/public/business-images/campaigns/san-silvestres-castellon-2026/cover-20261213.jpg',
    is_active: true,
    start_date: '2026-12-12T23:00:00+00:00',
    end_date: '2026-12-31T22:59:59+00:00',
  },
  {
    slug: 'ventajas-recien-abierto',
    name: 'Ventajas Recién Abierto',
    banner_text: 'Sorteos y promociones exclusivas del Club Recién Abierto',
    hero_image_url: 'https://www.recienabierto.com/assets/campanas/ventajas-recien-abierto.jpg',
    is_active: true,
    start_date: '2026-10-09T16:23:52+00:00',
    end_date: null, // Evergreen sin end_date
  },
  {
    slug: 'campana-futura-2027',
    name: 'Feria de Primavera 2027',
    banner_text: 'Próximamente en Castellón',
    hero_image_url: 'https://www.recienabierto.com/og-recien-abierto.jpg',
    is_active: true,
    start_date: '2027-03-01T00:00:00+00:00',
    end_date: '2027-03-15T22:59:59+00:00',
  },
  {
    slug: 'campana-caducada-ayer',
    name: 'Feria Finalizada Ayer',
    banner_text: 'Ya terminó',
    hero_image_url: 'https://www.recienabierto.com/og-recien-abierto.jpg',
    is_active: true, // Aún is_active=true antes de que corra el cron horario
    start_date: '2026-12-01T00:00:00+00:00',
    end_date: '2026-12-12T22:59:59+00:00', // 12 dic 23:59:59 Europe/Madrid
  },
  {
    slug: 'campana-xss-test',
    name: 'Campaña "><script>alert(1)</script>',
    banner_text: 'Texto con "comillas" & <tags>',
    hero_image_url: 'https://www.recienabierto.com/og-recien-abierto.jpg',
    is_active: true,
    start_date: '2026-12-01T00:00:00+00:00',
    end_date: '2026-12-31T22:59:59+00:00',
  },
];

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const WEB_APP_SHELL = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');

const BASE_NOW = new Date('2026-12-13T16:00:00Z').getTime(); // 13 dic 2026 17:00 Europe/Madrid

console.log('=== SUITE LOCAL DE PRUEBAS: campaign-og-preview ===\n');

// 1. Parseo de rutas y exclusiones
await test('T01: Rutas ajenas (/negocio/*, /sorteos/*, /) y assets estáticos se delegan (return null)', async () => {
  const store = new CampaignCatalogStore();
  for (const p of ['/', '/negocio/123', '/sorteos/abc', '/sorteos', '/assets/img.jpg', '/.well-known/assetlinks.json', '/campana/imagen.png']) {
    const res = await handleCampaignRequest(new Request(`${SITE_ORIGIN}${p}`), { catalogStore: store });
    assert.equal(res, null, `Ruta ${p} debió delegarse`);
  }
});

// 2. Campaña activa con ?src=share (enlace real de app móvil) -> Web App V2.1 + OG completo
await test('T02: Campaña activa con ?src=share -> 200 OK Web App V2.1 (sin puente antiguo), OG completo, JSON-LD, caché CDN manual y Netlify-Vary', async () => {
  const store = new CampaignCatalogStore();
  const counter = { count: 0 };
  const req = new Request(`${SITE_ORIGIN}/campana/concurso-escaparates-navidad-castellon-2026?src=share&utm_source=whatsapp`, {
    headers: { 'User-Agent': 'WhatsApp/2.23.20.0' },
  });
  const res = await handleCampaignRequest(req, {
    fetchImpl: mockCatalogFetch(SAMPLE_CAMPAIGNS, counter),
    webAppShellHtml: WEB_APP_SHELL,
    now: () => BASE_NOW,
    catalogStore: store,
  });

  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Netlify-CDN-Cache-Control'), 'public, max-age=150, stale-while-revalidate=30');
  assert.equal(res.headers.get('Netlify-Vary'), 'query=ref|rid,header=Accept-Encoding');
  assert.equal(res.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate');

  const html = await res.text();
  assert.equal(countMeta(html, 'property', 'og:image'), 1, 'No debe duplicar og:image');
  assert.equal(countMeta(html, 'property', 'og:title'), 1, 'No debe duplicar og:title');
  assert.equal(countMeta(html, 'name', 'twitter:image'), 1, 'No debe duplicar twitter:image');
  assert.equal(getMetaContent(html, 'property', 'og:title'), 'Concurso de Escaparates de Navidad de Castellón');
  assert.equal(getMetaContent(html, 'property', 'og:description'), 'Tus tiendas más guapas, en Navidad');
  assert.equal(getMetaContent(html, 'property', 'og:url'), 'https://www.recienabierto.com/campana/concurso-escaparates-navidad-castellon-2026');
  assert.equal(getMetaContent(html, 'property', 'og:image:type'), 'image/jpeg');
  assert.equal(getMetaContent(html, 'name', 'robots'), 'index, follow');
  // No debe inventar dimensiones 1200x630 si no es el fallback corporativo
  assert.equal(countMeta(html, 'property', 'og:image:width'), 0);
  // Debe servir la Web App V2.1 (NO la antigua pantalla puente) con JSON-LD EventSeries
  assert.ok(html.includes('id="appRoot"'), 'Debe servir la carcasa Web App V2.1');
  assert.ok(html.includes('ra-app.js'), 'Debe cargar ra-app.js');
  assert.ok(html.includes('"@type":"EventSeries"'), 'Debe incluir JSON-LD EventSeries');
  assert.ok(!html.includes('id="desktop-state"'), 'No debe servir la antigua pantalla puente de descarga');
  assert.equal(counter.count, 1);
});

// 3. Campaña nueva sin página estática + variantes con barra final y /campaña/
await test('T03: Campaña nueva (sin estática), barra final (/slug/) y variante /campaña/ -> 200 OK con canonical limpio', async () => {
  const store = new CampaignCatalogStore();
  const counter = { count: 0 };
  const fetchMock = mockCatalogFetch(SAMPLE_CAMPAIGNS, counter);

  for (const pathVariant of [
    '/campana/san-silvestres-castellon-2026',
    '/campana/san-silvestres-castellon-2026/',
    '/campa%C3%B1a/san-silvestres-castellon-2026?src=share',
  ]) {
    const res = await handleCampaignRequest(new Request(`${SITE_ORIGIN}${pathVariant}`), {
      fetchImpl: fetchMock,
      now: () => BASE_NOW,
      catalogStore: store,
    });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.equal(getMetaContent(html, 'property', 'og:title'), 'San Silvestres de Castellón 2026');
    assert.equal(getMetaContent(html, 'property', 'og:url'), 'https://www.recienabierto.com/campana/san-silvestres-castellon-2026');
  }
  // Las 3 peticiones deben haber reutilizado el mismo snapshot en memoria (1 sola llamada a Supabase)
  assert.equal(counter.count, 1);
});

// 4. Campaña permanente (end_date = null) y campaña futura (start_date > now)
await test('T04: Campañas permanentes (end_date=null) y próximas (start_date futura) -> 200 OK', async () => {
  const store = new CampaignCatalogStore();
  const fetchMock = mockCatalogFetch(SAMPLE_CAMPAIGNS);

  const resEvergreen = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/ventajas-recien-abierto`), {
    fetchImpl: fetchMock,
    now: () => BASE_NOW,
    catalogStore: store,
  });
  assert.equal(resEvergreen.status, 200);

  const resFuture = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/campana-futura-2027`), {
    fetchImpl: fetchMock,
    now: () => BASE_NOW,
    catalogStore: store,
  });
  assert.equal(resFuture.status, 200);
});

// 5. Zona horaria Europe/Madrid exacta en frontera de medianoche
await test('T05: Frontera de medianoche en Europe/Madrid (23:30 UTC = día siguiente 00:30 CET)', async () => {
  const camp = {
    slug: 'limite-hoy',
    name: 'Campaña fin hoy',
    is_active: true,
    end_date: '2026-12-13T22:59:59+00:00', // 13 dic 23:59:59 CET
  };
  // 13 dic 22:30 UTC = 13 dic 23:30 CET -> aún activa
  assert.equal(getMadridDateString('2026-12-13T22:30:00Z'), '2026-12-13');
  assert.equal(evaluateCampaignAvailability(camp, new Date('2026-12-13T22:30:00Z').getTime()), 'active');

  // 13 dic 23:30 UTC = 14 dic 00:30 CET -> YA CADUCADA en Madrid aunque en UTC siga siendo día 13
  assert.equal(getMadridDateString('2026-12-13T23:30:00Z'), '2026-12-14');
  assert.equal(evaluateCampaignAvailability(camp, new Date('2026-12-13T23:30:00Z').getTime()), 'expired');
});

// 6. Campaña caducada -> 410 Gone (sin Soft 404) dentro de Web App V2.1
await test('T06: Campaña caducada (end_date < hoy Europe/Madrid) -> 410 Gone + noindex + Web App navegable', async () => {
  const store = new CampaignCatalogStore();
  const res = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/campana-caducada-ayer`), {
    fetchImpl: mockCatalogFetch(SAMPLE_CAMPAIGNS),
    webAppShellHtml: WEB_APP_SHELL,
    now: () => BASE_NOW,
    catalogStore: store,
  });
  assert.equal(res.status, 410);
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  const html = await res.text();
  assert.equal(getMetaContent(html, 'name', 'robots'), 'noindex, nofollow');
  assert.match(html, /Campaña finalizada/i);
  assert.ok(html.includes('id="appRoot"'));
});

// 7. Campaña inexistente y slugs inválidos -> 404 Not Found (sin Soft 404)
await test('T07: Campaña inexistente y slugs malformados -> 404 Not Found + noindex (0 llamadas DB en slug inválido)', async () => {
  const store = new CampaignCatalogStore();
  const counter = { count: 0 };
  const fetchMock = mockCatalogFetch(SAMPLE_CAMPAIGNS, counter);

  // Slugs malformados: 0 llamadas a Supabase
  for (const bad of ['/campana/slug_con_guion_bajo', '/campana/a/b/c', '/campana/' + 'a'.repeat(130), '/campana/foo%20bar']) {
    const r = await handleCampaignRequest(new Request(`${SITE_ORIGIN}${bad}`), {
      fetchImpl: fetchMock,
      now: () => BASE_NOW,
      catalogStore: store,
    });
    assert.equal(r.status, 404, `Esperado 404 para ${bad}`);
    assert.equal(r.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  }
  assert.equal(counter.count, 0, 'Slugs inválidos no deben consultar Supabase');

  // Slug con formato válido pero inexistente: 404 + caché negativa breve 60s
  const rMissing = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/esta-campana-no-existe`), {
    fetchImpl: fetchMock,
    now: () => BASE_NOW,
    catalogStore: store,
  });
  assert.equal(rMissing.status, 404);
  assert.equal(rMissing.headers.get('Netlify-CDN-Cache-Control'), 'public, max-age=60');
  assert.equal(rMissing.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(counter.count, 1);
});

// 8. Protección anti-abuso: flood de 200 slugs aleatorios válidos
await test('T08: Flood de 200 slugs aleatorios válidos -> acotado a 1 consulta a Supabase (O(1) anti-abuso)', async () => {
  const store = new CampaignCatalogStore();
  const counter = { count: 0 };
  const fetchMock = mockCatalogFetch(SAMPLE_CAMPAIGNS, counter);

  for (let i = 0; i < 200; i++) {
    const res = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/random-attack-slug-${i}`), {
      fetchImpl: fetchMock,
      now: () => BASE_NOW + i * 50, // 200 requests en 10 segundos
      catalogStore: store,
    });
    assert.equal(res.status, 404);
  }
  assert.equal(counter.count, 1, `Debió hacer exactamente 1 llamada a Supabase, hizo ${counter.count}`);

  // Tras 31 segundos (cooldown expirado), una campaña recién creada SÍ se descubre en 1 solo refresco
  const updatedRows = [
    ...SAMPLE_CAMPAIGNS,
    {
      slug: 'nueva-recien-publicada',
      name: 'Nueva Recién Publicada',
      banner_text: 'Disponible al instante',
      hero_image_url: 'https://www.recienabierto.com/og-recien-abierto.jpg',
      is_active: true,
      end_date: '2026-12-31T22:59:59+00:00',
    },
  ];
  const resNew = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/nueva-recien-publicada`), {
    fetchImpl: mockCatalogFetch(updatedRows, counter),
    now: () => BASE_NOW + 31_000,
    catalogStore: store,
  });
  assert.equal(resNew.status, 200);
  assert.equal(counter.count, 2);
});

// 9. Deduplicación single-flight bajo concurrencia
await test('T09: 20 peticiones simultáneas en arranque en frío -> 1 sola llamada a Supabase (single-flight)', async () => {
  const store = new CampaignCatalogStore();
  let calls = 0;
  const slowFetch = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 40));
    return new Response(JSON.stringify(SAMPLE_CAMPAIGNS), { status: 200 });
  };
  const results = await Promise.all(
    Array.from({ length: 20 }, () =>
      handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026`), {
        fetchImpl: slowFetch,
        now: () => BASE_NOW,
        catalogStore: store,
      })
    )
  );
  assert.equal(calls, 1, `Esperada 1 llamada single-flight, hubo ${calls}`);
  for (const r of results) assert.equal(r.status, 200);
});

// 10. Actualización de portada y desactivación sin nuevo deploy
await test('T10: Cambio de portada y desactivación de campaña se reflejan tras TTL sin despliegue', async () => {
  const store = new CampaignCatalogStore();
  let rows = [...SAMPLE_CAMPAIGNS];
  const dynamicFetch = async () => new Response(JSON.stringify(rows), { status: 200 });

  const r1 = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026`), {
    fetchImpl: dynamicFetch,
    now: () => BASE_NOW,
    catalogStore: store,
  });
  assert.equal(r1.status, 200);

  // Actualizamos portada en "DB" y avanzamos 121s (> CATALOG_TTL_MS)
  rows = rows.map((c) =>
    c.slug === 'san-silvestres-castellon-2026'
      ? { ...c, hero_image_url: 'https://www.recienabierto.com/assets/nueva-portada-v2.jpg' }
      : c
  );
  const r2 = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026`), {
    fetchImpl: dynamicFetch,
    now: () => BASE_NOW + 121_000,
    catalogStore: store,
  });
  assert.equal(r2.status, 200);
  const html2 = await r2.text();
  assert.equal(getMetaContent(html2, 'property', 'og:image'), 'https://www.recienabierto.com/assets/nueva-portada-v2.jpg');

  // Ahora desactivamos la campaña (RLS deja de devolverla) y avanzamos otros 121s
  rows = rows.filter((c) => c.slug !== 'san-silvestres-castellon-2026');
  const r3 = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026`), {
    fetchImpl: dynamicFetch,
    now: () => BASE_NOW + 242_000,
    catalogStore: store,
  });
  assert.equal(r3.status, 404);
});

// 11. Fallo temporal de Supabase (500 / timeout): crawler vs navegador humano + stale fallback
await test('T11: Error Supabase sin caché -> 503 no-store para WhatsApp/crawlers y 200 no-store funcional para humanos', async () => {
  const store = new CampaignCatalogStore();
  const failFetch = mockCatalogFetch([], { count: 0 }, 500);

  const resWhatsApp = await handleCampaignRequest(
    new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026`, {
      headers: { 'User-Agent': 'WhatsApp/2.23.20.0' },
    }),
    { fetchImpl: failFetch, now: () => BASE_NOW, catalogStore: store }
  );
  assert.equal(resWhatsApp.status, 503);
  assert.equal(resWhatsApp.headers.get('Retry-After'), '30');
  assert.equal(resWhatsApp.headers.get('Cache-Control'), 'no-store, no-cache, must-revalidate');
  assert.equal(resWhatsApp.headers.get('Netlify-CDN-Cache-Control'), 'no-store');
  assert.equal(resWhatsApp.headers.get('Vary'), 'User-Agent');

  const resHuman = await handleCampaignRequest(
    new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026?src=share`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
    }),
    { fetchImpl: failFetch, webAppShellHtml: WEB_APP_SHELL, now: () => BASE_NOW, catalogStore: store }
  );
  assert.equal(resHuman.status, 200);
  assert.equal(resHuman.headers.get('Cache-Control'), 'no-store, no-cache, must-revalidate');
  assert.equal(resHuman.headers.get('Netlify-CDN-Cache-Control'), 'no-store');
  assert.equal(resHuman.headers.get('Vary'), 'User-Agent');
  const htmlHuman = await resHuman.text();
  assert.ok(htmlHuman.includes('id="appRoot"'));
});

await test('T12: Error Supabase CON caché stale (<=4 min) -> sirve campaña conocida (max-age=30); >4 min rechaza stale', async () => {
  const store = new CampaignCatalogStore();
  await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026`), {
    fetchImpl: mockCatalogFetch(SAMPLE_CAMPAIGNS),
    webAppShellHtml: WEB_APP_SHELL,
    now: () => BASE_NOW,
    catalogStore: store,
  });

  // 3 minutos después (<= 4 min) Supabase devuelve 500 -> sirve respaldo stale breve (30 s)
  const resStale = await handleCampaignRequest(
    new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026`, {
      headers: { 'User-Agent': 'WhatsApp/2.23.20.0' },
    }),
    { fetchImpl: mockCatalogFetch([], { count: 0 }, 500), webAppShellHtml: WEB_APP_SHELL, now: () => BASE_NOW + 180_000, catalogStore: store }
  );
  assert.equal(resStale.status, 200);
  assert.equal(resStale.headers.get('X-Campaign-OG-Source'), 'stale_fallback_webapp');
  assert.equal(resStale.headers.get('Netlify-CDN-Cache-Control'), 'public, max-age=30');

  // 4 min 10 s después (> 4 min) con Supabase caído -> NO usa snapshot obsoleto (evita exponer desactivadas)
  const resTooOld = await handleCampaignRequest(
    new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026`, {
      headers: { 'User-Agent': 'WhatsApp/2.23.20.0' },
    }),
    { fetchImpl: mockCatalogFetch([], { count: 0 }, 500), now: () => BASE_NOW + 250_000, catalogStore: store }
  );
  assert.equal(resTooOld.status, 503);
  assert.equal(resTooOld.headers.get('Netlify-CDN-Cache-Control'), 'no-store');
});

// 13. Raíz /campana/ y seguridad XSS
await test('T13: Raíz /campana/ -> 200 OK corporativo 1200x630; sanitización XSS estricta en título/descripción', async () => {
  const store = new CampaignCatalogStore();
  const rRoot = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/`), {
    fetchImpl: mockCatalogFetch(SAMPLE_CAMPAIGNS),
    now: () => BASE_NOW,
    catalogStore: store,
  });
  assert.equal(rRoot.status, 200);
  const rootHtml = await rRoot.text();
  assert.equal(getMetaContent(rootHtml, 'property', 'og:image'), CORPORATE_OG_IMAGE);
  assert.equal(getMetaContent(rootHtml, 'property', 'og:image:width'), '1200');
  assert.equal(getMetaContent(rootHtml, 'property', 'og:image:height'), '630');

  const rXss = await handleCampaignRequest(new Request(`${SITE_ORIGIN}/campana/campana-xss-test`), {
    fetchImpl: mockCatalogFetch(SAMPLE_CAMPAIGNS),
    now: () => BASE_NOW,
    catalogStore: store,
  });
  const xssHtml = await rXss.text();
  assert.ok(!xssHtml.includes('<script>alert(1)</script>'), 'XSS no escapado!');
  assert.ok(xssHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});

// 14. Prueba de integración REAL (solo lectura) contra Supabase en vivo
await test('T14: Integración REAL (solo lectura) contra Supabase en vivo para san-silvestres y escaparates', async () => {
  const liveStore = new CampaignCatalogStore();

  const resSanSilvestre = await handleCampaignRequest(
    new Request(`${SITE_ORIGIN}/campana/san-silvestres-castellon-2026?src=share`, {
      headers: { 'User-Agent': 'WhatsApp/2.23.20.0' },
    }),
    { catalogStore: liveStore }
  );
  assert.equal(resSanSilvestre.status, 200);
  const htmlSS = await resSanSilvestre.text();
  assert.equal(getMetaContent(htmlSS, 'property', 'og:title'), 'San Silvestres de Castellón 2026');
  assert.match(getMetaContent(htmlSS, 'property', 'og:image') || '', /san-silvestres-castellon-2026\/cover-20261213\.jpg/);

  const resEsc = await handleCampaignRequest(
    new Request(`${SITE_ORIGIN}/campana/concurso-escaparates-navidad-castellon-2026?src=share`, {
      headers: { 'User-Agent': 'WhatsApp/2.23.20.0' },
    }),
    { catalogStore: liveStore }
  );
  assert.equal(resEsc.status, 200);
  const htmlEsc = await resEsc.text();
  assert.equal(getMetaContent(htmlEsc, 'property', 'og:title'), 'Concurso de Escaparates de Navidad de Castellón');

  const resUnknown = await handleCampaignRequest(
    new Request(`${SITE_ORIGIN}/campana/campana-inexistente-live-check`),
    { catalogStore: liveStore }
  );
  assert.equal(resUnknown.status, 404);
});

// 15. Aislamiento total: verificar por git diff que ningún archivo protegido de referidos/sorteos fue modificado
await test('T15: Integridad de archivos protegidos (og-preview.ts, redirect.html, promotion-referrals.js, sorteos/, .well-known/)', async () => {
  const changed = execSync('git status --porcelain', { cwd: REPO_ROOT, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.slice(3).trim());

  const forbidden = [
    'netlify/edge-functions/og-preview.ts',
    'redirect.html',
    'promotion-referrals.js',
    'sorteos/index.html',
    '.well-known/apple-app-site-association',
    '.well-known/assetlinks.json',
  ];
  for (const f of forbidden) {
    assert.ok(!changed.includes(f), `Archivo protegido modificado indebidamente: ${f}`);
  }
  // Verificar sintaxis de netlify.toml: todas las declaraciones [[edge_functions]] deben tener path string único
  const toml = fs.readFileSync(path.join(REPO_ROOT, 'netlify.toml'), 'utf8');
  assert.ok(!/path\s*=\s*\[/i.test(toml), 'netlify.toml no debe usar arrays en path');
  assert.ok(toml.includes('function = "campaign-og-preview"'));
  assert.ok(toml.includes('cache = "manual"'));
});

// 16. Preservación de parámetros especiales de referido (?ref= / ?rid=) sin caché CDN
await test('T16: Enlace de campaña con ?ref= o ?rid= conserva PromotionReferrals y responde no-store (sin mezcla CDN)', async () => {
  const store = new CampaignCatalogStore();
  const req = new Request(`${SITE_ORIGIN}/campana/concurso-escaparates-navidad-castellon-2026?ref=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef`);
  const res = await handleCampaignRequest(req, {
    fetchImpl: mockCatalogFetch(SAMPLE_CAMPAIGNS),
    webAppShellHtml: WEB_APP_SHELL,
    now: () => BASE_NOW,
    catalogStore: store,
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Netlify-CDN-Cache-Control'), 'no-store');
  assert.equal(res.headers.get('Cache-Control'), 'no-store, no-cache, must-revalidate');
  const html = await res.text();
  assert.match(html, /PromotionReferrals\.processAndRedirect/);
  assert.ok(html.includes('recienabierto://campana/concurso-escaparates-navidad-castellon-2026'));
});

console.log(`\n================================================`);
console.log(`RESULTADO FINAL: ${passed} PASS / ${failed} FAIL (Total: ${passed + failed})`);
console.log(`================================================`);
process.exit(failed > 0 ? 1 : 0);
