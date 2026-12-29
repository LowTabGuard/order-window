const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

const params = new URLSearchParams(window.location.search);
const parsedBudget = Number(params.get("budget"));
let budgetLimit = Number.isFinite(parsedBudget) && parsedBudget >= 0 ? parsedBudget : 150;
const CURRENCY = params.get("currency") || "лей";

let sessionTopup = 0;
let payloadSent = false;

let lastOrderItems = [];
try {
  const rawLast = params.get("last");
  if (rawLast) {
    const decoded = JSON.parse(decodeURIComponent(rawLast));
    if (Array.isArray(decoded)) lastOrderItems = decoded;
  }
} catch {
  lastOrderItems = [];
}

const CATEGORIES = [
  { id: "all", label: "Всё" },
  { id: "burgers", label: "Бургеры" },
  { id: "sides", label: "Снеки" },
  { id: "drinks", label: "Напитки" },
];

const MENU = [
  { id: "bigmac", name: "Биг Мак", price: 65, kcal: 503, icon: "🍔", category: "burgers", badge: "Хит" },
  { id: "cheeseburger", name: "Чизбургер", price: 30, kcal: 300, icon: "🧀", category: "burgers", badge: "" },
  { id: "fries", name: "Картошка фри", price: 35, kcal: 340, icon: "🍟", category: "sides", badge: "Топ" },
  { id: "nuggets", name: "Наггетсы 6 шт", price: 50, kcal: 254, icon: "🍗", category: "sides", badge: "" },
  { id: "cola", name: "Кола 0.4", price: 25, kcal: 168, icon: "🥤", category: "drinks", badge: "" },
  { id: "mcflurry", name: "Макфлурри", price: 45, kcal: 334, icon: "🍦", category: "drinks", badge: "Новинка" },
];

const cart = {};
let activeCategory = "all";
let toastTimer = null;

function showToast(text) {
  const toast = document.getElementById("toast");
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2200);
}

function haptic(type = "selection") {
  try {
    if (type === "impact") tg.HapticFeedback?.impactOccurred("light");
    else if (type === "warn") tg.HapticFeedback?.notificationOccurred("warning");
    else tg.HapticFeedback?.selectionChanged();
  } catch {
    // Игнорируем вне клиента Telegram
  }
}

function getTotal() {
  return MENU.reduce((sum, item) => sum + (cart[item.id] || 0) * item.price, 0);
}

function getKcal() {
  return MENU.reduce((sum, item) => sum + (cart[item.id] || 0) * item.kcal, 0);
}

function getCount() {
  return MENU.reduce((sum, item) => sum + (cart[item.id] || 0), 0);
}

function renderChips() {
  const row = document.getElementById("chipsRow");
  row.innerHTML = "";
  for (const cat of CATEGORIES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip${cat.id === activeCategory ? " active" : ""}`;
    btn.textContent = cat.label;
    btn.addEventListener("click", () => {
      activeCategory = cat.id;
      haptic("selection");
      renderChips();
      renderCategories();
      renderMenu();
      updateUI();
    });
    row.appendChild(btn);
  }
}

function renderCategories() {
  const catList = document.getElementById("catList");
  catList.innerHTML = "";
  for (const cat of CATEGORIES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cat-btn${cat.id === activeCategory ? " active" : ""}`;
    const count = cat.id === "all"
      ? MENU.length
      : MENU.filter((i) => i.category === cat.id).length;
    btn.innerHTML = `<span>${cat.label}</span><span>${count}</span>`;
    btn.addEventListener("click", () => {
      activeCategory = cat.id;
      haptic("selection");
      renderChips();
      renderCategories();
      renderMenu();
      updateUI();
      closeSheet();
    });
    catList.appendChild(btn);
  }
}

function renderCardAction(item, qtyVal) {
  if (qtyVal <= 0) {
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "add-btn";
    addBtn.textContent = "+ Добавить";
    addBtn.addEventListener("click", () => changeQty(item.id, 1));
    return addBtn;
  }

  const stepper = document.createElement("div");
  stepper.className = "stepper";

  const minus = document.createElement("button");
  minus.type = "button";
  minus.className = "ctrl sec";
  minus.textContent = "−";
  minus.addEventListener("click", () => changeQty(item.id, -1));

  const qty = document.createElement("span");
  qty.className = "qty";
  qty.textContent = String(qtyVal);

  const plus = document.createElement("button");
  plus.type = "button";
  plus.className = "ctrl";
  plus.textContent = "+";
  plus.addEventListener("click", () => changeQty(item.id, 1));

  stepper.append(minus, qty, plus);
  return stepper;
}

