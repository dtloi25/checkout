// Cấu hình các khu và danh sách bàn của quán
const ZONES = [
  {
    id: "A",
    name: "Khu A",
    badge: "A",
    prefix: "A",
    count: 14,
  },
  {
    id: "B",
    name: "Khu B",
    badge: "B",
    prefix: "B",
    count: 9,
  },
  {
    id: "VIP",
    name: "Khu VIP",
    badge: "VIP",
    prefix: "VIP",
    count: 4,
  },
];

// Danh sách đồ mặc định có sẵn ở tất cả các bàn
const DEFAULT_ITEMS = [
  {
    id: "khan_giay",
    name: "Khăn giấy",
    shortName: "Khăn",
    unit: "gói",
    icon: "🧻",
  },
  {
    id: "kombucha_chanh_leo_low",
    name: "Kombucha chanh leo low",
    shortName: "CL Low",
    unit: "chai",
    icon: "🍋",
  },
  {
    id: "kombucha_chanh_leo",
    name: "Kombucha chanh leo",
    shortName: "Chanh leo",
    unit: "chai",
    icon: "🍊",
  },
  {
    id: "kombucha_mo_low",
    name: "Kombucha mơ low",
    shortName: "Mơ Low",
    unit: "chai",
    icon: "🍑",
  },
  {
    id: "kombucha_sau_gung",
    name: "Kombucha sấu gừng",
    shortName: "Sấu gừng",
    unit: "chai",
    icon: "🫚",
  },
];

const QUICK_NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12];
const STORAGE_KEY_USAGE = "restaurant_checkout_usage_v2";
const STORAGE_KEY_ITEMS = "restaurant_checkout_items_v2";

function buildTablesForZone(zone) {
  return Array.from({ length: zone.count }, (_, idx) => {
    const num = idx + 1;
    const code = `${zone.prefix}${num}`;
    return {
      id: code,
      code,
      zoneId: zone.id,
      zoneName: zone.name,
    };
  });
}

const ZONE_DATA = ZONES.map((zone) => ({
  ...zone,
  tables: buildTablesForZone(zone),
}));

function loadFromStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveToStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Bỏ qua nếu trình duyệt chặn storage
  }
}

// Trạng thái ứng dụng
const state = {
  activeZoneId: "A", // "A" | "B" | "VIP" | "ALL"
  selectedTableId: null,
  searchQuery: "",
  items: loadFromStorage(STORAGE_KEY_ITEMS, DEFAULT_ITEMS),
  // Lưu số lượng đã dùng theo từng bàn: { "A1": { khan_giay: 2, nuoc: 3 } }
  tableUsage: loadFromStorage(STORAGE_KEY_USAGE, {}),
  // Trạng thái đang chỉnh sửa trong modal
  modalOpen: false,
  activeItemId: "khan_giay",
  draftUsage: {},
};

// DOM elements
const zoneGridEl = document.getElementById("zoneGrid");
const tableGroupsEl = document.getElementById("tableGroups");
const tableSectionTitleEl = document.getElementById("tableSectionTitle");
const visibleTableCountEl = document.getElementById("visibleTableCount");
const totalTablesCountEl = document.getElementById("totalTablesCount");
const showAllZonesBtn = document.getElementById("showAllZonesBtn");
const tableSearchInput = document.getElementById("tableSearchInput");
const selectionBarEl = document.getElementById("selectionBar");
const selectedZoneTagEl = document.getElementById("selectedZoneTag");
const selectedTableNameEl = document.getElementById("selectedTableName");
const clearSelectionBtn = document.getElementById("clearSelectionBtn");
const proceedBtn = document.getElementById("proceedBtn");
const toastEl = document.getElementById("toast");
const currentDateTextEl = document.getElementById("currentDateText");

