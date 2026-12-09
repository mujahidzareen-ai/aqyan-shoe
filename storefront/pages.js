import { clearBag, getBag, money, subtotal } from './cart.js';
import { bagMarkup, updatePhotos } from './shop.js';
import { $, escapeHtml, postJson } from './ui.js';

function setStatus(status, message, error = false) {
  status.textContent = message;
  status.hidden = !message;
  status.dataset.error = String(error);
}

function values(form) {
  return Object.fromEntries(new FormData(form));
}

function postForm(form, endpoint, status, complete, extraFields = () => ({})) {
  const button = $('button[type=submit]', form);
  const buttonText = button.textContent;
  let token;
  let fingerprint;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const payload = { ...values(form), ...extraFields() };
    const serialized = JSON.stringify(payload);
    if (!token || serialized !== fingerprint) {
      token = crypto.randomUUID();
      fingerprint = serialized;
    }
    button.disabled = true;
    button.textContent = 'Submitting…';
    setStatus(status, '');
    try {
      const result = await postJson(endpoint, { ...payload, requestId: token });
      complete(result, payload);
      token = undefined;
      fingerprint = undefined;
    } catch (error) {
      setStatus(status, error.message, true);
    } finally {
      button.textContent = buttonText;
      button.disabled = false;
    }
  });
}

const contact = $('#contact-form');
if (contact) {
  const status = $('#contact-status');
  postForm(contact, '/api/contact', status, (result) => {
    contact.reset();
    setStatus(status, 'Message received. Your reference is ' + result.reference + '.');
  });
}

const checkout = $('#checkout-form');
const redirectBagKey = 'aqyan-online-bag';
if (checkout) {
  const status = $('#checkout-status');
  const summary = $('#order-summary');
  const confirmation = $('#order-confirmation');
  const fulfilmentFields = $('.checkout-address');
  const online = $('input[value=online]', checkout);
  const offline = $('input[value="in-person"]', checkout);
  let settings = { delivery: false, onlinePayment: false, preview: true };
  let completed = false;

  function renderSummary() {
    if (completed) return;
    const bag = getBag();
    checkout.hidden = !bag.length;
    const content = $('#order-lines');
    content.innerHTML = bag.length
      ? bagMarkup() + '<div class="bag-total"><span>Subtotal</span><span>' + money(subtotal()) + '</span></div>'
      : '<p>Your bag is empty.</p><a href="/#collection" class="button dark">Browse shoes</a>';
    updatePhotos(content);
  }

  function renderMethods() {
    const deliverySelected = $('input[value=delivery]', checkout).checked;
    fulfilmentFields.hidden = !deliverySelected;
    for (const input of fulfilmentFields.querySelectorAll('input, textarea')) input.required = deliverySelected;
    $('#delivery-method').hidden = !settings.delivery;
    online.disabled = !settings.onlinePayment || deliverySelected;
    if (online.disabled && online.checked) offline.checked = true;
    $('#online-description').textContent = settings.onlinePayment ? (deliverySelected ? 'Available for store pickup' : 'Secure card checkout via Stripe') : 'Coming soon';
    $('#offline-description').textContent = deliverySelected ? 'Cash on delivery' : 'Pay at pickup';
    $('#checkout-note').textContent = settings.preview
      ? 'Preview catalogue. The store can review your request and confirm actual stock and pricing. No payment is taken.'
      : 'The store uses your contact details to coordinate your order.';
  }

  function finish(title, message, reference) {
    completed = true;
    checkout.hidden = true;
    summary.hidden = true;
    confirmation.hidden = false;
    confirmation.innerHTML = '<h2>' + escapeHtml(title) + '</h2><p>' + escapeHtml(message)
      + '</p><p><strong>Reference ' + escapeHtml(reference) + '</strong></p><a class="button dark" href="/#collection">Continue shopping</a>';
    confirmation.focus();
  }

  async function checkPayment(reference) {
    completed = true;
    checkout.hidden = true;
    summary.hidden = true;
    confirmation.hidden = false;
    confirmation.innerHTML = '<h2>Checking payment</h2><p role="status">Waiting for payment confirmation…</p>';
    for (let i = 0; i < 7; i += 1) {
      try {
        const response = await fetch('/api/order-status?reference=' + encodeURIComponent(reference));
        if (response.status === 404 || response.status === 400) {
          finish('Order reference unavailable', 'Check the address or contact the store for help.', reference);
          return;
        }
        if (response.ok && (await response.json()).paid) {
          try {
            if (sessionStorage.getItem(redirectBagKey) === JSON.stringify(getBag())) clearBag();
            sessionStorage.removeItem(redirectBagKey);
          } catch {
            // Payment confirmation still works with storage disabled.
          }
          finish('Payment confirmed', 'The store will contact you about pickup.', reference);
          return;
        }
      } catch {
        // Retry transient errors while the payment notification arrives.
      }
      if (i < 6) await new Promise((resolve) => setTimeout(resolve, 900));
    }
    finish('Payment confirmation pending', 'Your order is recorded. Refresh to check payment again, or contact the store with your reference.', reference);
  }

  renderMethods();
  renderSummary();
  window.addEventListener('aqyan-bag', renderSummary);
  checkout.addEventListener('change', renderMethods);
  fetch('/api/shop').then((response) => response.ok ? response.json() : null).then((result) => {
    if (result) { settings = result; renderMethods(); }
  }).catch(() => {});
  const params = new URLSearchParams(location.search);
  if (params.get('payment') === 'returned' && params.get('reference')) checkPayment(params.get('reference'));
  if (params.get('payment') === 'cancelled') setStatus(status, 'Online checkout was closed. Your bag is ready when you are.');

  postForm(checkout, '/api/checkout', status, (result, payload) => {
    if (result.checkoutUrl) {
      try { sessionStorage.setItem(redirectBagKey, JSON.stringify(payload.lines)); } catch {}
      location.assign(result.checkoutUrl);
      return;
    }
    finish(result.preview ? 'Request received.' : 'Order received.',
      'AQYAN Shoe will contact you to confirm ' + (result.fulfilment === 'delivery' ? 'delivery' : 'pickup') + ' details.', result.reference);
    if (JSON.stringify(payload.lines) === JSON.stringify(getBag())) clearBag();
  }, () => ({ lines: getBag() }));
}