function renderMenu() {
  const menuEl = document.getElementById("menu");
  menuEl.innerHTML = "";

  const items = activeCategory === "all"
    ? MENU
    : MENU.filter((item) => item.category === activeCategory);

  for (const item of items) {
    const qtyVal = cart[item.id] || 0;
    const card = document.createElement("article");
    card.className = `card${qtyVal > 0 ? " in-cart" : ""}`;
    card.id = `card-${item.id}`;

    if (item.badge) {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = item.badge;
      card.appendChild(badge);
    }

    const stage = document.createElement("div");
    stage.className = "emoji-stage";
    const emoji = document.createElement("div");
    emoji.className = "emoji";
    emoji.textContent = item.icon;
    stage.appendChild(emoji);

    const title = document.createElement("div");
    title.className = "title";
    title.textContent = item.name;

    const metaRow = document.createElement("div");
    metaRow.className = "meta-row";
    metaRow.innerHTML = `<span class="price">${item.price} ${CURRENCY}</span><span class="kcal">${item.kcal} ккал</span>`;

    const actionWrap = document.createElement("div");
    actionWrap.id = `action-${item.id}`;
    actionWrap.appendChild(renderCardAction(item, qtyVal));

    card.append(stage, title, metaRow, actionWrap);
    menuEl.appendChild(card);
  }
}

function updateUI() {
  const total = getTotal();
  const kcal = getKcal();
  const count = getCount();
  const left = budgetLimit - total;

  document.getElementById("balancePill").textContent = `${budgetLimit} ${CURRENCY}`;

  const budgetLabel = document.getElementById("budgetLabel");
  const meterFill = document.getElementById("meterFill");
  const ratio = budgetLimit > 0 ? Math.min(100, (total / budgetLimit) * 100) : 100;

  meterFill.style.width = `${ratio}%`;
  if (left >= 0) {
    budgetLabel.textContent = `Осталось: ${left} ${CURRENCY}`;
    budgetLabel.classList.remove("over");
    meterFill.classList.remove("over");
  } else {
    budgetLabel.textContent = `Перебор: ${Math.abs(left)} ${CURRENCY}`;
    budgetLabel.classList.add("over");
    meterFill.classList.add("over");
    haptic("warn");
  }

  document.getElementById("kcalLabel").textContent = `${kcal} ккал`;

  for (const item of MENU) {
    const qtyVal = cart[item.id] || 0;
    const cardEl = document.getElementById(`card-${item.id}`);
    const actionWrap = document.getElementById(`action-${item.id}`);
    if (cardEl) cardEl.classList.toggle("in-cart", qtyVal > 0);
    if (actionWrap) {
      actionWrap.innerHTML = "";
      actionWrap.appendChild(renderCardAction(item, qtyVal));
    }
  }

  const cartCount = document.getElementById("cartCount");
  const cartSub = document.getElementById("cartSub");
  const checkoutBtn = document.getElementById("openCheckoutBtn");

  if (count === 0) {
    cartCount.textContent = "Корзина пуста";
    cartSub.textContent = `Лимит: ${budgetLimit} ${CURRENCY}`;
    checkoutBtn.disabled = true;
    checkoutBtn.textContent = "Чек";
  } else if (left < 0) {
    cartCount.textContent = `${count} шт. · ${total} ${CURRENCY}`;
    cartSub.textContent = `Убери лишнее на ${Math.abs(left)} ${CURRENCY}`;
    checkoutBtn.disabled = true;
    checkoutBtn.textContent = "Перебор";
  } else {
    cartCount.textContent = `${count} шт. · ${total} ${CURRENCY}`;
    cartSub.textContent = `${kcal} ккал · готово`;
    checkoutBtn.disabled = false;
    checkoutBtn.textContent = "Чек →";
  }

  tg.MainButton.hide();
}

function changeQty(id, delta) {
  const next = (cart[id] || 0) + delta;
  if (next <= 0) delete cart[id];
  else cart[id] = next;
  haptic("impact");
  updateUI();
}

document.getElementById("presetSmartBtn").addEventListener("click", () => {
  for (const k of Object.keys(cart)) delete cart[k];
  let remaining = budgetLimit;
  const sorted = [...MENU].sort((a, b) => b.price - a.price);
  for (const item of sorted) {
    while (remaining >= item.price) {
      cart[item.id] = (cart[item.id] || 0) + 1;
      remaining -= item.price;
    }
  }
  haptic("impact");
  updateUI();
  closeSheet();
});

const sheet = document.getElementById("sheet");
const sheetBackdrop = document.getElementById("sheetBackdrop");

function openSheet() {
  sheet.style.transform = "";
  sheet.classList.add("open");
  sheetBackdrop.classList.add("open");
}

function closeSheet() {
  sheet.style.transform = "";
  sheet.classList.remove("open");
  sheetBackdrop.classList.remove("open");
}

document.getElementById("openSheetBtn").addEventListener("click", openSheet);
sheetBackdrop.addEventListener("click", closeSheet);

document.getElementById("clearCartBtn").addEventListener("click", () => {
  for (const k of Object.keys(cart)) delete cart[k];
  haptic("selection");
  updateUI();
  closeSheet();
});

const modal = document.getElementById("checkoutModal");
const modalBackdrop = document.getElementById("modalBackdrop");

