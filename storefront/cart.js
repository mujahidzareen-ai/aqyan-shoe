import { productById, isAvailable } from './catalogue.js';

export const bagKey = 'aqyan-booking-bag-v1';
export const maxLines = 18;
export const maxQuantity = 9;
const formatter = new Intl.NumberFormat('en-PK');
export const money = (value) => 'PKR ' + formatter.format(value);

export function productLine(line) {
  const product = productById.get(line?.id);
  const variant = product?.variants[line?.colour];
  return { product, variant };
}

export function isValidLine(line) {
  const { product, variant } = productLine(line);
  return Number.isInteger(line?.colour) && isAvailable(product, variant, line?.size)
    && Number.isInteger(line?.quantity) && line.quantity >= 1 && line.quantity <= maxQuantity;
}

export function readBag() {
  try {
    const lines = JSON.parse(localStorage.getItem(bagKey) ?? '[]');
    return Array.isArray(lines) ? lines.filter(isValidLine).slice(0, maxLines) : [];
  } catch {
    return [];
  }
}

let bag = readBag();
export function getBag() { return bag; }

function publish() {
  try {
    localStorage.setItem(bagKey, JSON.stringify(bag));
  } catch {
    // This tab can still use its bag if browser storage is disabled.
  }
  window.dispatchEvent(new Event('aqyan-bag'));
}

export function addPair(id, colour, size) {
  const index = bag.findIndex((line) => line.id === id && line.colour === colour && line.size === size);
  if (index >= 0) return updateQuantity(index, bag[index].quantity + 1);
  if (bag.length >= maxLines) return false;
  const line = { id, colour, size, quantity: 1 };
  if (!isValidLine(line)) return false;
  bag.push(line);
  publish();
  return true;
}

export function updateQuantity(index, quantity) {
  const line = bag[index];
  if (!line || !Number.isInteger(quantity) || quantity < 0 || quantity > maxQuantity) return false;
  if (quantity === 0) bag.splice(index, 1);
  else line.quantity = quantity;
  publish();
  return true;
}

export function clearBag() {
  bag = [];
  publish();
}

export function subtotal(lines = bag) {
  return lines.reduce((sum, line) => sum + productLine(line).product.price * line.quantity, 0);
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== bagKey && event.key !== null) return;
    bag = readBag();
    window.dispatchEvent(new Event('aqyan-bag'));
  });
}
