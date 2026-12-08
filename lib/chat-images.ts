export interface ChatImageAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
}

export const MAX_CHAT_IMAGES = 4;
export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB raw input cap
export const MAX_ENCODED_DATA_URL_LENGTH = 3_500_000; // ~2.5 MB binary after base64
export const DATA_URL_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i;

export function isValidChatImageDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_ENCODED_DATA_URL_LENGTH &&
    DATA_URL_IMAGE_RE.test(value)
  );
}

export function sanitizeIncomingChatImages(raw: unknown, maxCount = MAX_CHAT_IMAGES): ChatImageAttachment[] {
  if (!Array.isArray(raw)) return [];
  const result: ChatImageAttachment[] = [];
  for (const item of raw) {
    if (result.length >= maxCount) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const dataUrl = rec.dataUrl;
    if (!isValidChatImageDataUrl(dataUrl)) continue;
    const mimeMatch = dataUrl.match(/^data:(image\/[a-z0-9+.-]+);base64,/i);
    const mimeType = mimeMatch ? mimeMatch[1].toLowerCase() : 'image/png';
    const rawName = typeof rec.name === 'string' ? rec.name.trim().slice(0, 80) : '';
    result.push({
      id: typeof rec.id === 'string' && rec.id ? rec.id.slice(0, 48) : `img_${result.length + 1}`,
      name: rawName || `image-${result.length + 1}.png`,
      mimeType,
      dataUrl,
      sizeBytes: typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes) ? rec.sizeBytes : Math.floor((dataUrl.length * 3) / 4),
    });
  }
  return result;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('无法读取图片文件'));
      }
    };
    reader.onerror = () => reject(new Error('读取图片文件失败'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片解析失败，请确认文件未损坏'));
    img.src = src;
  });
}

/**
 * Compress & normalize an uploaded or pasted image File in the browser.
 * Caps longest side to 1600px and keeps payload compact for fast vision API calls.
 */
export async function compressImageFileToAttachment(file: File): Promise<ChatImageAttachment> {
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
  const mime = (file.type || '').toLowerCase();
  if (!allowedTypes.has(mime)) {
    throw new Error(`不支持的图片格式（${file.type || '未知'}），请使用 PNG、JPG、WebP 或 GIF`);
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error(`图片「${file.name || '截图'}」超过 15MB 上限，请裁剪后再试`);
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  // Preserve animated GIFs directly if already within size budget
  if (mime === 'image/gif' && rawDataUrl.length <= 1_800_000) {
    return {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: file.name || `screenshot-${Date.now()}.gif`,
      mimeType: 'image/gif',
      dataUrl: rawDataUrl,
      sizeBytes: file.size,
    };
  }

  const img = await loadHtmlImage(rawDataUrl);
  const maxDim = 1600;
  let targetWidth = img.naturalWidth || img.width || 1;
  let targetHeight = img.naturalHeight || img.height || 1;

  if (targetWidth > maxDim || targetHeight > maxDim) {
    const ratio = Math.min(maxDim / targetWidth, maxDim / targetHeight);
    targetWidth = Math.max(1, Math.round(targetWidth * ratio));
    targetHeight = Math.max(1, Math.round(targetHeight * ratio));
  }

  // If already small enough and doesn't need resize, keep original PNG/JPG/WebP
  if (
    targetWidth === (img.naturalWidth || img.width) &&
    targetHeight === (img.naturalHeight || img.height) &&
    rawDataUrl.length <= 650_000 &&
    DATA_URL_IMAGE_RE.test(rawDataUrl)
  ) {
    return {
      id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: file.name || `screenshot-${Date.now()}.png`,
      mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
      dataUrl: rawDataUrl,
      sizeBytes: Math.floor((rawDataUrl.length * 3) / 4),
    };
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('浏览器画布不可用，无法压缩图片');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Prefer WebP/PNG if transparent/PNG, otherwise JPEG for compact screenshots
  let outDataUrl = canvas.toDataURL(mime === 'image/png' ? 'image/webp' : 'image/jpeg', 0.86);
  // Fallback if browser doesn't support webp encoding (outputs image/png)
  if (outDataUrl.length > 1_200_000) {
    // Fill white background for JPEG fallback in case source had transparency
    const jpegCanvas = document.createElement('canvas');
    jpegCanvas.width = targetWidth;
    jpegCanvas.height = targetHeight;
    const jctx = jpegCanvas.getContext('2d');
    if (jctx) {
      jctx.fillStyle = '#ffffff';
      jctx.fillRect(0, 0, targetWidth, targetHeight);
      jctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      outDataUrl = jpegCanvas.toDataURL('image/jpeg', 0.82);
    }
  }

  if (!isValidChatImageDataUrl(outDataUrl)) {
    throw new Error(`图片「${file.name || '截图'}」压缩后仍过大，请缩小分辨率后重试`);
  }

  const outMimeMatch = outDataUrl.match(/^data:(image\/[a-z0-9+.-]+);base64,/i);
  const outMime = outMimeMatch ? outMimeMatch[1].toLowerCase() : 'image/jpeg';

  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name || `screenshot-${Date.now()}.${outMime === 'image/png' ? 'png' : outMime === 'image/webp' ? 'webp' : 'jpg'}`,
    mimeType: outMime,
    dataUrl: outDataUrl,
    sizeBytes: Math.floor((outDataUrl.length * 3) / 4),
  };
}
