/**
 * campaign-og-core.ts
 * Lógica pura, testeable e independiente para la resolución dinámica de metadatos
 * Open Graph, estado HTTP SEO y redirección a la app de las rutas /campana/*.
 *
 * Reglas clave:
 * - Aislada de og-preview.ts (negocios y sorteos).
 * - Acceso exclusivamente público (clave anon + RLS is_active=true de Supabase).
 * - Catálogo completo en caché de instancia con deduplicación single-flight y cooldown
 *   contra abusos de slugs aleatorios (máx. 2 consultas/min por instancia ante floods).
 * - Fechas evaluadas en zona horaria Europe/Madrid (alineado con sync_finished_special_campaigns).
 * - Sin Soft 404: 200 solo para campañas activas vigentes (o raíz /campana/),
 *   410 Gone para campañas caducadas, 404 Not Found para inexistentes/inactivas.
 * - Ante error temporal de Supabase: 503 + no-store para rastreadores sociales
 *   (evita que WhatsApp cachee una vista previa genérica) y 200 + no-store para
 *   navegadores humanos (garantiza apertura de la app).
 */

export const SUPABASE_URL = "https://ioghcoouqehcpplhspyd.supabase.co";
export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvZ2hjb291cWVoY3BwbGhzcHlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk4NTQ1NDksImV4cCI6MjA3NTQzMDU0OX0.4ynUrBlb1eMZA5gptIxjunfveIwTdVDpSRjeF2mc-g0";

export const SITE_ORIGIN = "https://www.recienabierto.com";
export const CORPORATE_OG_IMAGE = `${SITE_ORIGIN}/og-recien-abierto.jpg`;
export const CORPORATE_OG_WIDTH = 1200;
export const CORPORATE_OG_HEIGHT = 630;

export const CAMPAIGN_COVER_FALLBACKS: Record<string, string> = {
  "sabores-castellon-2026": `${SITE_ORIGIN}/assets/institucional-ruta-tapas-mapa.jpg`,
};

// Regex estricta para slugs válidos de campaña: minúsculas, dígitos y guiones (1..120 chars)
export const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?$/;

// Extensiones de recursos estáticos que nunca deben ser interceptados por la Edge Function
const STATIC_ASSET_REGEX =
  /\.(png|jpg|jpeg|svg|webp|gif|ico|css|js|map|json|txt|xml|woff|woff2|pdf)$/i;

// Detección de rastreadores sociales y buscadores (usado SOLO ante errores temporales de Supabase
// para evitar que WhatsApp/Meta almacenen en caché una vista previa genérica; en respuestas normales
// 200/404/410 se sirve HTML idéntico para evitar cloaking).
const CRAWLER_UA_REGEX =
  /(WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot|Pinterest|Googlebot|Bingbot|Applebot|DuckDuckBot|YandexBot|Baiduspider|Meta-ExternalAgent)/i;

// Parámetros de resiliencia y protección anti-abuso
export const CATALOG_TTL_MS = 90_000; // 90 s TTL normal del catálogo en memoria
export const MISS_REFRESH_COOLDOWN_MS = 30_000; // Máx. 1 refresco por miss cada 30 s (máx. 2 req/min ante flood de slugs aleatorios)
export const STALE_ON_ERROR_MAX_AGE_MS = 240_000; // 4 min máx. de respaldo si Supabase cae (acota exposición de desactivaciones)
export const SUPABASE_TIMEOUT_MS = 2_500; // Timeout estricto para no degradar latencia

export interface CampaignRecord {
  slug: string;
  name: string;
  subtitle?: string | null;
  description?: string | null;
  banner_text?: string | null;
  hero_image_url?: string | null;
  is_active: boolean;
  start_date?: string | null;
  end_date?: string | null;
}

export type CampaignAvailability = "active" | "expired" | "inactive";

export interface CatalogSnapshot {
  bySlug: Map<string, CampaignRecord>;
  fetchedAt: number;
}

export interface CampaignHandlerDeps {
  fetchImpl?: typeof fetch;
  shellFetchImpl?: typeof fetch;
  webAppShellHtml?: string | null;
  now?: () => number;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  catalogStore?: CampaignCatalogStore;
  timeoutMs?: number;
}

