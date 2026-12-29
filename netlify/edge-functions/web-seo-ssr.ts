import type { Context } from "@netlify/edge-functions";

/**
 * web-seo-ssr.ts
 * Edge Function ligera para garantizar SEO, GEO, metadatos dinámicos, JSON-LD,
 * contenido semántico en HTML inicial y respuestas HTTP 404 reales en las rutas
 * públicas de la Web App de Recién Abierto.
 *
 * Reglas de protección:
 * - NO intercepta /campana/* (aislado en campaign-og-preview.ts).
 * - NO intercepta /sorteos/* ni /sorteo/* (aislado en og-preview.ts).
 * - En /negocio/:id: si la URL incluye ?ref= o ?rid=, delega intacto a redirect.html + og-preview.ts
 *   para preservar al 100 % el flujo verificado de referidos y bloqueo antifraude.
 * - En /negocio/:id SIN referido: consulta el registro público en Supabase; si no existe o está
 *   retirado devuelve HTTP 404 real con noindex (nunca sustituye por otro negocio).
 */

const SUPABASE_URL = "https://ioghcoouqehcpplhspyd.supabase.co";
const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvZ2hjb291cWVoY3BwbGhzcHlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk4NTQ1NDksImV4cCI6MjA3NTQzMDU0OX0.4ynUrBlb1eMZA5gptIxjunfveIwTdVDpSRjeF2mc-g0";

const SITE_ORIGIN = "https://www.recienabierto.com";
const CORPORATE_OG = `${SITE_ORIGIN}/og-recien-abierto.jpg`;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATIC_EXT_RE = /\.(png|jpg|jpeg|svg|webp|gif|ico|css|js|map|json|txt|xml|woff|woff2|pdf)$/i;

const STATIC_ROUTES: Record<string, { title: string; description: string; h1: string }> = {
  "/nuevas-aperturas": {
    title: "Nuevas aperturas · Recién Abierto",
    description: "Descubre los negocios recién abiertos cerca de ti con fecha real de inauguración, valoraciones públicas y mapa.",
    h1: "Nuevas aperturas",
  },
  "/proximas-aperturas": {
    title: "Próximas aperturas · Recién Abierto",
    description: "Establecimientos que abrirán próximamente en Castellón y provincia, con fecha prevista confirmada y ubicación.",
    h1: "Próximas aperturas",
  },
  "/club": {
    title: "Club Recién Abierto · Recompensas en negocios locales",
    description: "Explora las recompensas activas del Club Recién Abierto. Acumula estrellas y canjea con tu código QR desde la app.",
    h1: "Club Recién Abierto",
  },
  "/eventos": {
    title: "Planes y eventos · Recién Abierto",
    description: "Descubre planes, eventos, campañas especiales, rutas, mercados y experiencias activas en tu zona.",
    h1: "Planes y eventos",
  },
  "/explorar": {
    title: "Mapa interactivo de nuevas aperturas y eventos · Recién Abierto",
    description: "Explora en el mapa oficial las nuevas aperturas, próximas aperturas, eventos, recorridos y negocios del Club Recién Abierto.",
    h1: "Mapa interactivo",
  },
};

const DISCOVER_SLUGS: Record<string, { title: string; desc: string }> = {
  "en-familia": { title: "Planes en familia", desc: "Planes, ocio infantil y actividades familiares cerca de ti." },
  "comer-y-tomar-algo": { title: "Comer y tomar algo", desc: "Nuevos restaurantes, cafeterías, panaderías y locales gastronómicos." },
  "ocio-y-eventos": { title: "Ocio y eventos", desc: "Experiencias, fiestas, citas culturales y planes vigentes." },
  "premios-por-volver": { title: "Premios por volver · Club RA", desc: "Recompensas del Club Recién Abierto y sorteos activos." },
  "nuevos-locales": { title: "Nuevos locales", desc: "Aperturas recientes y próximas inauguraciones en tu zona." },
  "los-mas-destacados": { title: "Los más destacados", desc: "Selección editorial y establecimientos mejor valorados por la comunidad." },
};