// Modal DOM elements
const itemModalBackdropEl = document.getElementById("itemModalBackdrop");
const modalZonePillEl = document.getElementById("modalZonePill");
const modalTableTitleEl = document.getElementById("modalTableTitle");
const closeModalBtn = document.getElementById("closeModalBtn");
const itemListEl = document.getElementById("itemList");
const activeItemBadgeEl = document.getElementById("activeItemBadge");
const qtyDisplayValueEl = document.getElementById("qtyDisplayValue");
const qtyDisplayUnitEl = document.getElementById("qtyDisplayUnit");
const qtyDecreaseBtn = document.getElementById("qtyDecreaseBtn");
const qtyIncreaseBtn = document.getElementById("qtyIncreaseBtn");
const numpadGridEl = document.getElementById("numpadGrid");
const resetItemQtyBtn = document.getElementById("resetItemQtyBtn");
const modalSummaryEl = document.getElementById("modalSummary");
const resetTableBtn = document.getElementById("resetTableBtn");
const saveTableBtn = document.getElementById("saveTableBtn");
const toggleAddItemBtn = document.getElementById("toggleAddItemBtn");
const addItemForm = document.getElementById("addItemForm");
const newItemNameInput = document.getElementById("newItemNameInput");

let toastTimer = null;

function formatToday() {
  const now = new Date();
  return now.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 3000);
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function findTableById(tableId) {
  return ZONE_DATA.flatMap((z) => z.tables).find((t) => t.id === tableId) || null;
}

function getTableTotalCount(tableId) {
  const record = state.tableUsage[tableId];
  if (!record) return 0;
  return Object.values(record).reduce((sum, val) => sum + (Number(val) || 0), 0);
}

function getTableUsageSummaryText(tableId) {
  const record = state.tableUsage[tableId];
  if (!record) return "";
  const parts = state.items
    .map((item) => {
      const qty = Number(record[item.id]) || 0;
      return qty > 0 ? `${item.shortName}: ${qty}` : null;
    })
    .filter(Boolean);
  return parts.join(" · ");
}

function renderZoneCards() {
  zoneGridEl.innerHTML = ZONE_DATA.map((zone) => {
    const isActive = state.activeZoneId === zone.id;
    const firstCode = zone.tables[0].code;
    const lastCode = zone.tables[zone.tables.length - 1].code;
    const recordedTablesCount = zone.tables.filter(
      (t) => getTableTotalCount(t.id) > 0
    ).length;

    const statusText =
      recordedTablesCount > 0
        ? `${recordedTablesCount}/${zone.count} bàn đã ghi`
        : "Chưa ghi số lượng";

    return `
      <button
        type="button"
        class="zone-card ${isActive ? "is-active" : ""}"
        data-zone="${zone.id}"
        role="radio"
        aria-checked="${isActive}"
      >
        <div class="zone-card-top">
          <span class="zone-icon-badge">${zone.badge}</span>
          <span class="zone-check" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
        </div>

        <div class="zone-card-body">
          <h3 class="zone-name">${zone.name}</h3>
          <p class="zone-range">${firstCode} – ${lastCode}</p>
        </div>

        <div class="zone-card-footer">
          <span class="zone-count">${zone.count} bàn</span>
          <span class="zone-status">${statusText}</span>
        </div>
      </button>
    `;
  }).join("");

  showAllZonesBtn.setAttribute("aria-pressed", String(state.activeZoneId === "ALL"));
}