export function escapeHtml(str: string | null | undefined): string {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function cleanDescription(text: string | null | undefined, maxLength = 220): string {
  if (!text) return "";
  const cleaned = String(text)
    .replace(/\s+/g, " ")
    .replace(/[#*_`]/g, "")
    .trim();
  if (cleaned.length <= maxLength) return cleaned;
  return cleaned.substring(0, maxLength - 1).trim() + "…";
}

export function isSocialOrSearchCrawler(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return CRAWLER_UA_REGEX.test(userAgent);
}

export function isStaticAssetPath(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return (
    STATIC_ASSET_REGEX.test(lower) ||
    lower.startsWith("/assets/") ||
    lower.startsWith("/.well-known/")
  );
}

export function isValidCampaignSlug(slug: string | null | undefined): boolean {
  if (!slug || typeof slug !== "string") return false;
  return SLUG_REGEX.test(slug);
}

export interface ParsedCampaignPath {
  matched: boolean;
  isRoot: boolean;
  slug: string | null;
  validSlug: boolean;
}

/**
 * Extrae el slug de rutas /campana, /campana/, /campana/<slug>, /campana/<slug>/
 * así como variantes con ñ (/campaña/<slug>, /campa%C3%B1a/<slug>).
 * Rechaza subrutas profundas (/campana/a/b) como slugs inválidos.
 */
export function parseCampaignPath(pathname: string): ParsedCampaignPath {
  let decodedPath = pathname;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return { matched: true, isRoot: false, slug: null, validSlug: false };
  }

  const normalized = decodedPath.replace(/\/+$/, "") || "/";
  const lower = normalized.toLowerCase();

  if (lower === "/campana" || lower === "/campaña" || lower === "/campana/index.html") {
    return { matched: true, isRoot: true, slug: null, validSlug: false };
  }

  const match = normalized.match(/^\/(?:campana|campaña)\/([^/]+)$/i);
  if (match && match[1]) {
    const rawSlug = match[1].trim().toLowerCase();
    return {
      matched: true,
      isRoot: false,
      slug: rawSlug,
      validSlug: isValidCampaignSlug(rawSlug),
    };
  }

  if (/^\/(?:campana|campaña)\//i.test(normalized)) {
    // Subruta profunda inválida (ej. /campana/foo/bar)
    return { matched: true, isRoot: false, slug: null, validSlug: false };
  }

  return { matched: false, isRoot: false, slug: null, validSlug: false };
}

/**
 * Formatea una fecha a YYYY-MM-DD en zona horaria Europe/Madrid (maneja CET/CEST automáticamente).
 */
export function getMadridDateString(input: Date | string): string | null {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (!year || !month || !day) return null;
    return `${year}-${month}-${day}`;
  } catch {
    return null;
  }
}

/**
 * Evalúa la vigencia de una campaña respetando las reglas actuales del producto:
 * - is_active debe ser true.
 * - end_date === null: campaña permanente/evergreen (ej. ventajas-recien-abierto, novedades-cc-estepark) -> active.
 * - end_date !== null: vigente si end_date (Europe/Madrid) >= hoy (Europe/Madrid).
 * - start_date futura con is_active=true: se permite compartir como campaña próxima ("Próximamente").
 */
export function evaluateCampaignAvailability(
  campaign: CampaignRecord,
  nowMs: number
): CampaignAvailability {
  if (!campaign || campaign.is_active !== true) {
    return "inactive";
  }

  if (campaign.end_date) {
    const endDateMadrid = getMadridDateString(campaign.end_date);
    const todayMadrid = getMadridDateString(new Date(nowMs));
    if (endDateMadrid && todayMadrid && endDateMadrid < todayMadrid) {
      return "expired";
    }
  }

  return "active";
}

export function inferImageMimeType(url: string): string | null {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) return "image/jpeg";
    if (pathname.endsWith(".png")) return "image/png";
    if (pathname.endsWith(".webp")) return "image/webp";
    if (pathname.endsWith(".gif")) return "image/gif";
  } catch {
    // URL no parseable
  }
  return null;
}

export function resolveSafeHttpsImage(url: string | null | undefined, slug?: string): {
  url: string;
  isCorporateFallback: boolean;
} {
  const candidate = (url || "").trim();
  if (candidate && /^https:\/\//i.test(candidate)) {
    return { url: candidate, isCorporateFallback: false };
  }
  if (slug && CAMPAIGN_COVER_FALLBACKS[slug]) {
    return { url: CAMPAIGN_COVER_FALLBACKS[slug], isCorporateFallback: false };
  }
  return { url: CORPORATE_OG_IMAGE, isCorporateFallback: true };
}

/**
 * Almacén en memoria del catálogo de campañas activas con:
 * - Deduplicación single-flight (evita estampidas en arranque en frío).
 * - TTL normal de 120 s.
 * - Cooldown de 30 s en refrescos por slug no encontrado (límite estricto O(1) ante ataques de slugs aleatorios).
 * - Respaldo stale-on-error de hasta 10 min ante fallos breves de Supabase.
 */
export class CampaignCatalogStore {
  private snapshot: CatalogSnapshot | null = null;
  private inFlight: Promise<CatalogSnapshot> | null = null;
  private lastFetchAttemptAt = 0;

  public reset(): void {
    this.snapshot = null;
    this.inFlight = null;
    this.lastFetchAttemptAt = 0;
  }

  public getDebugState(): { hasSnapshot: boolean; fetchedAt: number; size: number } {
    return {
      hasSnapshot: this.snapshot !== null,
      fetchedAt: this.snapshot?.fetchedAt ?? 0,
      size: this.snapshot?.bySlug.size ?? 0,
    };
  }

