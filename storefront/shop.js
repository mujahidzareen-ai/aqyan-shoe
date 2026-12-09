import { collectionNames, heroSlides, isAvailable, products, productById } from './catalogue.js';
import { store } from './config.js';
import { addPair, getBag, maxQuantity, money, productLine, subtotal, updateQuantity } from './cart.js';
import { $, asset, escapeHtml, icon, preparePhoto, productImage } from './ui.js';

const grid = $('#product-grid');
const sizeFilter = $('#size-filter');
const productDialog = $('#product-dialog');
const productDetails = $('#product-details');
const bagDialog = $('#bag-dialog');
const queryBox = $('#search-query');
const suggestions = $('#suggestions');
const menuButton = $('.menu-button');
const nav = $('#primary-nav');
const pageParams = new URLSearchParams(location.search);
const collection = pageParams.get('collection');
const state = { collection: collectionNames[collection] ? collection : 'all', query: pageParams.get('q')?.trim().slice(0, 60) || '', product: null, colour: 0, size: null };
const activeColours = new Map();
let activeSuggestion = -1;
let toastTimer;

function swatch(variant, index, selected, attribute) {
  return '<button type="button" class="swatch" style="--swatch:' + escapeHtml(variant.hex) + '" ' + attribute
    + '="' + index + '" aria-pressed="' + (index === selected) + '" aria-label="' + escapeHtml(variant.name)
    + '" title="' + escapeHtml(variant.name) + '"></button>';
}

function tokens(query) {
  return query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map((term) => term.replace(/s$/, ''));
}

function matchingProducts(query, options = products) {
  const sought = tokens(query);
  return options.filter((product) => {
    const keywords = ['shoe footwear', product.name, product.type, product.collection, product.description, ...product.variants.map((item) => item.name)].join(' ').toLowerCase();
    return sought.every((term) => keywords.includes(term));
  });
}

function updatePhotos(root, lazy = false) {
  for (const image of root.querySelectorAll('[data-shoe]')) {
    const product = productById.get(image.dataset.shoe);
    preparePhoto(image, product, product.variants.find((item) => item.name === image.dataset.shade), lazy);
  }
}

function renderProducts() {
  if (!grid) return;
  for (const chip of document.querySelectorAll('[data-filter]')) chip.setAttribute('aria-pressed', String(chip.dataset.filter === state.collection));
  const size = Number(sizeFilter.value);
  const filtered = products.filter((product) => (state.collection === 'all' || product.collection === state.collection)
    && (!size || product.variants.some((variant) => isAvailable(product, variant, size))));
  const matches = matchingProducts(state.query, filtered);
  const sort = $('#sort').value;
  if (sort !== 'featured') matches.sort((a, b) => (sort === 'asc' ? 1 : -1) * (a.price - b.price));
  $('#result-count').textContent = matches.length + (matches.length === 1 ? ' style' : ' styles') + (state.query ? ' matching “' + state.query + '”' : '');
  $('#clear-search').hidden = !state.query;
  grid.innerHTML = matches.length ? matches.map((product) => {
    const active = activeColours.get(product.id) ?? 0;
    const colour = size && !isAvailable(product, product.variants[active], size)
      ? product.variants.findIndex((variant) => isAvailable(product, variant, size)) : active;
    const variant = product.variants[colour];
    return '<article class="product-card" data-card="' + product.id + '">'
      + '<button type="button" class="product-image" data-product="' + product.id + '" data-variant="' + colour
      + '" aria-label="Quick view ' + escapeHtml(product.name) + '">' + productImage(product, variant)
      + '<span>' + icon('plus') + '</span><b class="hover-preview">Quick view</b></button>'
      + '<div class="card-body"><p class="card-type">' + collectionNames[product.collection] + ' · ' + escapeHtml(product.type)
      + '</p><div class="card-line"><h3>' + escapeHtml(product.name) + '</h3><p>' + money(product.price) + '</p></div>'
      + '<div class="card-palette" role="group" aria-label="' + escapeHtml(product.name) + ' colours">'
      + product.variants.map((item, index) => swatch(item, index, colour, 'data-card-colour')).join('')
      + '<span class="card-color" aria-live="polite">' + escapeHtml(variant.name) + '</span></div></div></article>';
  }).join('') : '<div class="empty"><strong>No matching styles</strong><p>Try another search, size or collection.</p></div>';
  updatePhotos(grid, true);
}

function chooseCollection(collection, reset = false) {
  state.collection = collection;
  if (reset) {
    state.query = '';
    sizeFilter.value = '';
    history.replaceState(null, '', '/#collection');
  }
  renderProducts();
}

