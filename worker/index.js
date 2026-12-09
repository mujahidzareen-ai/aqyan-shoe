const itemLookup = new Map(catalogue.map((product) => [product.id, product]));
const requestIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const utf8 = new TextEncoder();

function json(value, status = 200, headers = {}) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}

function clean(value, maximum) {
  return typeof value === 'string' ? value.trim().slice(0, maximum) : '';
}

function fulfilmentSettings(env) {
  return {
    preview: configuration.previewCatalogue,
    delivery: configuration.delivery,
    onlinePayment: !configuration.previewCatalogue && Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET)
  };
}

async function readBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return null;
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return null;
  if (request.headers.get('Sec-Fetch-Site') === 'cross-site') return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let count = 0;
  let body = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    count += value.length;
    if (count > 12000) { await reader.cancel(); return null; }
    body += decoder.decode(value, { stream: true });
  }
  try {
    const value = JSON.parse(body + decoder.decode());
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function contactDetails(body, emailRequired) {
  const name = clean(body.name, 80);
  const email = clean(body.email, 160);
  if (name.length < 2 || ((emailRequired || email) && !emailPattern.test(email))) return null;
  return { name, email };
}

function buildLines(input) {
  if (!Array.isArray(input) || !input.length || input.length > 18) return null;
  const seen = new Set();
  const result = [];
  for (const item of input) {
    if (!item || typeof item.id !== 'string' || !Number.isInteger(item.colour) || !Number.isInteger(item.size)
      || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 9) return null;
    const product = itemLookup.get(item.id);
    const variant = product?.variants[item.colour];
    if (!variant || !product.sizes.includes(item.size) || variant.unavailable.includes(item.size)) return null;
    const key = [item.id, item.colour, item.size].join(':');
    if (seen.has(key)) return null;
    seen.add(key);
    result.push({ id: item.id, name: product.name, colour: variant.name, size: item.size, quantity: item.quantity, unitPrice: product.price });
  }
  return result;
}

async function placeOrder(request, env) {
  const body = await readBody(request);
  if (!body || !requestIdPattern.test(body.requestId) || body.website) return json({ error: 'Invalid checkout request.' }, 400);
  const contact = contactDetails(body, false);
  const phone = clean(body.phone, 25);
  if (!contact || !/^[+0-9() .-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, ''))) {
    return json({ error: 'Enter a valid name, phone number, and email if provided.' }, 400);
  }
  const settings = fulfilmentSettings(env);
  const fulfilment = body.fulfilment === 'delivery' && settings.delivery ? 'delivery' : 'pickup';
  if (body.fulfilment !== fulfilment) return json({ error: 'This fulfilment option is unavailable.' }, 400);
  const city = fulfilment === 'delivery' ? clean(body.city, 100) : '';
  const address = fulfilment === 'delivery' ? clean(body.address, 220) : '';
  if (fulfilment === 'delivery' && (city.length < 2 || address.length < 8)) return json({ error: 'Enter a valid city and delivery address.' }, 400);
  const payment = body.payment === 'online' ? 'online' : 'in-person';
  if (payment === 'online' && (!settings.onlinePayment || fulfilment !== 'pickup')) return json({ error: 'Online payment is unavailable for this order.' }, 400);
  const lines = buildLines(body.lines);
  if (!lines) return json({ error: 'One or more sizes or colours are unavailable. Check your bag.' }, 400);
  const total = lines.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  const reference = 'AQ-' + crypto.randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase();
  const mode = settings.preview ? 'preview' : 'order';
  await env.DB.prepare(
    'INSERT INTO orders (request_id, reference, mode, customer_name, phone, email, fulfilment, city, address, note, items_json, subtotal, payment, payment_status) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (? != \'online\' OR (SELECT COUNT(*) FROM orders WHERE phone = ? AND payment = \'online\' AND created_at >= datetime(\'now\', \'-20 minutes\')) < 6) ON CONFLICT(request_id) DO NOTHING'
  ).bind(body.requestId, reference, mode, contact.name, phone, contact.email, fulfilment, city, address, clean(body.note, 220), JSON.stringify(lines),
    total, payment, payment === 'online' ? 'awaiting-payment' : 'due-at-fulfilment', payment, phone).run();

  const order = await env.DB.prepare(
    'SELECT reference, mode, fulfilment, payment, payment_status, stripe_url, subtotal, email, items_json FROM orders WHERE request_id = ?'
  ).bind(body.requestId).first();
  if (!order) return json({ error: 'Too many recent online checkout attempts. Please wait before starting another.' }, 429);
  if (order.payment !== payment || order.fulfilment !== fulfilment || order.items_json !== JSON.stringify(lines)) {
    return json({ error: 'Your request details changed. Review your bag and submit again.' }, 409);
  }
  if (payment === 'online' && order.payment_status !== 'paid') {
    const checkoutUrl = order.stripe_url || await createStripeSession(request, env, body.requestId, order, lines);
    return json({ reference: order.reference, checkoutUrl });
  }
  return json({ reference: order.reference, preview: order.mode === 'preview', fulfilment: order.fulfilment, subtotal: order.subtotal }, 201);
}