  private async fetchCatalogFromSupabase(
    fetchImpl: typeof fetch,
    supabaseUrl: string,
    supabaseAnonKey: string,
    nowMs: number,
    timeoutMs: number
  ): Promise<CatalogSnapshot> {
    if (this.inFlight) {
      return this.inFlight;
    }

    this.lastFetchAttemptAt = nowMs;

    const task = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const endpoint =
          `${supabaseUrl}/rest/v1/special_campaigns` +
          `?select=slug,name,subtitle,description,banner_text,hero_image_url,is_active,start_date,end_date` +
          `&is_active=eq.true&order=priority.desc&limit=100`;

        const res = await fetchImpl(endpoint, {
          method: "GET",
          headers: {
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
            Accept: "application/json",
          },
          signal: controller.signal,
        });

        if (!res.ok) {
          throw new Error(`Supabase HTTP ${res.status}`);
        }

        const rows = (await res.json()) as unknown;
        if (!Array.isArray(rows)) {
          throw new Error("Invalid Supabase response payload");
        }

        const bySlug = new Map<string, CampaignRecord>();
        for (const raw of rows) {
          if (raw && typeof raw === "object") {
            const rec = raw as CampaignRecord;
            if (typeof rec.slug === "string" && rec.slug.trim()) {
              const normalizedSlug = rec.slug.trim().toLowerCase();
              bySlug.set(normalizedSlug, {
                ...rec,
                slug: normalizedSlug,
              });
            }
          }
        }

        const snap: CatalogSnapshot = { bySlug, fetchedAt: nowMs };
        this.snapshot = snap;
        return snap;
      } finally {
        clearTimeout(timer);
        this.inFlight = null;
      }
    })();

    this.inFlight = task;
    return task;
  }

  public async lookupSlug(
    slug: string,
    opts: {
      fetchImpl: typeof fetch;
      supabaseUrl: string;
      supabaseAnonKey: string;
      nowMs: number;
      timeoutMs: number;
    }
  ): Promise<
    | { ok: true; campaign: CampaignRecord | null; source: "fresh" | "memory_hit" | "stale_fallback" }
    | { ok: false; error: string }
  > {
    const { fetchImpl, supabaseUrl, supabaseAnonKey, nowMs, timeoutMs } = opts;

    // 1. Si hay snapshot vigente (< CATALOG_TTL_MS)
    if (this.snapshot && nowMs - this.snapshot.fetchedAt < CATALOG_TTL_MS) {
      const existing = this.snapshot.bySlug.get(slug);
      if (existing) {
        return { ok: true, campaign: existing, source: "memory_hit" };
      }
      // Slug no encontrado: solo refrescar si ya pasó MISS_REFRESH_COOLDOWN_MS desde el último intento
      if (nowMs - this.lastFetchAttemptAt < MISS_REFRESH_COOLDOWN_MS) {
        return { ok: true, campaign: null, source: "memory_hit" };
      }
    }

    // 2. Obtener/refrescar catálogo desde Supabase
    try {
      const fresh = await this.fetchCatalogFromSupabase(
        fetchImpl,
        supabaseUrl,
        supabaseAnonKey,
        nowMs,
        timeoutMs
      );
      return { ok: true, campaign: fresh.bySlug.get(slug) ?? null, source: "fresh" };
    } catch (err) {
      // 3. Si falla Supabase pero tenemos un snapshot reciente (< 10 min) que contiene esta campaña,
      //    usarlo como respaldo seguro para no degradar campañas conocidas durante un microcorte.
      if (this.snapshot && nowMs - this.snapshot.fetchedAt <= STALE_ON_ERROR_MAX_AGE_MS) {
        const staleMatch = this.snapshot.bySlug.get(slug);
        if (staleMatch) {
          return { ok: true, campaign: staleMatch, source: "stale_fallback" };
        }
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Supabase fetch failed",
      };
    }
  }
}

export const defaultCatalogStore = new CampaignCatalogStore();

export interface RenderCampaignPageOptions {
  mode: "active" | "root" | "not_found" | "expired" | "error_fallback";
  slug?: string | null;
  title: string;
  description: string;
  imageUrl: string;
  isCorporateImage: boolean;
  canonicalUrl: string;
  badgeText?: string;
  startDate?: string | null;
  endDate?: string | null;
}

const SHELL_CACHE_TTL_MS = 300_000; // 5 min en memoria por instancia Edge
let cachedWebAppShell: { html: string; fetchedAt: number } | null = null;

export function resetWebAppShellCache(): void {
  cachedWebAppShell = null;
}