function renderSuggestions() {
  const query = queryBox.value.trim();
  activeSuggestion = -1;
  if (!query) {
    suggestions.innerHTML = '<div class="suggestion-popular"><span>Popular searches</span>'
      + ['Sneakers', 'Black', 'Loafers', 'Kids'].map((term) => '<button type="button" data-suggest-query="' + term + '">' + term + '</button>').join('') + '</div>';
    return;
  }
  const matches = matchingProducts(query).slice(0, 6);
  suggestions.innerHTML = matches.length ? '<ul>' + matches.map((item) => '<li><button type="button" data-suggest-product="' + item.id
    + '"><span>' + escapeHtml(item.name) + '<small>' + collectionNames[item.collection] + ' · ' + escapeHtml(item.type)
    + '</small></span><strong>' + money(item.price) + '</strong></button></li>').join('') + '</ul>'
    : '<p class="no-suggestions">No matching suggestions.</p>';
}

function searchFor(query) {
  query = query.trim();
  if (!query) return;
  if (!grid) {
    location.assign('/?q=' + encodeURIComponent(query) + '#collection');
    return;
  }
  state.query = query;
  sizeFilter.value = '';
  chooseCollection('all');
  history.replaceState(null, '', '/?q=' + encodeURIComponent(query) + '#collection');
  $('#search-dialog').close();
  $('#collection').scrollIntoView();
}

function openDialog(dialog) {
  const current = $('dialog[open]');
  if (current === dialog) return;
  if (current) current.close();
  dialog.showModal();
}

function openProduct(id, displayedVariant) {
  const product = productById.get(id);
  if (!product) return;
  state.product = product;
  state.colour = displayedVariant ?? activeColours.get(id) ?? 0;
  const size = Number(sizeFilter?.value);
  state.size = isAvailable(product, product.variants[state.colour], size) ? size : null;
  renderQuickView();
  openDialog(productDialog);
}

function renderQuickView(focusSelector) {
  const product = state.product;
  const variant = product.variants[state.colour];
  const info = state.size ? 'EU ' + state.size + ' · ' + variant.name + (store.previewCatalogue ? ' · Preview availability' : '')
    : 'Choose an available EU size.';
  productDetails.innerHTML = '<div class="quick-layout"><div class="quick-photo">' + productImage(product, variant)
    + '</div><div class="quick-copy"><p class="card-type">' + collectionNames[product.collection] + ' · ' + escapeHtml(product.type)
    + '</p><h2 id="quick-title">' + escapeHtml(product.name) + '</h2><p class="quick-price">' + money(product.price)
    + '</p><p class="quick-description">' + escapeHtml(product.description)
    + '</p><p class="quick-label">Colour · ' + escapeHtml(variant.name) + '</p><div class="card-palette" role="group" aria-label="Colours">'
    + product.variants.map((item, index) => swatch(item, index, state.colour, 'data-quick-colour')).join('')
    + '</div><p class="quick-label">EU size</p><div class="sizes" role="group" aria-label="EU sizes">'
    + product.sizes.map((size) => '<button class="size-button" type="button" data-size="' + size + '" aria-pressed="' + (state.size === size)
      + '"' + (isAvailable(product, variant, size) ? '' : ' disabled aria-label="EU ' + size + ', unavailable"') + '>' + size + '</button>').join('')
    + '</div><p class="availability" role="status">' + escapeHtml(info)
    + '</p><button type="button" class="button dark" id="add-to-bag"' + (state.size ? '' : ' disabled')
    + '>' + icon('bag') + ' Add to bag</button></div></div>';
  productDialog.setAttribute('aria-labelledby', 'quick-title');
  updatePhotos(productDetails);
  if (focusSelector) $(focusSelector, productDetails)?.focus();
}

export function quantityMarkup(line, index) {
  const { product } = productLine(line);
  return '<div class="quantity"><button type="button" data-line="' + index + '" data-qty="' + (line.quantity - 1)
    + '" aria-label="' + (line.quantity === 1 ? 'Remove ' : 'Decrease ') + escapeHtml(product.name) + '">' + icon('minus')
    + '</button><span>' + line.quantity + '</span><button type="button" data-line="' + index + '" data-qty="' + (line.quantity + 1)
    + '" aria-label="Increase ' + escapeHtml(product.name) + '"' + (line.quantity >= maxQuantity ? ' disabled' : '') + '>' + icon('plus') + '</button></div>';
}

export function bagMarkup() {
  return getBag().map((line, index) => {
    const { product, variant } = productLine(line);
    return '<div class="bag-row">' + productImage(product, variant) + '<div><strong>' + escapeHtml(product.name)
      + '</strong><p>' + escapeHtml(variant.name) + ' · EU ' + line.size + '</p>' + quantityMarkup(line, index)
      + '</div><strong>' + money(product.price * line.quantity) + '</strong></div>';
  }).join('');
}