async function createStripeSession(request, env, id, order, lines) {
  const origin = new URL(request.url).origin;
  const returnUrl = origin + '/checkout?payment=returned&reference=' + encodeURIComponent(order.reference);
  const params = new URLSearchParams({
    mode: 'payment', success_url: returnUrl, cancel_url: origin + '/checkout?payment=cancelled',
    client_reference_id: order.reference, 'metadata[reference]': order.reference,
    'payment_method_types[0]': 'card'
  });
  if (order.email) params.set('customer_email', order.email);
  lines.forEach((item, index) => {
    const prefix = 'line_items[' + index + ']';
    params.set(prefix + '[quantity]', String(item.quantity));
    params.set(prefix + '[price_data][currency]', 'pkr');
    params.set(prefix + '[price_data][unit_amount]', String(item.unitPrice * 100));
    params.set(prefix + '[price_data][product_data][name]', item.name + ' · ' + item.colour + ' · EU ' + item.size);
  });
  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST', headers: {
      Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Idempotency-Key': id, 'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: params
  });
  const session = await response.json();
  if (!response.ok || typeof session.id !== 'string' || !/^https:\/\/checkout\.stripe\.com\//.test(session.url ?? '')) {
    console.error('Stripe Checkout session could not be created', response.status);
    throw new Error('Online checkout is temporarily unavailable.');
  }
  await env.DB.prepare('UPDATE orders SET stripe_session = ?, stripe_url = ? WHERE request_id = ?')
    .bind(session.id, session.url, id).run();
  return session.url;
}

async function validStripeEvent(payload, signature, secret) {
  const parts = signature.split(',');
  const timestamp = parts.find((part) => part.startsWith('t='))?.slice(2);
  if (!timestamp || !/^\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', utf8.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, utf8.encode(timestamp + '.' + payload));
  const digest = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
  return parts.filter((part) => part.startsWith('v1=')).some((part) => {
    const candidate = part.slice(3);
    if (candidate.length !== digest.length) return false;
    let difference = 0;
    for (let i = 0; i < digest.length; i += 1) difference |= candidate.charCodeAt(i) ^ digest.charCodeAt(i);
    return difference === 0;
  });
}

async function stripeWebhook(request, env) {
  const signature = request.headers.get('Stripe-Signature');
  if (!signature || !env.STRIPE_WEBHOOK_SECRET) return json({ error: 'Webhook unavailable.' }, 400);
  const payload = await request.text();
  if (!await validStripeEvent(payload, signature, env.STRIPE_WEBHOOK_SECRET)) return json({ error: 'Invalid webhook signature.' }, 400);
  const event = JSON.parse(payload);
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) return json({ received: true });
  const session = event.data?.object;
  const reference = session?.metadata?.reference;
  if (session?.payment_status !== 'paid' || !reference || session.currency !== 'pkr') return json({ received: true });
  await env.DB.prepare(
    "UPDATE orders SET payment_status = 'paid', stripe_session = ? WHERE reference = ? AND payment = 'online' AND subtotal * 100 = ? AND (stripe_session IS NULL OR stripe_session = ?)"
  ).bind(session.id, reference, session.amount_total, session.id).run();
  return json({ received: true });
}