async function getWebAppShellHtml(
  url: URL,
  deps: CampaignHandlerDeps,
  nowMs: number,
  timeoutMs: number
): Promise<string | null> {
  if (typeof deps.webAppShellHtml === "string") {
    return deps.webAppShellHtml;
  }
  if (deps.webAppShellHtml === null) {
    return null;
  }
  if (cachedWebAppShell && nowMs - cachedWebAppShell.fetchedAt < SHELL_CACHE_TTL_MS) {
    return cachedWebAppShell.html;
  }

  const shellFetcher = deps.shellFetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await shellFetcher(`${url.origin}/index.html`, {
      method: "GET",
      headers: { Accept: "text/html" },
      signal: controller.signal,
    });
    if (!res.ok) return cachedWebAppShell?.html ?? null;
    const html = await res.text();
    if (html && html.includes('id="appRoot"')) {
      cachedWebAppShell = { html, fetchedAt: nowMs };
      return html;
    }
    return cachedWebAppShell?.html ?? null;
  } catch {
    return cachedWebAppShell?.html ?? null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Inyecta los metadatos Open Graph dinámicos, canonical, robots, JSON-LD EventSeries
 * y HTML semántico inicial dentro de la carcasa oficial de la Web App V2.1 (index.html),
 * evitando la antigua pantalla puente de descarga en accesos directos, recargas y ?src=share.
 */
export function injectCampaignIntoWebAppShell(
  baseHtml: string,
  opts: RenderCampaignPageOptions
): string {
  const safeTitle = escapeHtml(opts.title);
  const fullTitle = `${safeTitle} · Recién Abierto`;
  const safeDesc = escapeHtml(opts.description);
  const safeImage = escapeHtml(opts.imageUrl);
  const safeUrl = escapeHtml(opts.canonicalUrl);
  const safeBadge = escapeHtml(opts.badgeText || "Campaña especial");
  const isIndexable = opts.mode === "active" || opts.mode === "root";
  const robotsContent = isIndexable ? "index, follow" : "noindex, nofollow";

  const imageMime = inferImageMimeType(opts.imageUrl);
  const imageTypeMeta = imageMime
    ? `\n  <meta property="og:image:type" content="${escapeHtml(imageMime)}">`
    : "";
  const imageDimsMeta = opts.isCorporateImage
    ? `\n  <meta property="og:image:width" content="${CORPORATE_OG_WIDTH}">\n  <meta property="og:image:height" content="${CORPORATE_OG_HEIGHT}">`
    : "";

  const ogBlock = `
  <!-- Open Graph / WhatsApp / Facebook / Telegram (dinámico) -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Recién Abierto">
  <meta property="og:locale" content="es_ES">
  <meta property="og:url" content="${safeUrl}">
  <meta property="og:title" content="${safeTitle}">
  <meta property="og:description" content="${safeDesc}">
  <meta property="og:image" content="${safeImage}">
  <meta property="og:image:secure_url" content="${safeImage}">${imageTypeMeta}${imageDimsMeta}
  <meta property="og:image:alt" content="${safeTitle}">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:url" content="${safeUrl}">
  <meta name="twitter:title" content="${safeTitle}">
  <meta name="twitter:description" content="${safeDesc}">
  <meta name="twitter:image" content="${safeImage}">`;

  let jsonLdTag = "";
  if (opts.mode === "active" && opts.slug) {
    const ld: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": "EventSeries",
      name: opts.title,
      description: opts.description,
      image: opts.imageUrl,
      url: opts.canonicalUrl,
    };
    if (opts.startDate) ld.startDate = opts.startDate;
    if (opts.endDate) ld.endDate = opts.endDate;
    jsonLdTag = `\n  <script id="ra-jsonld" type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`;
  }

  let html = baseHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${fullTitle}</title>`);
  html = html.replace(
    /<meta\s+name=["']description["'][^>]*>/i,
    `<meta name="description" content="${safeDesc}">`
  );
  if (/<meta\s+name=["']robots["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<meta\s+name=["']robots["'][^>]*>/i,
      `<meta name="robots" content="${robotsContent}">`
    );
  } else {
    html = html.replace(/<\/head>/i, `  <meta name="robots" content="${robotsContent}">\n</head>`);
  }
  if (/<link\s+rel=["']canonical["'][^>]*>/i.test(html)) {
    html = html.replace(
      /<link\s+rel=["']canonical["'][^>]*>/i,
      `<link rel="canonical" href="${safeUrl}">`
    );
  } else {
    html = html.replace(/<\/head>/i, `  <link rel="canonical" href="${safeUrl}">\n</head>`);
  }

  // Eliminar bloques OG/Twitter estáticos del shell para evitar duplicidades
  html = html
    .replace(/<meta\s+property=["']og:[^"']*["'][^>]*>\s*/gi, "")
    .replace(/<meta\s+name=["']twitter:[^"']*["'][^>]*>\s*/gi, "");

  html = html.replace(/<\/head>/i, `${ogBlock}${jsonLdTag}\n</head>`);

  const initialMainHtml = `
    <section class="section first">
      <div class="container">
        <article>
          <span class="chip purple">${safeBadge}</span>
          <h1 style="margin-top:8px;">${safeTitle}</h1>
          <p class="section-sub" style="margin-top:6px;">${safeDesc}</p>
          <p style="margin-top:14px; font-size:0.84rem;">
            <a href="/eventos" class="link-more">Ver planes y eventos</a> ·
            <a href="/explorar" class="link-more">Abrir mapa interactivo</a> ·
            <a href="/" class="link-more">Volver al inicio</a>
          </p>
        </article>
      </div>
    </section>`;

  html = html.replace(
    /<main\s+id=["']appRoot["'][^>]*>[\s\S]*?<\/main>/i,
    `<main id="appRoot">${initialMainHtml}</main>`
  );

  return html;
}

export function renderCampaignPageHtml(opts: RenderCampaignPageOptions): string {
  const safeTitle = escapeHtml(opts.title);
  const safeDesc = escapeHtml(opts.description);
  const safeImage = escapeHtml(opts.imageUrl);
  const safeUrl = escapeHtml(opts.canonicalUrl);
  const safeBadge = escapeHtml(opts.badgeText || "Campaña especial");
  const isIndexable = opts.mode === "active" || opts.mode === "root";
  const robotsContent = isIndexable ? "index, follow" : "noindex, nofollow";
  const allowAutoOpenApp = opts.mode === "active" || opts.mode === "error_fallback";
  const initialScheme =
    opts.slug && (opts.mode === "active" || opts.mode === "error_fallback")
      ? `recienabierto://campana/${encodeURIComponent(opts.slug)}`
      : "recienabierto://";

  const imageMime = inferImageMimeType(opts.imageUrl);
  const imageTypeMeta = imageMime
    ? `\n  <meta property="og:image:type" content="${escapeHtml(imageMime)}">`
    : "";
  const imageDimsMeta = opts.isCorporateImage
    ? `\n  <meta property="og:image:width" content="${CORPORATE_OG_WIDTH}">\n  <meta property="og:image:height" content="${CORPORATE_OG_HEIGHT}">`
    : "";

  const noteText =
    opts.mode === "expired"
      ? "Esta campaña ya ha finalizado, pero puedes descubrir nuevas rutas, aperturas y planes activos en Recién Abierto."
      : opts.mode === "not_found"
      ? "Esta campaña no está disponible actualmente. Abre Recién Abierto para ver las campañas y novedades activas."
      : "Instala la app para explorar todos los establecimientos y el mapa exclusivo.";

  const desktopExtra =
    opts.mode === "expired" || opts.mode === "not_found"
      ? "Descubre todas las campañas y novedades activas desde nuestra web o la aplicación móvil."
      : "Para explorar esta campaña y sus participantes en el mapa interactivo, abre este enlace desde tu teléfono móvil.";

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safeTitle} · Recién Abierto</title>
  <meta name="description" content="${safeDesc}">
  <meta name="robots" content="${robotsContent}">

  <!-- Open Graph / WhatsApp / Facebook / Telegram -->
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Recién Abierto">
  <meta property="og:locale" content="es_ES">
  <meta property="og:url" content="${safeUrl}">
  <meta property="og:title" content="${safeTitle}">
  <meta property="og:description" content="${safeDesc}">
  <meta property="og:image" content="${safeImage}">
  <meta property="og:image:secure_url" content="${safeImage}">
  <meta property="og:image:alt" content="${safeTitle}">${imageTypeMeta}${imageDimsMeta}

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:url" content="${safeUrl}">
  <meta name="twitter:title" content="${safeTitle}">
  <meta name="twitter:description" content="${safeDesc}">
  <meta name="twitter:image" content="${safeImage}">

  <link rel="canonical" href="${safeUrl}">
  <link rel="icon" type="image/x-icon" href="/favicon.ico">

  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      text-align: center;
      padding: 30px 20px;
      color: #334155;
      background-color: #F8FAFC;
      min-height: 100vh;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow-x: hidden;
      overflow-y: auto;
    }
    .card {
      background: #FFFFFF;
      border-radius: 24px;
      padding: 28px 24px;
      max-width: 420px;
      width: 100%;
      margin: auto;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.05);
      border: 1px solid #E2E8F0;
      overflow-wrap: break-word;
      word-wrap: break-word;
      text-align: center;
    }
    .hero-img {
      width: 100%;
      height: 190px;
      border-radius: 16px;
      object-fit: cover;
      margin-bottom: 20px;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
      background-color: #F1F5F9;
    }
    .spinner {
      margin: 20px auto;
      border: 4px solid #f3f3f3;
      border-top: 4px solid #18B7C6;
      border-radius: 50%;
      width: 44px;
      height: 44px;
      animation: spin 1s linear infinite;
    }
    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    .campaign-badge {
      display: inline-block;
      padding: 4px 12px;
      background: #FFF7ED;
      color: #EA580C;
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      border-radius: 999px;
      border: 1px solid #FED7AA;
      margin-bottom: 12px;
    }
    .app-title {
      font-size: 21px;
      line-height: 1.3;
      font-weight: 800;
      color: #0F172A;
      margin-bottom: 8px;
    }
    .app-desc {
      font-size: 14px;
      line-height: 1.45;
      color: #64748B;
      margin-bottom: 24px;
    }
    .btn-download {
      display: block;
      width: 100%;
      padding: 15px 20px;
      background-color: #18B7C6;
      color: #FFFFFF !important;
      font-size: 14px;
      line-height: 1.35;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      text-decoration: none;
      border-radius: 14px;
      box-shadow: 0 4px 14px rgba(24, 183, 198, 0.35);
      cursor: pointer;
      border: none;
      transition: background-color 0.15s ease;
    }
    .btn-download:active {
      background-color: #139ca9;
      transform: translateY(1px);
    }
    .btn-open-app {
      display: block;
      width: 100%;
      padding: 12px 20px;
      margin-top: 10px;
      background-color: #F1F5F9;
      color: #0F172A !important;
      font-size: 13px;
      line-height: 1.35;
      font-weight: 700;
      text-decoration: none;
      border-radius: 14px;
      border: 1px solid #CBD5E1;
      cursor: pointer;
      transition: background-color 0.15s ease;
    }
    .btn-open-app:active {
      background-color: #E2E8F0;
      transform: translateY(1px);
    }
    .desktop-store-row {
      display: flex;
      gap: 10px;
      margin-bottom: 12px;
    }
    .desktop-store-row a {
      flex: 1;
    }
    .web-link {
      display: inline-block;
      margin-top: 14px;
      font-size: 13px;
      font-weight: 600;
      color: #0F766E;
      text-decoration: underline;
    }
    .status-text {
      font-size: 16px;
      font-weight: 500;
      color: #475569;
    }
    .app-note {
      font-size: 12px;
      line-height: 1.45;
      color: #64748B;
      margin-top: 14px;
      margin-bottom: 0;
      font-weight: 500;
    }
  </style>
