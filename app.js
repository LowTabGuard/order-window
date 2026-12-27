const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();

const params = new URLSearchParams(window.location.search);
const parsedBudget = Number(params.get("budget"));
const BUDGET_LIMIT = Number.isFinite(parsedBudget) && parsedBudget >= 0 ? parsedBudget : 150;
const CURRENCY = params.get("currency") || "лей";

const CATEGORIES = [
  { id: "all", label: "Всё меню" },
  { id: "burgers", label: "Бургеры" },
  { id: "sides", label: "Гарниры и снеки" },
  { id: "drinks", label: "Напитки и десерты" },
];

const MENU = [
  { id: "bigmac", name: "Биг Мак", price: 65, icon: "🍔", category: "burgers" },
  { id: "cheeseburger", name: "Чизбургер", price: 30, icon: "🧀", category: "burgers" },
  { id: "fries", name: "Картошка фри", price: 35, icon: "🍟", category: "sides" },
  { id: "nuggets", name: "Наггетсы 6 шт", price: 50, icon: "🍗", category: "sides" },
  { id: "cola", name: "Кола 0.4", price: 25, icon: "🥤", category: "drinks" },
  { id: "mcflurry", name: "Макфлурри", price: 45, icon: "🍦", category: "drinks" },
];

const cart = {};
let activeCategory = "all";

function getTotal() {
  return MENU.reduce((sum, item) => sum + (cart[item.id] || 0) * item.price, 0);
}

function getCount() {
  return MENU.reduce((sum, item) => sum + (cart[item.id] || 0), 0);
}

function renderMenu() {
  const menuEl = document.getElementById("menu");
  menuEl.innerHTML = "";

  const items = activeCategory === "all"
    ? MENU
    : MENU.filter((item) => item.category === activeCategory);

  for (const item of items) {
    const card = document.createElement("div");
    card.className = "card";

    const top = document.createElement("div");
    const emoji = document.createElement("div");
    emoji.className = "emoji";
    emoji.textContent = item.icon;
    const title = document.createElement("div");
    title.className = "title";
    title.textContent = item.name;
    const price = document.createElement("div");
    price.className = "price";
    price.textContent = `${item.price} ${CURRENCY}`;
    top.append(emoji, title, price);

    const controls = document.createElement("div");
    controls.className = "controls";

    const minus = document.createElement("button");
    minus.className = "ctrl sec";
    minus.type = "button";
    minus.textContent = "−";
    minus.addEventListener("click", () => changeQty(item.id, -1));

    const qty = document.createElement("span");
    qty.className = "qty";
    qty.id = `qty-${item.id}`;
    qty.textContent = String(cart[item.id] || 0);

    const plus = document.createElement("button");
    plus.className = "ctrl";
    plus.type = "button";
    plus.textContent = "+";
    plus.addEventListener("click", () => changeQty(item.id, 1));

    controls.append(minus, qty, plus);
    card.append(top, controls);
    menuEl.appendChild(card);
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
      renderCategories();
      renderMenu();
      updateUI();
      closeSheet();
    });
    catList.appendChild(btn);
  }
}

function updateUI() {
  const total = getTotal();
  const count = getCount();
  const left = BUDGET_LIMIT - total;
  const budgetEl = document.getElementById("budget");

  if (left >= 0) {
    budgetEl.textContent = `Осталось: ${left} ${CURRENCY}`;
    budgetEl.classList.remove("over");
  } else {
    budgetEl.textContent = `Перебор: ${Math.abs(left)} ${CURRENCY}`;
    budgetEl.classList.add("over");
  }

  for (const item of MENU) {
    const qtyEl = document.getElementById(`qty-${item.id}`);
    if (qtyEl) qtyEl.textContent = String(cart[item.id] || 0);
  }

  document.getElementById("sheetCount").textContent = `${count} шт.`;
  document.getElementById("sheetTotal").textContent = `${total} / ${BUDGET_LIMIT} ${CURRENCY}`;

  const mainBtn = tg.MainButton;
  if (total > 0 && left >= 0) {
    mainBtn.setText(`Заказать • ${total} ${CURRENCY}`);
    mainBtn.show();
    mainBtn.enable();
  } else if (left < 0) {
    mainBtn.setText(`Уберите лишнее (${total}/${BUDGET_LIMIT})`);
    mainBtn.show();
    mainBtn.disable();
  } else {
    mainBtn.hide();
  }
}

function changeQty(id, delta) {
  const next = (cart[id] || 0) + delta;
  if (next <= 0) delete cart[id];
  else cart[id] = next;
  updateUI();
}

const sheet = document.getElementById("sheet");
const backdrop = document.getElementById("sheetBackdrop");

function openSheet() {
  sheet.style.transform = "";
  sheet.classList.add("open");
  backdrop.classList.add("open");
  backdrop.setAttribute("aria-hidden", "false");
}

function closeSheet() {
  sheet.style.transform = "";
  sheet.classList.remove("open");
  backdrop.classList.remove("open");
  backdrop.setAttribute("aria-hidden", "true");
}

document.getElementById("openSheetBtn").addEventListener("click", openSheet);
backdrop.addEventListener("click", closeSheet);

document.getElementById("clearCartBtn").addEventListener("click", () => {
  for (const key of Object.keys(cart)) delete cart[key];
  updateUI();
  closeSheet();
});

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
  if (dragDeltaY > 0) {
    sheet.style.transform = `translateY(${dragDeltaY}px)`;
  }
}, { passive: true });

sheet.addEventListener("touchend", () => {
  if (dragStartY === null) return;
  sheet.style.transition = "";
  if (dragDeltaY > 90) {
    closeSheet();
  } else {
    sheet.style.transform = "";
  }
  dragStartY = null;
  dragDeltaY = 0;
});

tg.MainButton.onClick(() => {
  const total = getTotal();
  if (total <= 0 || total > BUDGET_LIMIT) return;

  const items = MENU
    .filter((item) => (cart[item.id] || 0) > 0)
    .map((item) => ({ id: item.id, qty: cart[item.id] }));

  tg.sendData(JSON.stringify({ items }));
  tg.close();
});

renderCategories();
renderMenu();
updateUI();