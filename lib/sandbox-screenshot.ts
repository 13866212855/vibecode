export interface CapturedScreenshot {
  dataUrl: string;
  previewUrl: string;
}

interface CanvasSnapshot {
  left: number;
  top: number;
  width: number;
  height: number;
  dataUrl: string;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read screenshot blob'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length !== 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+);base64/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      arr[i] = bin.charCodeAt(i);
    }
    return new Blob([arr], { type: mime });
  } catch {
    return null;
  }
}

function canvasToEncodedResult(canvas: HTMLCanvasElement): Promise<CapturedScreenshot | null> {
  return new Promise((resolve) => {
    const tryMime = (mime: string, quality?: number, next?: () => void) => {
      try {
        canvas.toBlob(
          async (blob) => {
            if (blob && blob.size > 0) {
              try {
                const dataUrl = await blobToDataUrl(blob);
                const previewUrl = URL.createObjectURL(blob);
                resolve({ dataUrl, previewUrl });
                return;
              } catch {
                // try next
              }
            }
            if (next) {
              next();
            } else {
              // Final toDataURL fallback if toBlob returned null
              try {
                const fallbackDataUrl = canvas.toDataURL('image/png');
                const fallbackBlob = dataUrlToBlob(fallbackDataUrl);
                if (fallbackBlob && fallbackBlob.size > 0) {
                  resolve({
                    dataUrl: fallbackDataUrl,
                    previewUrl: URL.createObjectURL(fallbackBlob),
                  });
                  return;
                }
              } catch {
                // ignore
              }
              resolve(null);
            }
          },
          mime,
          quality
        );
      } catch {
        if (next) next();
        else resolve(null);
      }
    };

    tryMime('image/webp', 0.84, () => {
      tryMime('image/jpeg', 0.86, () => {
        tryMime('image/png', undefined);
      });
    });
  });
}

function loadImage(src: string, timeoutMs = 3500): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      reject(new Error('Image load timeout'));
    }, timeoutMs);

    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('Image load failed'));
    };
    img.src = src;
  });
}

function snapshotLiveCanvases(doc: Document): {
  map: Map<Element, CanvasSnapshot>;
  list: CanvasSnapshot[];
} {
  const map = new Map<Element, CanvasSnapshot>();
  const list: CanvasSnapshot[] = [];
  const canvases = Array.from(doc.querySelectorAll('canvas'));

  for (const cvs of canvases) {
    try {
      const rect = cvs.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0 || cvs.width <= 0 || cvs.height <= 0) continue;
      const dataUrl = cvs.toDataURL('image/png');
      if (!dataUrl || !dataUrl.startsWith('data:image/')) continue;
      const snap: CanvasSnapshot = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        dataUrl,
      };
      map.set(cvs, snap);
      list.push(snap);
    } catch {
      // Ignore tainted or unrendered canvases
    }
  }

  return { map, list };
}