</head>
<body>
  <div id="loading-state"${allowAutoOpenApp ? "" : ' style="display: none;"'}>
    <div class="spinner"></div>
    <p class="status-text">Abriendo ${safeTitle} en la app...</p>
  </div>

  <!-- Tarjeta Android -->
  <div id="android-card" class="card" style="display: none;">
    <img src="${safeImage}" alt="${safeTitle}" class="hero-img" onerror="this.src='/logo-recien-abierto.png';">
    <span class="campaign-badge">${safeBadge}</span>
    <h1 class="app-title">${safeTitle}</h1>
    <p class="app-desc">${safeDesc}</p>
    <a id="btn-download-android" href="https://play.google.com/store/apps/details?id=com.recienabierto.recienabierto" target="_blank" rel="noopener noreferrer" class="btn-download">DESCARGAR EN GOOGLE PLAY</a>
    <a id="btn-open-android" href="${escapeHtml(initialScheme)}" class="btn-open-app">¿Ya tienes la app? Abrir aquí</a>
    <p class="app-note">${escapeHtml(noteText)}</p>
    <a href="https://www.recienabierto.com/" class="web-link">Explorar novedades en recienabierto.com</a>
  </div>

  <!-- Tarjeta iOS -->
  <div id="ios-card" class="card" style="display: none;">
    <img src="${safeImage}" alt="${safeTitle}" class="hero-img" onerror="this.src='/logo-recien-abierto.png';">
    <span class="campaign-badge">${safeBadge}</span>
    <h1 class="app-title">${safeTitle}</h1>
    <p class="app-desc">${safeDesc}</p>
    <a id="btn-download-ios" href="https://apps.apple.com/es/app/recien-abierto/id6766087032" target="_blank" rel="noopener noreferrer" class="btn-download">DESCARGAR EN APP STORE</a>
    <a id="btn-open-ios" href="${escapeHtml(initialScheme)}" class="btn-open-app">¿Ya tienes la app? Abrir aquí</a>
    <p class="app-note">${escapeHtml(noteText)}</p>
    <a href="https://www.recienabierto.com/" class="web-link">Explorar novedades en recienabierto.com</a>
  </div>

  <!-- Tarjeta Desktop -->
  <div id="desktop-state" class="card" style="display: none;">
    <img src="${safeImage}" alt="${safeTitle}" class="hero-img" onerror="this.src='/logo-recien-abierto.png';">
    <span class="campaign-badge">${safeBadge}</span>
    <h1 class="app-title">${safeTitle}</h1>
    <p class="app-desc">${safeDesc}<br><br>${escapeHtml(desktopExtra)}</p>
    <div class="desktop-store-row">
      <a href="https://play.google.com/store/apps/details?id=com.recienabierto.recienabierto" target="_blank" rel="noopener noreferrer" class="btn-download">Google Play</a>
      <a href="https://apps.apple.com/es/app/recien-abierto/id6766087032" target="_blank" rel="noopener noreferrer" class="btn-download">App Store</a>
    </div>
    <a href="https://www.recienabierto.com/" class="web-link">Ir a recienabierto.com</a>
  </div>

  <script src="/promotion-referrals.js"></script>
  <script>
    (function() {
      var allowAutoOpen = ${allowAutoOpenApp ? "true" : "false"};
      var userAgent = navigator.userAgent || navigator.vendor || window.opera || '';
      var isIOS = /iPad|iPhone|iPod/i.test(userAgent) && !window.MSStream;
      var isAndroid = /Android/i.test(userAgent);

      var pathWithQuery = window.location.pathname + window.location.search;
      var cleanPath = pathWithQuery.replace(/^\\/+/, '');
      var fallbackScheme = allowAutoOpen && cleanPath ? ('recienabierto://' + cleanPath) : 'recienabierto://';

      var btnOpenAndroid = document.getElementById('btn-open-android');
      var btnOpenIos = document.getElementById('btn-open-ios');

      function applySchemeUrl(targetScheme) {
        var finalUrl = targetScheme || fallbackScheme;
        if (btnOpenAndroid) btnOpenAndroid.href = finalUrl;
        if (btnOpenIos) btnOpenIos.href = finalUrl;
      }

      applySchemeUrl(fallbackScheme);

      var appNavigationAttempted = false;
      function navigateToAppOnce(url) {
        if (appNavigationAttempted || !allowAutoOpen) return;
        appNavigationAttempted = true;
        applySchemeUrl(url);
        try {
          window.location.replace(url || fallbackScheme);
        } catch (e) {}
      }

      if (allowAutoOpen && (isIOS || isAndroid)) {
        try {
          if (window.PromotionReferrals && window.PromotionReferrals.processAndRedirect) {
            Promise.resolve(
              window.PromotionReferrals.processAndRedirect(window.location)
            ).then(
              function (res) {
                navigateToAppOnce((res && res.schemeUrl) || fallbackScheme);
              },
              function () {
                navigateToAppOnce(fallbackScheme);
              }
            );
          } else {
            navigateToAppOnce(fallbackScheme);
          }
        } catch (e) {
          navigateToAppOnce(fallbackScheme);
        }
      }

      function revealCard(cardId) {
        var loading = document.getElementById('loading-state');
        var card = document.getElementById(cardId);
        if (loading) loading.style.display = 'none';
        if (card) card.style.display = 'block';
      }

      if (isAndroid) {
        if (allowAutoOpen) {
          setTimeout(function () {
            if (!document.hidden) revealCard('android-card');
          }, 900);
        } else {
          revealCard('android-card');
        }
      } else if (isIOS) {
        if (allowAutoOpen) {
          setTimeout(function () {
            if (!document.hidden) revealCard('ios-card');
          }, 900);
        } else {
          revealCard('ios-card');
        }
      } else {
        revealCard('desktop-state');
      }
    })();
  </script>