const MUNICIPALITIES: Record<string, string> = {
  "castellon": "Castelló de la Plana",
  "vila-real": "Vila-real",
  "almassora": "Almassora",
  "burriana": "Burriana",
  "benicassim": "Benicàssim",
  "oropesa-del-mar": "Oropesa del Mar",
  "onda": "Onda",
  "la-vall-duixo": "La Vall d'Uixó",
  "segorbe": "Segorbe",
  "peniscola": "Peñíscola",
  "vinaros": "Vinaròs",
  "benicarlo": "Benicarló",
  "valencia": "Valencia",
};

function esc(str: unknown): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanDesc(str: unknown, max = 180): string {
  const s = String(str || "").replace(/\s+/g, " ").replace(/[#*_`]/g, "").trim();
  return s.length <= max ? s : s.slice(0, max - 1).trim() + "…";
}

function resolveImage(url: unknown): string {
  if (!url || typeof url !== "string" || !url.trim()) return CORPORATE_OG;
  const s = url.trim();
  if (s.startsWith("http://") || s.startsWith("https://")) return s;
  return `${SUPABASE_URL}/storage/v1/object/public/business-images/${s.replace(/^\/+/, "")}`;
}

function injectSeoIntoHtml(
  baseHtml: string,
  opts: {
    title: string;
    description: string;
    canonicalUrl: string;
    imageUrl: string;
    robots?: string;
    jsonLd?: Record<string, unknown> | null;
    initialMainHtml?: string;
  }
): string {
  let html = baseHtml;
  const t = esc(opts.title);
  const d = esc(opts.description);
  const u = esc(opts.canonicalUrl);
  const img = esc(opts.imageUrl || CORPORATE_OG);
  const robots = esc(opts.robots || "index,follow");

  html = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`)
    .replace(/<meta\s+name=["']description["'][^>]*>/i, `<meta name="description" content="${d}" />`)
    .replace(/<meta\s+name=["']robots["'][^>]*>/i, `<meta name="robots" content="${robots}" />`)
    .replace(/<link\s+rel=["']canonical["'][^>]*>/i, `<link rel="canonical" href="${u}" />`)
    .replace(/<meta\s+property=["']og:[^"']*["'][^>]*>\s*/gi, "")
    .replace(/<meta\s+name=["']twitter:[^"']*["'][^>]*>\s*/gi, "");

  const ogBlock = `
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Recién Abierto" />
  <meta property="og:url" content="${u}" />
  <meta property="og:title" content="${t}" />
  <meta property="og:description" content="${d}" />
  <meta property="og:image" content="${img}" />
  <meta property="og:image:secure_url" content="${img}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${t}" />
  <meta name="twitter:description" content="${d}" />
  <meta name="twitter:image" content="${img}" />
  ${opts.jsonLd ? `<script id="ra-jsonld" type="application/ld+json">${JSON.stringify(opts.jsonLd)}</script>` : ""}
`;
  html = html.replace(/<\/head>/i, `${ogBlock}</head>`);

  if (opts.initialMainHtml) {
    html = html.replace(/<main id="appRoot">[\s\S]*?<\/main>/i, `<main id="appRoot">${opts.initialMainHtml}</main>`);
  }
  return html;
}

async function fetchIndexShell(reqUrl: URL): Promise<string | null> {
  try {
    const res = await fetch(new URL("/index.html", reqUrl.origin).toString());
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const rawPath = url.pathname;
  const lowerPath = rawPath.toLowerCase();

  if (
    STATIC_EXT_RE.test(lowerPath) ||
    lowerPath.startsWith("/assets/") ||
    lowerPath.startsWith("/web/") ||
    lowerPath.startsWith("/.well-known/") ||
    lowerPath.startsWith("/campana") ||
    lowerPath.startsWith("/sorteo") ||
    lowerPath.startsWith("/descargar")
  ) {
    return context.next();
  }

  const normalized = lowerPath.replace(/\/+$/, "") || "/";

  // 1. /negocio/:id
  if (normalized.startsWith("/negocio/")) {
    // Si lleva parámetro de referido (?ref= o ?rid=), mantener intacto redirect.html + og-preview.ts
    if (url.searchParams.has("ref") || url.searchParams.has("rid")) {
      return context.next();
    }

    const match = rawPath.match(/^\/negocio\/([^/?#]+)/i);
    const bizId = match ? decodeURIComponent(match[1]).trim() : "";
    const shell = await fetchIndexShell(url);
    if (!shell) return context.next();

    if (!UUID_RE.test(bizId)) {
      const notFoundHtml = injectSeoIntoHtml(shell, {
        title: "Contenido no disponible · Recién Abierto",
        description: "La ficha solicitada no existe o ya no está disponible en Recién Abierto.",
        canonicalUrl: `${SITE_ORIGIN}${normalized}`,
        imageUrl: CORPORATE_OG,
        robots: "noindex,follow",
        initialMainHtml: `<section class="section first"><div class="container"><div class="empty-state"><h1>Este contenido no está disponible</h1><p>El enlace que has abierto no corresponde a ninguna ficha activa en Recién Abierto.</p><a href="/" class="btn-primary">Volver al inicio</a></div></div></section>`,
      });
      return new Response(notFoundHtml, {
        status: 404,
        headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "public, max-age=60" },
      });
    }

    try {
      const cols = "id,name,description,category,municipality,city,province,address,image_url,opening_date,opening_status,is_event,is_temporary,start_date,end_date,avg_rating,reviews_count";
      const sbRes = await fetch(
        `${SUPABASE_URL}/rest/v1/businesses?select=${encodeURIComponent(cols)}&id=eq.${encodeURIComponent(bizId)}&is_active=eq.true&status=in.(approved,published)&limit=1`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      if (sbRes.ok) {
        const rows = await sbRes.json();
        if (!Array.isArray(rows) || rows.length === 0) {
          const notFoundHtml = injectSeoIntoHtml(shell, {
            title: "Ficha no disponible · Recién Abierto",
            description: "Este establecimiento o evento ya no está activo en Recién Abierto.",
            canonicalUrl: `${SITE_ORIGIN}/negocio/${encodeURIComponent(bizId)}`,
            imageUrl: CORPORATE_OG,
            robots: "noindex,follow",
            initialMainHtml: `<section class="section first"><div class="container"><div class="empty-state"><h1>Este contenido no está disponible</h1><p>El establecimiento o evento ha sido retirado o ha finalizado su ciclo en Recién Abierto.</p><a href="/" class="btn-primary">Volver al inicio</a></div></div></section>`,
          });
          return new Response(notFoundHtml, {
            status: 404,
            headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "public, max-age=60" },
          });
        }

        const b = rows[0];
        const muni = b.municipality || b.city || "Castellón";
        const isEv = !!(b.is_event || b.is_temporary);
        const title = `${b.name} · ${muni} · Recién Abierto`;
        const desc = cleanDesc(b.description || `${b.name} en ${muni}. Consulta horarios, ubicación y novedades en Recién Abierto.`);
        const img = resolveImage(b.image_url);
        const canonical = `${SITE_ORIGIN}/negocio/${encodeURIComponent(b.id)}`;
        const jsonLd: Record<string, unknown> = {
          "@context": "https://schema.org",
          "@type": isEv ? "Event" : "LocalBusiness",
          name: b.name,
          description: desc,
          image: img,
          url: canonical,
          address: {
            "@type": "PostalAddress",
            streetAddress: b.address || undefined,
            addressLocality: muni,
            addressRegion: b.province || "Castellón",
            addressCountry: "ES",
          },
        };
        if (isEv && b.start_date) jsonLd.startDate = b.start_date;
        if (isEv && b.end_date) jsonLd.endDate = b.end_date;
        if (!isEv && Number(b.avg_rating) > 0 && Number(b.reviews_count) > 0) {
          jsonLd.aggregateRating = {
            "@type": "AggregateRating",
            ratingValue: Number(Number(b.avg_rating).toFixed(1)),
            reviewCount: Number(b.reviews_count),
          };
        }

        const initialMainHtml = `
          <section class="section first">
            <div class="container">
              <article>
                <h1>${esc(b.name)}</h1>
                <p>${esc(muni)}${b.address ? " · " + esc(b.address) : ""}</p>
                <p>${esc(desc)}</p>
              </article>
            </div>
          </section>`;

        const ssrHtml = injectSeoIntoHtml(shell, {
          title,
          description: desc,
          canonicalUrl: canonical,
          imageUrl: img,
          jsonLd,
          initialMainHtml,
        });
        return new Response(ssrHtml, {
          status: 200,
          headers: {
            "Content-Type": "text/html; charset=UTF-8",
            "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
          },
        });
      }
    } catch {
      // Ante fallo temporal de Supabase, servir shell interactivo sin romper navegación
    }
    return new Response(shell, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "no-store" },
    });
  }

  // 2. Rutas estáticas SEO de la Web App
  if (STATIC_ROUTES[normalized]) {
    const shell = await fetchIndexShell(url);
    if (!shell) return context.next();
    const meta = STATIC_ROUTES[normalized];
    const html = injectSeoIntoHtml(shell, {
      title: meta.title,
      description: meta.description,
      canonicalUrl: `${SITE_ORIGIN}${normalized}`,
      imageUrl: CORPORATE_OG,
      initialMainHtml: `<section class="section first"><div class="container"><h1>${esc(meta.h1)}</h1><p>${esc(meta.description)}</p></div></section>`,
    });
    return new Response(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  }

  // 3. /descubrir/:slug
  if (normalized.startsWith("/descubrir/")) {
    const slug = normalized.slice("/descubrir/".length);
    const item = DISCOVER_SLUGS[slug];
    const shell = await fetchIndexShell(url);
    if (!shell) return context.next();
    if (!item) {
      const nf = injectSeoIntoHtml(shell, {
        title: "Selección no encontrada · Recién Abierto",
        description: "La selección solicitada no existe.",
        canonicalUrl: `${SITE_ORIGIN}${normalized}`,
        imageUrl: CORPORATE_OG,
        robots: "noindex,follow",
      });
      return new Response(nf, { status: 404, headers: { "Content-Type": "text/html; charset=UTF-8" } });
    }
    const html = injectSeoIntoHtml(shell, {
      title: `${item.title} · Descubrir en Recién Abierto`,
      description: item.desc,
      canonicalUrl: `${SITE_ORIGIN}/descubrir/${slug}`,
      imageUrl: CORPORATE_OG,
      initialMainHtml: `<section class="section first"><div class="container"><h1>${esc(item.title)}</h1><p>${esc(item.desc)}</p></div></section>`,
    });
    return new Response(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  }

  // 4. /municipio/:slug
  if (normalized.startsWith("/municipio/")) {
    const slug = normalized.slice("/municipio/".length);
    const name = MUNICIPALITIES[slug];
    const shell = await fetchIndexShell(url);
    if (!shell) return context.next();
    if (!name) {
      const nf = injectSeoIntoHtml(shell, {
        title: "Municipio no encontrado · Recién Abierto",
        description: "No existe una guía para este municipio.",
        canonicalUrl: `${SITE_ORIGIN}${normalized}`,
        imageUrl: CORPORATE_OG,
        robots: "noindex,follow",
      });
      return new Response(nf, { status: 404, headers: { "Content-Type": "text/html; charset=UTF-8" } });
    }
    const title = `Qué ha abierto en ${name} · Nuevas aperturas y planes · Recién Abierto`;
    const desc = `Descubre nuevas aperturas, próximas inauguraciones, eventos y ventajas del Club Recién Abierto en ${name}.`;
    const html = injectSeoIntoHtml(shell, {
      title,
      description: desc,
      canonicalUrl: `${SITE_ORIGIN}/municipio/${slug}`,
      imageUrl: CORPORATE_OG,
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: `Qué hay de nuevo en ${name}`,
        url: `${SITE_ORIGIN}/municipio/${slug}`,
      },
      initialMainHtml: `<section class="section first"><div class="container"><h1>Qué hay de nuevo en ${esc(name)}</h1><p>${esc(desc)}</p></div></section>`,
    });
    return new Response(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "public, max-age=60, s-maxage=300" },
    });
  }

  return context.next();
};