function renderTables() {
  const query = state.searchQuery.trim().toLowerCase();
  const zonesToRender =
    state.activeZoneId === "ALL" || query
      ? ZONE_DATA
      : ZONE_DATA.filter((z) => z.id === state.activeZoneId);

  let totalVisible = 0;

  const groupsHtml = zonesToRender
    .map((zone) => {
      const filteredTables = query
        ? zone.tables.filter(
            (t) =>
              t.code.toLowerCase().includes(query) ||
              zone.name.toLowerCase().includes(query)
          )
        : zone.tables;

      if (filteredTables.length === 0) return "";
      totalVisible += filteredTables.length;

      const showGroupHeader = state.activeZoneId === "ALL" || Boolean(query);

      return `
        <div class="table-group">
          ${
            showGroupHeader
              ? `
            <div class="table-group-header">
              <h3 class="table-group-title">
                <span class="zone-dot" data-zone="${zone.id}"></span>
                ${zone.name} (${filteredTables.length} bàn)
              </h3>
            </div>
          `
              : ""
          }
          <div class="tables-grid">
            ${filteredTables
              .map((table) => {
                const isSelected = state.selectedTableId === table.id;
                const summaryText = getTableUsageSummaryText(table.id);
                const hasData = Boolean(summaryText);

                return `
                  <button
                    type="button"
                    class="table-btn ${isSelected ? "is-selected" : ""} ${hasData ? "has-data" : ""}"
                    data-table-id="${table.id}"
                    data-zone="${table.zoneId}"
                    aria-pressed="${isSelected}"
                  >
                    <span class="table-code">${table.code}</span>
                    ${
                      hasData
                        ? `<span class="table-usage-pill" title="${escapeHtml(summaryText)}">${escapeHtml(summaryText)}</span>`
                        : `<span class="table-sub">${table.zoneName}</span>`
                    }
                  </button>
                `;
              })
              .join("")}
          </div>
        </div>
      `;
    })
    .filter(Boolean)
    .join("");

  if (query) {
    tableSectionTitleEl.textContent = `Kết quả tìm kiếm "${state.searchQuery.trim()}"`;
  } else if (state.activeZoneId === "ALL") {
    tableSectionTitleEl.textContent = "Danh sách bàn — Tất cả các khu";
  } else {
    const activeZone = ZONE_DATA.find((z) => z.id === state.activeZoneId);
    tableSectionTitleEl.textContent = `Danh sách bàn — ${activeZone.name}`;
  }

  visibleTableCountEl.textContent = `${totalVisible} bàn`;

  if (!groupsHtml) {
    tableGroupsEl.innerHTML = `
      <div class="empty-state">
        Không tìm thấy bàn phù hợp với "<strong>${escapeHtml(state.searchQuery)}</strong>".
      </div>
    `;
    return;
  }

  tableGroupsEl.innerHTML = groupsHtml;
}

function renderSelectionBar() {
  if (!state.selectedTableId || state.modalOpen) {
    selectionBarEl.hidden = true;
    return;
  }

  const foundTable = findTableById(state.selectedTableId);
  if (!foundTable) {
    selectionBarEl.hidden = true;
    return;
  }

  const summaryText = getTableUsageSummaryText(foundTable.id);
  selectedZoneTagEl.textContent = foundTable.zoneName;
  selectedTableNameEl.textContent = `Bàn ${foundTable.code}`;

  const hintEl = selectionBarEl.querySelector(".selection-hint");
  hintEl.textContent = summaryText
    ? `Đã ghi: ${summaryText}`
    : "Chưa ghi số lượng đồ đã sử dụng cho bàn này";

  selectionBarEl.hidden = false;
}

/* ===========================
   MODAL: CHỌN LOẠI ĐỒ & SỐ LƯỢNG
   =========================== */

function openItemModal(tableId) {
  const table = findTableById(tableId);
  if (!table) return;

  state.selectedTableId = tableId;
  state.modalOpen = true;
  state.activeItemId = state.items[0]?.id || "khan_giay";
  state.draftUsage = { ...(state.tableUsage[tableId] || {}) };

  modalZonePillEl.textContent = table.zoneName;
  modalZonePillEl.dataset.zone = table.zoneId;
  modalTableTitleEl.textContent = `Bàn ${table.code}`;

  addItemForm.hidden = true;
  newItemNameInput.value = "";
  itemModalBackdropEl.hidden = false;
  document.body.style.overflow = "hidden";

  renderSelectionBar();
  renderModalContent();
}

