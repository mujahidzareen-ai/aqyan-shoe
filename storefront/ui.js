export const $ = (selector, root = document) => root.querySelector(selector);
export const icon = (id) => '<svg class="icon" aria-hidden="true"><use href="#' + id + '"/></svg>';
export const asset = (file) => '/assets/' + file;

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

const sourceCache = new Map();
const renderCache = new Map();

function loadSource(url) {
  if (sourceCache.has(url)) return sourceCache.get(url);
  const source = new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
  sourceCache.set(url, source);
  return source;
}

function tintedImage(url, colour) {
  const key = url + colour;
  if (renderCache.has(key)) return renderCache.get(key);
  const promise = loadSource(url).then((image) => {
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const rgb = [1, 3, 5].map((offset) => parseInt(colour.slice(offset, offset + 2), 16));
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      const [red, green, blue] = data.subarray(i, i + 3);
      const cyan = Math.min(green - red, blue - red);
      if (cyan < 11 || green < 30 || blue > green * 1.4) continue;
      const opacity = Math.min(1, (cyan - 11) / 23);
      const lightness = 0.22 * red + 0.65 * green + 0.13 * blue;
      const shade = (lightness - 109) * 0.83;
      for (let channel = 0; channel < 3; channel += 1) {
        const replacement = Math.min(255, Math.max(0, rgb[channel] + shade));
        data[i + channel] = data[i + channel] * (1 - opacity) + replacement * opacity;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : url), 'image/webp', 0.88));
  }).catch(() => url);
  renderCache.set(key, promise);
  return promise;
}

const pendingImages = new WeakMap();
const lazyShoes = new WeakMap();
const observer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    const details = lazyShoes.get(entry.target);
    if (details) paint(entry.target, ...details);
  }
}, { rootMargin: '280px 0px' }) : null;

function paint(image, product, variant) {
  observer?.unobserve(image);
  const identity = Symbol();
  pendingImages.set(image, identity);
  const url = asset(product.image);
  tintedImage(url, variant.hex).then((href) => {
    if (pendingImages.get(image) !== identity) return;
    image.src = href;
    image.classList.add('photo-ready');
  });
}

export function productImage(product, variant) {
  return '<img class="catalogue-photo" data-shoe="' + escapeHtml(product.id) + '" data-shade="'
    + escapeHtml(variant.name) + '" alt="' + escapeHtml(product.name + ' in ' + variant.name) + '" width="432" height="320">';
}

export function preparePhoto(image, product, variant, lazy = false) {
  image.alt = product.name + ' in ' + variant.name;
  image.dataset.shade = variant.name;
  if (lazy && observer) {
    lazyShoes.set(image, [product, variant]);
    observer.observe(image);
  } else {
    paint(image, product, variant);
  }
}

export async function postJson(url, payload) {
  let response;
  try {
    response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch {
    throw new Error('Connection interrupted. Please retry.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || 'This could not be submitted. Please retry.');
  return result;
}