function syncBag() {
  const bag = getBag();
  const count = bag.reduce((sum, item) => sum + item.quantity, 0);
  $('#bag-count').textContent = count;
  $('.bag-button').setAttribute('aria-label', 'Shopping bag, ' + count + (count === 1 ? ' pair' : ' pairs'));
  const content = $('#bag-content');
  if (!bag.length) {
    content.innerHTML = '<p>Your bag is empty.</p><a href="/#collection" class="button dark" data-shop-link>Keep shopping</a>';
    return;
  }
  content.innerHTML = bagMarkup() + '<div class="bag-total"><span>Subtotal</span><span>' + money(subtotal())
    + '</span></div><a class="button dark" href="/checkout">Go to checkout</a>';
  updatePhotos(content, !bagDialog.open);
}

function toast(message) {
  const notice = $('#toast');
  notice.textContent = message;
  notice.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => notice.classList.remove('on'), 2500);
}

function setMenu(open) {
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menuButton.innerHTML = icon(open ? 'close' : 'menu');
  nav.classList.toggle('open', open);
}

function renderSocials() {
  const whatsapp = store.whatsapp.replace(/\D/g, '');
  const accounts = [['Instagram', 'instagram', store.instagram], ['Facebook', 'facebook', store.facebook],
    ['TikTok', 'tiktok', store.tiktok], ['WhatsApp', 'whatsapp', whatsapp ? 'https://wa.me/' + whatsapp : '']];
  for (const [name, symbol, url] of accounts) {
    const link = document.createElement(url ? 'a' : 'button');
    link.className = 'icon-button';
    link.innerHTML = icon(symbol);
    link.setAttribute('aria-label', url ? name : name + ' (coming soon)');
    link.title = url ? name : name + ' · Coming soon';
    if (url) {
      link.href = url; link.target = '_blank'; link.rel = 'noopener';
    } else {
      link.type = 'button';
      link.addEventListener('click', () => {
        $('#social-title').textContent = name + ' coming soon';
        openDialog($('#social-dialog'));
      });
    }
    $('#social-links').append(link);
  }
}