</body>
</html>`;
}

/**
 * Handler principal de /campana/* (y /campana).
 * Devuelve null únicamente si la ruta no corresponde a campaña o es un asset estático
 * (para que el wrapper de Netlify delegue en context.next()).
 */
export async function handleCampaignRequest(
  req: Request,
  deps: CampaignHandlerDeps = {}
): Promise<Response | null> {
  const url = new URL(req.url);

  if (isStaticAssetPath(url.pathname)) {
    return null;
  }

  const parsed = parseCampaignPath(url.pathname);
  if (!parsed.matched) {
    return null;
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const nowMs = (deps.now ?? Date.now)();
  const supabaseUrl = deps.supabaseUrl ?? SUPABASE_URL;
  const supabaseAnonKey = deps.supabaseAnonKey ?? SUPABASE_ANON_KEY;
  const store = deps.catalogStore ?? defaultCatalogStore;
  const timeoutMs = deps.timeoutMs ?? SUPABASE_TIMEOUT_MS;

  // Preservar flujo especial de referidos si alguna URL de campaña llevara ?ref= o ?rid=
  const hasReferralParam = url.searchParams.has("ref") || url.searchParams.has("rid");
  const webAppShell = hasReferralParam
    ? null
    : await getWebAppShellHtml(url, deps, nowMs, timeoutMs);

  const renderResponseHtml = (opts: RenderCampaignPageOptions): string =>
    webAppShell ? injectCampaignIntoWebAppShell(webAppShell, opts) : renderCampaignPageHtml(opts);

  const publicVaryHeader = "query=ref|rid,header=Accept-Encoding";
  const applyReferralCachePolicy = (headers: Record<string, string>): Record<string, string> => {
    if (!hasReferralParam) return headers;
    return {
      ...headers,
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Pragma": "no-cache",
      "Netlify-CDN-Cache-Control": "no-store",
    };
  };

  // 1. Raíz /campana o /campana/ -> 200 OK escaparate general de campañas en la Web App V2.1
  if (parsed.isRoot) {
    const html = renderResponseHtml({
      mode: "root",
      title: "Planes y Campañas en tu ciudad",
      description:
        "Descubre rutas gastronómicas, eventos, fiestas y campañas activas en Recién Abierto.",
      imageUrl: CORPORATE_OG_IMAGE,
      isCorporateImage: true,
      canonicalUrl: `${SITE_ORIGIN}/campana/`,
      badgeText: "Campañas activas",
    });

    return new Response(html, {
      status: 200,
      headers: applyReferralCachePolicy({
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": "public, max-age=300, stale-while-revalidate=600",
        "Netlify-Vary": publicVaryHeader,
        "X-Campaign-OG-Source": webAppShell ? "root_webapp" : "root",
      }),
    });
  }

  // 2. Slug con formato inválido (protección inmediata anti-abuso, 0 llamadas a Supabase)
  if (!parsed.validSlug || !parsed.slug) {
    const html = renderResponseHtml({
      mode: "not_found",
      title: "Campaña no disponible",
      description:
        "Esta campaña no existe o ya no está activa. Descubre los planes y novedades vigentes en Recién Abierto.",
      imageUrl: CORPORATE_OG_IMAGE,
      isCorporateImage: true,
      canonicalUrl: `${SITE_ORIGIN}/campana/`,
      badgeText: "Campaña no disponible",
    });

    return new Response(html, {
      status: 404,
      headers: applyReferralCachePolicy({
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": "public, max-age=120",
        "Netlify-Vary": publicVaryHeader,
        "X-Robots-Tag": "noindex, nofollow",
        "X-Campaign-OG-Source": "invalid_slug",
      }),
    });
  }

  const slug = parsed.slug;

  // 3. Consulta al catálogo de campañas activas (en memoria / single-flight con cooldown anti-flood)
  const lookup = await store.lookupSlug(slug, {
    fetchImpl,
    supabaseUrl,
    supabaseAnonKey,
    nowMs,
    timeoutMs,
  });

  // 4. Error temporal de Supabase (sin respaldo válido en memoria):
  //    - NUNCA cachear en CDN ni navegador ni proxies intermedios (no-store + Vary: User-Agent).
  //    - Rastreadores sociales -> 503 Retry-After (evita que WhatsApp cachee un fallback genérico).
  //    - Navegadores humanos -> 200 con shell Web App V2.1 (carga directa en cliente) o fallback app.
  if (!lookup.ok) {
    const isCrawler = isSocialOrSearchCrawler(req.headers.get("user-agent"));
    if (isCrawler) {
      return new Response("Servicio temporalmente no disponible. Reintente en unos segundos.", {
        status: 503,
        headers: {
          "Content-Type": "text/plain; charset=UTF-8",
          "Retry-After": "30",
          "Cache-Control": "no-store, no-cache, must-revalidate",
          "Pragma": "no-cache",
          "Netlify-CDN-Cache-Control": "no-store",
          "Vary": "User-Agent",
          "X-Campaign-OG-Source": "supabase_error_crawler_503",
        },
      });
    }

    const html = renderResponseHtml({
      mode: "error_fallback",
      slug,
      title: "Campaña en Recién Abierto",
      description:
        "Descubre los establecimientos participantes, el mapa interactivo y las novedades en Recién Abierto.",
      imageUrl: CORPORATE_OG_IMAGE,
      isCorporateImage: true,
      canonicalUrl: `${SITE_ORIGIN}/campana/${encodeURIComponent(slug)}`,
      badgeText: "Campaña especial",
    });

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Pragma": "no-cache",
        "Netlify-CDN-Cache-Control": "no-store",
        "Vary": "User-Agent",
        "X-Robots-Tag": "noindex, nofollow",
        "X-Campaign-OG-Source": "supabase_error_browser_fallback",
      },
    });
  }

  // 5. Campaña no encontrada (inexistente o desactivada en Supabase -> RLS la oculta)
  if (!lookup.campaign) {
    const html = renderResponseHtml({
      mode: "not_found",
      slug,
      title: "Campaña no disponible",
      description:
        "Esta campaña ya no está disponible. Descubre las campañas y planes activos en Recién Abierto.",
      imageUrl: CORPORATE_OG_IMAGE,
      isCorporateImage: true,
      canonicalUrl: `${SITE_ORIGIN}/campana/`,
      badgeText: "Campaña no disponible",
    });

    return new Response(html, {
      status: 404,
      headers: applyReferralCachePolicy({
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": "public, max-age=60",
        "Netlify-Vary": publicVaryHeader,
        "X-Robots-Tag": "noindex, nofollow",
        "X-Campaign-OG-Source": "not_found",
      }),
    });
  }

  // 6. Evaluación de vigencia temporal en Europe/Madrid
  const availability = evaluateCampaignAvailability(lookup.campaign, nowMs);

  if (availability === "expired") {
    const expiredTitle = cleanDescription(lookup.campaign.name, 90) || "Campaña finalizada";
    const html = renderResponseHtml({
      mode: "expired",
      slug,
      title: `${expiredTitle} · Finalizada`,
      description:
        "Esta campaña ya ha concluido. Explora nuevas rutas, aperturas y eventos activos en Recién Abierto.",
      imageUrl: CORPORATE_OG_IMAGE,
      isCorporateImage: true,
      canonicalUrl: `${SITE_ORIGIN}/campana/`,
      badgeText: "Campaña finalizada",
    });

    return new Response(html, {
      status: 410,
      headers: applyReferralCachePolicy({
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": "public, max-age=300",
        "Netlify-Vary": publicVaryHeader,
        "X-Robots-Tag": "noindex, nofollow",
        "X-Campaign-OG-Source": "expired_410",
      }),
    });
  }

  if (availability === "inactive") {
    const html = renderResponseHtml({
      mode: "not_found",
      slug,
      title: "Campaña no disponible",
      description:
        "Esta campaña no está activa en este momento. Explora las novedades vigentes en Recién Abierto.",
      imageUrl: CORPORATE_OG_IMAGE,
      isCorporateImage: true,
      canonicalUrl: `${SITE_ORIGIN}/campana/`,
      badgeText: "Campaña no disponible",
    });

    return new Response(html, {
      status: 404,
      headers: applyReferralCachePolicy({
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": "public, max-age=60",
        "Netlify-Vary": publicVaryHeader,
        "X-Robots-Tag": "noindex, nofollow",
        "X-Campaign-OG-Source": "inactive_404",
      }),
    });
  }

  // 7. Campaña activa y vigente -> 200 OK con Web App V2.1 + Open Graph dinámico + JSON-LD + caché CDN manual
  const camp = lookup.campaign;
  const resolvedImage = resolveSafeHttpsImage(camp.hero_image_url, camp.slug);
  const ogTitle = cleanDescription(camp.name, 110) || "Campaña en Recién Abierto";
  const ogDesc = cleanDescription(
    camp.banner_text ||
      camp.subtitle ||
      camp.description ||
      "Descubre los establecimientos participantes y novedades en Recién Abierto.",
    220
  );
  const canonicalUrl = `${SITE_ORIGIN}/campana/${encodeURIComponent(camp.slug)}`;

  const html = renderResponseHtml({
    mode: "active",
    slug: camp.slug,
    title: ogTitle,
    description: ogDesc,
    imageUrl: resolvedImage.url,
    isCorporateImage: resolvedImage.isCorporateFallback,
    canonicalUrl,
    badgeText: "Campaña especial",
    startDate: camp.start_date ?? null,
    endDate: camp.end_date ?? null,
  });

  // Si vino del respaldo stale por microcorte de Supabase, usar caché CDN muy breve (30 s)
  const cdnCacheHeader =
    lookup.source === "stale_fallback"
      ? "public, max-age=30"
      : "public, max-age=150, stale-while-revalidate=30";

  return new Response(html, {
    status: 200,
    headers: applyReferralCachePolicy({
      "Content-Type": "text/html; charset=UTF-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Netlify-CDN-Cache-Control": cdnCacheHeader,
      "Netlify-Vary": publicVaryHeader,
      "X-Campaign-OG-Source": webAppShell ? `${lookup.source}_webapp` : lookup.source,
    }),
  });
}
