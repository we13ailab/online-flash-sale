const products = [
  { id: 'headphones', name: 'Studio ANC Headphones', category: 'Audio', price: 2499, list: 4999, stock: 12, total: 50, description: 'Wireless over-ear headphones with active noise cancellation and a soft-touch finish.' },
  { id: 'watch', name: 'Pulse Smartwatch', category: 'Wearables', price: 1799, list: 2999, stock: 8, total: 30, description: 'A lightweight everyday smartwatch with activity tracking and a charcoal strap.' },
  { id: 'speaker', name: 'Roam Bluetooth Speaker', category: 'Audio', price: 1199, list: 1999, stock: 19, total: 40, description: 'Compact portable sound with wireless pairing and a woven charcoal exterior.' },
  { id: 'lamp', name: 'Halo Desk Lamp', category: 'Home', price: 899, list: 1499, stock: 6, total: 20, description: 'A warm, soft-glow task lamp with a compact powder-coated base.' },
];

const productSpecs = {
  headphones: ['Active noise cancellation', 'Wireless over-ear design', 'USB-C charging', 'In the box: headphones and charging cable'],
  watch: ['Activity tracking', 'Charcoal strap', 'Touchscreen display', 'In the box: watch and charging cable'],
  speaker: ['Bluetooth pairing', 'Woven charcoal exterior', 'Portable wireless audio', 'In the box: speaker and charging cable'],
  lamp: ['Warm task lighting', 'Powder-coated base', 'Compact desktop footprint', 'In the box: desk lamp and power adapter'],
};

const boards = [
  ['Sale business', 'Follow the funnel and reconcile every allocated unit.', [['500', 'Shopper attempts'], ['50', 'Confirmed orders'], ['0', 'Inventory discrepancies']]],
  ['JVM and runtime', 'Locate JVM or connection-pool pressure during a burst.', [['425 MiB', 'Heap used'], ['19 ms', 'GC pause p95'], ['6 / 20', 'JDBC connections active']]],
  ['MySQL', 'Identify InnoDB contention on hot inventory rows.', [['12 ms', 'Row lock wait p95'], ['0', 'Deadlocks'], ['62', 'Transactions / sec']]],
  ['Kafka', 'Measure delivery backlog and consumer progress.', [['3', 'Maximum consumer lag'], ['1.2 s', 'Oldest outbox event'], ['0', 'Dead-letter events']]],
  ['Consumer logs', 'Trace replay and late payment compensation.', [['2', 'Deliveries retried'], ['1', 'Duplicate ignored'], ['0', 'Unresolved errors']]],
  ['Dependencies', 'Check edge admission, cache and upstream availability.', [['96%', 'Redis cache hit rate'], ['18', 'Requests rate limited'], ['0', 'Upstream timeouts']]],
  ['Alerts', 'Review signals that require operator action.', [['0', 'Firing'], ['1', 'Recently resolved'], ['6', 'Sample rules']]],
];

const $ = selector => document.querySelector(selector);
const money = amount => '₹' + new Intl.NumberFormat('en-IN').format(amount);
const duration = ms => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(unit => String(unit).padStart(2, '0')).join(':');
};
const fresh = () => ({ starts: Date.now(), ends: Date.now() + 2 * 3600000 + 45 * 60000, orders: [], soldOut: false });
const storageKey = 'quickdrop-demo-v1';
function load() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) ?? fresh();
  } catch {
    return fresh();
  }
}

let state = load();
let category = 'All deals';
let renderedRoute;
let checkedDelivery;
let activeBoard = 0;
let noticeTimer;
const dialog = $('#dialog');
const milestones = ['Processed', 'Picked up', 'Out for delivery', 'Delivered'];
const day = 86400000;
const displayDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
const deliveryWindow = delivery => `${displayDate.format(delivery.from)} – ${displayDate.format(delivery.to)}`;
const metroPrefixes = ['110', '400', '500', '560', '600', '700'];
const pending = ['Reserved', 'Payment pending'];
const available = product => state.soldOut ? 0 : product.stock - state.orders.filter(
  order => order.product === product.id && [...pending, 'Confirmed'].includes(order.status),
).length;
const ownOrder = id => state.orders.find(order => order.product === id && [...pending, 'Confirmed'].includes(order.status));

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* Keep serving the in-memory demo. */ }
}