function carousel() {
  const stage = $('#hero-stage');
  if (!stage) return;
  const section = stage.closest('.hero');
  const frames = $('#hero-frames');
  const controls = $('#hero-controls');
  const label = $('#hero-product');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const precise = matchMedia('(pointer: fine)');
  let position = 0;
  let playing = !still.matches;
  let timer;

  for (const slide of heroSlides.slice(1)) {
    const image = new Image();
    image.src = asset(slide.image);
    image.alt = 'Illustrative ' + productById.get(slide.id).name + ' shoe';
    image.setAttribute('aria-hidden', 'true');
    frames.append(image);
  }
  controls.innerHTML = heroSlides.map((slide, index) => '<button type="button" class="slide-dot" data-slide="' + index
    + '" aria-label="Show ' + productById.get(slide.id).name + '"></button>').join('') + '<button type="button" class="slide-toggle"></button>';
  const toggle = $('.slide-toggle', controls);
  const buttons = [...controls.querySelectorAll('[data-slide]')];

  function show(index) {
    position = index;
    const slide = heroSlides[position];
    const shoe = productById.get(slide.id);
    section.style.setProperty('--slide-accent', slide.accent);
    section.style.setProperty('--slide-glow', slide.glow);
    [...frames.children].forEach((image, imageIndex) => {
      image.classList.toggle('active', imageIndex === position);
      image.setAttribute('aria-hidden', String(imageIndex !== position));
    });
    buttons.forEach((button, buttonIndex) => button.setAttribute('aria-pressed', String(buttonIndex === index)));
    label.dataset.product = shoe.id;
    $('strong', label).textContent = shoe.name;
    $('#hero-quick').dataset.product = shoe.id;
  }

  function cycle() {
    clearInterval(timer);
    toggle.setAttribute('aria-label', playing ? 'Pause carousel' : 'Play carousel');
    toggle.innerHTML = icon(playing ? 'pause' : 'play');
    if (playing && !document.hidden) timer = setInterval(() => show((position + 1) % heroSlides.length), 2000);
  }

  for (const button of buttons) button.addEventListener('click', () => { show(Number(button.dataset.slide)); cycle(); });
  toggle.addEventListener('click', () => { playing = !playing; cycle(); });
  document.addEventListener('visibilitychange', cycle);
  still.addEventListener('change', () => { playing = !still.matches; cycle(); });
  stage.addEventListener('pointermove', (event) => {
    if (still.matches || !precise.matches) return;
    const bounds = stage.getBoundingClientRect();
    stage.style.setProperty('--ry', ((event.clientX - bounds.left) / bounds.width - .5) * 20 + 'deg');
    stage.style.setProperty('--rx', (.5 - (event.clientY - bounds.top) / bounds.height) * 16 + 'deg');
  });
  stage.addEventListener('pointerleave', () => {
    stage.style.removeProperty('--ry');
    stage.style.removeProperty('--rx');
  });
  show(0);
  cycle();
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('a, button');
  if (!target) return;
  const data = target.dataset;
  if (data.collection) {
    if (grid) chooseCollection(data.collection, true);
    else target.href = '/?collection=' + encodeURIComponent(data.collection) + '#collection';
  }
  if (data.filter) chooseCollection(data.filter);
  if (data.product) openProduct(data.product, data.variant === undefined ? undefined : Number(data.variant));
  if (data.open) {
    if (data.open === 'search-dialog') { queryBox.value = state.query; renderSuggestions(); }
    openDialog(document.getElementById(data.open));
    if (data.open === 'search-dialog') queryBox.focus();
    if (data.open === 'bag-dialog') syncBag();
  }
  if (target.hasAttribute('data-close') || target.hasAttribute('data-shop-link')) target.closest('dialog')?.close();
  if (data.suggestProduct) openProduct(data.suggestProduct);
  if (data.suggestQuery) { queryBox.value = data.suggestQuery; searchFor(data.suggestQuery); }

  if (data.cardColour !== undefined) {
    const card = target.closest('[data-card]');
    const product = productById.get(card.dataset.card);
    const colour = Number(data.cardColour);
    activeColours.set(product.id, colour);
    const preview = $('[data-product]', card);
    preview.dataset.variant = colour;
    preparePhoto($('img', preview), product, product.variants[colour]);
    for (const item of card.querySelectorAll('[data-card-colour]')) item.setAttribute('aria-pressed', String(item === target));
    $('.card-color', card).textContent = product.variants[colour].name;
  }
  if (data.quickColour !== undefined) {
    state.colour = Number(data.quickColour);
    if (!isAvailable(state.product, state.product.variants[state.colour], state.size)) state.size = null;
    renderQuickView('[data-quick-colour="' + state.colour + '"]');
  }
  if (data.size) {
    state.size = Number(data.size);
    renderQuickView('[data-size="' + state.size + '"]');
  }
  if (target.id === 'add-to-bag') {
    if (!addPair(state.product.id, state.colour, state.size)) { toast('This selection exceeds the bag limit.'); return; }
    openDialog(bagDialog);
    syncBag();
  }
  if (data.line !== undefined) {
    const scope = target.closest('#bag-content, #order-lines');
    if (updateQuantity(Number(data.line), Number(data.qty)) && scope) {
      const next = scope.querySelector('[data-line="' + data.line + '"][data-qty="' + (Number(data.qty) + 1) + '"]:not(:disabled)');
      (next ?? scope.querySelector('button:not(:disabled), a'))?.focus();
    }
  }
  if (target === menuButton) setMenu(menuButton.getAttribute('aria-expanded') !== 'true');
  else if (nav.classList.contains('open') && (target.closest('nav') || !target.closest('.site-header'))) setMenu(false);
});

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menuButton.focus(); }
});

$('#search-form').addEventListener('submit', (event) => { event.preventDefault(); searchFor(queryBox.value); });
queryBox.addEventListener('input', renderSuggestions);
$('#search-dialog').addEventListener('keydown', (event) => {
  if (!['ArrowDown', 'ArrowUp'].includes(event.key) || (event.target !== queryBox && !suggestions.contains(event.target))) return;
  const buttons = [...suggestions.querySelectorAll('button')];
  if (!buttons.length) return;
  event.preventDefault();
  if (event.key === 'ArrowUp' && activeSuggestion <= 0) { activeSuggestion = -1; queryBox.focus(); return; }
  activeSuggestion = (activeSuggestion + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
  buttons[activeSuggestion].focus();
});

if (grid) {
  $('#clear-search').addEventListener('click', () => {
    state.query = '';
    history.replaceState(null, '', '/#collection');
    renderProducts();
    $('#result-count').setAttribute('tabindex', '-1');
    $('#result-count').focus();
  });
  for (const size of [...new Set(products.flatMap((product) => product.sizes))].sort((a, b) => a - b)) sizeFilter.add(new Option('EU ' + size, size));
  sizeFilter.addEventListener('change', renderProducts);
  $('#sort').addEventListener('change', renderProducts);
  renderProducts();
  carousel();
}

if ($('#contact-map')) $('#contact-map').href = store.maps;
for (const item of document.querySelectorAll('nav a')) if (location.pathname !== '/' && item.pathname === location.pathname) item.setAttribute('aria-current', 'page');
if (!store.previewCatalogue) {
  if ($('.collection-note')) $('.collection-note').hidden = true;
  $('.footer-bottom span:last-child').hidden = true;
}

export { updatePhotos };
renderSocials();
syncBag();
window.addEventListener('aqyan-bag', syncBag);