function closeItemModal() {
  state.modalOpen = false;
  itemModalBackdropEl.hidden = true;
  document.body.style.overflow = "";
  renderSelectionBar();
}

function getActiveItem() {
  return state.items.find((item) => item.id === state.activeItemId) || state.items[0];
}

function getDraftQty(itemId) {
  return Number(state.draftUsage[itemId]) || 0;
}

function setDraftQty(itemId, value) {
  const safeVal = Math.max(0, Math.floor(Number(value) || 0));
  if (safeVal === 0) {
    delete state.draftUsage[itemId];
  } else {
    state.draftUsage[itemId] = safeVal;
  }
  renderModalContent();
}

function renderModalContent() {
  const activeItem = getActiveItem();
  const currentQty = getDraftQty(activeItem.id);

  // 1. Render danh sách loại đồ
  itemListEl.innerHTML = state.items
    .map((item) => {
      const qty = getDraftQty(item.id);
      const isActive = item.id === activeItem.id;
      return `
        <button
          type="button"
          class="item-card ${isActive ? "is-active" : ""}"
          data-item-id="${escapeHtml(item.id)}"
          role="radio"
          aria-checked="${isActive}"
        >
          <div class="item-card-left">
            <span class="item-icon-box" aria-hidden="true">${item.icon}</span>
            <div>
              <div class="item-name">${escapeHtml(item.name)}</div>
              <div class="item-unit">Đơn vị: ${escapeHtml(item.unit)}</div>
            </div>
          </div>
          <span class="item-qty-badge ${qty > 0 ? "has-qty" : ""}">${qty}</span>
        </button>
      `;
    })
    .join("");

  // 2. Render số lượng hiện tại của loại đồ đang chọn
  activeItemBadgeEl.textContent = `Đang chọn: ${activeItem.name}`;
  qtyDisplayValueEl.textContent = currentQty;
  qtyDisplayUnitEl.textContent = activeItem.unit;

  // 3. Render bảng bấm số nhanh
  numpadGridEl.innerHTML = QUICK_NUMBERS.map((num) => {
    const isCurrent = currentQty === num;
    return `
      <button
        type="button"
        class="num-btn ${isCurrent ? "is-current" : ""}"
        data-qty="${num}"
      >
        ${num}
      </button>
    `;
  }).join("");

  // 4. Render dòng tóm tắt ở footer
  const summaryParts = state.items
    .map((item) => {
      const qty = getDraftQty(item.id);
      return qty > 0 ? `${item.name}: ${qty} ${item.unit}` : null;
    })
    .filter(Boolean);

  modalSummaryEl.textContent =
    summaryParts.length > 0
      ? `Đã dùng: ${summaryParts.join(" • ")}`
      : "Chưa chọn số lượng nào";
}

function saveCurrentTableUsage() {
  if (!state.selectedTableId) return;

  const cleaned = {};
  for (const [itemId, qty] of Object.entries(state.draftUsage)) {
    if (Number(qty) > 0) cleaned[itemId] = Number(qty);
  }

  if (Object.keys(cleaned).length === 0) {
    delete state.tableUsage[state.selectedTableId];
  } else {
    state.tableUsage[state.selectedTableId] = cleaned;
  }

  saveToStorage(STORAGE_KEY_USAGE, state.tableUsage);
  const tableId = state.selectedTableId;
  closeItemModal();
  renderZoneCards();
  renderTables();
  renderSelectionBar();

  const summary = getTableUsageSummaryText(tableId);
  showToast(
    summary
      ? `Đã lưu bàn ${tableId} (${summary})`
      : `Đã xóa số lượng đồ của bàn ${tableId}`
  );
}

