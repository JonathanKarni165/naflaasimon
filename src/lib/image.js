// Profile photos: iPhone HEIC/HEIF files become JPEG in the browser before upload, and big photos are scaled
// down so they upload fast and stay under the size limit. The HEIC decoder (heic2any) loads only when needed.
const MAX_SIDE = 1600;
export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif';

export const isHeic = (f) => /^image\/hei[cf](-sequence)?$/i.test(f.type || '') || /\.hei[cf]$/i.test(f.name || '');

async function decode(blob) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob); } catch { /* not decodable natively */ }
  }
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(blob); const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('decode')); };
    img.src = url;
  });
}

function toJpeg(img) {
  const w = img.width || img.naturalWidth; const h = img.height || img.naturalHeight;
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error('encode'))), 'image/jpeg', 0.86));
}

/** Returns a File ready to upload (JPEG/PNG/WebP), or throws an error with a Hebrew message. */
export async function prepareProfilePhoto(file) {
  const heic = isHeic(file);
  if (!heic && !/^image\/(jpeg|png|webp|gif)$/.test(file.type || '')) throw new Error('אפשר להעלות רק תמונה (JPG, PNG, WebP או HEIC מאייפון)');
  if (file.size > 30 * 1024 * 1024) throw new Error('התמונה גדולה מדי (עד 30MB)');
  // Small regular photos go up as they are.
  if (!heic && file.size <= 3 * 1024 * 1024) return file;
  try {
    let img;
    if (heic) {
      // Safari can open HEIC itself; other browsers use the decoder.
      try { img = await decode(file); } catch {
        const { default: heic2any } = await import('heic2any');
        const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 });
        img = await decode(Array.isArray(out) ? out[0] : out);
      }
    } else img = await decode(file);
    const jpg = await toJpeg(img);
    return new File([jpg], (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    if (heic) throw new Error('לא הצלחנו לפתוח את קובץ ה-HEIC. נסו לשמור את התמונה כ-JPG או לצלם מסך שלה ולהעלות שוב');
    return file;
  }
}