async function saveMessage(request, env) {
  const body = await readBody(request);
  if (!body || !requestIdPattern.test(body.requestId) || body.website) return json({ error: 'Invalid contact request.' }, 400);
  const contact = contactDetails(body, true);
  const subject = clean(body.subject, 100);
  const message = clean(body.message, 1500);
  if (!contact || subject.length < 3 || message.length < 8) return json({ error: 'Enter your name, email, subject and message.' }, 400);
  const reference = 'MSG-' + crypto.randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase();
  await env.DB.prepare(
    'INSERT INTO messages (request_id, reference, customer_name, email, subject, message) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(request_id) DO NOTHING'
  ).bind(body.requestId, reference, contact.name, contact.email, subject, message).run();
  const saved = await env.DB.prepare('SELECT reference FROM messages WHERE request_id = ?').bind(body.requestId).first();
  return json({ reference: saved.reference }, 201);
}

async function orderStatus(url, env) {
  const reference = url.searchParams.get('reference');
  if (!/^AQ-[A-F0-9]{16}$/.test(reference ?? '')) return json({ error: 'Invalid order reference.' }, 400);
  const order = await env.DB.prepare('SELECT reference, payment_status FROM orders WHERE reference = ?').bind(reference).first();
  return order ? json({ reference: order.reference, paid: order.payment_status === 'paid' }) : json({ error: 'Order reference not found.' }, 404);
}

function ownerAccess(request, env) {
  const user = request.headers.get('oai-authenticated-user-id');
  const email = request.headers.get('oai-authenticated-user-email')?.toLowerCase().trim();
  return Boolean(user && email && env.AQYAN_OWNER_EMAIL && email === env.AQYAN_OWNER_EMAIL.toLowerCase().trim());
}

async function storeInbox(request, env, url) {
  if (!ownerAccess(request, env)) return json({ error: 'Store owner access required.' }, 403);
  const offset = Math.min(50000, Math.max(0, Math.floor(Number(url.searchParams.get('offset')) || 0)));
  const [orders, messages] = await Promise.all([
    env.DB.prepare('SELECT reference, mode, customer_name, phone, email, fulfilment, city, address, note, items_json, subtotal, payment, payment_status, created_at FROM orders ORDER BY created_at DESC, reference DESC LIMIT 51 OFFSET ?').bind(offset).all(),
    env.DB.prepare('SELECT reference, customer_name, email, subject, message, created_at FROM messages ORDER BY created_at DESC, reference DESC LIMIT 51 OFFSET ?').bind(offset).all()
  ]);
  return json({ orders: orders.results.slice(0, 50), messages: messages.results.slice(0, 50), more: orders.results.length > 50 || messages.results.length > 50 });
}

function staticResponse(request, pathname, env) {
  const isAdmin = pathname === '/store-admin';
  if (isAdmin && !ownerAccess(request, env)) {
    return new Response('<!doctype html><meta charset="utf-8"><title>Store owner sign-in</title><link rel="stylesheet" href="/styles.css"><main class="shell section-space"><h1>Store owner sign-in</h1><p>Sign in with the ChatGPT account that owns AQYAN Shoe.</p><a class="button dark" href="/signin-with-chatgpt?return_to=%2Fstore-admin" target="_top">Sign in with ChatGPT</a></main>', {
      status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }
  const entry = assets[pathname];
  if (!entry) return new Response('Page not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const [type, data] = entry;
  const image = type.startsWith('image/') || type.startsWith('font/');
  const body = request.method === 'HEAD' ? null : image && !type.includes('svg')
    ? Uint8Array.from(atob(data), (character) => character.charCodeAt(0)) : data;
  return new Response(body, { headers: {
    'Content-Type': type, 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': isAdmin ? 'no-store' : image ? 'public, max-age=3600' : 'no-cache'
  } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname === '/' ? '/' : url.pathname.replace(/\/$/, '');
    try {
      if (request.method === 'POST') {
        if (pathname === '/api/checkout') return await placeOrder(request, env);
        if (pathname === '/api/contact') return await saveMessage(request, env);
        if (pathname === '/api/stripe-webhook') return await stripeWebhook(request, env);
      }
      if (request.method === 'GET') {
        if (pathname === '/api/shop') return json(fulfilmentSettings(env));
        if (pathname === '/api/order-status') return await orderStatus(url, env);
        if (pathname === '/api/store-inbox') return await storeInbox(request, env, url);
      }
      if (request.method === 'GET' || request.method === 'HEAD') return staticResponse(request, pathname, env);
      return json({ error: 'Method not allowed.' }, 405);
    } catch (error) {
      console.error('AQYAN request failed', pathname, error?.name ?? '');
      return json({ error: 'The store could not complete this action. Please retry.' }, 503);
    }
  }
};
