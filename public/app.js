const products = [
  { id: 'headphones', name: 'Studio ANC Headphones', category: 'Audio', price: 2499, list: 4999, stock: 12, total: 50, description: 'Wireless over-ear headphones with active noise cancellation and a soft-touch finish.' },
  { id: 'watch', name: 'Pulse Smartwatch', category: 'Wearables', price: 1799, list: 2999, stock: 8, total: 30, description: 'A lightweight everyday smartwatch with activity tracking and a charcoal strap.' },
  { id: 'speaker', name: 'Roam Bluetooth Speaker', category: 'Audio', price: 1199, list: 1999, stock: 19, total: 40, description: 'Compact portable sound with wireless pairing and a woven charcoal exterior.' },
  { id: 'lamp', name: 'Halo Desk Lamp', category: 'Home', price: 899, list: 1499, stock: 6, total: 20, description: 'A warm, soft-glow task lamp with a compact powder-coated base.' },
];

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
const fresh = () => ({ ends: Date.now() + 2 * 3600000 + 45 * 60000, orders: [], soldOut: false });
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
let currentOrder;
let activeBoard = 0;
let noticeTimer;
const dialog = $('#dialog');
const terminal = ['Confirmed', 'Declined', 'Cancelled', 'Expired', 'Timed out'];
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