const inbox = $('#store-inbox');
if (inbox) {
  async function loadInbox(offset) {
    try {
      const response = await fetch('/api/store-inbox?offset=' + offset);
      if (!response.ok) throw new Error('Store inbox is unavailable for this account.');
      const data = await response.json();
      const orders = data.orders.map((order) => {
        const items = JSON.parse(order.items_json).map((line) => line.quantity + ' × ' + line.name + ' · ' + line.colour + ' · EU ' + line.size);
        return '<article class="inbox-record"><strong>' + escapeHtml(order.reference) + ' · ' + escapeHtml(order.mode)
          + '</strong><p>' + escapeHtml([order.customer_name, order.phone, order.email].filter(Boolean).join(' · ')) + '</p><pre>'
          + escapeHtml(items.join('\n')) + '</pre><p>' + money(order.subtotal) + ' · ' + escapeHtml(order.fulfilment) + ' · ' + escapeHtml(order.payment_status)
          + '</p><p>' + escapeHtml([order.city, order.address, order.note, order.created_at + ' UTC'].filter(Boolean).join(' · ')) + '</p></article>';
      }).join('');
      const messages = data.messages.map((message) => '<article class="inbox-record"><strong>' + escapeHtml(message.subject)
        + '</strong><p>' + escapeHtml([message.customer_name, message.email, message.reference, message.created_at + ' UTC'].join(' · '))
        + '</p><pre>' + escapeHtml(message.message) + '</pre></article>').join('');
      inbox.innerHTML = '<section class="panel"><h2>Orders</h2>' + (orders || '<p>No orders here.</p>') + '</section>'
        + '<section class="panel"><h2>Messages</h2>' + (messages || '<p>No messages here.</p>') + '</section>'
        + '<div class="page-actions">' + (offset ? '<button class="button light-button" type="button" data-page="' + Math.max(offset - 50, 0) + '">Previous</button>' : '')
        + (data.more ? '<button class="button light-button" type="button" data-page="' + (offset + 50) + '">Next</button>' : '') + '</div>';
    } catch (error) {
      inbox.textContent = error.message;
    }
  }
  inbox.addEventListener('click', (event) => {
    const page = event.target.closest('[data-page]');
    if (page) loadInbox(Number(page.dataset.page));
  });
  loadInbox(0);
}