function notify(message) {
  $('#notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('#notice').textContent = ''; }, 3500);
}

function show(title, content) {
  $('#dialog-body').innerHTML = `<h2 id="dialog-title">${title}</h2>${content}`;
  if (!dialog.open) dialog.showModal();
}

function renderStore() {
  const categories = ['All deals', 'Audio', 'Wearables', 'Home'];
  $('#filters').innerHTML = categories.map(name => `<button class="chip" data-category="${name}" aria-pressed="${name === category}">${name}</button>`).join('');
  const query = $('#search').value.trim().toLowerCase();
  const visible = products.filter(product => (category === categories[0] || category === product.category)
    && `${product.name} ${product.category}`.toLowerCase().includes(query));
  $('#result-count').textContent = `${visible.length} ${visible.length === 1 ? 'deal' : 'deals'}`;
  $('#order-count').textContent = state.orders.length;
  $('#products').innerHTML = visible.map(product => {
    const remaining = available(product);
    return `<article class="card">
      <div class="product-photo"><img src="/images/${product.id}.webp" alt="${product.name}">
      <span class="discount">−${Math.round((1 - product.price / product.list) * 100)}%</span></div>
      <div class="card-copy"><p class="category">${product.category}</p><h3>${product.name}</h3>
      <p class="price">${money(product.price)} <s>${money(product.list)}</s></p>
      <span class="stock">${remaining ? `Only ${remaining} left` : 'Sold out'}</span>
      <div class="bar" aria-hidden="true"><span style="width:${remaining / product.total * 100}%"></span></div>
      <a class="outline card-link" href="#product/${product.id}">View deal<span class="sr-only"> · ${product.name}</span></a></div>
    </article>`;
  }).join('') || '<p>No deals match your search.</p>';
}

function productDetails(product) {
  const existing = ownOrder(product.id);
  return `<a class="back-link" href="#deals">← Today’s deals</a>
    <div class="product-layout">
      <img class="detail-photo" src="/images/${product.id}.webp" alt="${product.name}">
      <div class="panel">
        <p class="category">${product.category}</p>
        <h1 tabindex="-1">${product.name}</h1>
        <p class="price detail-price">${money(product.price)} <s>${money(product.list)}</s></p>
        <p>${product.description}</p>
        <form id="delivery-form">
          <label for="pincode">Delivery pincode</label>
          <div class="field-row"><input id="pincode" name="pincode" inputmode="numeric" maxlength="6" required
            pattern="[1-9][0-9]{5}" title="Enter a six-digit Indian pincode"
            placeholder="e.g. 560001" value="${checkedDelivery?.pin ?? ''}">
            <button class="outline" type="submit">Check</button></div>
          <p class="delivery-result" id="delivery-result" role="status">${checkedDelivery ? deliveryMessage(checkedDelivery) : 'Enter a pincode for a demo estimate.'}</p>
        </form>
        <div class="sale-box">
          <p id="product-sale-status" role="status"></p>
          <strong id="product-clock" role="timer" aria-live="off"></strong>
          <button id="buy-now" class="button" data-reserve="${product.id}" aria-describedby="product-sale-status" ${existing ? 'hidden' : ''}>Buy now</button>
          ${existing ? `<a class="button" href="#${existing.status === 'Confirmed' ? 'orders' : 'payment'}/${existing.id}">${existing.status === 'Confirmed' ? 'Track order' : 'Resume payment'}</a>` : ''}
        </div>
      </div>
    </div>
    <section class="panel product-section"><h2>Product details</h2><ul>${productSpecs[product.id].map(spec => `<li>${spec}</li>`).join('')}</ul></section>
    <section class="product-section"><h2>Related deals</h2><div class="related-grid">${products.filter(item => item.id !== product.id).map(item =>
      `<a class="panel mini-product" href="#product/${item.id}"><img src="/images/${item.id}.webp" alt=""><span>${item.name}<br><strong>${money(item.price)}</strong></span></a>`).join('')}</div></section>`;
}

function deliveryMessage(delivery) {
  return delivery.from ? `Estimated delivery: ${deliveryWindow(delivery)} · Free shipping (demo)` : 'Delivery is unavailable for this pincode in the demo.';
}

function saleStatus(product, now) {
  if (now < (state.starts ?? 0)) return ['Sale starts in', state.starts];
  if (now >= state.ends) return ['This sale has ended.'];
  if (product && available(product) <= 0) return ['This deal is sold out.'];
  return ['Sale ends in', state.ends];
}

function productSummary(order) {
  const product = products.find(item => item.id === order.product);
  return `<div class="mini-product"><img src="/images/${product.id}.webp" alt="">
    <div><strong>${product.name}</strong><br>Order ${order.id} · Qty 1</div></div>`;
}

function deliverySummary(order) {
  return order.delivery ? `<p>Delivery to ${order.delivery.pin}<br>Estimated delivery: <strong>${deliveryWindow(order.delivery)}</strong></p>` : '';
}

function total(order) {
  return money(order.price ?? products.find(item => item.id === order.product).price);
}

function paymentPage(order) {
  return `<a class="back-link" href="#product/${order.product}">← Product details</a>
    <h1 tabindex="-1">Payment</h1>
    <div class="checkout-layout">
      <section class="panel">
        <p>Hold expires in <strong id="hold-clock" role="timer" aria-live="off"></strong></p>
        ${order.status === 'Reserved' ? `<fieldset><legend>Simulated payment method</legend>
          <label class="method"><input type="radio" name="method" checked> Demo UPI</label>
          <label class="method"><input type="radio" name="method"> Demo card</label></fieldset>
          <p class="muted">No payment details needed.</p>
          <label for="payment">Demo payment outcome</label>
          <select id="payment"><option>Approved</option><option>Declined</option><option>Timed out</option><option>Delayed approval</option></select>
          <button class="button" data-action="pay">Pay ${total(order)}</button>` :
          '<p>Payment pending</p><button class="button" data-action="resolve">Deliver simulated approval</button>'}
        <button class="outline" data-action="cancel">Cancel order</button>
      </section>
      <section class="panel"><h2>Order summary</h2>${productSummary(order)}${deliverySummary(order)}
        <p>Shipping · Free</p><p class="order-total">Total <strong>${total(order)}</strong></p></section>
    </div>`;
}

function confirmationPage(order) {
  return `<section class="panel confirmation">
    <div class="success-icon" aria-hidden="true">✓</div><h1 tabindex="-1">Order placed</h1><p>Demo payment successful</p>
    <div class="confirmation-summary">${productSummary(order)}${deliverySummary(order)}<p>Total paid · <strong>${total(order)}</strong></p></div>
    <div class="dialog-actions"><a class="button" href="#orders/${order.id}">Track order</a><a class="outline" href="#deals">Continue shopping</a></div>
  </section>`;
}

function tracking(order) {
  const completed = order.tracking ?? [];
  const current = Math.max(0, completed.length - 1);
  return `<p class="category">Demo tracking</p><ol class="timeline">${milestones.map((step, index) =>
    `<li class="${index <= current ? 'reached' : ''}" ${index === current ? 'aria-current="step"' : ''}>
      <strong>${step}</strong><small>${completed[index] ? displayDate.format(completed[index]) : index === 0 ? 'Current status' : 'Pending'}</small></li>`).join('')}</ol>`;
}

function ordersPage(selected) {
  const orders = selected ? [selected] : [...state.orders].reverse();
  return `<a class="back-link" href="#${selected ? 'orders' : 'deals'}">← ${selected ? 'All orders' : 'Today’s deals'}</a>
    <h1 tabindex="-1">${selected?.id ?? 'My orders'}</h1>
    <div class="orders-list">${orders.map(order => {
      const confirmed = order.status === 'Confirmed';
      const status = confirmed ? milestones[Math.max(0, (order.tracking?.length ?? 0) - 1)] : order.status;
      return `<article class="panel">
        <div class="order-heading">${productSummary(order)}<span class="status-badge">${status}</span></div>
        <p>Total · <strong>${total(order)}</strong></p>
        ${confirmed ? deliverySummary(order) : ''}
        ${confirmed && selected ? tracking(order) : ''}
        ${confirmed && !selected ? `<a class="outline" href="#orders/${order.id}">Track order</a>` : ''}
        ${pending.includes(order.status) ? `<a class="outline" href="#payment/${order.id}">Resume payment</a>` : ''}
        ${!confirmed && !pending.includes(order.status) ? `<a class="outline" href="#product/${order.product}">View product</a>` : ''}
      </article>`;
    }).join('') || '<p>Your reservations and purchases will appear here.</p>'}</div>`;
}

function renderBoard() {
  $('#boards').innerHTML = boards.map(([name], index) => `<button class="chip" data-board="${index}" aria-pressed="${index === activeBoard}">${name}</button>`).join('');
  const [name, description, metrics] = boards[activeBoard];
  $('#board').innerHTML = `<h2>${name}</h2><p>${description}</p>
    <div class="metrics">${metrics.map(([value, label]) => `<div class="metric"><strong>${value}</strong>${label}</div>`).join('')}</div>
    ${activeBoard === 4 ? '<pre>14:20:12 INFO  event=payment.approved delivery=retry\n14:20:12 INFO  event=duplicate.ignored consumer=order-service\n14:20:13 INFO  event=payment.refunded reason=late_capture</pre>' : ''}
    ${activeBoard < 4 || activeBoard === 5 ? '<div class="trend" aria-hidden="true">' + [20, 28, 24, 49, 58, 88, 75, 52, 45, 31, 28].map(height => `<span style="height:${height}%"></span>`).join('') + '</div>' : ''}`;
}

function route() {
  const [page, id] = location.hash.slice(1).split('/');
  return { page, id, product: products.find(item => item.id === id), order: state.orders.find(item => item.id === id) };
}

function navigate(hash) {
  if (location.hash === hash) renderPage();
  else location.hash = hash;
}

function renderPage({ focus = true } = {}) {
  const { page, id, product, order } = route();
  const detail = $('#shopper-page');
  if (page === 'payment' && order && !pending.includes(order.status)) {
    location.replace(order.status === 'Confirmed' ? `#confirmation/${id}` : `#orders/${id}`);
    return;
  }

  let content = '';
  if (page === 'product' && product) content = productDetails(product);
  if (page === 'payment' && order) content = paymentPage(order);
  if (page === 'confirmation' && order?.status === 'Confirmed') content = confirmationPage(order);
  if (page === 'orders' && (!id || order)) content = ordersPage(order);
  if (!content && ['product', 'payment', 'confirmation', 'orders'].includes(page)) {
    content = '<h1 tabindex="-1">Page unavailable</h1><a class="outline" href="#deals">Back to deals</a>';
  }

  $('#store').hidden = Boolean(content) || page === 'operations';
  $('#operations').hidden = page !== 'operations';
  detail.hidden = !content;
  detail.innerHTML = content;
  if (page === 'operations') renderBoard();
  renderedRoute = location.hash;
  tick();
  if (focus && content) detail.querySelector('h1').focus();
  if (focus && page === 'operations') $('#back').focus();
  if (page === 'deals') $('#deals').scrollIntoView();
  else if (focus) window.scrollTo(0, 0);
}

function tick() {
  const now = Date.now();
  $('#footer-year').textContent = new Date(now).getFullYear();
  const scheduled = now < (state.starts ?? 0);
  $('#sale-clock-label').textContent = scheduled ? 'SALE STARTS IN' : 'SALE ENDS IN';
  $('#sale-clock').textContent = duration((scheduled ? state.starts : state.ends) - now);
  $('#sale-label').textContent = scheduled ? 'FLASH SALE SCHEDULED' : now < state.ends ? 'FLASH SALE LIVE' : 'FLASH SALE ENDED';

  const expired = state.orders.filter(order => pending.includes(order.status) && order.expires <= now);
  for (const order of expired) order.status = 'Expired';
  if (expired.length) {
    save();
    renderStore();
  }

  const { page, product, order } = route();
  if (renderedRoute !== location.hash) return;
  if (expired.length && page === 'orders') {
    renderPage({ focus: false });
    return;
  }
  if (page === 'payment' && expired.includes(order)) {
    navigate(`#orders/${order.id}`);
    return;
  }
  if (page === 'product' && product) {
    const [message, deadline] = saleStatus(product, now);
    const status = $('#product-sale-status');
    if (status.textContent !== message) status.textContent = message;
    $('#product-clock').textContent = deadline ? duration(deadline - now) : '';
    $('#buy-now').disabled = message !== 'Sale ends in';
    if (expired.some(item => item.product === product.id)) renderPage({ focus: false });
  }
  if ($('#hold-clock') && order) $('#hold-clock').textContent = duration(order.expires - now);
}

$('#shopper-page').addEventListener('input', event => {
  if (event.target.id !== 'pincode' || event.target.value === checkedDelivery?.pin) return;
  checkedDelivery = undefined;
  $('#delivery-result').textContent = 'Check this pincode for a demo estimate.';
});

$('#shopper-page').addEventListener('submit', event => {
  if (event.target.id !== 'delivery-form') return;
  event.preventDefault();
  const pin = new FormData(event.target).get('pincode');
  const now = Date.now();
  const days = metroPrefixes.includes(pin.slice(0, 3)) ? 2 : 4;
  checkedDelivery = pin.startsWith('9') ? { pin } : { pin, from: now + days * day, to: now + (days + 2) * day };
  $('#delivery-result').textContent = deliveryMessage(checkedDelivery);
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { category: filter, reserve, action, board } = button.dataset;
  if (filter) {
    category = filter;
    renderStore();
    $('#filters [aria-pressed=true]').focus();
  }
  if (reserve) {
    tick();
    const item = products.find(entry => entry.id === reserve);
    if (ownOrder(reserve) || saleStatus(item, Date.now())[0] !== 'Sale ends in') return;
    if (!checkedDelivery?.from) {
      $('#delivery-result').textContent = 'Check a serviceable pincode before buying.';
      $('#pincode').focus();
      return;
    }
    const order = {
      id: `QD-${1001 + state.orders.length}`, product: reserve, status: 'Reserved',
      expires: Date.now() + 300000, price: item.price, delivery: checkedDelivery,
    };
    state.orders.push(order);
    save();
    renderStore();
    navigate(`#payment/${order.id}`);
  }
  if (board !== undefined) {
    activeBoard = Number(board);
    renderBoard();
    $('#boards [aria-pressed=true]').focus();
  }
  if (button.id === 'ops') navigate('#operations');
  if (button.id === 'back') navigate('#');
  if (button.id === 'orders') navigate('#orders');
  if (button.classList.contains('close')) dialog.close();
  if (button.id === 'controls') show('Demo controls', `<p>Change the simulated sale and tracking in this browser.</p><div class="dialog-actions">
    <button class="outline" data-action="schedule">Schedule sale in 30 seconds</button>
    <button class="outline" data-action="expire">Expire holds</button>
    <button class="outline" data-action="soldout">${state.soldOut ? 'Restore stock' : 'Simulate sold out'}</button>
    <button class="outline" data-action="end">End sale</button>
    <button class="outline" data-action="advance">Advance delivery statuses</button>
    <button class="outline" data-action="reset">Reset demo</button></div>`);
  if (['schedule', 'expire', 'soldout', 'end', 'advance', 'reset'].includes(action)) {
    const now = Date.now();
    if (action === 'schedule') {
      state.starts = now + 30000;
      state.ends = state.starts + 165 * 60000;
    }
    if (action === 'expire') state.orders.filter(order => pending.includes(order.status)).forEach(order => { order.expires = now; });
    if (action === 'soldout') state.soldOut = !state.soldOut;
    if (action === 'end') state.starts = state.ends = now;
    if (action === 'advance') {
      for (const order of state.orders.filter(item => item.status === 'Confirmed')) {
        order.tracking ??= [now];
        if (order.tracking.length < milestones.length) order.tracking.push(now);
      }
    }
    if (action === 'reset') {
      state = fresh();
      checkedDelivery = undefined;
    }
    save();
    renderStore();
    dialog.close();
    if (action === 'reset' && route().id && route().page !== 'product') navigate('#');
    else renderPage({ focus: false });
    notify('Demo state updated.');
  }

  if (!['pay', 'resolve', 'cancel'].includes(action)) return;
  tick();
  const { page, order } = route();
  if (page !== 'payment' || !order || !pending.includes(order.status)) return;
  if (action === 'pay' && order.status === 'Reserved') {
    const outcome = $('#payment').value;
    order.status = { Approved: 'Confirmed', 'Delayed approval': 'Payment pending' }[outcome] ?? outcome;
  }
  if (action === 'resolve' && order.status === 'Payment pending') order.status = 'Confirmed';
  if (action === 'cancel') order.status = 'Cancelled';
  if (order.status === 'Confirmed') order.tracking = [Date.now()];
  save();
  renderStore();
  renderPage();
});

$('#search').addEventListener('input', () => {
  if ($('#store').hidden) navigate('#');
  renderStore();
});
window.addEventListener('hashchange', () => renderPage());
renderStore();
renderPage({ focus: false });
setInterval(tick, 1000);
