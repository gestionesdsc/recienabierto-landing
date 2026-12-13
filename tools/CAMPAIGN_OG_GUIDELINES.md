# Pauta Preventiva — Imágenes Open Graph de Campañas (Recién Abierto)

Para garantizar que todas las campañas compartidas por WhatsApp, Instagram, Facebook y Telegram muestren su portada correctamente (sin depender de despliegues de Netlify ni superar los límites de los rastreadores sociales):

## 1. Requisitos obligatorios antes de publicar una campaña

- **Formato:** `JPEG` (calidad 80–84%). Evitar `PNG` pesados para fotografías o carteles complejos.
- **Dimensiones recomendadas:** `1200 × 630 px` (relación `1,91:1`). Ancho mínimo absoluto: `600 px`.
- **Peso objetivo:** **≤ 200 KB** (máximo tolerado: `300 KB`; nunca publicar imágenes > 300 KB).
- **Encuadre seguro:** verificar visualmente que títulos, fechas y logotipos institucionales no queden recortados ni pegados al borde (en tarjetas de la landing se usa `object-fit: cover`).
- **Alojamiento:** URL pública `HTTPS` en nuestro bucket de Supabase Storage (`business-images/campaigns/<slug>/portada-og-YYYYMM.jpg`). Evitar depender de CDNs externos de terceros.
- **Conservación de originales:** al optimizar una imagen existente, subir el archivo con un nombre nuevo y conservar intacto el archivo original en Storage para permitir reversión inmediata.

## 2. Validación automatizada obligatoria

Antes de subir la imagen local:

```bash
node --use-system-ca tools/validate-campaign-og-image.js --file <ruta-a-la-imagen.jpg>
```

Tras guardar la URL en `public.special_campaigns.hero_image_url`:

```bash
node --use-system-ca tools/validate-campaign-og-image.js --url <https://...>
# o auditoría global de todas las campañas activas:
node --use-system-ca tools/validate-campaign-og-image.js --supabase-all
```

El comando devuelve `PASS` solo si el archivo cumple formato, dimensiones, accesibilidad HTTP 200 HTTPS y peso ≤ 200 KB (`WARN` entre 200–300 KB; `FAIL` > 300 KB).

## 3. Verificación real en dispositivos

Los límites de previsualización de WhatsApp pueden variar según cliente y versión. Tras publicar una campaña nueva o cambiar su portada, compartir el enlace real `https://www.recienabierto.com/campana/<slug>?src=share` en un chat de prueba en Android e iOS para confirmar la miniatura.
