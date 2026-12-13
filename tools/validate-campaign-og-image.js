#!/usr/bin/env node
/**
 * tools/validate-campaign-og-image.js
 * Pauta preventiva automatizada para validar imágenes Open Graph de campañas
 * antes o después de publicarlas en Supabase Storage.
 *
 * Modos de uso:
 *   node --use-system-ca tools/validate-campaign-og-image.js --file <ruta-local>
 *   node --use-system-ca tools/validate-campaign-og-image.js --url <https://...>
 *   node --use-system-ca tools/validate-campaign-og-image.js --supabase-all
 *
 * Umbrales recomendados para compatibilidad máxima con WhatsApp / Meta / Telegram:
 *   - Formato recomendado: JPEG (también aceptado PNG si pesa < 250 KB)
 *   - Peso objetivo: <= 200 KB (aviso entre 200-300 KB; fallo > 300 KB por riesgo en WhatsApp)
 *   - Ancho mínimo: >= 600 px (recomendado 1200x630, relación 1.91:1)
 *   - Accesibilidad pública: HTTP 200 con HTTPS sin redirecciones rotas
 */
const fs = require('fs');
const https = require('https');
const http = require('http');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://ioghcoouqehcpplhspyd.supabase.co';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlvZ2hjb291cWVoY3BwbGhzcHlkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk4NTQ1NDksImV4cCI6MjA3NTQzMDU0OX0.4ynUrBlb1eMZA5gptIxjunfveIwTdVDpSRjeF2mc-g0';

const IDEAL_MAX_KB = 200;
const HARD_MAX_KB = 300;
const MIN_WIDTH = 600;

function fetchUrl(urlStr, headers = {}, maxRedirects = 4) {
  return new Promise((resolve, reject) => {
    function step(cur, rem) {
      const u = new URL(cur);
      const lib = u.protocol === 'https:' ? https : http;
      const req = lib.get(cur, { headers }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && rem > 0) {
            return step(new URL(res.headers.location, cur).toString(), rem - 1);
          }
          resolve({ status: res.statusCode, headers: res.headers, body: buf, finalUrl: cur });
        });
      });
      req.on('error', reject);
      req.setTimeout(15000, () => req.destroy(new Error('Timeout')));
    }
    step(urlStr, maxRedirects);
  });
}

function parseImageHeader(buf) {
  if (!buf || buf.length < 24) return { format: 'UNKNOWN', width: null, height: null };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: 'PNG', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && buf.length >= 30) {
      return { format: 'WEBP', width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    }
    if (chunk === 'VP8 ' && buf.length >= 30) {
      return { format: 'WEBP', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    }
    if (chunk === 'VP8L' && buf.length >= 25) {
      const b = buf.readUInt32LE(21);
      return { format: 'WEBP', width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    return { format: 'WEBP', width: null, height: null };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) break;
      const m = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(m)) {
        return { format: 'JPEG', height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      }
      if (len < 2) break;
      i += 2 + len;
    }
    return { format: 'JPEG', width: null, height: null };
  }
  return { format: 'UNKNOWN', width: null, height: null };
}

function evaluateImageBuffer(label, buf, meta = {}) {
  const kb = Math.round((buf.length / 1024) * 10) / 10;
  const info = parseImageHeader(buf);
  const ratio = info.width && info.height ? Math.round((info.width / info.height) * 100) / 100 : null;
  const errors = [];
  const warnings = [];

  if (meta.url && !/^https:\/\//i.test(meta.url)) {
    errors.push('La URL no usa HTTPS.');
  }
  if (meta.status && meta.status !== 200) {
    errors.push(`HTTP ${meta.status} (se requiere 200).`);
  }
  if (!['JPEG', 'PNG'].includes(info.format)) {
    if (info.format === 'WEBP') {
      warnings.push('Formato WebP: algunos clientes antiguos de WhatsApp prefieren JPEG.');
    } else {
      errors.push(`Formato no soportado para OG: ${info.format}.`);
    }
  }
  if (kb > HARD_MAX_KB) {
    errors.push(`Peso excesivo (${kb} KB > ${HARD_MAX_KB} KB). Alto riesgo de fallo en WhatsApp.`);
  } else if (kb > IDEAL_MAX_KB) {
    warnings.push(`Peso por encima del objetivo ideal (${kb} KB > ${IDEAL_MAX_KB} KB).`);
  }
  if (!info.width || !info.height) {
    errors.push('No se pudieron leer las dimensiones de la imagen.');
  } else {
    if (info.width < MIN_WIDTH) {
      warnings.push(`Ancho reducido (${info.width}px < ${MIN_WIDTH}px).`);
    }
    if (ratio !== null && (ratio < 1.2 || ratio > 2.4)) {
      warnings.push(`Relación de aspecto ${ratio}:1 alejada del estándar OG 1.91:1 (1200x630).`);
    }
  }

  const verdict = errors.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS';
  return { label, verdict, format: info.format, dims: info.width ? `${info.width}x${info.height}` : '?', ratio, kb, errors, warnings };
}

async function main() {
  const args = process.argv.slice(2);
  const results = [];

  if (args[0] === '--file' && args[1]) {
    const buf = fs.readFileSync(args[1]);
    results.push(evaluateImageBuffer(args[1], buf));
  } else if (args[0] === '--url' && args[1]) {
    const res = await fetchUrl(args[1], { 'User-Agent': 'WhatsApp/2.23.20.0' });
    results.push(evaluateImageBuffer(args[1], res.body, { url: args[1], status: res.status }));
  } else if (args[0] === '--supabase-all') {
    const sbRes = await fetchUrl(
      `${SUPABASE_URL}/rest/v1/special_campaigns?select=slug,name,hero_image_url&is_active=eq.true&order=priority.desc`,
      { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }
    );
    const camps = JSON.parse(sbRes.body.toString('utf8'));
    for (const c of camps) {
      if (!c.hero_image_url) {
        results.push({ label: c.slug, verdict: 'WARN', warnings: ['Sin hero_image_url (usará fallback corporativo)'], errors: [] });
        continue;
      }
      const imgRes = await fetchUrl(c.hero_image_url, { 'User-Agent': 'WhatsApp/2.23.20.0' });
      results.push(evaluateImageBuffer(c.slug, imgRes.body, { url: c.hero_image_url, status: imgRes.status }));
    }
  } else {
    console.log('Uso: node tools/validate-campaign-og-image.js [--file <path> | --url <url> | --supabase-all]');
    process.exit(1);
  }

  let hasFail = false;
  for (const r of results) {
    const icon = r.verdict === 'PASS' ? '✅' : r.verdict === 'WARN' ? '⚠️' : '❌';
    console.log(`${icon} [${r.verdict}] ${r.label} | ${r.format || '-'} ${r.dims || '-'} (${r.ratio || '-'} :1) | ${r.kb ?? '-'} KB`);
    for (const w of r.warnings || []) console.log(`    WARN: ${w}`);
    for (const e of r.errors || []) {
      console.log(`    ERROR: ${e}`);
      hasFail = true;
    }
  }
  process.exit(hasFail ? 1 : 0);
}

if (require.main === module) {
  main().catch((e) => {
    console.error('Fatal:', e.message);
    process.exit(1);
  });
}

module.exports = { evaluateImageBuffer, parseImageHeader };