// Event listeners — Bảng chọn khu & bàn
zoneGridEl.addEventListener("click", (event) => {
  const card = event.target.closest(".zone-card");
  if (!card) return;

  state.activeZoneId = card.dataset.zone;
  state.searchQuery = "";
  tableSearchInput.value = "";
  renderZoneCards();
  renderTables();
});

showAllZonesBtn.addEventListener("click", () => {
  state.activeZoneId = state.activeZoneId === "ALL" ? "A" : "ALL";
  state.searchQuery = "";
  tableSearchInput.value = "";
  renderZoneCards();
  renderTables();
});

tableGroupsEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".table-btn");
  if (!btn) return;

  const tableId = btn.dataset.tableId;
  state.selectedTableId = tableId;
  renderTables();
  renderSelectionBar();
  openItemModal(tableId);
});

tableSearchInput.addEventListener("input", (event) => {
  state.searchQuery = event.target.value;
  renderTables();
});

clearSelectionBtn.addEventListener("click", () => {
  state.selectedTableId = null;
  renderTables();
  renderSelectionBar();
});

proceedBtn.addEventListener("click", () => {
  if (!state.selectedTableId) return;
  openItemModal(state.selectedTableId);
});

// Event listeners — Modal nhập số lượng đồ
closeModalBtn.addEventListener("click", closeItemModal);

itemModalBackdropEl.addEventListener("click", (event) => {
  if (event.target === itemModalBackdropEl) {
    closeItemModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.modalOpen) {
    closeItemModal();
  }
});

itemListEl.addEventListener("click", (event) => {
  const card = event.target.closest(".item-card");
  if (!card) return;
  state.activeItemId = card.dataset.itemId;
  renderModalContent();
});

numpadGridEl.addEventListener("click", (event) => {
  const btn = event.target.closest(".num-btn");
  if (!btn) return;
  const activeItem = getActiveItem();
  setDraftQty(activeItem.id, Number(btn.dataset.qty));
});

qtyDecreaseBtn.addEventListener("click", () => {
  const activeItem = getActiveItem();
  setDraftQty(activeItem.id, getDraftQty(activeItem.id) - 1);
});

qtyIncreaseBtn.addEventListener("click", () => {
  const activeItem = getActiveItem();
  setDraftQty(activeItem.id, getDraftQty(activeItem.id) + 1);
});

document.querySelectorAll(".btn-quick-add").forEach((btn) => {
  btn.addEventListener("click", () => {
    const activeItem = getActiveItem();
    const delta = Number(btn.dataset.delta) || 0;
    setDraftQty(activeItem.id, getDraftQty(activeItem.id) + delta);
  });
});

resetItemQtyBtn.addEventListener("click", () => {
  const activeItem = getActiveItem();
  setDraftQty(activeItem.id, 0);
});

resetTableBtn.addEventListener("click", () => {
  state.draftUsage = {};
  renderModalContent();
});

saveTableBtn.addEventListener("click", saveCurrentTableUsage);

toggleAddItemBtn.addEventListener("click", () => {
  addItemForm.hidden = !addItemForm.hidden;
  if (!addItemForm.hidden) {
    newItemNameInput.focus();
  }
});

addItemForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = newItemNameInput.value.trim();
  if (!name) return;

  const id = `custom_${Date.now()}`;
  const shortName = name.length > 8 ? name.slice(0, 8) : name;
  const newItem = {
    id,
    name,
    shortName,
    unit: "phần",
    icon: "🍽️",
  };

  state.items.push(newItem);
  saveToStorage(STORAGE_KEY_ITEMS, state.items);
  state.activeItemId = id;
  newItemNameInput.value = "";
  addItemForm.hidden = true;
  renderModalContent();
});

// Init
function init() {
  const totalTables = ZONE_DATA.reduce((sum, z) => sum + z.count, 0);
  totalTablesCountEl.textContent = totalTables;
  currentDateTextEl.textContent = formatToday();

  renderZoneCards();
  renderTables();
  renderSelectionBar();
}

init();