function openCheckout() {
  const total = getTotal();
  const kcal = getKcal();
  if (total <= 0 || total > budgetLimit) return;

  const list = document.getElementById("receiptList");
  list.innerHTML = "";
  for (const item of MENU) {
    const qty = cart[item.id] || 0;
    if (!qty) continue;
    const row = document.createElement("div");
    row.className = "receipt-item";
    row.innerHTML = `<span>${item.icon} ${item.name} × ${qty}</span><strong>${qty * item.price} ${CURRENCY}</strong>`;
    list.appendChild(row);
  }

  document.getElementById("modalKcal").textContent = `${kcal} ккал`;
  document.getElementById("modalTotal").textContent = `${total} ${CURRENCY}`;
  document.getElementById("modalLeft").textContent = `${budgetLimit - total} ${CURRENCY}`;

  modal.classList.add("open");
  modalBackdrop.classList.add("open");
}

function closeCheckout() {
  modal.classList.remove("open");
  modalBackdrop.classList.remove("open");
}

document.getElementById("openCheckoutBtn").addEventListener("click", openCheckout);
document.getElementById("closeModalBtn").addEventListener("click", closeCheckout);
modalBackdrop.addEventListener("click", closeCheckout);

function sendAndClose(payloadObj) {
  if (payloadSent) return;
  try {
    if (tg && typeof tg.sendData === "function") {
      tg.sendData(JSON.stringify(payloadObj));
      payloadSent = true;
    }
  } catch {
    // Игнорируем вне контекста web_app_data
  }
  try {
    tg?.close?.();
  } catch {
    // Игнорируем в браузере
  }
}

document.getElementById("confirmOrderBtn").addEventListener("click", () => {
  const total = getTotal();
  if (total <= 0 || total > budgetLimit) return;

  const items = MENU
    .filter((item) => (cart[item.id] || 0) > 0)
    .map((item) => ({ id: item.id, qty: cart[item.id] }));

  haptic("impact");
  sendAndClose({ items, topup: sessionTopup });
});

const topupModal = document.getElementById("topupModal");
const topupBackdrop = document.getElementById("topupBackdrop");
const topupInput = document.getElementById("topupInput");
const topupHint = document.getElementById("topupHint");

function openTopup() {
  topupHint.textContent = "Баланс обновится сразу в окне. В бот отчёт уйдёт при закрытии.";
  topupModal.classList.add("open");
  topupBackdrop.classList.add("open");
}

function closeTopup() {
  topupModal.classList.remove("open");
  topupBackdrop.classList.remove("open");
}

document.getElementById("openTopupBtn").addEventListener("click", openTopup);
document.getElementById("closeTopupBtn").addEventListener("click", closeTopup);
topupBackdrop.addEventListener("click", closeTopup);

for (const chip of document.querySelectorAll(".topup-chip")) {
  chip.textContent = `+${chip.dataset.amount} ${CURRENCY}`;
  chip.addEventListener("click", () => {
    topupInput.value = chip.dataset.amount;
    haptic("selection");
  });
}

document.getElementById("confirmTopupBtn").addEventListener("click", () => {
  const amount = Math.floor(Number(topupInput.value));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000) {
    topupHint.textContent = `Укажи сумму от 1 до 1000 ${CURRENCY}.`;
    haptic("warn");
    return;
  }
  budgetLimit += amount;
  sessionTopup += amount;
  haptic("impact");
  updateUI();
  closeTopup();
  showToast(`+${amount} ${CURRENCY} начислено`);
});

document.getElementById("exitBtn").addEventListener("click", () => {
  haptic("selection");
  if (sessionTopup > 0) {
    sendAndClose({ action: "topup", amount: sessionTopup });
  } else {
    try { tg?.close?.(); } catch {}
  }
});

const repeatBtn = document.getElementById("repeatBtn");
if (lastOrderItems.length > 0) {
  repeatBtn.hidden = false;
  repeatBtn.addEventListener("click", () => {
    for (const k of Object.keys(cart)) delete cart[k];
    for (const entry of lastOrderItems) {
      if (entry?.id && entry?.qty > 0 && MENU.some((m) => m.id === entry.id)) {
        cart[entry.id] = Number(entry.qty);
      }
    }
    haptic("impact");
    updateUI();
  });
}

let dragStartY = null;
let dragDeltaY = 0;

sheet.addEventListener("touchstart", (e) => {
  if (sheet.scrollTop > 0) return;
  dragStartY = e.touches[0].clientY;
  dragDeltaY = 0;
  sheet.style.transition = "none";
}, { passive: true });

sheet.addEventListener("touchmove", (e) => {
  if (dragStartY === null) return;
  dragDeltaY = Math.max(0, e.touches[0].clientY - dragStartY);
  if (dragDeltaY > 0) sheet.style.transform = `translateY(${dragDeltaY}px)`;
}, { passive: true });

sheet.addEventListener("touchend", () => {
  if (dragStartY === null) return;
  sheet.style.transition = "";
  if (dragDeltaY > 90) closeSheet();
  else sheet.style.transform = "";
  dragStartY = null;
  dragDeltaY = 0;
});

closeSheet();
closeCheckout();
closeTopup();
renderChips();
renderCategories();
renderMenu();
updateUI();