function hasPixelVariation(canvas: HTMLCanvasElement): boolean {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const { width, height } = canvas;
    if (width <= 0 || height <= 0) return false;
    const stepX = Math.max(1, Math.floor(width / 12));
    const stepY = Math.max(1, Math.floor(height / 10));
    let firstPixel = '';
    for (let y = Math.floor(stepY / 2); y < height; y += stepY) {
      for (let x = Math.floor(stepX / 2); x < width; x += stepX) {
        const d = ctx.getImageData(x, y, 1, 1).data;
        const key = `${d[0]},${d[1]},${d[2]},${d[3]}`;
        if (!firstPixel) {
          firstPixel = key;
        } else if (key !== firstPixel) {
          return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

function resolveSafeBodyBg(doc: Document, win: Window): string {
  try {
    const bodyBg = doc.body ? win.getComputedStyle(doc.body).backgroundColor : '';
    if (bodyBg && bodyBg !== 'rgba(0, 0, 0, 0)' && bodyBg !== 'transparent') {
      return bodyBg;
    }
    const htmlBg = doc.documentElement ? win.getComputedStyle(doc.documentElement).backgroundColor : '';
    if (htmlBg && htmlBg !== 'rgba(0, 0, 0, 0)' && htmlBg !== 'transparent') {
      return htmlBg;
    }
  } catch {
    // ignore
  }
  return '#090d16';
}

function cloneDocumentForForeignObject(
  doc: Document,
  win: Window,
  canvasMap: Map<Element, CanvasSnapshot>,
  vw: number,
  vh: number
): string | null {
  try {
    const root = doc.documentElement;
    if (!root) return null;

    const origCanvases = Array.from(doc.querySelectorAll('canvas'));
    const clone = root.cloneNode(true) as Element;
    const clonedCanvases = Array.from(clone.querySelectorAll('canvas'));

    for (let i = 0; i < clonedCanvases.length; i++) {
      const clonedCvs = clonedCanvases[i];
      const origCvs = origCanvases[i];
      const snap = origCvs ? canvasMap.get(origCvs) : undefined;
      if (!snap || !clonedCvs.parentNode) {
        clonedCvs.parentNode?.removeChild(clonedCvs);
        continue;
      }

      const img = doc.createElement('img');
      img.setAttribute('src', snap.dataUrl);
      const existingStyle = clonedCvs.getAttribute('style') || '';
      const existingClass = clonedCvs.getAttribute('class') || '';
      if (existingClass) img.setAttribute('class', existingClass);
      img.setAttribute(
        'style',
        `${existingStyle};width:${Math.round(snap.width)}px;height:${Math.round(snap.height)}px;display:block;`
      );
      clonedCvs.parentNode.replaceChild(img, clonedCvs);
    }

    clone.querySelectorAll('script, noscript').forEach((el) => el.parentNode?.removeChild(el));

    clone.querySelectorAll('link[rel="stylesheet"], link[rel="icon"]').forEach((el) => {
      el.parentNode?.removeChild(el);
    });

    clone.querySelectorAll('img').forEach((el) => {
      const src = el.getAttribute('src') || '';
      if (!src) return;
      if (!src.startsWith('data:image/')) {
        el.setAttribute(
          'src',
          'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
        );
      }
    });

    const bgColor = resolveSafeBodyBg(doc, win);
    clone.setAttribute('xmlns', 'http://www.w3.org/1999/xhtml');
    const clonedBody = clone.querySelector('body');
    if (clonedBody) {
      const prevStyle = clonedBody.getAttribute('style') || '';
      clonedBody.setAttribute(
        'style',
        `${prevStyle};width:${vw}px;height:${vh}px;min-height:${vh}px;margin:0;background-color:${bgColor};overflow:hidden;`
      );
    }

    const serialized = new XMLSerializer().serializeToString(clone);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${vw}" height="${vh}"><foreignObject x="0" y="0" width="100%" height="100%">${serialized}</foreignObject></svg>`;
  } catch {
    return null;
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}

function isOpaqueColor(color: string | undefined): boolean {
  if (!color) return false;
  const c = color.trim().toLowerCase();
  if (!c || c === 'transparent' || c === 'none') return false;
  const rgbaMatch = c.match(/^rgba?\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\s*\)$/);
  if (rgbaMatch && parseFloat(rgbaMatch[1]) <= 0) return false;
  return true;
}

async function renderDirectDomAndCanvasComposite(
  doc: Document,
  win: Window,
  canvasMap: Map<Element, CanvasSnapshot>,
  vw: number,
  vh: number,
  outWidth: number,
  outHeight: number
): Promise<HTMLCanvasElement | null> {
  // Always use a brand-new untainted canvas for Pass 2
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outWidth;
  outCanvas.height = outHeight;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return null;

  const scaleX = outWidth / vw;
  const scaleY = outHeight / vh;
  const avgScale = (scaleX + scaleY) / 2;
  const bg = resolveSafeBodyBg(doc, win);

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, outWidth, outHeight);

  if (!doc.body) return outCanvas;

  // Walk DOM elements in paint order so canvases, SVGs, CSS shapes, lines, circles, and text render cleanly
  const walker = doc.createTreeWalker(doc.body, 1 /* NodeFilter.SHOW_ELEMENT */);
  const elements: Element[] = [doc.body];
  let node = walker.nextNode();
  while (node) {
    elements.push(node as Element);
    node = walker.nextNode();
  }

  for (const el of elements) {
    const tag = el.tagName?.toUpperCase() || '';
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'HEAD' || tag === 'META' || tag === 'TITLE') {
      continue;
    }
    if (tag !== 'SVG' && typeof el.closest === 'function' && el.closest('svg')) {
      continue;
    }

    let style: CSSStyleDeclaration;
    let rect: DOMRect;
    try {
      style = win.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) {
        continue;
      }
      rect = el.getBoundingClientRect();
    } catch {
      continue;
    }

    if (rect.width <= 0 || rect.height <= 0) continue;

    const x = rect.left * scaleX;
    const y = rect.top * scaleY;
    const w = rect.width * scaleX;
    const h = rect.height * scaleY;

    // 1. Live <canvas> bitmap
    if (tag === 'CANVAS') {
      const snap = canvasMap.get(el);
      if (snap) {
        try {
          const img = await loadImage(snap.dataUrl, 2500);
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, parseFloat(style.opacity || '1') || 1));
          ctx.drawImage(img, x, y, w, h);
          ctx.restore();
        } catch {
          // ignore
        }
      }
      continue;
    }

    // 2. Standalone <svg> (never contains foreignObject, safe from canvas taint)
    if (tag === 'SVG') {
      try {
        const svgClone = el.cloneNode(true) as Element;
        svgClone.querySelectorAll('foreignObject').forEach((fo) => fo.parentNode?.removeChild(fo));
        svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        if (!svgClone.getAttribute('width')) svgClone.setAttribute('width', String(Math.round(rect.width)));
        if (!svgClone.getAttribute('height')) svgClone.setAttribute('height', String(Math.round(rect.height)));

        const inlineCss = Array.from(doc.querySelectorAll('style'))
          .map((s) => s.textContent || '')
          .filter((t) => t.trim() && !t.includes('@import'))
          .join('\n');
        if (inlineCss) {
          const defs = doc.createElementNS('http://www.w3.org/2000/svg', 'style');
          defs.textContent = inlineCss;
          svgClone.insertBefore(defs, svgClone.firstChild);
        }

        const svgStr = new XMLSerializer().serializeToString(svgClone);
        const svgImg = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`, 2500);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, parseFloat(style.opacity || '1') || 1));
        ctx.drawImage(svgImg, x, y, w, h);
        ctx.restore();
      } catch {
        // ignore SVG rasterization failure
      }
      continue;
    }

    // Skip drawing body's own background twice
    if (el !== doc.body) {
      const opacity = Math.max(0, Math.min(1, parseFloat(style.opacity || '1') || 1));
      const borderRadiusRaw = style.borderTopLeftRadius || '0px';
      let radiusPx = 0;
      if (borderRadiusRaw.endsWith('%')) {
        radiusPx = (Math.min(w, h) * parseFloat(borderRadiusRaw)) / 100;
      } else {
        radiusPx = (parseFloat(borderRadiusRaw) || 0) * avgScale;
      }

      // Draw element background color or simple gradient
      if (isOpaqueColor(style.backgroundColor)) {
        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.fillStyle = style.backgroundColor;
        drawRoundedRectPath(ctx, x, y, w, h, radiusPx);
        ctx.fill();
        ctx.restore();
      } else if (style.backgroundImage && style.backgroundImage.includes('gradient')) {
        const colorMatches = style.backgroundImage.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g);
        if (colorMatches && colorMatches.length > 0) {
          ctx.save();
          ctx.globalAlpha = opacity;
          const grad = ctx.createLinearGradient(x, y, x + w, y + h);
          grad.addColorStop(0, colorMatches[0]);
          grad.addColorStop(1, colorMatches[colorMatches.length - 1]);
          ctx.fillStyle = grad;
          drawRoundedRectPath(ctx, x, y, w, h, radiusPx);
          ctx.fill();
          ctx.restore();
        }
      }

      // Draw borders (catches CSS <hr> / border-top / border-left lines & framed circles/cards)
      const bt = (parseFloat(style.borderTopWidth) || 0) * avgScale;
      const bb = (parseFloat(style.borderBottomWidth) || 0) * avgScale;
      const bl = (parseFloat(style.borderLeftWidth) || 0) * avgScale;
      const br = (parseFloat(style.borderRightWidth) || 0) * avgScale;

      if (bt > 0 && bb > 0 && bl > 0 && br > 0 && isOpaqueColor(style.borderTopColor)) {
        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.strokeStyle = style.borderTopColor;
        ctx.lineWidth = Math.max(1, bt);
        drawRoundedRectPath(ctx, x, y, w, h, radiusPx);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = opacity;
        if (bt > 0 && isOpaqueColor(style.borderTopColor)) {
          ctx.fillStyle = style.borderTopColor;
          ctx.fillRect(x, y, w, Math.max(1, bt));
        }
        if (bb > 0 && isOpaqueColor(style.borderBottomColor)) {
          ctx.fillStyle = style.borderBottomColor;
          ctx.fillRect(x, y + h - Math.max(1, bb), w, Math.max(1, bb));
        }
        if (bl > 0 && isOpaqueColor(style.borderLeftColor)) {
          ctx.fillStyle = style.borderLeftColor;
          ctx.fillRect(x, y, Math.max(1, bl), h);
        }
        if (br > 0 && isOpaqueColor(style.borderRightColor)) {
          ctx.fillStyle = style.borderRightColor;
          ctx.fillRect(x + w - Math.max(1, br), y, Math.max(1, br), h);
        }
        ctx.restore();
      }
    }

    // 3. Direct text nodes inside element
    const directText = Array.from(el.childNodes)
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (directText && isOpaqueColor(style.color)) {
      const fontSize = Math.max(9, (parseFloat(style.fontSize) || 14) * avgScale);
      const fontWeight = style.fontWeight || '400';
      const paddingLeft = (parseFloat(style.paddingLeft) || 0) * scaleX;
      const paddingTop = (parseFloat(style.paddingTop) || 0) * scaleY;
      ctx.save();
      ctx.fillStyle = style.color;
      ctx.font = `${fontWeight} ${fontSize}px sans-serif`;
      ctx.textBaseline = 'top';
      const drawX = style.textAlign === 'center' ? x + w / 2 : x + paddingLeft;
      ctx.textAlign = style.textAlign === 'center' ? 'center' : 'left';
      ctx.fillText(directText.slice(0, 64), drawX, y + paddingTop, Math.max(20, w - paddingLeft));
      ctx.restore();
    }
  }

  return outCanvas;
}

export async function captureIframeScreenshot(
  iframe: HTMLIFrameElement | null
): Promise<CapturedScreenshot | null> {
  if (!iframe || typeof window === 'undefined') return null;

  let doc: Document | null = null;
  let win: Window | null = null;
  try {
    doc = iframe.contentDocument;
    win = iframe.contentWindow;
  } catch {
    return null;
  }
  if (!doc || !win || !doc.body) return null;

  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

  const rect = iframe.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10 || win.innerWidth < 10 || win.innerHeight < 10) {
    // Hidden iframe (e.g. mobile chat tab active) - fall back to captureHtmlOffscreen
    return null;
  }
  const vw = Math.max(win.innerWidth || Math.round(rect.width), 320);
  const vh = Math.max(win.innerHeight || Math.round(rect.height), 240);

  const maxOutWidth = 720;
  const scale = Math.min(1, maxOutWidth / vw);
  const outWidth = Math.max(320, Math.round(vw * scale));
  const outHeight = Math.max(200, Math.round(vh * scale));

  const { map: canvasMap, list: canvasList } = snapshotLiveCanvases(doc);

  // Pass 1: Try SVG <foreignObject> on its OWN isolated canvas using data: URI (never taints Pass 2)
  const svgMarkup = cloneDocumentForForeignObject(doc, win, canvasMap, vw, vh);
  if (svgMarkup) {
    const svgCanvas = document.createElement('canvas');
    svgCanvas.width = outWidth;
    svgCanvas.height = outHeight;
    const svgCtx = svgCanvas.getContext('2d');
    if (svgCtx) {
      const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
      try {
        const svgImg = await loadImage(svgDataUrl, 3000);
        svgCtx.fillStyle = resolveSafeBodyBg(doc, win);
        svgCtx.fillRect(0, 0, outWidth, outHeight);
        svgCtx.drawImage(svgImg, 0, 0, outWidth, outHeight);

        // Ensure canvas is untainted and actually drew visible content
        svgCtx.getImageData(0, 0, 1, 1);
        const hasContent = hasPixelVariation(svgCanvas) || (canvasList.length === 0 && !doc.body.innerText.trim());
        if (hasContent) {
          const encoded = await canvasToEncodedResult(svgCanvas);
          if (encoded) return encoded;
        }
      } catch {
        // Fall through to completely clean Pass 2 untainted canvas
      }
    }
  }

  // Pass 2: Pure 2D untainted composite renderer (Canvas bitmaps + standalone SVGs + CSS shapes/borders/text)
  const compositeCanvas = await renderDirectDomAndCanvasComposite(
    doc,
    win,
    canvasMap,
    vw,
    vh,
    outWidth,
    outHeight
  );
  if (!compositeCanvas) return null;

  return canvasToEncodedResult(compositeCanvas);
}

export async function captureHtmlOffscreen(rawHtml: string): Promise<CapturedScreenshot | null> {
  if (!rawHtml || typeof document === 'undefined') return null;

  const html = rawHtml.replace(
    /<script\b[^>]*src=["']https?:\/\/cdn\.tailwindcss\.com[^"']*["'][^>]*>\s*<\/script>/gi,
    '<script src="/vendor/tailwind-play.js"></script>'
  );

  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
  iframe.style.position = 'fixed';
  iframe.style.left = '-9999px';
  iframe.style.top = '0';
  iframe.style.width = '960px';
  iframe.style.height = '600px';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.border = '0';

  document.body.appendChild(iframe);

  try {
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 2500);
      iframe.onload = () => {
        window.clearTimeout(timer);
        resolve();
      };
      iframe.srcdoc = html;
    });

    await new Promise<void>((resolve) => window.setTimeout(resolve, 900));
    return await captureIframeScreenshot(iframe);
  } catch {
    return null;
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}