function show(title, content, orderId) {
  currentOrder = orderId;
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
      <button class="outline" data-product="${product.id}">${ownOrder(product.id) ? 'View order' : 'View deal'}</button></div>
    </article>`;
  }).join('') || '<p>No deals match your search.</p>';
}

function productDetails(product) {
  const existing = ownOrder(product.id);
  if (existing) return renderOrder(existing);
  const ended = Date.now() >= state.ends;
  const stock = available(product);
  show(product.name, `<p>${product.description}</p><p class="price">${money(product.price)} <s>${money(product.list)}</s></p>
    <p>${ended ? 'This sale has ended.' : stock ? 'Reserve one unit for five minutes.' : 'This deal is sold out.'}</p>
    <button class="button" data-reserve="${product.id}" ${!ended && stock > 0 ? '' : 'disabled'}>Reserve deal</button>`);
}

function renderOrder(order) {
  const product = products.find(item => item.id === order.product);
  const open = !terminal.includes(order.status);
  show(order.status, `<p><strong>${product.name} · ${money(product.price)}</strong><br>Order ${order.id}</p>
    ${open ? `<p>Hold expires in <strong id="hold-clock">${duration(order.expires - Date.now())}</strong></p>` : '<p>Demo checkout complete.</p>'}
    ${order.status === 'Reserved' ? `<label for="payment">Simulated payment outcome</label>
      <select id="payment"><option>Approved</option><option>Declined</option><option>Timed out</option><option>Delayed approval</option></select>` : ''}
    <div class="dialog-actions">
      ${order.status === 'Reserved' ? '<button class="button" data-action="pay">Simulate payment</button>' : ''}
      ${order.status === 'Payment pending' ? '<button class="button" data-action="resolve">Deliver approval</button>' : ''}
      ${open ? '<button class="outline" data-action="cancel">Cancel order</button>' : ''}
      <button class="quiet" data-action="orders">All orders</button>
    </div>`, order.id);
}

function listOrders() {
  show('Your orders', state.orders.length ? [...state.orders].reverse().map(order =>
    `<button class="outline order-row" data-order="${order.id}"><span>${order.id} · ${products.find(product => product.id === order.product).name}</span><span>${order.status}</span></button>`,
  ).join('') : '<p>Your reservations and purchases will appear here.</p>');
}

function renderBoard() {
  $('#boards').innerHTML = boards.map(([name], index) => `<button class="chip" data-board="${index}" aria-pressed="${index === activeBoard}">${name}</button>`).join('');
  const [name, description, metrics] = boards[activeBoard];
  $('#board').innerHTML = `<h2>${name}</h2><p>${description}</p>
    <div class="metrics">${metrics.map(([value, label]) => `<div class="metric"><strong>${value}</strong>${label}</div>`).join('')}</div>
    ${activeBoard === 4 ? '<pre>14:20:12 INFO  event=payment.approved delivery=retry\n14:20:12 INFO  event=duplicate.ignored consumer=order-service\n14:20:13 INFO  event=payment.refunded reason=late_capture</pre>' : ''}
    ${activeBoard < 4 || activeBoard === 5 ? '<div class="trend" aria-hidden="true">' + [20, 28, 24, 49, 58, 88, 75, 52, 45, 31, 28].map(height => `<span style="height:${height}%"></span>`).join('') + '</div>' : ''}`;
}

function setOperations(visible) {
  $('#store').hidden = visible;
  $('#operations').hidden = !visible;
  if (visible) renderBoard();
  (visible ? $('#back') : $('#ops')).focus();
  window.scrollTo(0, 0);
}

function tick() {
  const now = Date.now();
  $('#sale-clock').textContent = duration(state.ends - now);
  $('#sale-label').textContent = state.ends > now ? 'FLASH SALE LIVE' : 'FLASH SALE ENDED';
  const expired = state.orders.filter(order => pending.includes(order.status) && order.expires <= now);
  expired.forEach(order => { order.status = 'Expired'; });
  if (expired.length) {
    save();
    renderStore();
    const focusedOrder = expired.find(order => order.id === currentOrder);
    if (dialog.open && focusedOrder) renderOrder(focusedOrder);
  }
  const order = state.orders.find(item => item.id === currentOrder);
  if ($('#hold-clock') && order) $('#hold-clock').textContent = duration(order.expires - now);
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { category: filter, product, reserve, order: orderId, action, board } = button.dataset;
  if (filter) {
    category = filter;
    renderStore();
    $('#filters [aria-pressed=true]').focus();
  }
  if (product) productDetails(products.find(item => item.id === product));
  if (reserve) {
    const item = products.find(entry => entry.id === reserve);
    const existing = ownOrder(reserve);
    if (existing || !available(item) || Date.now() >= state.ends) return productDetails(item);
    const order = { id: `QD-${1001 + state.orders.length}`, product: reserve, status: 'Reserved', expires: Date.now() + 300000 };
    state.orders.push(order);
    save();
    renderStore();
    renderOrder(order);
  }
  if (orderId) renderOrder(state.orders.find(item => item.id === orderId));
  if (board !== undefined) {
    activeBoard = Number(board);
    renderBoard();
    $('#boards [aria-pressed=true]').focus();
  }
  if (button.id === 'ops') setOperations(true);
  if (button.id === 'back') setOperations(false);
  if (button.id === 'orders' || action === 'orders') listOrders();
  if (button.classList.contains('close')) dialog.close();
  if (button.id === 'controls') show('Demo controls', `<p>Change the simulated sale in this browser.</p><div class="dialog-actions">
    <button class="outline" data-action="expire">Expire holds</button>
    <button class="outline" data-action="soldout">${state.soldOut ? 'Restore stock' : 'Simulate sold out'}</button>
    <button class="outline" data-action="end">End sale</button>
    <button class="outline" data-action="reset">Reset demo</button></div>`);
  if (['expire', 'soldout', 'end', 'reset'].includes(action)) {
    if (action === 'expire') state.orders.filter(order => pending.includes(order.status)).forEach(order => { order.expires = Date.now(); });
    if (action === 'soldout') state.soldOut = !state.soldOut;
    if (action === 'end') state.ends = Date.now();
    if (action === 'reset') state = fresh();
    tick();
    save();
    renderStore();
    dialog.close();
    notify('Demo state updated.');
  }

  if (!['pay', 'resolve', 'cancel'].includes(action)) return;
  tick();
  const order = state.orders.find(item => item.id === currentOrder);
  if (!order || !pending.includes(order.status)) return;
  if (action === 'pay' && order.status === 'Reserved') {
    const outcome = $('#payment').value;
    order.status = { Approved: 'Confirmed', 'Delayed approval': 'Payment pending' }[outcome] ?? outcome;
  }
  if (action === 'resolve' && order.status === 'Payment pending') order.status = 'Confirmed';
  if (action === 'cancel') order.status = 'Cancelled';
  save();
  renderStore();
  renderOrder(order);
});

$('#search').addEventListener('input', () => {
  if ($('#store').hidden) {
    setOperations(false);
    $('#search').focus();
  }
  renderStore();
});
$('.brand').addEventListener('click', () => {
  if ($('#store').hidden) setOperations(false);
});
save();
tick();
renderStore();
setInterval(tick, 1000);
