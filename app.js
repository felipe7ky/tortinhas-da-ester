/**
 * Tortinhas da Ester — Application Controller & Views
 */

(() => {
  const E = TortinhasEngine;
  const S = SheetsSync;

  let db = E.loadLocalDb();
  let activeTab = "vender";
  let syncState = E.isDirty() ? "dirty" : "disconnected";
  let syncTimer = null;
  let syncInFlight = false;

  // POS transient state
  const pos = {
    cliente: "",
    cart: {}, // produto_id -> qty
    forma_pgto: "PIX",
    isParcial: false,
    valorPagoParcial: "",
    desconto: "",
    data: E.todayISO(),
    obs: "",
    showExtra: false
  };

  // Dashboard & List filters
  const ui = {
    dashMode: "month", // today | week | lote | month | range | all
    dashMonth: E.todayISO().slice(0, 7),
    dashDateFrom: E.todayISO().slice(0, 8) + "01",
    dashDateTo: E.todayISO(),
    debtSearch: "",
    debtSort: "valor", // valor | antigo | nome
    salesSearch: "",
    salesMonth: "ALL",
    salesDateFrom: "",
    salesDateTo: "",
    salesStatus: "ALL",
    salesMethod: "ALL",
    salesLote: "ALL",
    expenseMonth: "ALL",
    configSub: "google" // google | produtos | clientes | pix
  };

  // =========================================================================
  // INIT & THEME
  // =========================================================================
  function initTheme() {
    const saved = localStorage.getItem("tortinhas_theme") || "light";
    document.documentElement.setAttribute("data-theme", saved);
    updateThemeBtn();
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") || "light";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("tortinhas_theme", next);
    updateThemeBtn();
  }

  const SVG = {
    sun: '<svg class="svg-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    moon: '<svg class="svg-ico" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    user: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    grid: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>',
    bag: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
    box: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.27 6.96 12 12.01l8.73-5.05M12 22.08V12"/></svg>',
    list: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    report: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
    PIX: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><path d="M12 2 22 12 12 22 2 12 12 2z"/><path d="M8 12h8M12 8v8"/></svg>',
    DINHEIRO: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>',
    CARTAO: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
    PENDENTE: '<svg class="svg-ico svg-ico-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  };

  function updateThemeBtn() {
    const cur = document.documentElement.getAttribute("data-theme") || "light";
    const btn = document.getElementById("btnTheme");
    if (btn) btn.innerHTML = cur === "dark" ? SVG.sun : SVG.moon;
  }

  function getUserLabel() {
    const u = S.getUser();
    if (u && u.name) return u.name;
    const cfg = S.loadConfig();
    return cfg.lastUserName || "Local";
  }

  // =========================================================================
  // TOAST & MODAL HELPERS
  // =========================================================================
  function toast(msg, type = "info", duration = 3600) {
    const box = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(-6px)";
      el.style.transition = "all 0.2s ease";
      setTimeout(() => el.remove(), 220);
    }, duration);
  }

  function openModal({ title, bodyHtml, footerHtml, onOpen }) {
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalBody").innerHTML = bodyHtml;
    document.getElementById("modalFooter").innerHTML = footerHtml || "";
    document.getElementById("modalBackdrop").classList.remove("hidden");
    if (onOpen) onOpen();
  }

  function closeModal() {
    document.getElementById("modalBackdrop").classList.add("hidden");
  }

  // =========================================================================
  // SYNC & PERSISTENCE
  // =========================================================================
  function updateTopbarUi() {
    const cfg = S.loadConfig();
    const user = S.getUser();
    const dot = document.getElementById("syncDot");
    const lbl = document.getElementById("syncBtnLabel");
    const sub = document.getElementById("userSubtitle");
    const openLink = document.getElementById("btnOpenSheet");

    if (openLink) {
      openLink.href = cfg.spreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(cfg.spreadsheetId)}/edit`
        : "https://docs.google.com/spreadsheets/";
    }

    dot.className = "sync-dot";
    if (syncInFlight) {
      dot.classList.add("syncing");
      lbl.textContent = "Sincronizando...";
    } else if (S.isConnected()) {
      if (E.isDirty()) {
        dot.classList.add("dirty");
        lbl.textContent = "Enviar p/ Sheets";
      } else {
        dot.classList.add("connected");
        lbl.textContent = "Sincronizado";
      }
      const syncTime = cfg.lastSyncAt
        ? new Date(cfg.lastSyncAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
        : "";
      sub.textContent = `Gestão Efélix • ${user ? user.name : cfg.lastUserName || "Google"}${syncTime ? ` (${syncTime})` : ""}`;
    } else {
      if (E.isDirty()) {
        dot.classList.add("dirty");
        lbl.textContent = "Conectar (pend.)";
      } else {
        lbl.textContent = "Conectar Google";
      }
      sub.textContent = "Gestão Efélix • Toque em Conectar Google";
    }

    // Update debtors count badge
    const debtorsCount = E.getDebtors(db).length;
    const bd = document.getElementById("debtBadgeDesktop");
    const bm = document.getElementById("debtBadgeMobile");
    [bd, bm].forEach((b) => {
      if (!b) return;
      b.textContent = debtorsCount > 99 ? "99+" : String(debtorsCount);
      b.classList.toggle("hidden", debtorsCount === 0);
    });

    // Top banner: either offer cleanup of pre-Aug 2026 sales OR offer 1-click Ago–Dez/2026 import
    const banner = document.getElementById("topBanner");
    const hasSales = E.activeVendas(db).length > 0;
    const preAugCount = E.countSalesBefore(db, "2026-08-01");
    if (preAugCount > 0 && !sessionStorage.getItem("dismiss_preaug_banner")) {
      banner.classList.remove("hidden");
      banner.innerHTML = `
        <div><strong>🧹 Ajuste de período:</strong> Existem <strong>${preAugCount}</strong> lançamento(s) anteriores a Agosto/2026 (Jun/Jul). Deseja removê-los e manter apenas a partir de <strong>Agosto/2026</strong>?</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" id="btnBannerPruneAug">🧹 Manter só a partir de Ago/2026</button>
          <button class="btn btn-ghost btn-sm" id="btnBannerDismiss">Depois</button>
        </div>
      `;
      document.getElementById("btnBannerPruneAug").onclick = () => runPruneBeforeAugust();
      document.getElementById("btnBannerDismiss").onclick = () => {
        sessionStorage.setItem("dismiss_preaug_banner", "1");
        banner.classList.add("hidden");
      };
    } else if (S.isConnected() && !hasSales && !sessionStorage.getItem("dismiss_import_banner")) {
      banner.classList.remove("hidden");
      banner.innerHTML = `
        <div><strong>🎉 Planilha conectada!</strong> Quer importar o histórico a partir de <strong>Agosto/2026 (Ago–Dez)</strong> e os clientes da base <em>CLIENTES - ESTER</em> sem alterar as abas antigas?</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" id="btnBannerImport">📥 Importar (Ago–Dez/2026)</button>
          <button class="btn btn-ghost btn-sm" id="btnBannerDismiss">Agora não</button>
        </div>
      `;
      document.getElementById("btnBannerImport").onclick = () => openLegacyImportModal(8);
      document.getElementById("btnBannerDismiss").onclick = () => {
        sessionStorage.setItem("dismiss_import_banner", "1");
        banner.classList.add("hidden");
      };
    } else {
      banner.classList.add("hidden");
    }
  }

  function renderProdThumb(prodOrId, nome, emoji, small = false) {
    let target = prodOrId;
    if (typeof prodOrId === "string") {
      const found = E.activeProdutos(db).find((p) => p.id === prodOrId);
      if (found) target = found;
    }
    const imgUrl = E.getProductImage(target, nome);
    if (imgUrl) {
      return `<img class="${small ? "product-thumb-sm" : "product-thumb"}" src="${E.escapeHtml(imgUrl)}" alt="${E.escapeHtml(nome || "")}" loading="lazy" />`;
    }
    return `<span>${E.escapeHtml(emoji || "🥧")}</span>`;
  }

  function runPruneBeforeAugust() {
    const cnt = E.countSalesBefore(db, "2026-08-01");
    if (cnt === 0) {
      toast("Não há lançamentos anteriores a Agosto/2026.", "info");
      return;
    }
    if (!confirm(`Remover ${cnt} venda(s) anteriores a 01/08/2026 (Junho e Julho) do sistema e da sincronização? As abas antigas da planilha NÃO serão alteradas.`)) {
      return;
    }
    const removed = E.pruneSalesBefore(db, "2026-08-01");
    commitChange(false);
    toast(`${removed} lançamento(s) de Jun/Jul removidos! Histórico agora começa em Agosto/2026.`, "success", 4500);
    render();
  }

  function commitChange(silent = false) {
    E.saveLocalDb(db, true);
    updateTopbarUi();
    if (S.isConnected()) {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => runSync({ silent }), 750);
    }
  }

  let lastAutoSyncMs = 0;

  async function connectAndSync() {
    if (syncInFlight) return;
    try {
      if (!S.isConnected()) {
        syncInFlight = true;
        updateTopbarUi();
        try {
          await S.signIn({ interactive: true });
        } finally {
          syncInFlight = false;
        }
        toast(`Conectado como ${getUserLabel()}! Sincronizando planilha...`, "success", 2500);
      }
      await runSync({ silent: false });
    } catch (err) {
      syncInFlight = false;
      updateTopbarUi();
      toast(err.message || "Não foi possível conectar ao Google.", "error", 6500);
    }
  }

  async function runSync({ silent = false } = {}) {
    if (syncInFlight) return;
    if (!S.isConnected()) {
      if (!silent) toast("Conecte sua conta Google primeiro.", "warn");
      return;
    }
    syncInFlight = true;
    updateTopbarUi();
    try {
      const { merged } = await S.syncMergeAndPush(db);
      // Keep default products if both remote and local had none
      if (!merged.produtos || merged.produtos.length === 0) {
        merged.produtos = E.DEFAULT_PRODUCTS.map((p) => ({ ...p }));
      }
      merged.config = { ...E.DEFAULT_CONFIG, ...(merged.config || {}) };
      db = merged;
      E.saveLocalDb(db, false);
      E.clearDirty();
      lastAutoSyncMs = Date.now();
      // Auto-select latest month that has data on dashboard if current month has none
      const months = E.getAvailableMonths(db);
      if (months.length > 0 && !months.includes(ui.dashMonth)) {
        ui.dashMonth = months[0];
      }
      if (!silent) toast("Sincronizado com o Google Sheets!", "success", 2400);
    } catch (err) {
      toast(err.message || "Erro ao sincronizar com Google Sheets.", "error", 6500);
    } finally {
      syncInFlight = false;
      updateTopbarUi();
      render();
    }
  }

  // =========================================================================
  // NAVIGATION
  // =========================================================================
  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll("[data-tab]").forEach((el) => {
      el.classList.toggle("active", el.dataset.tab === tab);
    });
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function render() {
    updateTopbarUi();
    const view = document.getElementById("appView");
    if (activeTab === "vender") renderPosView(view);
    else if (activeTab === "dashboard") renderDashboardView(view);
    else if (activeTab === "devedores") renderDebtorsView(view);
    else if (activeTab === "vendas") renderSalesView(view);
    else if (activeTab === "lotes") renderLotesGastosView(view);
    else if (activeTab === "config") renderConfigView(view);
  }

  // =========================================================================
  // VIEW 1: PDV RÁPIDO (VENDER)
  // =========================================================================
  function renderPosView(view) {
    const products = E.activeProdutos(db).filter((p) => p.ativo !== false);
    const activeLote = E.getActiveLote(db);
    const loteMetrics = activeLote ? E.getLoteMetrics(db, activeLote.id) : null;
    const stockByProd = new Map();
    if (loteMetrics) {
      loteMetrics.stockRows.forEach((r) => stockByProd.set(r.produto_id, r));
    }

    // Top frequent customers for 1-tap chips
    const freqMap = new Map();
    E.activeVendas(db).forEach((v) => {
      if (!v.cliente) return;
      freqMap.set(v.cliente, (freqMap.get(v.cliente) || 0) + 1);
    });
    const topClientChips = Array.from(freqMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);

    // Selected customer debt check
    const debtors = E.getDebtors(db);
    const matchedDebtor = pos.cliente.trim()
      ? debtors.find((d) => d.cliente.toLowerCase() === pos.cliente.trim().toLowerCase())
      : null;
    const matchedCustomer = pos.cliente.trim()
      ? E.activeClientes(db).find((c) => c.nome.toLowerCase() === pos.cliente.trim().toLowerCase())
      : null;

    // Cart calculation
    const cartItems = [];
    let bruto = 0;
    let totalQty = 0;
    for (const p of products) {
      const q = Number(pos.cart[p.id] || 0);
      if (q > 0) {
        const sub = E.round2(q * p.preco_venda);
        cartItems.push({ produto_id: p.id, nome: p.nome, emoji: p.emoji, qtd: q, preco_unit: p.preco_venda, subtotal: sub });
        bruto = E.round2(bruto + sub);
        totalQty += q;
      }
    }
    const desconto = Math.max(0, Number(String(pos.desconto).replace(",", ".")) || 0);
    const totalLiquido = Math.max(0, E.round2(bruto - desconto));

    // Today's sales
    const today = E.todayISO();
    const todaySales = E.activeVendas(db)
      .filter((v) => v.data === today)
      .sort((a, b) => (b.hora || "").localeCompare(a.hora || "") || (b.updated_at || "").localeCompare(a.updated_at || ""));
    const todayRev = E.round2(todaySales.reduce((s, v) => s + v.valor_total, 0));
    const todayRec = E.round2(todaySales.reduce((s, v) => s + v.valor_pago, 0));
    const todayPend = E.round2(todaySales.reduce((s, v) => s + v.saldo_devedor, 0));

    // Lote banner
    let loteBannerHtml = "";
    if (loteMetrics) {
      const pills = loteMetrics.stockRows.map((r) => {
        const cls = r.disponivel <= 0 ? "out" : (r.disponivel <= 4 ? "low" : "");
        return `<span class="stock-pill ${cls}">${renderProdThumb(r.produto_id, r.nome, r.emoji, true)} ${E.escapeHtml(r.nome.split(" ")[0])}: <strong>${r.disponivel}</strong>/${r.trouxe}</span>`;
      }).join("");
      loteBannerHtml = `
        <div class="lote-strip">
          <span class="sec-title"><span class="sec-ico">${SVG.box}</span><strong>${E.escapeHtml(loteMetrics.lote.nome)}</strong> • Restam <strong>${loteMetrics.totalDisponivel}</strong>/${loteMetrics.totalTrouxe}:</span>
          ${pills || `<span class="muted">Sem estoque cadastrado neste lote</span>`}
          <div style="margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-xs btn-whatsapp" id="btnPosBroadcastStock">📣 Divulgar Estoque</button>
            <button class="btn btn-xs btn-ghost" id="btnPosManageLote">Gerenciar Lote</button>
          </div>
        </div>
      `;
    } else {
      loteBannerHtml = `
        <div class="lote-strip">
          <span class="sec-title muted"><span class="sec-ico">${SVG.box}</span>Nenhum lote semanal ativo para controlar estoque.</span>
          <button class="btn btn-xs" style="margin-left:auto" id="btnPosNewLote">+ Abrir Lote da Semana</button>
        </div>
      `;
    }

    view.innerHTML = `
      ${loteBannerHtml}

      <div class="pos-layout">
        <!-- Left: Customer + Products -->
        <div>
          <div class="card">
            <div class="card-header">
              <h2 class="sec-title"><span class="sec-ico">${SVG.user}</span>Cliente</h2>
              ${pos.cliente ? `<button class="btn btn-xs btn-ghost" id="btnClearClient">Limpar</button>` : ""}
            </div>
            <div class="autocomplete-wrap">
              <input type="text" id="posClientInput" autocomplete="off" placeholder="Digite ou selecione o nome do cliente..." value="${E.escapeHtml(pos.cliente)}" />
              <div class="autocomplete-list hidden" id="posClientDropdown"></div>
            </div>
            ${matchedDebtor ? `
              <div class="debt-alert-inline">
                <span>⏳ ${E.escapeHtml(matchedDebtor.cliente)} possui <strong>${E.formatBRL(matchedDebtor.totalDevido)}</strong> em aberto${matchedCustomer && matchedCustomer.combinado_pgto !== "Na hora" ? ` (${E.escapeHtml(matchedCustomer.combinado_pgto)})` : ""}</span>
                <button class="btn btn-xs btn-green" id="btnPosQuickSettle">Receber</button>
              </div>
            ` : (matchedCustomer && matchedCustomer.combinado_pgto && matchedCustomer.combinado_pgto !== "Na hora" ? `
              <div style="margin-top:6px;"><span class="badge badge-blue">📅 Combinado: ${E.escapeHtml(matchedCustomer.combinado_pgto)}</span></div>
            ` : "")}
            ${topClientChips.length > 0 ? `
              <div class="chips-row">
                ${topClientChips.map((name) => `<button type="button" class="chip ${pos.cliente.toLowerCase() === name.toLowerCase() ? "active" : ""}" data-quick-client="${E.escapeHtml(name)}">${E.escapeHtml(name)}</button>`).join("")}
              </div>
            ` : ""}
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="sec-title"><span class="sec-ico">${SVG.grid}</span>Sabores &amp; Produtos</h2>
              ${totalQty > 0 ? `<button class="btn btn-xs btn-ghost" id="btnClearCart">Zerar itens</button>` : `<span class="muted" style="font-size:0.78rem">Toque na foto para +1</span>`}
            </div>
            <div class="product-grid">
              ${products.map((p) => {
                const q = Number(pos.cart[p.id] || 0);
                const st = stockByProd.get(p.id);
                const stockLabel = st ? `Restam ${st.disponivel - q}` : p.categoria;
                const imgUrl = E.getProductImage(p);
                return `
                  <div class="product-tile ${q > 0 ? "selected" : ""}" data-pid="${E.escapeHtml(p.id)}">
                    <div class="product-media" data-tap-add="${E.escapeHtml(p.id)}">
                      ${imgUrl
                        ? `<img class="product-photo" src="${E.escapeHtml(imgUrl)}" alt="${E.escapeHtml(p.nome)}" loading="lazy" />`
                        : `<span class="product-emoji">${E.escapeHtml(p.emoji || "🥧")}</span>`
                      }
                      ${q > 0 ? `<span class="product-qty-float num">${q}x</span>` : ""}
                      <span class="product-price-float num">${E.formatBRL(p.preco_venda)}</span>
                    </div>
                    <div class="product-name" data-tap-add="${E.escapeHtml(p.id)}">${E.escapeHtml(p.nome)}</div>
                    <div class="product-meta">${E.escapeHtml(stockLabel)}${q > 0 ? ` • <strong>${E.formatBRL(q * p.preco_venda)}</strong>` : ""}</div>
                    <div class="qty-stepper">
                      <button type="button" class="qty-btn minus" data-qty-dec="${E.escapeHtml(p.id)}" aria-label="Diminuir">−</button>
                      <span class="qty-val num">${q}</span>
                      <button type="button" class="qty-btn plus" data-qty-inc="${E.escapeHtml(p.id)}" aria-label="Aumentar">+</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        </div>

        <!-- Right: Checkout & Payment -->
        <div>
          <div class="card checkout-card">
            <div class="card-header">
              <h2 class="sec-title"><span class="sec-ico">${SVG.bag}</span>Fechar Pedido</h2>
              <span class="badge badge-muted">${totalQty} ${totalQty === 1 ? "item" : "itens"}</span>
            </div>

            <div class="cart-summary">
              ${cartItems.length === 0
                ? `<div class="muted" style="text-align:center;padding:10px 0;font-size:0.85rem;">Toque nos produtos ao lado para montar o pedido.</div>`
                : cartItems.map((it) => {
                    const prodObj = products.find((p) => p.id === it.produto_id) || it;
                    const imgUrl = E.getProductImage(prodObj, it.nome);
                    return `
                      <div class="cart-line">
                        <div class="cart-line-left">
                          ${imgUrl
                            ? `<img class="cart-line-thumb" src="${E.escapeHtml(imgUrl)}" alt="${E.escapeHtml(it.nome)}" />`
                            : `<span class="cart-line-thumb" style="display:inline-flex;align-items:center;justify-content:center;">${E.escapeHtml(it.emoji || "🥧")}</span>`
                          }
                          <span class="cart-line-qty num">${it.qtd}x</span>
                          <span class="cart-line-name">${E.escapeHtml(it.nome)}</span>
                        </div>
                        <strong class="num">${E.formatBRL(it.subtotal)}</strong>
                      </div>
                    `;
                  }).join("")
              }
              ${desconto > 0 ? `<div class="cart-line text-green"><span>Desconto</span><strong class="num">− ${E.formatBRL(desconto)}</strong></div>` : ""}
              <div class="cart-total-row">
                <span>Total</span>
                <span class="num text-brand">${E.formatBRL(totalLiquido)}</span>
              </div>
            </div>

            <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.03em;margin-bottom:4px;">Forma de Pagamento</div>
            <div class="pay-grid">
              ${E.PAYMENT_METHODS.map((pm) => `
                <button type="button" class="pay-opt ${pos.forma_pgto === pm.id ? "active" : ""}" data-method="${pm.id}">
                  ${pm.id === "PIX" ? `<span style="font-size:1rem;line-height:1;">❖</span>` : (SVG[pm.id] || "")} <span>${pm.label}</span>
                </button>
              `).join("")}
            </div>

            ${pos.forma_pgto !== "PENDENTE" ? `
              <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:600;margin-bottom:10px;cursor:pointer;">
                <input type="checkbox" id="posPartialCheck" ${pos.isParcial ? "checked" : ""} style="width:auto;" />
                Pagamento parcial (pagou uma parte e ficou devendo o restante)
              </label>
              ${pos.isParcial ? `
                <div class="form-group">
                  <label>Quanto pagou agora? (R$)</label>
                  <input type="number" step="0.50" min="0" max="${totalLiquido}" id="posPartialVal" value="${E.escapeHtml(pos.valorPagoParcial)}" placeholder="Ex: 5.00" />
                </div>
              ` : ""}
            ` : `
              <div style="font-size:0.8rem;color:var(--amber);background:var(--amber-soft);padding:8px 10px;border-radius:9px;margin-bottom:10px;font-weight:600;">
                ⏳ Ficará registrado em <strong>Quem Deve</strong> para dar baixa quando pagar.
              </div>
            `}

            <details ${pos.showExtra ? "open" : ""} id="posExtraDetails" style="margin-bottom:12px;">
              <summary style="font-size:0.82rem;font-weight:700;color:var(--text-muted);cursor:pointer;padding:4px 0;">+ Data, desconto ou observação</summary>
              <div style="padding-top:10px;">
                <div class="form-row">
                  <div class="form-group">
                    <label>Data da venda</label>
                    <input type="date" id="posDateInput" value="${E.escapeHtml(pos.data)}" />
                  </div>
                  <div class="form-group">
                    <label>Desconto (R$)</label>
                    <input type="number" step="0.50" min="0" id="posDiscountInput" value="${E.escapeHtml(pos.desconto)}" placeholder="0,00" />
                  </div>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label>Observação</label>
                  <input type="text" id="posObsInput" value="${E.escapeHtml(pos.obs)}" placeholder="Ex: Paga final do mês, entregue no 4º andar..." />
                </div>
              </div>
            </details>

            <button type="button" class="btn btn-primary btn-lg btn-block" id="btnRegisterSale" ${totalQty === 0 ? "disabled" : ""}>
              ✓ Registrar Venda ${totalLiquido > 0 ? `— ${E.formatBRL(totalLiquido)}` : ""}
            </button>
          </div>
        </div>
      </div>

      <!-- Today's Sales Feed -->
      <div class="card" style="margin-top:4px;">
        <div class="card-header">
          <h2 class="sec-title"><span class="sec-ico">${SVG.list}</span>Vendas de Hoje (${E.formatDateBR(today)})</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <span class="badge badge-muted">${todaySales.length} ${todaySales.length === 1 ? "pedido" : "pedidos"}</span>
            <span class="badge badge-green">Recebido: ${E.formatBRL(todayRec)}</span>
            ${todayPend > 0 ? `<span class="badge badge-amber">Pendente: ${E.formatBRL(todayPend)}</span>` : ""}
            <span class="badge badge-blue">Total: ${E.formatBRL(todayRev)}</span>
            <button class="btn btn-primary btn-xs" id="btnPosDailyReport">${SVG.report} Fechar Dia / Relatório</button>
          </div>
        </div>
        ${todaySales.length === 0 ? `
          <div class="empty-state" style="padding:20px;">
            <div>Nenhuma venda registrada hoje ainda. Faça o primeiro lançamento acima! 🥧</div>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Cliente</th>
                  <th>Itens</th>
                  <th>Pgto / Status</th>
                  <th class="col-right">Valor</th>
                  <th class="col-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                ${todaySales.map((v) => renderSaleRow(v, true)).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    // Bind POS events
    const inp = document.getElementById("posClientInput");
    const dd = document.getElementById("posClientDropdown");
    const allClients = E.activeClientes(db).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const debtByClient = new Map(debtors.map((d) => [d.key, d.totalDevido]));

    function showDropdown(query) {
      const q = String(query || "").trim().toLowerCase();
      const filtered = allClients
        .filter((c) => !q || c.nome.toLowerCase().includes(q) || (c.setor_obs || "").toLowerCase().includes(q))
        .slice(0, 12);
      if (filtered.length === 0) {
        dd.classList.add("hidden");
        return;
      }
      dd.innerHTML = filtered.map((c) => {
        const owe = debtByClient.get(c.nome.toLowerCase()) || 0;
        return `
          <div class="autocomplete-item" data-pick-client="${E.escapeHtml(c.nome)}">
            <div>
              <strong>${E.escapeHtml(c.nome)}</strong>
              ${c.setor_obs ? `<span class="muted" style="font-size:0.78rem"> • ${E.escapeHtml(c.setor_obs)}</span>` : ""}
            </div>
            ${owe > 0 ? `<span class="badge badge-amber">Deve ${E.formatBRL(owe)}</span>` : ""}
          </div>
        `;
      }).join("");
      dd.classList.remove("hidden");
      dd.querySelectorAll("[data-pick-client]").forEach((item) => {
        item.onmousedown = (e) => {
          e.preventDefault();
          pos.cliente = item.dataset.pickClient;
          dd.classList.add("hidden");
          render();
        };
      });
    }

    inp.oninput = () => {
      pos.cliente = inp.value;
      showDropdown(inp.value);
    };
    inp.onfocus = () => showDropdown(inp.value);
    inp.onblur = () => setTimeout(() => dd.classList.add("hidden"), 150);

    const btnClearCli = document.getElementById("btnClearClient");
    if (btnClearCli) btnClearCli.onclick = () => { pos.cliente = ""; render(); };

    const btnQuickSettle = document.getElementById("btnPosQuickSettle");
    if (btnQuickSettle && matchedDebtor) {
      btnQuickSettle.onclick = () => openSettleModal(matchedDebtor);
    }

    view.querySelectorAll("[data-quick-client]").forEach((b) => {
      b.onclick = () => { pos.cliente = b.dataset.quickClient; render(); };
    });

    view.querySelectorAll("[data-tap-add], [data-qty-inc]").forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.tapAdd || b.dataset.qtyInc;
        pos.cart[pid] = (pos.cart[pid] || 0) + 1;
        render();
      };
    });

    view.querySelectorAll("[data-qty-dec]").forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.qtyDec;
        pos.cart[pid] = Math.max(0, (pos.cart[pid] || 0) - 1);
        if (pos.cart[pid] === 0) delete pos.cart[pid];
        render();
      };
    });

    const btnClearCart = document.getElementById("btnClearCart");
    if (btnClearCart) btnClearCart.onclick = () => { pos.cart = {}; pos.desconto = ""; render(); };

    view.querySelectorAll(".pay-opt").forEach((b) => {
      b.onclick = () => {
        pos.forma_pgto = b.dataset.method;
        if (pos.forma_pgto === "PENDENTE") {
          pos.isParcial = false;
          pos.valorPagoParcial = "";
        }
        render();
      };
    });

    const pCheck = document.getElementById("posPartialCheck");
    if (pCheck) pCheck.onchange = () => { pos.isParcial = pCheck.checked; render(); };
    const pVal = document.getElementById("posPartialVal");
    if (pVal) pVal.oninput = () => { pos.valorPagoParcial = pVal.value; };

    const extraDet = document.getElementById("posExtraDetails");
    if (extraDet) extraDet.ontoggle = () => { pos.showExtra = extraDet.open; };
    const dInp = document.getElementById("posDateInput");
    if (dInp) dInp.onchange = () => { pos.data = dInp.value || E.todayISO(); };
    const discInp = document.getElementById("posDiscountInput");
    if (discInp) {
      discInp.oninput = () => {
        pos.desconto = discInp.value;
        const dVal = Math.max(0, Number(String(pos.desconto).replace(",", ".")) || 0);
        const newTot = Math.max(0, E.round2(bruto - dVal));
        const totEl = view.querySelector(".cart-total-row .text-brand");
        if (totEl) totEl.textContent = E.formatBRL(newTot);
        const regBtn = document.getElementById("btnRegisterSale");
        if (regBtn && totalQty > 0) regBtn.textContent = `✓ Registrar Venda — ${E.formatBRL(newTot)}`;
      };
      discInp.onchange = () => render();
    }
    const obsInp = document.getElementById("posObsInput");
    if (obsInp) obsInp.oninput = () => { pos.obs = obsInp.value; };

    const btnBroadcastStock = document.getElementById("btnPosBroadcastStock");
    if (btnBroadcastStock) btnBroadcastStock.onclick = () => openStockBroadcastModal("geral");
    const btnManageLote = document.getElementById("btnPosManageLote");
    if (btnManageLote) btnManageLote.onclick = () => switchTab("lotes");
    const btnNewLote = document.getElementById("btnPosNewLote");
    if (btnNewLote) btnNewLote.onclick = () => openLoteModal(null);
    const btnDailyRep = document.getElementById("btnPosDailyReport");
    if (btnDailyRep) btnDailyRep.onclick = () => openDailyReportModal(today);

    document.getElementById("btnRegisterSale").onclick = () => {
      try {
        if (!pos.cliente.trim()) {
          toast("Digite ou escolha o nome do cliente.", "warn");
          document.getElementById("posClientInput").focus();
          return;
        }
        const sale = E.registerSale(db, {
          cliente: pos.cliente,
          itens: cartItems,
          desconto,
          forma_pgto: pos.forma_pgto,
          valor_pago: pos.isParcial ? Number(String(pos.valorPagoParcial).replace(",", ".")) : undefined,
          data: pos.data || E.todayISO(),
          obs: pos.obs,
          lote_id: activeLote ? activeLote.id : ""
        }, getUserLabel());

        // Reset POS for next sale quickly
        pos.cliente = "";
        pos.cart = {};
        pos.desconto = "";
        pos.obs = "";
        pos.isParcial = false;
        pos.valorPagoParcial = "";
        pos.data = E.todayISO();

        commitChange(true);
        toast(`Venda registrada: ${sale.cliente} — ${E.formatBRL(sale.valor_total)} (${sale.status})`, "success");
        render();
      } catch (err) {
        toast(err.message, "error");
      }
    };

    bindSaleRowActions(view);
  }

  function renderSaleRow(v, compact = false) {
    const statusBadge = v.status === "PAGO"
      ? `<span class="badge badge-green">✓ Pago</span>`
      : v.status === "PARCIAL"
        ? `<span class="badge badge-blue">◐ Parcial (deve ${E.formatBRL(v.saldo_devedor)})</span>`
        : `<span class="badge badge-amber">⏳ Pendente</span>`;
    const methodBadge = `<span class="badge badge-muted">${E.escapeHtml(v.forma_pgto)}</span>`;

    return `
      <tr>
        <td class="num">${compact ? E.escapeHtml(v.hora || "—") : `${E.formatDateBR(v.data)}<div class="muted" style="font-size:0.72rem">${E.escapeHtml(v.hora || "")}</div>`}</td>
        <td>
          <strong>${E.escapeHtml(v.cliente)}</strong>
          ${v.obs ? `<div class="muted" style="font-size:0.75rem">${E.escapeHtml(v.obs)}</div>` : ""}
        </td>
        <td>${E.escapeHtml(v.itens_resumo || `${v.qtd_total} un.`)}</td>
        <td>${methodBadge} ${statusBadge}</td>
        <td class="col-right num"><strong>${E.formatBRL(v.valor_total)}</strong></td>
        <td class="col-right" style="white-space:nowrap;">
          ${v.saldo_devedor > 0.005 ? `<button class="btn btn-xs btn-green" data-quick-pay="${E.escapeHtml(v.id)}" title="Marcar como pago">✓ Pago</button>` : ""}
          <button class="btn btn-xs" data-edit-sale="${E.escapeHtml(v.id)}" title="Editar">✏️</button>
          <button class="btn btn-xs btn-danger" data-del-sale="${E.escapeHtml(v.id)}" title="Excluir">🗑️</button>
        </td>
      </tr>
    `;
  }

  function bindSaleRowActions(root) {
    root.querySelectorAll("[data-quick-pay]").forEach((btn) => {
      btn.onclick = () => {
        const sale = E.activeVendas(db).find((v) => v.id === btn.dataset.quickPay);
        if (!sale) return;
        openSettleModal({
          cliente: sale.cliente,
          totalDevido: sale.saldo_devedor,
          vendas: [sale]
        }, sale.id);
      };
    });
    root.querySelectorAll("[data-edit-sale]").forEach((btn) => {
      btn.onclick = () => {
        const sale = E.activeVendas(db).find((v) => v.id === btn.dataset.editSale);
        if (sale) openEditSaleModal(sale);
      };
    });
    root.querySelectorAll("[data-del-sale]").forEach((btn) => {
      btn.onclick = () => {
        const sale = E.activeVendas(db).find((v) => v.id === btn.dataset.delSale);
        if (!sale) return;
        if (!confirm(`Excluir a venda de ${sale.cliente} (${E.formatBRL(sale.valor_total)})?`)) return;
        E.softDeleteSale(db, sale.id);
        commitChange(true);
        toast("Venda excluída.", "info");
        render();
      };
    });
  }

  // =========================================================================
  // VIEW 2: DASHBOARD (PAINEL FINANCEIRO)
  // =========================================================================
  function renderDashboardView(view) {
    const months = E.getAvailableMonths(db);
    if (!months.includes(ui.dashMonth) && months.length > 0) ui.dashMonth = months[0];
    const activeLote = E.getActiveLote(db);

    const m = E.getPeriodMetrics(db, {
      mode: ui.dashMode,
      month: ui.dashMonth,
      dateFrom: ui.dashDateFrom,
      dateTo: ui.dashDateTo,
      loteId: activeLote ? activeLote.id : ""
    });

    const payTotal = Math.max(0.01, m.byPayment.PIX + m.byPayment.DINHEIRO + m.byPayment.CARTAO + m.byPayment.PENDENTE);
    const pctPix = (m.byPayment.PIX / payTotal) * 100;
    const pctDin = (m.byPayment.DINHEIRO / payTotal) * 100;
    const pctCar = (m.byPayment.CARTAO / payTotal) * 100;
    const pctPen = (m.byPayment.PENDENTE / payTotal) * 100;

    const metaVal = ui.dashMode === "week" || ui.dashMode === "lote"
      ? Number(db.config.meta_semanal || 0)
      : (ui.dashMode === "month" ? Number(db.config.meta_mensal || 0) : 0);
    const metaPct = metaVal > 0 ? Math.min(100, (m.faturado / metaVal) * 100) : 0;

    const maxBar = Math.max(10, ...m.monthlySeries.map((x) => Math.max(x.faturado, x.gastos)));

    view.innerHTML = `
      <div class="card" style="padding:13px 16px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <div class="chips-row" style="margin-top:0;">
            <button class="chip ${ui.dashMode === "today" ? "active" : ""}" data-dmode="today">Hoje</button>
            <button class="chip ${ui.dashMode === "week" ? "active" : ""}" data-dmode="week">Últimos 7 dias</button>
            ${activeLote ? `<button class="chip ${ui.dashMode === "lote" ? "active" : ""}" data-dmode="lote">Lote Ativo</button>` : ""}
            <button class="chip ${ui.dashMode === "month" ? "active" : ""}" data-dmode="month">Por Mês</button>
            <button class="chip ${ui.dashMode === "range" ? "active" : ""}" data-dmode="range">Entre Datas</button>
            <button class="chip ${ui.dashMode === "all" ? "active" : ""}" data-dmode="all">Todo Período</button>
          </div>
          ${ui.dashMode === "month" ? `
            <select id="dashMonthSel" style="width:auto;min-width:150px;padding:7px 11px;">
              ${months.map((ym) => `<option value="${ym}" ${ym === ui.dashMonth ? "selected" : ""}>${E.formatMonthLabel(ym)}</option>`).join("")}
            </select>
          ` : ""}
          ${ui.dashMode === "range" ? `
            <div class="date-range-inline">
              <label>De <input type="date" id="dashFromInp" value="${E.escapeHtml(ui.dashDateFrom)}" /></label>
              <label>Até <input type="date" id="dashToInp" value="${E.escapeHtml(ui.dashDateTo)}" /></label>
            </div>
          ` : ""}
          <button class="btn btn-primary btn-sm" id="btnDashDailyReport">📋 Relatório do Dia</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Faturamento Bruto</span>
          <span class="kpi-value num">${E.formatBRL(m.faturado)}</span>
          <span class="kpi-sub">${m.qtdVendas} pedidos • ${m.qtdUnidades} unidades</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Recebido (Caixa)</span>
          <span class="kpi-value num text-green">${E.formatBRL(m.recebido)}</span>
          <span class="kpi-sub">${m.faturado > 0 ? E.formatPct((m.recebido / m.faturado) * 100) : "0%"} do faturado</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">A Receber (Fiado)</span>
          <span class="kpi-value num ${m.pendente > 0 ? "text-amber" : ""}">${E.formatBRL(m.pendente)}</span>
          <span class="kpi-sub">${m.pendente > 0 ? `<a href="#" id="dashGoDebtors" style="color:var(--brand);font-weight:700;">Ver quem deve →</a>` : "Tudo quitado 🎉"}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Gastos / Insumos</span>
          <span class="kpi-value num text-red">${E.formatBRL(m.gastos)}</span>
          <span class="kpi-sub">${m.gastos === 0 && m.custoUnitarioEstimado > 0 ? `Custo est. itens: ${E.formatBRL(m.custoUnitarioEstimado)}` : "Compras e custos lançados"}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Lucro Líquido (Caixa)</span>
          <span class="kpi-value num ${m.lucroCaixa >= 0 ? "text-green" : "text-red"}">${E.formatBRL(m.lucroCaixa)}</span>
          <span class="kpi-sub">Projetado: ${E.formatBRL(m.lucroProjetado)} (${E.formatPct(m.margemPct)})</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Ticket Médio</span>
          <span class="kpi-value num">${E.formatBRL(m.ticketMedio)}</span>
          <span class="kpi-sub">${m.qtdVendas > 0 ? (m.qtdUnidades / m.qtdVendas).toFixed(1).replace(".", ",") : "0"} un. por pedido</span>
        </div>
      </div>

      ${metaVal > 0 ? `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:0.88rem;">
            <strong>🎯 Meta ${ui.dashMode === "month" ? "Mensal" : "Semanal"}: ${E.formatBRL(metaVal)}</strong>
            <span class="num"><strong>${E.formatBRL(m.faturado)}</strong> (${E.formatPct(metaPct)})</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${metaPct}%;background:${metaPct >= 100 ? "var(--green)" : "var(--brand)"};"></div>
          </div>
        </div>
      ` : ""}

      <div class="grid-2">
        <!-- Payment Methods -->
        <div class="card">
          <div class="card-header"><h3>💳 Formas de Pagamento</h3></div>
          <div class="stacked-bar">
            <div class="stacked-seg" style="width:${pctPix}%;background:#059669;" title="PIX"></div>
            <div class="stacked-seg" style="width:${pctDin}%;background:#16a34a;" title="Dinheiro"></div>
            <div class="stacked-seg" style="width:${pctCar}%;background:#2563eb;" title="Cartão"></div>
            <div class="stacked-seg" style="width:${pctPen}%;background:#d97706;" title="Pendente"></div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;font-size:0.86rem;">
            <div>❖ <strong>PIX:</strong> <span class="num">${E.formatBRL(m.byPayment.PIX)}</span> <span class="muted">(${E.formatPct(pctPix)})</span></div>
            <div>💵 <strong>Dinheiro:</strong> <span class="num">${E.formatBRL(m.byPayment.DINHEIRO)}</span> <span class="muted">(${E.formatPct(pctDin)})</span></div>
            <div>💳 <strong>Cartão:</strong> <span class="num">${E.formatBRL(m.byPayment.CARTAO)}</span> <span class="muted">(${E.formatPct(pctCar)})</span></div>
            <div>⏳ <strong>Pendente:</strong> <span class="num text-amber">${E.formatBRL(m.byPayment.PENDENTE)}</span> <span class="muted">(${E.formatPct(pctPen)})</span></div>
          </div>
        </div>

        <!-- Monthly Evolution Chart -->
        <div class="card">
          <div class="card-header">
            <h3>Evolução Mensal</h3>
            <span class="muted" style="font-size:0.75rem;">■ Faturado &nbsp; <span class="text-red">■ Gastos</span></span>
          </div>
          ${m.monthlySeries.length === 0 ? `<div class="empty-state" style="padding:18px;">Sem histórico mensal ainda.</div>` : `
            <div class="chart-bars">
              ${m.monthlySeries.map((ms) => {
                const hRev = Math.round((ms.faturado / maxBar) * 115);
                const hExp = ms.gastos > 0 ? Math.max(4, Math.round((ms.gastos / maxBar) * 115)) : 0;
                return `
                  <div class="chart-col" title="${E.formatMonthLabel(ms.ym)} — Faturado: ${E.formatBRL(ms.faturado)} | Gastos: ${E.formatBRL(ms.gastos)} | Lucro: ${E.formatBRL(ms.lucro)}">
                    <span class="chart-val num">${ms.faturado >= 1000 ? `${(ms.faturado / 1000).toFixed(1)}k` : Math.round(ms.faturado)}</span>
                    <div class="chart-pair">
                      <div class="bar-rev" style="height:${hRev}px"></div>
                      ${hExp > 0 ? `<div class="bar-exp" style="height:${hExp}px"></div>` : ""}
                    </div>
                    <span class="chart-lbl">${E.formatMonthLabel(ms.ym).slice(0, 3)}</span>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </div>
      </div>

      <div class="grid-2">
        <!-- Product Ranking -->
        <div class="card">
          <div class="card-header"><h3>🥧 Produtos Mais Vendidos</h3></div>
          ${m.byProduct.length === 0 ? `<div class="muted">Nenhuma venda neste período.</div>` : m.byProduct.map((p) => {
            const pct = m.faturado > 0 ? (p.receita / m.faturado) * 100 : 0;
            return `
              <div style="margin-bottom:11px;">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.86rem;margin-bottom:4px;">
                  <span style="display:flex;align-items:center;">${renderProdThumb(p.id, p.nome, p.emoji)} <strong>${E.escapeHtml(p.nome)}</strong>&nbsp;<span class="muted">(${p.qtd} un.)</span></span>
                  <strong class="num">${E.formatBRL(p.receita)}</strong>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%;background:${E.escapeHtml(p.cor)};"></div>
                </div>
              </div>
            `;
          }).join("")}
        </div>

        <!-- Top Customers -->
        <div class="card">
          <div class="card-header"><h3>🌟 Melhores Clientes</h3></div>
          ${m.topCustomers.length === 0 ? `<div class="muted">Nenhuma venda neste período.</div>` : `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Cliente</th><th class="col-right">Pedidos</th><th class="col-right">Un.</th><th class="col-right">Total</th></tr></thead>
                <tbody>
                  ${m.topCustomers.slice(0, 10).map((c) => `
                    <tr>
                      <td><strong>${E.escapeHtml(c.cliente)}</strong> ${c.pendente > 0 ? `<span class="badge badge-amber">deve ${E.formatBRL(c.pendente)}</span>` : ""}</td>
                      <td class="col-right num">${c.pedidos}</td>
                      <td class="col-right num">${c.unidades}</td>
                      <td class="col-right num"><strong>${E.formatBRL(c.total)}</strong></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `;

    view.querySelectorAll("[data-dmode]").forEach((b) => {
      b.onclick = () => { ui.dashMode = b.dataset.dmode; render(); };
    });
    const mSel = document.getElementById("dashMonthSel");
    if (mSel) mSel.onchange = () => { ui.dashMonth = mSel.value; render(); };
    const dFrom = document.getElementById("dashFromInp");
    if (dFrom) dFrom.onchange = () => { ui.dashDateFrom = dFrom.value; render(); };
    const dTo = document.getElementById("dashToInp");
    if (dTo) dTo.onchange = () => { ui.dashDateTo = dTo.value; render(); };
    const goDebt = document.getElementById("dashGoDebtors");
    if (goDebt) goDebt.onclick = (e) => { e.preventDefault(); switchTab("devedores"); };
    const btnDashRep = document.getElementById("btnDashDailyReport");
    if (btnDashRep) btnDashRep.onclick = () => openDailyReportModal(E.todayISO());
  }

  // =========================================================================
  // VIEW 3: QUEM DEVE (FIADO & COBRANÇAS)
  // =========================================================================
  function renderDebtorsView(view) {
    const allDebtors = E.getDebtors(db);
    const totalReceivable = E.round2(allDebtors.reduce((s, d) => s + d.totalDevido, 0));
    const totalOrders = allDebtors.reduce((s, d) => s + d.qtdPedidos, 0);

    const recentPayments = E.activePagamentos(db)
      .slice()
      .sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.hora || "").localeCompare(a.hora || ""))
      .slice(0, 15);

    view.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Total a Receber</span>
          <span class="kpi-value num ${totalReceivable > 0 ? "text-amber" : "text-green"}">${E.formatBRL(totalReceivable)}</span>
          <span class="kpi-sub">Soma de todos os saldos em aberto</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Clientes em Aberto</span>
          <span class="kpi-value num">${allDebtors.length}</span>
          <span class="kpi-sub">${totalOrders} ${totalOrders === 1 ? "pedido pendente/parcial" : "pedidos pendentes/parciais"}</span>
        </div>
      </div>

      <div class="filter-bar">
        <input type="text" id="debtSearchInp" autocomplete="off" placeholder="🔎 Filtrar cliente devedor..." value="${E.escapeHtml(ui.debtSearch)}" />
        <select id="debtSortSel">
          <option value="valor" ${ui.debtSort === "valor" ? "selected" : ""}>Ordenar: Maior valor</option>
          <option value="antigo" ${ui.debtSort === "antigo" ? "selected" : ""}>Ordenar: Mais antigo</option>
          <option value="nome" ${ui.debtSort === "nome" ? "selected" : ""}>Ordenar: Nome (A–Z)</option>
        </select>
      </div>

      <div id="debtorsListArea"></div>

      <div class="card" style="margin-top:18px;">
        <div class="card-header"><h3>📜 Últimos Recebimentos &amp; Quitações</h3></div>
        ${recentPayments.length === 0 ? `<div class="muted">Nenhum recebimento registrado ainda.</div>` : `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Data</th><th>Cliente</th><th>Forma</th><th>Obs</th><th class="col-right">Valor</th></tr></thead>
              <tbody>
                ${recentPayments.map((p) => `
                  <tr>
                    <td class="num">${E.formatDateBR(p.data)} ${E.escapeHtml(p.hora || "")}</td>
                    <td><strong>${E.escapeHtml(p.cliente)}</strong></td>
                    <td><span class="badge badge-green">${p.forma_pgto === "PIX" ? "❖ PIX" : E.escapeHtml(p.forma_pgto)}</span></td>
                    <td class="muted">${E.escapeHtml(p.obs || "—")}</td>
                    <td class="col-right num text-green"><strong>${E.formatBRL(p.valor)}</strong></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    function renderDebtorsListOnly() {
      let debtors = E.getDebtors(db);
      if (ui.debtSearch.trim()) {
        const q = ui.debtSearch.trim().toLowerCase();
        debtors = debtors.filter((d) => d.cliente.toLowerCase().includes(q));
      }
      if (ui.debtSort === "antigo") debtors.sort((a, b) => b.diasAtraso - a.diasAtraso || b.totalDevido - a.totalDevido);
      else if (ui.debtSort === "nome") debtors.sort((a, b) => a.cliente.localeCompare(b.cliente, "pt-BR"));
      else debtors.sort((a, b) => b.totalDevido - a.totalDevido);

      const area = document.getElementById("debtorsListArea");
      if (!area) return;

      area.innerHTML = debtors.length === 0 ? `
        <div class="card empty-state">
          <div class="empty-ico">🎉</div>
          <h3>${ui.debtSearch.trim() ? "Nenhum cliente encontrado na busca" : "Nenhuma pendência em aberto!"}</h3>
          <p>${ui.debtSearch.trim() ? "Tente outro nome ou limpe o campo de busca." : "Todos os clientes estão em dia com as Tortinhas da Ester."}</p>
        </div>
      ` : debtors.map((d) => {
        const overdue = d.diasAtraso >= 15;
        const comb = d.clienteObj && d.clienteObj.combinado_pgto && d.clienteObj.combinado_pgto !== "Na hora"
          ? `<span class="badge badge-blue">📅 ${E.escapeHtml(d.clienteObj.combinado_pgto)}</span>` : "";
        return `
          <div class="debtor-card ${overdue ? "overdue" : ""}">
            <div class="debtor-head">
              <div>
                <div class="debtor-name">${E.escapeHtml(d.cliente)} ${comb}</div>
                <div class="muted" style="font-size:0.8rem;">
                  ${d.qtdPedidos} ${d.qtdPedidos === 1 ? "pedido em aberto" : "pedidos em aberto"} •
                  desde ${E.formatDateBR(d.dataMaisAntiga)}
                  ${d.diasAtraso > 0 ? `<span class="badge ${overdue ? "badge-red" : "badge-amber"}" style="margin-left:4px;">há ${d.diasAtraso}d</span>` : ""}
                </div>
              </div>
              <div class="debtor-amount num">${E.formatBRL(d.totalDevido)}</div>
            </div>

            <div class="debtor-orders">
              ${d.vendas.map((v) => {
                const desc = E.round2(v.desconto || 0);
                const pago = E.round2(v.valor_pago || 0);
                return `
                  <div class="debtor-order-row">
                    <div>
                      <strong>${E.formatDateBR(v.data)}</strong> — ${E.escapeHtml(v.itens_resumo || `${v.qtd_total} un.`)}
                      <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:3px;">
                        ${desc > 0.005 ? `<span class="badge badge-green">Desconto: −${E.formatBRL(desc)}</span>` : ""}
                        ${pago > 0.005 ? `<span class="badge badge-blue">Já pagou ${E.formatBRL(pago)} de ${E.formatBRL(v.valor_total)}</span>` : ""}
                      </div>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <strong class="num">${E.formatBRL(v.saldo_devedor)}</strong>
                      <button class="btn btn-xs btn-green" data-settle-one="${E.escapeHtml(v.id)}" data-settle-cli="${E.escapeHtml(d.cliente)}">Quitar</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>

            <div class="debtor-actions">
              <button class="btn btn-green btn-sm" data-settle-all="${E.escapeHtml(d.cliente)}">✓ Receber / Dar Baixa</button>
              <button class="btn btn-whatsapp btn-sm" data-wa-charge="${E.escapeHtml(d.cliente)}">💬 Cobrar no WhatsApp</button>
            </div>
          </div>
        `;
      }).join("");

      area.querySelectorAll("[data-settle-all]").forEach((btn) => {
        btn.onclick = () => {
          const d = E.getDebtors(db).find((x) => x.cliente === btn.dataset.settleAll);
          if (d) openSettleModal(d, null);
        };
      });
      area.querySelectorAll("[data-settle-one]").forEach((btn) => {
        btn.onclick = () => {
          const sale = E.activeVendas(db).find((v) => v.id === btn.dataset.settleOne);
          if (sale) openSettleModal({ cliente: sale.cliente, totalDevido: sale.saldo_devedor, vendas: [sale] }, sale.id);
        };
      });
      area.querySelectorAll("[data-wa-charge]").forEach((btn) => {
        btn.onclick = () => {
          const d = E.getDebtors(db).find((x) => x.cliente === btn.dataset.waCharge);
          if (d) openWhatsAppChargeModal(d);
        };
      });
    }

    renderDebtorsListOnly();

    // Update ONLY the list area on typing so the mobile keyboard NEVER closes!
    document.getElementById("debtSearchInp").oninput = (e) => {
      ui.debtSearch = e.target.value;
      renderDebtorsListOnly();
    };
    document.getElementById("debtSortSel").onchange = (e) => {
      ui.debtSort = e.target.value;
      renderDebtorsListOnly();
    };
  }

  // =========================================================================
  // VIEW 4: HISTÓRICO DE VENDAS
  // =========================================================================
  function renderSalesView(view) {
    const months = E.getAvailableMonths(db);
    const lotes = E.activeLotes(db).sort((a, b) => (b.data_inicio || "").localeCompare(a.data_inicio || ""));

    view.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h2>Histórico de Vendas</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="btnExportCsv">⬇️ Exportar CSV</button>
            <button class="btn btn-primary btn-sm" id="btnGoNewSale">+ Nova Venda</button>
          </div>
        </div>

        <div class="filter-bar">
          <input type="text" id="sSearch" autocomplete="off" placeholder="🔎 Cliente, produto ou obs..." value="${E.escapeHtml(ui.salesSearch)}" />
          <select id="sMonth">
            <option value="ALL">Todos os meses</option>
            ${months.map((m) => `<option value="${m}" ${ui.salesMonth === m ? "selected" : ""}>${E.formatMonthLabel(m)}</option>`).join("")}
          </select>
          <select id="sStatus">
            <option value="ALL">Todos status</option>
            <option value="PAGO" ${ui.salesStatus === "PAGO" ? "selected" : ""}>Pago</option>
            <option value="PENDENTE" ${ui.salesStatus === "PENDENTE" ? "selected" : ""}>Pendente</option>
            <option value="PARCIAL" ${ui.salesStatus === "PARCIAL" ? "selected" : ""}>Parcial</option>
          </select>
          <select id="sMethod">
            <option value="ALL">Todas formas</option>
            <option value="PIX" ${ui.salesMethod === "PIX" ? "selected" : ""}>❖ PIX</option>
            <option value="DINHEIRO" ${ui.salesMethod === "DINHEIRO" ? "selected" : ""}>Dinheiro</option>
            <option value="CARTAO" ${ui.salesMethod === "CARTAO" ? "selected" : ""}>Cartão</option>
            <option value="PENDENTE" ${ui.salesMethod === "PENDENTE" ? "selected" : ""}>Pendente</option>
          </select>
          ${lotes.length > 0 ? `
            <select id="sLote">
              <option value="ALL">Todos os lotes</option>
              ${lotes.map((l) => `<option value="${E.escapeHtml(l.id)}" ${ui.salesLote === l.id ? "selected" : ""}>${E.escapeHtml(l.nome)}</option>`).join("")}
            </select>
          ` : ""}
        </div>

        <div class="date-range-inline" style="margin-bottom:14px;">
          <label>De <input type="date" id="sDateFrom" value="${E.escapeHtml(ui.salesDateFrom)}" /></label>
          <label>Até <input type="date" id="sDateTo" value="${E.escapeHtml(ui.salesDateTo)}" /></label>
          <button type="button" class="btn btn-xs btn-ghost ${ui.salesDateFrom || ui.salesDateTo ? "" : "hidden"}" id="btnClearSalesDates">Limpar datas</button>
        </div>

        <div id="salesResultsArea"></div>
      </div>
    `;

    let lastFilteredSales = [];

    function renderSalesResultsOnly() {
      let list = E.activeVendas(db).slice();
      if (ui.salesMonth !== "ALL") list = list.filter((v) => (v.data || "").slice(0, 7) === ui.salesMonth);
      if (ui.salesDateFrom) list = list.filter((v) => v.data && v.data >= ui.salesDateFrom);
      if (ui.salesDateTo) list = list.filter((v) => v.data && v.data <= ui.salesDateTo);
      if (ui.salesStatus !== "ALL") list = list.filter((v) => v.status === ui.salesStatus);
      if (ui.salesMethod !== "ALL") list = list.filter((v) => v.forma_pgto === ui.salesMethod || v.forma_pgto_quitacao === ui.salesMethod);
      if (ui.salesLote !== "ALL") list = list.filter((v) => v.lote_id === ui.salesLote);
      if (ui.salesSearch.trim()) {
        const q = ui.salesSearch.trim().toLowerCase();
        list = list.filter((v) =>
          (v.cliente || "").toLowerCase().includes(q) ||
          (v.itens_resumo || "").toLowerCase().includes(q) ||
          (v.obs || "").toLowerCase().includes(q)
        );
      }
      list.sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.hora || "").localeCompare(a.hora || ""));
      lastFilteredSales = list;

      const sumTotal = E.round2(list.reduce((s, v) => s + v.valor_total, 0));
      const sumPago = E.round2(list.reduce((s, v) => s + v.valor_pago, 0));
      const sumPend = E.round2(list.reduce((s, v) => s + v.saldo_devedor, 0));
      const sumUnits = list.reduce((s, v) => s + Number(v.qtd_total || 0), 0);

      const clearBtn = document.getElementById("btnClearSalesDates");
      if (clearBtn) clearBtn.classList.toggle("hidden", !(ui.salesDateFrom || ui.salesDateTo));

      const area = document.getElementById("salesResultsArea");
      if (!area) return;

      area.innerHTML = `
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          <span class="badge badge-muted">${list.length} ${list.length === 1 ? "pedido" : "pedidos"} (${sumUnits} un.)</span>
          <span class="badge badge-blue">Faturado: ${E.formatBRL(sumTotal)}</span>
          <span class="badge badge-green">Recebido: ${E.formatBRL(sumPago)}</span>
          ${sumPend > 0 ? `<span class="badge badge-amber">Pendente: ${E.formatBRL(sumPend)}</span>` : ""}
        </div>

        ${list.length === 0 ? `
          <div class="empty-state">
            <h3>Nenhuma venda encontrada</h3>
            <p>Ajuste os filtros ou registre uma nova venda na aba Vender.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Cliente</th>
                  <th>Itens</th>
                  <th>Pgto / Status</th>
                  <th class="col-right">Valor</th>
                  <th class="col-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                ${list.slice(0, 200).map((v) => renderSaleRow(v, false)).join("")}
              </tbody>
            </table>
          </div>
          ${list.length > 200 ? `<div class="muted" style="text-align:center;padding-top:10px;font-size:0.82rem;">Exibindo os 200 pedidos mais recentes de ${list.length}. Use o filtro de datas ou mês para ver períodos antigos.</div>` : ""}
        `}
      `;

      bindSaleRowActions(area);
    }

    renderSalesResultsOnly();

    // Partial update on typing so mobile keyboard NEVER closes!
    document.getElementById("sSearch").oninput = (e) => {
      ui.salesSearch = e.target.value;
      renderSalesResultsOnly();
    };
    document.getElementById("sMonth").onchange = (e) => {
      ui.salesMonth = e.target.value;
      renderSalesResultsOnly();
    };
    document.getElementById("sDateFrom").onchange = (e) => {
      ui.salesDateFrom = e.target.value;
      renderSalesResultsOnly();
    };
    document.getElementById("sDateTo").onchange = (e) => {
      ui.salesDateTo = e.target.value;
      renderSalesResultsOnly();
    };
    document.getElementById("btnClearSalesDates").onclick = () => {
      ui.salesDateFrom = "";
      ui.salesDateTo = "";
      document.getElementById("sDateFrom").value = "";
      document.getElementById("sDateTo").value = "";
      renderSalesResultsOnly();
    };
    document.getElementById("sStatus").onchange = (e) => {
      ui.salesStatus = e.target.value;
      renderSalesResultsOnly();
    };
    document.getElementById("sMethod").onchange = (e) => {
      ui.salesMethod = e.target.value;
      renderSalesResultsOnly();
    };
    const sl = document.getElementById("sLote");
    if (sl) sl.onchange = (e) => { ui.salesLote = e.target.value; renderSalesResultsOnly(); };
    document.getElementById("btnGoNewSale").onclick = () => switchTab("vender");
    document.getElementById("btnExportCsv").onclick = () => {
      const csv = E.exportSalesCsv(lastFilteredSales);
      downloadFile(csv, `tortinhas_vendas_${E.todayISO()}.csv`, "text/csv;charset=utf-8;");
      toast("CSV exportado com sucesso!", "success");
    };
  }

  // =========================================================================
  // VIEW 5: LOTES SEMANAIS & GASTOS
  // =========================================================================
  function renderLotesGastosView(view) {
    const lotes = E.activeLotes(db).sort((a, b) => (b.data_inicio || "").localeCompare(a.data_inicio || ""));
    const activeLote = E.getActiveLote(db);
    const activeMetrics = activeLote ? E.getLoteMetrics(db, activeLote.id) : null;

    const months = E.getAvailableMonths(db);
    let gastos = E.activeGastos(db).slice();
    if (ui.expenseMonth !== "ALL") gastos = gastos.filter((g) => (g.data || "").slice(0, 7) === ui.expenseMonth);
    gastos.sort((a, b) => (b.data || "").localeCompare(a.data || ""));

    const totalGastos = E.round2(gastos.reduce((s, g) => s + g.valor, 0));
    const catTotals = new Map();
    gastos.forEach((g) => catTotals.set(g.categoria, E.round2((catTotals.get(g.categoria) || 0) + g.valor)));
    const catList = Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1]);

    view.innerHTML = `
      <!-- Lotes Semanais (Estoque) -->
      <div class="card">
        <div class="card-header">
          <h2>📦 Lotes Semanais &amp; Estoque</h2>
          <button class="btn btn-primary btn-sm" id="btnNewLote">+ Novo Lote Semanal</button>
        </div>

        ${activeMetrics ? `
          <div style="background:var(--surface-alt);border-radius:14px;padding:15px;margin-bottom:14px;border:1px solid var(--border);">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
              <div>
                <span class="badge badge-green">LOTE ATIVO</span>
                <strong style="font-size:1.05rem;margin-left:6px;">${E.escapeHtml(activeMetrics.lote.nome)}</strong>
                <div class="muted" style="font-size:0.78rem;">Início: ${E.formatDateBR(activeMetrics.lote.data_inicio)} ${activeMetrics.lote.obs ? `• ${E.escapeHtml(activeMetrics.lote.obs)}` : ""}</div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-xs btn-whatsapp" id="btnLoteBroadcastStock">📣 Divulgar Estoque</button>
                <button class="btn btn-xs" data-edit-lote="${E.escapeHtml(activeMetrics.lote.id)}">✏️ Editar Estoque</button>
                <button class="btn btn-xs" data-close-lote="${E.escapeHtml(activeMetrics.lote.id)}">✓ Encerrar Lote</button>
              </div>
            </div>

            <div class="kpi-grid" style="margin-bottom:12px;">
              <div class="kpi-card" style="padding:11px 13px;">
                <span class="kpi-label">Estoque do Lote</span>
                <span class="kpi-value num" style="font-size:1.15rem;">${activeMetrics.totalSoldUnits} / ${activeMetrics.totalTrouxe}</span>
                <span class="kpi-sub">Restam <strong>${activeMetrics.totalDisponivel}</strong> un.</span>
              </div>
              <div class="kpi-card" style="padding:11px 13px;">
                <span class="kpi-label">Faturado no Lote</span>
                <span class="kpi-value num" style="font-size:1.15rem;">${E.formatBRL(activeMetrics.faturado)}</span>
                <span class="kpi-sub">Recebido: ${E.formatBRL(activeMetrics.recebido)}</span>
              </div>
              <div class="kpi-card" style="padding:11px 13px;">
                <span class="kpi-label">Gastos do Lote</span>
                <span class="kpi-value num text-red" style="font-size:1.15rem;">${E.formatBRL(activeMetrics.gastos || activeMetrics.custoEstimado)}</span>
                <span class="kpi-sub">${activeMetrics.gastos > 0 ? "Gastos lançados" : "Custo estimado"}</span>
              </div>
              <div class="kpi-card" style="padding:11px 13px;">
                <span class="kpi-label">Lucro do Lote</span>
                <span class="kpi-value num ${activeMetrics.lucroProjetado >= 0 ? "text-green" : "text-red"}" style="font-size:1.15rem;">${E.formatBRL(activeMetrics.lucroProjetado)}</span>
                <span class="kpi-sub">Margem: ${E.formatPct(activeMetrics.margemPct)}</span>
              </div>
            </div>

            ${activeMetrics.stockRows.map((r) => `
              <div style="margin-bottom:9px;">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.84rem;margin-bottom:3px;">
                  <span style="display:flex;align-items:center;">${renderProdThumb(r.produto_id, r.nome, r.emoji)} <strong>${E.escapeHtml(r.nome)}</strong></span>
                  <span class="num">Trouxe: <strong>${r.trouxe}</strong> • Vendido: <strong>${r.vendido}</strong> • <span class="${r.disponivel <= 0 ? "text-red" : "text-green"}">Restam: <strong>${r.disponivel}</strong></span></span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${r.pctVendido}%;background:${r.disponivel <= 0 ? "var(--green)" : r.cor};"></div>
                </div>
              </div>
            `).join("")}
          </div>
        ` : `
          <div class="empty-state" style="padding:18px;">
            <p>Abra um <strong>Lote Semanal</strong> para informar quantas tortinhas trouxe nesta semana e acompanhar o estoque restante automaticamente a cada venda!</p>
          </div>
        `}

        ${lotes.length > 0 ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Lote</th><th>Status</th><th class="col-right">Vendido / Trouxe</th><th class="col-right">Faturado</th><th class="col-right">Lucro</th><th class="col-right">Ações</th></tr></thead>
              <tbody>
                ${lotes.map((l) => {
                  const lm = E.getLoteMetrics(db, l.id);
                  const isActive = activeLote && activeLote.id === l.id;
                  return `
                    <tr>
                      <td><strong>${E.escapeHtml(l.nome)}</strong><div class="muted" style="font-size:0.74rem">${E.formatDateBR(l.data_inicio)}</div></td>
                      <td><span class="badge ${isActive ? "badge-green" : "badge-muted"}">${isActive ? "Ativo" : l.status}</span></td>
                      <td class="col-right num">${lm.totalSoldUnits} / ${lm.totalTrouxe}</td>
                      <td class="col-right num">${E.formatBRL(lm.faturado)}</td>
                      <td class="col-right num ${lm.lucroProjetado >= 0 ? "text-green" : "text-red"}"><strong>${E.formatBRL(lm.lucroProjetado)}</strong></td>
                      <td class="col-right" style="white-space:nowrap;">
                        ${!isActive ? `<button class="btn btn-xs" data-activate-lote="${E.escapeHtml(l.id)}">Ativar</button>` : ""}
                        <button class="btn btn-xs" data-edit-lote="${E.escapeHtml(l.id)}">✏️</button>
                        <button class="btn btn-xs btn-danger" data-del-lote="${E.escapeHtml(l.id)}">🗑️</button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        ` : ""}
      </div>

      <!-- Gastos / Insumos -->
      <div class="card">
        <div class="card-header">
          <h2>🛒 Controle de Gastos &amp; Insumos</h2>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="expMonthSel" style="width:auto;padding:7px 10px;font-size:0.84rem;">
              <option value="ALL">Todos os meses</option>
              ${months.map((m) => `<option value="${m}" ${ui.expenseMonth === m ? "selected" : ""}>${E.formatMonthLabel(m)}</option>`).join("")}
            </select>
            <button class="btn btn-primary btn-sm" id="btnNewExpense">+ Novo Gasto</button>
          </div>
        </div>

        ${catList.length > 0 ? `
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
            <span class="badge badge-red">Total Gastos: ${E.formatBRL(totalGastos)}</span>
            ${catList.map(([cat, val]) => {
              const info = E.EXPENSE_CATEGORIES.find((c) => c.id === cat) || { emoji: "🧾" };
              return `<span class="badge badge-muted">${info.emoji} ${E.escapeHtml(cat)}: ${E.formatBRL(val)}</span>`;
            }).join("")}
          </div>
        ` : ""}

        ${gastos.length === 0 ? `
          <div class="empty-state" style="padding:20px;">
            <div class="empty-ico">🛒</div>
            <h3>Nenhum gasto registrado</h3>
            <p>Registre compras de leite condensado, embalagens, frango, gás e transporte para calcular seu lucro real.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Data</th><th>Categoria</th><th>Descrição / Fornecedor</th><th>Pgto</th><th class="col-right">Valor</th><th class="col-right">Ações</th></tr></thead>
              <tbody>
                ${gastos.map((g) => {
                  const info = E.EXPENSE_CATEGORIES.find((c) => c.id === g.categoria) || { emoji: "🧾" };
                  const lObj = g.lote_id ? lotes.find((l) => l.id === g.lote_id) : null;
                  return `
                    <tr>
                      <td class="num">${E.formatDateBR(g.data)}</td>
                      <td><span class="badge badge-muted">${info.emoji} ${E.escapeHtml(g.categoria)}</span></td>
                      <td>
                        <strong>${E.escapeHtml(g.descricao)}</strong>
                        ${g.fornecedor ? `<span class="muted"> • ${E.escapeHtml(g.fornecedor)}</span>` : ""}
                        ${lObj ? `<div class="muted" style="font-size:0.74rem">📦 ${E.escapeHtml(lObj.nome)}</div>` : ""}
                      </td>
                      <td><span class="badge badge-muted">${E.escapeHtml(g.forma_pgto)}</span></td>
                      <td class="col-right num text-red"><strong>${E.formatBRL(g.valor)}</strong></td>
                      <td class="col-right" style="white-space:nowrap;">
                        <button class="btn btn-xs" data-edit-exp="${E.escapeHtml(g.id)}">✏️</button>
                        <button class="btn btn-xs btn-danger" data-del-exp="${E.escapeHtml(g.id)}">🗑️</button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    document.getElementById("btnNewLote").onclick = () => openLoteModal(null);
    const btnLtBroad = document.getElementById("btnLoteBroadcastStock");
    if (btnLtBroad) btnLtBroad.onclick = () => openStockBroadcastModal("geral");
    document.getElementById("btnNewExpense").onclick = () => openExpenseModal(null);
    document.getElementById("expMonthSel").onchange = (e) => { ui.expenseMonth = e.target.value; render(); };

    view.querySelectorAll("[data-edit-lote]").forEach((b) => {
      b.onclick = () => {
        const l = E.activeLotes(db).find((x) => x.id === b.dataset.editLote);
        if (l) openLoteModal(l);
      };
    });
    view.querySelectorAll("[data-activate-lote]").forEach((b) => {
      b.onclick = () => {
        const l = E.activeLotes(db).find((x) => x.id === b.dataset.activateLote);
        if (!l) return;
        l.status = "ATIVO";
        l.updated_at = new Date().toISOString();
        E.setConfigValue(db, "lote_ativo_id", l.id);
        commitChange(true);
        toast(`Lote "${l.nome}" definido como ativo!`, "success");
        render();
      };
    });
    view.querySelectorAll("[data-close-lote]").forEach((b) => {
      b.onclick = () => {
        const l = E.activeLotes(db).find((x) => x.id === b.dataset.closeLote);
        if (!l) return;
        l.status = "ENCERRADO";
        l.data_fim = E.todayISO();
        l.updated_at = new Date().toISOString();
        if (db.config.lote_ativo_id === l.id) E.setConfigValue(db, "lote_ativo_id", "");
        commitChange(true);
        toast(`Lote "${l.nome}" encerrado.`, "info");
        render();
      };
    });
    view.querySelectorAll("[data-del-lote]").forEach((b) => {
      b.onclick = () => {
        const l = E.activeLotes(db).find((x) => x.id === b.dataset.delLote);
        if (!l || !confirm(`Excluir o lote "${l.nome}"?`)) return;
        l.deleted = true;
        l.updated_at = new Date().toISOString();
        if (db.config.lote_ativo_id === l.id) E.setConfigValue(db, "lote_ativo_id", "");
        commitChange(true);
        render();
      };
    });
    view.querySelectorAll("[data-edit-exp]").forEach((b) => {
      b.onclick = () => {
        const g = E.activeGastos(db).find((x) => x.id === b.dataset.editExp);
        if (g) openExpenseModal(g);
      };
    });
    view.querySelectorAll("[data-del-exp]").forEach((b) => {
      b.onclick = () => {
        const g = E.activeGastos(db).find((x) => x.id === b.dataset.delExp);
        if (!g || !confirm(`Excluir o gasto "${g.descricao}" (${E.formatBRL(g.valor)})?`)) return;
        g.deleted = true;
        g.updated_at = new Date().toISOString();
        commitChange(true);
        toast("Gasto excluído.", "info");
        render();
      };
    });
  }

  // =========================================================================
  // VIEW 6: CADASTROS & CONFIGURAÇÕES
  // =========================================================================
  function renderConfigView(view) {
    const cfg = S.loadConfig();
    const user = S.getUser();
    const products = E.activeProdutos(db);
    const customers = E.activeClientes(db).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    const debtorsMap = new Map(E.getDebtors(db).map((d) => [d.key, d.totalDevido]));

    view.innerHTML = `
      <div class="chips-row" style="margin-bottom:14px;">
        <button class="chip ${ui.configSub === "google" ? "active" : ""}" data-csub="google">☁️ Google Sheets &amp; Drive</button>
        <button class="chip ${ui.configSub === "produtos" ? "active" : ""}" data-csub="produtos">🥧 Cardápio (${products.length})</button>
        <button class="chip ${ui.configSub === "clientes" ? "active" : ""}" data-csub="clientes">👥 Clientes (${customers.length})</button>
        <button class="chip ${ui.configSub === "pix" ? "active" : ""}" data-csub="pix">❖ PIX, WhatsApp &amp; Metas</button>
      </div>

      ${ui.configSub === "google" ? `
        <div class="card">
          <div class="card-header">
            <h2>☁️ Conexão com Google Sheets &amp; Drive</h2>
            ${S.isConnected() ? `<span class="badge badge-green">✓ Conectado (${E.escapeHtml(user ? user.email : cfg.lastUserEmail)})</span>` : `<span class="badge badge-muted">Desconectado</span>`}
          </div>

          <p class="muted" style="font-size:0.86rem;margin-top:0;">
            O sistema cria e sincroniza apenas abas próprias (<span class="code-pill">SYS_Vendas</span>, <span class="code-pill">SYS_Gastos</span>, <span class="code-pill">SYS_Lotes</span>, <span class="code-pill">SYS_Clientes</span>, <span class="code-pill">SYS_Produtos</span>, <span class="code-pill">SYS_Resumo</span>) dentro da sua Planilha Google compartilhada — <strong>suas abas antigas (VENDAS JUNHO a DEZEMBRO) nunca são alteradas!</strong>
          </p>

          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px;">
            <button class="btn btn-primary" id="btnCfgConnect">${S.isConnected() ? "🔄 Sincronizar Agora" : "🔐 Entrar com Google"}</button>
            <button class="btn" id="btnCfgImportLegacy">📥 Importar Histórico (Ago–Dez/2026)</button>
            ${E.countSalesBefore(db, "2026-08-01") > 0 ? `<button class="btn btn-danger" id="btnCfgPruneAug">🧹 Remover Jun/Jul 2026 (${E.countSalesBefore(db, "2026-08-01")})</button>` : ""}
            <a class="btn" href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(cfg.spreadsheetId)}/edit" target="_blank" rel="noopener">📊 Abrir Planilha</a>
            ${S.isConnected() ? `<button class="btn btn-ghost" id="btnCfgSignOut">Sair da conta</button>` : ""}
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>ID ou Link da Planilha Google</label>
              <input type="text" id="cfgSheetId" value="${E.escapeHtml(cfg.spreadsheetId)}" />
            </div>
            <div class="form-group">
              <label>Google OAuth Client ID</label>
              <input type="text" id="cfgClientId" value="${E.escapeHtml(cfg.clientId)}" />
            </div>
          </div>
          <button class="btn btn-sm" id="btnSaveGoogleCfg">Salvar IDs de Conexão</button>
        </div>

        <div class="card">
          <div class="card-header"><h3>💾 Backup &amp; Restauração</h3></div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button class="btn btn-sm" id="btnDriveBackup">☁️ Salvar Backup no Google Drive</button>
            <button class="btn btn-sm" id="btnLocalBackup">⬇️ Baixar JSON Local</button>
            <label class="btn btn-sm" style="cursor:pointer;">
              ⬆️ Restaurar JSON
              <input type="file" id="inpRestoreJson" accept=".json" style="display:none;" />
            </label>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>👩‍🍳 Checklist rápido para a Ester acessar pelo celular</h3></div>
          <div class="guide-box">
            <strong>No mesmo projeto do Google Cloud (do Controle de Faturas), confira estes 2 pontos uma única vez:</strong>
            <ol>
              <li><strong>Ativar a Google Sheets API:</strong> em <em>APIs e Serviços → Biblioteca</em>, procure por <span class="code-pill">Google Sheets API</span> e clique em <strong>Ativar</strong>.</li>
              <li><strong>Adicionar o e-mail da Ester em Usuários de Teste:</strong> em <em>Google Auth Platform → Público-alvo (Audience) → Usuários de teste</em>, adicione o e-mail Google dela.</li>
              <li><strong>Permissão na Planilha:</strong> a planilha <em>CLIENTES - ESTER</em> já está compartilhada como <strong>Editor</strong> com vocês dois!</li>
              <li><strong>No celular dela:</strong> abrir o link do GitHub Pages → tocar em <strong>Conectar Google</strong> → na 1ª vez tocar em <em>Avançado → Acessar</em> → e clicar em <strong>"Adicionar à tela inicial"</strong> para virar um aplicativo!</li>
            </ol>
          </div>
        </div>
      ` : ""}

      ${ui.configSub === "produtos" ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h2>🥧 Cardápio &amp; Preços</h2>
              <span class="muted" style="font-size:0.78rem;">Toque em ✏️ em qualquer item para alterar preço, custo ou enviar uma foto real do seu produto.</span>
            </div>
            <button class="btn btn-primary btn-sm" id="btnNewProd">+ Novo Produto</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Produto</th><th>Categoria</th><th class="col-right">Preço Venda</th><th class="col-right">Custo Unit.</th><th class="col-right">Lucro Unit.</th><th>Status</th><th class="col-right">Ações</th></tr></thead>
              <tbody>
                ${products.map((p) => {
                  const lucro = E.round2(p.preco_venda - (p.custo_unitario || 0));
                  const marg = p.preco_venda > 0 ? (lucro / p.preco_venda) * 100 : 0;
                  return `
                    <tr>
                      <td style="display:flex;align-items:center;">${renderProdThumb(p, p.nome, p.emoji)} <strong>${E.escapeHtml(p.nome)}</strong></td>
                      <td>${E.escapeHtml(p.categoria)}</td>
                      <td class="col-right num"><strong>${E.formatBRL(p.preco_venda)}</strong></td>
                      <td class="col-right num muted">${E.formatBRL(p.custo_unitario || 0)}</td>
                      <td class="col-right num text-green">${E.formatBRL(lucro)} <span class="muted" style="font-size:0.74rem">(${E.formatPct(marg)})</span></td>
                      <td><span class="badge ${p.ativo !== false ? "badge-green" : "badge-muted"}">${p.ativo !== false ? "Ativo" : "Pausado"}</span></td>
                      <td class="col-right" style="white-space:nowrap;">
                        <button class="btn btn-xs" data-edit-prod="${E.escapeHtml(p.id)}">✏️</button>
                        <button class="btn btn-xs btn-danger" data-del-prod="${E.escapeHtml(p.id)}">🗑️</button>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}

      ${ui.configSub === "clientes" ? `
        <div class="card">
          <div class="card-header">
            <h2>👥 Clientes Cadastrados</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-sm" id="btnMergeClients">🔗 Mesclar Duplicados</button>
              <button class="btn btn-primary btn-sm" id="btnNewClient">+ Novo Cliente</button>
            </div>
          </div>
          ${customers.length === 0 ? `<div class="empty-state">Nenhum cliente cadastrado ainda. Eles são criados automaticamente ao vender ou ao importar o histórico.</div>` : `
            <div class="table-wrap">
              <table>
                <thead><tr><th>Nome</th><th>Setor / Obs</th><th>WhatsApp</th><th>Combinado</th><th class="col-right">Em Aberto</th><th class="col-right">Ações</th></tr></thead>
                <tbody>
                  ${customers.map((c) => {
                    const owe = debtorsMap.get(c.nome.toLowerCase()) || 0;
                    return `
                      <tr>
                        <td><strong>${E.escapeHtml(c.nome)}</strong></td>
                        <td class="muted">${E.escapeHtml(c.setor_obs || "—")}</td>
                        <td class="num">${E.escapeHtml(c.whatsapp || "—")}</td>
                        <td><span class="badge badge-muted">${E.escapeHtml(c.combinado_pgto || "Na hora")}</span></td>
                        <td class="col-right num">${owe > 0 ? `<strong class="text-amber">${E.formatBRL(owe)}</strong>` : `<span class="text-green">Em dia</span>`}</td>
                        <td class="col-right" style="white-space:nowrap;">
                          <button class="btn btn-xs" data-edit-cli="${E.escapeHtml(c.id)}">✏️</button>
                          <button class="btn btn-xs btn-danger" data-del-cli="${E.escapeHtml(c.id)}">🗑️</button>
                        </td>
                      </tr>
                    `;
                  }).join("")}
                </tbody>
              </table>
            </div>
          `}
        </div>
      ` : ""}

      ${ui.configSub === "pix" ? `
        <div class="card">
          <div class="card-header"><h2>❖ Chave PIX, WhatsApp &amp; Metas</h2></div>
          <div class="form-row">
            <div class="form-group">
              <label>Chave PIX da Ester</label>
              <input type="text" id="cfgPixKey" value="${E.escapeHtml(db.config.chave_pix || "")}" placeholder="CPF, e-mail, celular ou chave aleatória" />
            </div>
            <div class="form-group">
              <label>Nome do Titular do PIX</label>
              <input type="text" id="cfgPixName" value="${E.escapeHtml(db.config.nome_pix || "")}" placeholder="Ex: Ester Vitoria" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Meta Semanal de Vendas (R$)</label>
              <input type="number" step="10" id="cfgMetaSem" value="${E.escapeHtml(db.config.meta_semanal || "300")}" />
            </div>
            <div class="form-group">
              <label>Meta Mensal de Vendas (R$)</label>
              <input type="number" step="50" id="cfgMetaMes" value="${E.escapeHtml(db.config.meta_mensal || "1200")}" />
            </div>
          </div>
          <div class="form-group">
            <label>Modelo da Mensagem de Cobrança (WhatsApp)</label>
            <textarea id="cfgWaTpl" rows="6">${E.escapeHtml(db.config.mensagem_cobranca || E.DEFAULT_CONFIG.mensagem_cobranca)}</textarea>
            <span class="muted" style="font-size:0.76rem;">Variáveis automáticas: <code>{cliente}</code>, <code>{valor}</code>, <code>{detalhes}</code>, <code>{pix}</code>, <code>{nome_pix}</code></span>
          </div>
          <button class="btn btn-primary" id="btnSavePixCfg">✓ Salvar Configurações</button>
        </div>
      ` : ""}
    `;

    view.querySelectorAll("[data-csub]").forEach((b) => {
      b.onclick = () => { ui.configSub = b.dataset.csub; render(); };
    });

    if (ui.configSub === "google") {
      document.getElementById("btnCfgConnect").onclick = () => connectAndSync();
      document.getElementById("btnCfgImportLegacy").onclick = () => openLegacyImportModal(8);
      const btnPrune = document.getElementById("btnCfgPruneAug");
      if (btnPrune) btnPrune.onclick = () => runPruneBeforeAugust();
      const btnOut = document.getElementById("btnCfgSignOut");
      if (btnOut) btnOut.onclick = () => { S.signOut(); toast("Conta Google desconectada.", "info"); render(); };
      document.getElementById("btnSaveGoogleCfg").onclick = () => {
        const sid = S.extractSpreadsheetId(document.getElementById("cfgSheetId").value);
        const cid = document.getElementById("cfgClientId").value.trim();
        S.saveConfig({ spreadsheetId: sid, clientId: cid });
        toast("IDs salvos! Clique em Sincronizar para validar.", "success");
        render();
      };
      document.getElementById("btnDriveBackup").onclick = async () => {
        if (!S.isConnected()) { toast("Conecte sua conta Google primeiro.", "warn"); return; }
        try {
          await S.saveDriveBackup(db);
          toast("Backup JSON salvo no seu Google Drive!", "success");
        } catch (err) {
          toast(err.message, "error");
        }
      };
      document.getElementById("btnLocalBackup").onclick = () => {
        downloadFile(JSON.stringify(db, null, 2), `tortinhas_backup_${E.todayISO()}.json`, "application/json");
        toast("Backup JSON baixado!", "success");
      };
      document.getElementById("inpRestoreJson").onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(reader.result);
            const data = parsed.data || parsed;
            if (!Array.isArray(data.vendas)) throw new Error("Arquivo JSON inválido.");
            if (!confirm(`Restaurar backup com ${data.vendas.length} vendas? Os dados locais serão substituídos.`)) return;
            db = { ...E.createEmptyDb(), ...data };
            commitChange(false);
            toast("Backup restaurado com sucesso!", "success");
            render();
          } catch (err) {
            toast("Erro ao restaurar JSON: " + err.message, "error");
          }
        };
        reader.readAsText(file);
      };
    }

    if (ui.configSub === "produtos") {
      document.getElementById("btnNewProd").onclick = () => openProductModal(null);
      view.querySelectorAll("[data-edit-prod]").forEach((b) => {
        b.onclick = () => {
          const p = E.activeProdutos(db).find((x) => x.id === b.dataset.editProd);
          if (p) openProductModal(p);
        };
      });
      view.querySelectorAll("[data-del-prod]").forEach((b) => {
        b.onclick = () => {
          const p = E.activeProdutos(db).find((x) => x.id === b.dataset.delProd);
          if (!p || !confirm(`Remover "${p.nome}" do cardápio? (O histórico antigo é mantido)`)) return;
          p.deleted = true;
          p.updated_at = new Date().toISOString();
          commitChange(true);
          render();
        };
      });
    }

    if (ui.configSub === "clientes") {
      document.getElementById("btnNewClient").onclick = () => openClientModal(null);
      document.getElementById("btnMergeClients").onclick = () => openMergeClientsModal();
      view.querySelectorAll("[data-edit-cli]").forEach((b) => {
        b.onclick = () => {
          const c = E.activeClientes(db).find((x) => x.id === b.dataset.editCli);
          if (c) openClientModal(c);
        };
      });
      view.querySelectorAll("[data-del-cli]").forEach((b) => {
        b.onclick = () => {
          const c = E.activeClientes(db).find((x) => x.id === b.dataset.delCli);
          if (!c || !confirm(`Excluir cadastro de "${c.nome}"?`)) return;
          c.deleted = true;
          c.updated_at = new Date().toISOString();
          commitChange(true);
          render();
        };
      });
    }

    if (ui.configSub === "pix") {
      document.getElementById("btnSavePixCfg").onclick = () => {
        E.setConfigValue(db, "chave_pix", document.getElementById("cfgPixKey").value.trim());
        E.setConfigValue(db, "nome_pix", document.getElementById("cfgPixName").value.trim());
        E.setConfigValue(db, "meta_semanal", document.getElementById("cfgMetaSem").value.trim());
        E.setConfigValue(db, "meta_mensal", document.getElementById("cfgMetaMes").value.trim());
        E.setConfigValue(db, "mensagem_cobranca", document.getElementById("cfgWaTpl").value.trim());
        commitChange(true);
        toast("Configurações salvas!", "success");
      };
    }
  }

  // =========================================================================
  // MODALS
  // =========================================================================
  function openSettleModal(debtor, specificSaleId = null) {
    const openSales = (debtor.vendas || []).slice().sort((a, b) => (a.data || "").localeCompare(b.data || ""));
    openModal({
      title: `✓ Receber de ${debtor.cliente}`,
      bodyHtml: `
        <div style="background:var(--surface-alt);padding:12px;border-radius:11px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;">
          <span>Saldo em aberto${specificSaleId ? " deste pedido" : ` (${openSales.length} ${openSales.length === 1 ? "pedido" : "pedidos"})`}:</span>
          <strong class="num text-amber" style="font-size:1.15rem;">${E.formatBRL(debtor.totalDevido)}</strong>
        </div>

        ${openSales.length > 0 ? `
          <div class="settle-orders-box">
            <div style="font-size:0.74rem;font-weight:800;text-transform:uppercase;letter-spacing:0.03em;color:var(--text-muted);margin-bottom:6px;">Detalhes dos pedidos em aberto</div>
            ${openSales.map((v) => {
              const desc = E.round2(v.desconto || 0);
              const pago = E.round2(v.valor_pago || 0);
              return `
                <div class="settle-order-item">
                  <div class="settle-order-top">
                    <span><strong>${E.formatDateBR(v.data)}</strong>${v.hora ? ` <span class="muted">${E.escapeHtml(v.hora)}</span>` : ""}</span>
                    <strong class="num text-amber">${E.formatBRL(v.saldo_devedor)}</strong>
                  </div>
                  <div style="margin-top:2px;">${E.escapeHtml(v.itens_resumo || `${v.qtd_total} un.`)}</div>
                  ${(desc > 0.005 || pago > 0.005 || v.obs) ? `
                    <div class="settle-order-badges">
                      ${desc > 0.005 ? `<span class="badge badge-green">Desconto: −${E.formatBRL(desc)}</span>` : ""}
                      ${pago > 0.005 ? `<span class="badge badge-blue">Já pago: ${E.formatBRL(pago)} de ${E.formatBRL(v.valor_total)}</span>` : ""}
                      ${v.obs ? `<span class="badge badge-muted">${E.escapeHtml(v.obs)}</span>` : ""}
                    </div>
                  ` : ""}
                </div>
              `;
            }).join("")}
          </div>
        ` : ""}

        <div class="form-row">
          <div class="form-group">
            <label>Valor recebido (R$)</label>
            <input type="number" step="0.50" min="0.01" max="${debtor.totalDevido}" id="mPayVal" value="${debtor.totalDevido.toFixed(2)}" />
          </div>
          <div class="form-group">
            <label>Data do pagamento</label>
            <input type="date" id="mPayDate" value="${E.todayISO()}" />
          </div>
        </div>
        <div class="form-group">
          <label>Forma de pagamento</label>
          <select id="mPayMethod">
            <option value="PIX">❖ PIX</option>
            <option value="DINHEIRO">💵 Dinheiro</option>
            <option value="CARTAO">💳 Cartão</option>
          </select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Observação (opcional)</label>
          <input type="text" id="mPayObs" placeholder="Ex: Comprovante PIX enviado no WhatsApp" />
        </div>
      `,
      footerHtml: `
        <button class="btn" id="mCancel">Cancelar</button>
        <button class="btn btn-green" id="mConfirm">✓ Confirmar Recebimento</button>
      `,
      onOpen: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mConfirm").onclick = () => {
          try {
            const val = Number(String(document.getElementById("mPayVal").value).replace(",", "."));
            const res = E.settleCustomerDebt(db, {
              cliente: debtor.cliente,
              valor: val,
              formaPgto: document.getElementById("mPayMethod").value,
              obs: document.getElementById("mPayObs").value.trim(),
              dataPgto: document.getElementById("mPayDate").value || E.todayISO(),
              userLabel: getUserLabel(),
              saleId: specificSaleId
            });
            closeModal();
            commitChange(true);
            toast(
              res.remainingDebt <= 0.005
                ? `Dívida de ${debtor.cliente} quitada (${E.formatBRL(res.appliedTotal)})! 🎉`
                : `Abatido ${E.formatBRL(res.appliedTotal)} de ${debtor.cliente}. Restam ${E.formatBRL(res.remainingDebt)}.`,
              "success"
            );
            render();
          } catch (err) {
            toast(err.message, "error");
          }
        };
      }
    });
  }

  function openWhatsAppChargeModal(debtor) {
    const msg = E.buildWhatsAppMessage(db, debtor);
    const phoneDigits = String((debtor.clienteObj && debtor.clienteObj.whatsapp) || "").replace(/\D/g, "");
    openModal({
      title: `💬 Cobrança WhatsApp — ${debtor.cliente}`,
      bodyHtml: `
        <div class="form-group">
          <label>Número do WhatsApp (com DDD, opcional — se vazio você escolhe o contato ao abrir)</label>
          <input type="tel" id="mWaPhone" value="${E.escapeHtml(phoneDigits)}" placeholder="Ex: 81999998888" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Mensagem (você pode ajustar antes de enviar)</label>
          <textarea id="mWaText" rows="8">${E.escapeHtml(msg)}</textarea>
        </div>
      `,
      footerHtml: `
        <button class="btn" id="mWaCopy">📋 Copiar Texto</button>
        <button class="btn btn-whatsapp" id="mWaOpen">💬 Abrir no WhatsApp</button>
      `,
      onOpen: () => {
        document.getElementById("mWaCopy").onclick = async () => {
          const text = document.getElementById("mWaText").value;
          try {
            await navigator.clipboard.writeText(text);
            toast("Mensagem copiada!", "success");
          } catch {
            toast("Selecione e copie o texto manualmente.", "warn");
          }
        };
        document.getElementById("mWaOpen").onclick = () => {
          const text = document.getElementById("mWaText").value;
          let phone = document.getElementById("mWaPhone").value.replace(/\D/g, "");
          if (phone && phone.length <= 11 && !phone.startsWith("55")) phone = "55" + phone;
          // Save phone on customer if entered
          if (phone) {
            const c = E.ensureCustomerExists(db, debtor.cliente);
            if (c && !c.whatsapp) {
              c.whatsapp = document.getElementById("mWaPhone").value.trim();
              c.updated_at = new Date().toISOString();
              commitChange(true);
            }
          }
          const url = phone
            ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
            : `https://wa.me/?text=${encodeURIComponent(text)}`;
          window.open(url, "_blank", "noopener");
          closeModal();
        };
      }
    });
  }

  function openEditSaleModal(sale) {
    const lotes = E.activeLotes(db);
    openModal({
      title: `✏️ Editar Venda — ${sale.cliente}`,
      bodyHtml: `
        <div class="form-row">
          <div class="form-group">
            <label>Cliente</label>
            <input type="text" id="esClient" value="${E.escapeHtml(sale.cliente)}" />
          </div>
          <div class="form-group">
            <label>Data</label>
            <input type="date" id="esDate" value="${E.escapeHtml(sale.data)}" />
          </div>
        </div>
        <div class="form-group">
          <label>Resumo dos Itens (Total: ${E.formatBRL(sale.valor_total)})</label>
          <input type="text" value="${E.escapeHtml(sale.itens_resumo)}" disabled />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Forma de Pagamento</label>
            <select id="esMethod">
              ${E.PAYMENT_METHODS.map((pm) => `<option value="${pm.id}" ${sale.forma_pgto === pm.id ? "selected" : ""}>${pm.emoji} ${pm.label}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Valor Pago (R$)</label>
            <input type="number" step="0.50" min="0" max="${sale.valor_total}" id="esPaid" value="${Number(sale.valor_pago || 0).toFixed(2)}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Desconto (R$)</label>
            <input type="number" step="0.50" min="0" id="esDisc" value="${Number(sale.desconto || 0).toFixed(2)}" />
          </div>
          <div class="form-group">
            <label>Lote Semanal</label>
            <select id="esLote">
              <option value="">Sem lote</option>
              ${lotes.map((l) => `<option value="${E.escapeHtml(l.id)}" ${sale.lote_id === l.id ? "selected" : ""}>${E.escapeHtml(l.nome)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Observações</label>
          <input type="text" id="esObs" value="${E.escapeHtml(sale.obs || "")}" />
        </div>
      `,
      footerHtml: `
        <button class="btn" id="mCancel">Cancelar</button>
        <button class="btn btn-primary" id="mSave">Salvar Alterações</button>
      `,
      onOpen: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("esMethod").onchange = (e) => {
          if (e.target.value === "PENDENTE") document.getElementById("esPaid").value = "0.00";
          else if (Number(document.getElementById("esPaid").value) === 0) document.getElementById("esPaid").value = sale.valor_total.toFixed(2);
        };
        document.getElementById("mSave").onclick = () => {
          E.updateSale(db, sale.id, {
            cliente: document.getElementById("esClient").value.trim(),
            data: document.getElementById("esDate").value,
            forma_pgto: document.getElementById("esMethod").value,
            valor_pago: Number(String(document.getElementById("esPaid").value).replace(",", ".")),
            desconto: Number(String(document.getElementById("esDisc").value).replace(",", ".")),
            lote_id: document.getElementById("esLote").value,
            obs: document.getElementById("esObs").value
          });
          closeModal();
          commitChange(true);
          toast("Venda atualizada!", "success");
          render();
        };
      }
    });
  }

  function openLoteModal(existing) {
    const products = E.activeProdutos(db);
    const est = existing ? (existing.estoque || {}) : {};
    const defaultName = `Semana ${E.formatDateBR(E.todayISO())}`;
    const existingExpenses = existing
      ? E.activeGastos(db).filter((g) => g.lote_id === existing.id)
      : [];
    const draftNewExpenses = []; // [{ uid, categoria, descricao, valor, forma_pgto }]

    openModal({
      title: existing ? `✏️ Editar Lote — ${existing.nome}` : "📦 Novo Lote Semanal",
      bodyHtml: `
        <div class="form-row">
          <div class="form-group">
            <label>Nome do Lote / Semana</label>
            <input type="text" id="ltName" value="${E.escapeHtml(existing ? existing.nome : defaultName)}" />
          </div>
          <div class="form-group">
            <label>Data de Início</label>
            <input type="date" id="ltStart" value="${E.escapeHtml(existing ? existing.data_inicio : E.todayISO())}" />
          </div>
        </div>

        <div style="font-size:0.82rem;font-weight:700;color:var(--text-muted);margin:4px 0 8px;">Quantas unidades você trouxe de cada sabor?</div>
        <div class="lote-prod-grid">
          ${products.map((p) => {
            const qty = Number(est[p.id] || 0);
            const imgUrl = E.getProductImage(p);
            return `
              <div class="lote-prod-card ${qty > 0 ? "has-qty" : ""}" data-lote-card="${E.escapeHtml(p.id)}">
                <div class="lote-prod-head">
                  ${imgUrl
                    ? `<img class="lote-prod-img" src="${E.escapeHtml(imgUrl)}" alt="${E.escapeHtml(p.nome)}" />`
                    : `<div class="lote-prod-emoji">${E.escapeHtml(p.emoji || "🥧")}</div>`
                  }
                  <div class="lote-prod-info">
                    <div class="lote-prod-name" title="${E.escapeHtml(p.nome)}">${E.escapeHtml(p.nome)}</div>
                    <div class="lote-prod-price num">${E.formatBRL(p.preco_venda)} / un.</div>
                  </div>
                </div>
                <div class="lote-qty-row">
                  <button type="button" class="lote-qty-btn minus" data-lt-dec="${E.escapeHtml(p.id)}" aria-label="Diminuir">−</button>
                  <input type="number" min="0" step="1" data-lote-prod="${E.escapeHtml(p.id)}" data-lote-price="${Number(p.preco_venda || 0)}" value="${qty}" />
                  <button type="button" class="lote-qty-btn plus" data-lt-inc="${E.escapeHtml(p.id)}" aria-label="Aumentar">+</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>

        <!-- Despesas Extras do Lote -->
        <div class="lote-exp-section">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <strong style="font-size:0.86rem;">🛒 Despesas Extras deste Lote</strong>
              <div class="muted" style="font-size:0.75rem;">Lance ingredientes, embalagens, gás, transporte ou custos extras já vinculados ao lote.</div>
            </div>
            <button type="button" class="btn btn-primary btn-xs" id="btnAddLoteExp">+ Adicionar Despesa</button>
          </div>

          ${existingExpenses.length > 0 ? `
            <div style="margin-top:8px;">
              <div class="muted" style="font-size:0.74rem;font-weight:700;margin-bottom:4px;">Já lançadas neste lote:</div>
              ${existingExpenses.map((g) => `
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.8rem;padding:5px 8px;background:var(--surface);border-radius:8px;border:1px solid var(--border);margin-bottom:4px;">
                  <span><strong>${E.escapeHtml(g.categoria)}</strong> — ${E.escapeHtml(g.descricao)}</span>
                  <strong class="num text-red">${E.formatBRL(g.valor)}</strong>
                </div>
              `).join("")}
            </div>
          ` : ""}

          <div id="ltNewExpensesList"></div>
        </div>

        <!-- Live Batch Preview Strip -->
        <div class="lote-summary-strip" id="ltSummaryStrip">
          <div><span class="muted">Receita Prevista</span><strong class="num" id="ltSumRev">R$ 0,00</strong></div>
          <div><span class="muted">Despesas do Lote</span><strong class="num text-red" id="ltSumExp">R$ 0,00</strong></div>
          <div><span class="muted">Lucro Previsto</span><strong class="num text-green" id="ltSumProfit">R$ 0,00</strong></div>
        </div>

        <div class="form-row">
          <div class="form-group" style="margin-bottom:0;">
            <label>Custo estimado extra (opcional)</label>
            <input type="number" step="0.50" min="0" id="ltCost" value="${existing && existing.custo_estimado ? Number(existing.custo_estimado) : ""}" placeholder="Se não detalhar acima (R$)" />
          </div>
          <div class="form-group" style="margin-bottom:0;">
            <label>Observação</label>
            <input type="text" id="ltObs" value="${E.escapeHtml(existing ? existing.obs : "")}" placeholder="Ex: Levando na segunda e terça" />
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn" id="mCancel">Cancelar</button>
        <button class="btn btn-primary" id="mSave">✓ Salvar Lote</button>
      `,
      onOpen: () => {
        const expContainer = document.getElementById("ltNewExpensesList");
        const existingExpTotal = E.round2(existingExpenses.reduce((s, g) => s + Number(g.valor || 0), 0));

        function recalcPreview() {
          let totalUnits = 0;
          let expectedRev = 0;
          document.querySelectorAll("[data-lote-prod]").forEach((inp) => {
            const q = Math.max(0, Math.round(Number(inp.value) || 0));
            const price = Number(inp.dataset.lotePrice || 0);
            totalUnits += q;
            expectedRev = E.round2(expectedRev + q * price);
            const card = document.querySelector(`[data-lote-card="${inp.dataset.loteProd}"]`);
            if (card) card.classList.toggle("has-qty", q > 0);
          });

          const draftExpTotal = E.round2(draftNewExpenses.reduce((s, d) => s + (Number(String(d.valor).replace(",", ".")) || 0), 0));
          const detailedExp = E.round2(existingExpTotal + draftExpTotal);
          const estCost = Number(String(document.getElementById("ltCost").value).replace(",", ".")) || 0;
          const totalCost = detailedExp > 0 ? detailedExp : estCost;
          const profit = E.round2(expectedRev - totalCost);

          document.getElementById("ltSumRev").textContent = `${E.formatBRL(expectedRev)} (${totalUnits} un.)`;
          document.getElementById("ltSumExp").textContent = E.formatBRL(totalCost);
          const pEl = document.getElementById("ltSumProfit");
          pEl.textContent = E.formatBRL(profit);
          pEl.className = `num ${profit >= 0 ? "text-green" : "text-red"}`;
        }

        function renderDraftExpenses() {
          if (draftNewExpenses.length === 0) {
            expContainer.innerHTML = "";
            recalcPreview();
            return;
          }
          expContainer.innerHTML = draftNewExpenses.map((d, idx) => `
            <div class="lote-exp-row" data-dexp-idx="${idx}">
              <select data-dexp-field="categoria" data-idx="${idx}">
                ${E.EXPENSE_CATEGORIES.map((c) => `<option value="${c.id}" ${d.categoria === c.id ? "selected" : ""}>${c.emoji} ${c.label}</option>`).join("")}
              </select>
              <select data-dexp-field="forma_pgto" data-idx="${idx}">
                <option value="PIX" ${d.forma_pgto === "PIX" ? "selected" : ""}>❖ PIX</option>
                <option value="DINHEIRO" ${d.forma_pgto === "DINHEIRO" ? "selected" : ""}>💵 Dinheiro</option>
                <option value="CARTAO" ${d.forma_pgto === "CARTAO" ? "selected" : ""}>💳 Cartão</option>
              </select>
              <div class="lote-exp-row-full">
                <input type="text" data-dexp-field="descricao" data-idx="${idx}" value="${E.escapeHtml(d.descricao)}" placeholder="Ex: Leite condensado, embalagens, Uber..." style="flex:1;" />
                <input type="number" step="0.50" min="0" data-dexp-field="valor" data-idx="${idx}" value="${E.escapeHtml(d.valor)}" placeholder="R$ 0,00" style="width:105px;" />
                <button type="button" class="btn btn-xs btn-danger" data-dexp-del="${idx}" title="Remover despesa">×</button>
              </div>
            </div>
          `).join("");

          expContainer.querySelectorAll("[data-dexp-field]").forEach((el) => {
            const handler = () => {
              const i = Number(el.dataset.idx);
              if (draftNewExpenses[i]) {
                draftNewExpenses[i][el.dataset.dexpField] = el.value;
                recalcPreview();
              }
            };
            el.oninput = handler;
            el.onchange = handler;
          });

          expContainer.querySelectorAll("[data-dexp-del]").forEach((btn) => {
            btn.onclick = () => {
              draftNewExpenses.splice(Number(btn.dataset.dexpDel), 1);
              renderDraftExpenses();
            };
          });
          recalcPreview();
        }

        document.querySelectorAll("[data-lt-inc]").forEach((btn) => {
          btn.onclick = () => {
            const inp = document.querySelector(`[data-lote-prod="${btn.dataset.ltInc}"]`);
            if (!inp) return;
            inp.value = String((Math.max(0, Math.round(Number(inp.value) || 0))) + 1);
            recalcPreview();
          };
        });
        document.querySelectorAll("[data-lt-dec]").forEach((btn) => {
          btn.onclick = () => {
            const inp = document.querySelector(`[data-lote-prod="${btn.dataset.ltDec}"]`);
            if (!inp) return;
            inp.value = String(Math.max(0, (Math.round(Number(inp.value) || 0)) - 1));
            recalcPreview();
          };
        });
        document.querySelectorAll("[data-lote-prod]").forEach((inp) => {
          inp.oninput = recalcPreview;
        });
        document.getElementById("ltCost").oninput = recalcPreview;

        document.getElementById("btnAddLoteExp").onclick = () => {
          draftNewExpenses.push({
            categoria: "Ingredientes",
            descricao: "",
            valor: "",
            forma_pgto: "PIX"
          });
          renderDraftExpenses();
          const lastDesc = expContainer.querySelector(`[data-dexp-field="descricao"][data-idx="${draftNewExpenses.length - 1}"]`);
          if (lastDesc) lastDesc.focus();
        };

        recalcPreview();

        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSave").onclick = () => {
          const nome = document.getElementById("ltName").value.trim() || defaultName;
          const startDate = document.getElementById("ltStart").value || E.todayISO();
          const estoque = {};
          document.querySelectorAll("[data-lote-prod]").forEach((inp) => {
            const q = Math.max(0, Math.round(Number(inp.value) || 0));
            if (q > 0) estoque[inp.dataset.loteProd] = q;
          });
          const nowIso = new Date().toISOString();
          let savedLoteId = "";

          if (existing) {
            existing.nome = nome;
            existing.data_inicio = startDate;
            existing.estoque = estoque;
            existing.custo_estimado = Number(String(document.getElementById("ltCost").value).replace(",", ".")) || 0;
            existing.obs = document.getElementById("ltObs").value.trim();
            existing.updated_at = nowIso;
            savedLoteId = existing.id;
          } else {
            const created = {
              id: E.uid("lot"),
              nome,
              data_inicio: startDate,
              data_fim: "",
              status: "ATIVO",
              estoque,
              custo_estimado: Number(String(document.getElementById("ltCost").value).replace(",", ".")) || 0,
              obs: document.getElementById("ltObs").value.trim(),
              updated_at: nowIso,
              deleted: false
            };
            db.lotes.push(created);
            E.setConfigValue(db, "lote_ativo_id", created.id);
            savedLoteId = created.id;
          }

          // Save any extra expenses entered inside the lote modal
          let savedExpCount = 0;
          for (const de of draftNewExpenses) {
            const val = E.round2(Number(String(de.valor).replace(",", ".")) || 0);
            if (val <= 0) continue;
            db.gastos.push({
              id: E.uid("gst"),
              data: startDate,
              lote_id: savedLoteId,
              categoria: de.categoria || "Ingredientes",
              descricao: (de.descricao || "").trim() || `Despesa extra (${nome})`,
              fornecedor: "",
              valor: val,
              forma_pgto: de.forma_pgto || "PIX",
              obs: `Lançado ao abrir ${nome}`,
              registrado_por: getUserLabel(),
              updated_at: nowIso,
              deleted: false
            });
            savedExpCount++;
          }

          closeModal();
          commitChange(true);
          toast(
            savedExpCount > 0
              ? `Lote salvo com ${savedExpCount} despesa(s) extra(s) vinculada(s)!`
              : "Lote salvo!",
            "success"
          );
          render();
        };
      }
    });
  }

  function openExpenseModal(existing) {
    const lotes = E.activeLotes(db).sort((a, b) => (b.data_inicio || "").localeCompare(a.data_inicio || ""));
    const activeLote = E.getActiveLote(db);
    const defaultLoteId = existing ? existing.lote_id : (activeLote ? activeLote.id : "");

    openModal({
      title: existing ? "✏️ Editar Gasto" : "🛒 Registrar Gasto / Insumo",
      bodyHtml: `
        <div class="form-row">
          <div class="form-group">
            <label>Data</label>
            <input type="date" id="exDate" value="${E.escapeHtml(existing ? existing.data : E.todayISO())}" />
          </div>
          <div class="form-group">
            <label>Valor (R$)</label>
            <input type="number" step="0.01" min="0.01" id="exVal" value="${existing ? Number(existing.valor).toFixed(2) : ""}" placeholder="Ex: 85.50" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Categoria</label>
            <select id="exCat">
              ${E.EXPENSE_CATEGORIES.map((c) => `<option value="${c.id}" ${(existing ? existing.categoria : "Ingredientes") === c.id ? "selected" : ""}>${c.emoji} ${c.label}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Forma de Pagamento</label>
            <select id="exMethod">
              <option value="PIX" ${(existing ? existing.forma_pgto : "PIX") === "PIX" ? "selected" : ""}>❖ PIX</option>
              <option value="DINHEIRO" ${(existing && existing.forma_pgto === "DINHEIRO") ? "selected" : ""}>💵 Dinheiro</option>
              <option value="CARTAO" ${(existing && existing.forma_pgto === "CARTAO") ? "selected" : ""}>💳 Cartão</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Descrição</label>
          <input type="text" id="exDesc" value="${E.escapeHtml(existing ? existing.descricao : "")}" placeholder="Ex: 10 latas de leite condensado, manteiga e forminhas" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Fornecedor / Mercado (opcional)</label>
            <input type="text" id="exSupp" value="${E.escapeHtml(existing ? existing.fornecedor : "")}" placeholder="Ex: Atacadão" />
          </div>
          <div class="form-group">
            <label>Vincular ao Lote Semanal</label>
            <select id="exLote">
              <option value="">Gasto geral (sem lote)</option>
              ${lotes.map((l) => `<option value="${E.escapeHtml(l.id)}" ${defaultLoteId === l.id ? "selected" : ""}>${E.escapeHtml(l.nome)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Observação (opcional)</label>
          <input type="text" id="exObs" value="${E.escapeHtml(existing ? existing.obs : "")}" />
        </div>
      `,
      footerHtml: `
        <button class="btn" id="mCancel">Cancelar</button>
        <button class="btn btn-primary" id="mSave">Salvar Gasto</button>
      `,
      onOpen: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSave").onclick = () => {
          const valor = Number(String(document.getElementById("exVal").value).replace(",", "."));
          const descricao = document.getElementById("exDesc").value.trim();
          if (!valor || valor <= 0) { toast("Informe um valor válido.", "warn"); return; }
          if (!descricao) { toast("Informe a descrição do gasto.", "warn"); return; }
          const nowIso = new Date().toISOString();
          if (existing) {
            existing.data = document.getElementById("exDate").value || E.todayISO();
            existing.valor = E.round2(valor);
            existing.categoria = document.getElementById("exCat").value;
            existing.forma_pgto = document.getElementById("exMethod").value;
            existing.descricao = descricao;
            existing.fornecedor = document.getElementById("exSupp").value.trim();
            existing.lote_id = document.getElementById("exLote").value;
            existing.obs = document.getElementById("exObs").value.trim();
            existing.updated_at = nowIso;
          } else {
            db.gastos.push({
              id: E.uid("gst"),
              data: document.getElementById("exDate").value || E.todayISO(),
              lote_id: document.getElementById("exLote").value,
              categoria: document.getElementById("exCat").value,
              descricao,
              fornecedor: document.getElementById("exSupp").value.trim(),
              valor: E.round2(valor),
              forma_pgto: document.getElementById("exMethod").value,
              obs: document.getElementById("exObs").value.trim(),
              registrado_por: getUserLabel(),
              updated_at: nowIso,
              deleted: false
            });
          }
          closeModal();
          commitChange(true);
          toast("Gasto salvo!", "success");
          render();
        };
      }
    });
  }

  function openProductModal(existing) {
    let draftFoto = existing && existing.foto ? existing.foto : "";
    const previewSrc = draftFoto || (existing ? E.getProductImage(existing) : "");

    openModal({
      title: existing ? `✏️ Editar Produto — ${existing.nome}` : "🥧 Novo Produto",
      bodyHtml: `
        <div class="photo-upload-box">
          <div class="photo-preview-frame" id="prPhotoFrame">
            ${previewSrc
              ? `<img src="${E.escapeHtml(previewSrc)}" alt="Prévia" id="prPhotoImg" />`
              : `<span style="font-size:2.2rem;">${E.escapeHtml(existing ? existing.emoji : "🥧")}</span>`
            }
          </div>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:0.86rem;margin-bottom:4px;">Foto do Produto</div>
            <div class="muted" style="font-size:0.76rem;margin-bottom:8px;">Envie uma foto real da galeria ou câmera do celular. Ela é otimizada e sincronizada automaticamente no Google Sheets!</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <label class="btn btn-primary btn-xs" style="cursor:pointer;">
                📷 Escolher / Tirar Foto
                <input type="file" id="prPhotoFile" accept="image/*" style="display:none;" />
              </label>
              <button type="button" class="btn btn-xs ${draftFoto ? "" : "hidden"}" id="prPhotoReset">Restaurar padrão</button>
            </div>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Nome do Produto</label>
            <input type="text" id="prName" value="${E.escapeHtml(existing ? existing.nome : "")}" placeholder="Ex: Tortinha Maracujá" />
          </div>
          <div class="form-group">
            <label>Categoria</label>
            <select id="prCat">
              ${["Doce", "Salgado", "Bebida", "Combo", "Outro"].map((c) => `<option value="${c}" ${(existing ? existing.categoria : "Doce") === c ? "selected" : ""}>${c}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Preço de Venda (R$)</label>
            <input type="number" step="0.50" min="0" id="prPrice" value="${existing ? Number(existing.preco_venda).toFixed(2) : "4.00"}" />
          </div>
          <div class="form-group">
            <label>Custo Unitário Estimado (R$)</label>
            <input type="number" step="0.10" min="0" id="prCost" value="${existing ? Number(existing.custo_unitario || 0).toFixed(2) : "1.50"}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Emoji (fallback sem foto)</label>
            <input type="text" id="prEmoji" value="${E.escapeHtml(existing ? existing.emoji : "🥧")}" />
          </div>
          <div class="form-group">
            <label>Cor do Destaque</label>
            <input type="color" id="prColor" value="${E.escapeHtml(existing ? existing.cor : "#556b2f")}" style="height:42px;padding:3px;" />
          </div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:0.86rem;cursor:pointer;">
          <input type="checkbox" id="prActive" ${!existing || existing.ativo !== false ? "checked" : ""} style="width:auto;" />
          Ativo no PDV (aparece na tela de Vender)
        </label>
      `,
      footerHtml: `
        <button class="btn" id="mCancel">Cancelar</button>
        <button class="btn btn-primary" id="mSave">Salvar Produto</button>
      `,
      onOpen: () => {
        const frame = document.getElementById("prPhotoFrame");
        const resetBtn = document.getElementById("prPhotoReset");
        const fileInp = document.getElementById("prPhotoFile");

        function updatePreview() {
          const src = draftFoto || (existing ? E.getProductImage({ ...existing, foto: "" }) : "");
          frame.innerHTML = src
            ? `<img src="${E.escapeHtml(src)}" alt="Prévia" />`
            : `<span style="font-size:2.2rem;">${E.escapeHtml(document.getElementById("prEmoji").value || "🥧")}</span>`;
          resetBtn.classList.toggle("hidden", !draftFoto);
        }

        fileInp.onchange = async (e) => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          try {
            toast("Otimizando foto...", "info", 1500);
            draftFoto = await E.compressProductPhoto(file);
            updatePreview();
            toast("Foto pronta! Clique em Salvar Produto.", "success");
          } catch (err) {
            toast(err.message || "Erro ao carregar foto.", "error");
          }
        };

        resetBtn.onclick = () => {
          draftFoto = "";
          fileInp.value = "";
          updatePreview();
        };

        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSave").onclick = () => {
          const nome = document.getElementById("prName").value.trim();
          const preco = Number(String(document.getElementById("prPrice").value).replace(",", "."));
          if (!nome) { toast("Informe o nome do produto.", "warn"); return; }
          const nowIso = new Date().toISOString();
          if (existing) {
            existing.nome = nome;
            existing.categoria = document.getElementById("prCat").value;
            existing.preco_venda = E.round2(preco);
            existing.custo_unitario = E.round2(Number(String(document.getElementById("prCost").value).replace(",", ".")) || 0);
            existing.emoji = document.getElementById("prEmoji").value.trim() || "🥧";
            existing.cor = document.getElementById("prColor").value || "#556b2f";
            existing.ativo = document.getElementById("prActive").checked;
            existing.foto = draftFoto;
            existing.updated_at = nowIso;
          } else {
            db.produtos.push({
              id: E.uid("prod"),
              nome,
              categoria: document.getElementById("prCat").value,
              preco_venda: E.round2(preco),
              custo_unitario: E.round2(Number(String(document.getElementById("prCost").value).replace(",", ".")) || 0),
              emoji: document.getElementById("prEmoji").value.trim() || "🥧",
              cor: document.getElementById("prColor").value || "#556b2f",
              ativo: document.getElementById("prActive").checked,
              ordem: db.produtos.length + 1,
              foto: draftFoto,
              updated_at: nowIso,
              deleted: false
            });
          }
          closeModal();
          commitChange(true);
          toast("Produto e foto salvos!", "success");
          render();
        };
      }
    });
  }

  function openClientModal(existing) {
    openModal({
      title: existing ? `✏️ Editar Cliente — ${existing.nome}` : "👤 Novo Cliente",
      bodyHtml: `
        <div class="form-group">
          <label>Nome Completo / Apelido</label>
          <input type="text" id="clName" value="${E.escapeHtml(existing ? existing.nome : "")}" placeholder="Ex: Dra. Isabella" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Setor / Referência</label>
            <input type="text" id="clSetor" value="${E.escapeHtml(existing ? existing.setor_obs : "")}" placeholder="Ex: Financeiro, 4º andar" />
          </div>
          <div class="form-group">
            <label>WhatsApp (com DDD)</label>
            <input type="tel" id="clWa" value="${E.escapeHtml(existing ? existing.whatsapp : "")}" placeholder="Ex: 81999998888" />
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Combinado de Pagamento</label>
          <select id="clComb">
            ${["Na hora", "Final do mês", "Semanal (sexta)", "Quinzenal", "Outro"].map((o) => `<option value="${o}" ${(existing ? existing.combinado_pgto : "Na hora") === o ? "selected" : ""}>${o}</option>`).join("")}
          </select>
        </div>
      `,
      footerHtml: `
        <button class="btn" id="mCancel">Cancelar</button>
        <button class="btn btn-primary" id="mSave">Salvar Cliente</button>
      `,
      onOpen: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mSave").onclick = () => {
          const nome = document.getElementById("clName").value.trim();
          if (!nome) { toast("Informe o nome do cliente.", "warn"); return; }
          const nowIso = new Date().toISOString();
          if (existing) {
            const oldName = existing.nome;
            existing.nome = nome;
            existing.setor_obs = document.getElementById("clSetor").value.trim();
            existing.whatsapp = document.getElementById("clWa").value.trim();
            existing.combinado_pgto = document.getElementById("clComb").value;
            existing.updated_at = nowIso;
            if (oldName.toLowerCase() !== nome.toLowerCase()) {
              // Keep sales aligned with renamed customer
              db.vendas.forEach((v) => {
                if (!v.deleted && v.cliente.toLowerCase() === oldName.toLowerCase()) {
                  v.cliente = nome;
                  v.updated_at = nowIso;
                }
              });
            }
          } else {
            db.clientes.push({
              id: E.uid("cli"),
              nome,
              setor_obs: document.getElementById("clSetor").value.trim(),
              whatsapp: document.getElementById("clWa").value.trim(),
              combinado_pgto: document.getElementById("clComb").value,
              ativo: true,
              updated_at: nowIso,
              deleted: false
            });
          }
          closeModal();
          commitChange(true);
          toast("Cliente salvo!", "success");
          render();
        };
      }
    });
  }

  function openMergeClientsModal() {
    const customers = E.activeClientes(db).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    if (customers.length < 2) { toast("Cadastre ao menos 2 clientes para mesclar.", "info"); return; }
    openModal({
      title: "🔗 Mesclar Clientes Duplicados",
      bodyHtml: `
        <p class="muted" style="font-size:0.86rem;margin-top:0;">Transfere todas as vendas e pendências do cliente duplicado para o nome principal.</p>
        <div class="form-group">
          <label>Cliente duplicado (será removido)</label>
          <select id="mgSrc">${customers.map((c) => `<option value="${E.escapeHtml(c.nome)}">${E.escapeHtml(c.nome)}</option>`).join("")}</select>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Manter como (nome oficial)</label>
          <select id="mgTgt">${customers.map((c) => `<option value="${E.escapeHtml(c.nome)}">${E.escapeHtml(c.nome)}</option>`).join("")}</select>
        </div>
      `,
      footerHtml: `
        <button class="btn" id="mCancel">Cancelar</button>
        <button class="btn btn-primary" id="mConfirm">Mesclar Clientes</button>
      `,
      onOpen: () => {
        document.getElementById("mCancel").onclick = closeModal;
        document.getElementById("mConfirm").onclick = () => {
          const src = document.getElementById("mgSrc").value;
          const tgt = document.getElementById("mgTgt").value;
          if (src === tgt) { toast("Escolha dois clientes diferentes.", "warn"); return; }
          const moved = E.mergeCustomers(db, src, tgt);
          closeModal();
          commitChange(true);
          toast(`Mesclado! ${moved} venda(s) movida(s) de "${src}" para "${tgt}".`, "success");
          render();
        };
      }
    });
  }

  async function openLegacyImportModal(fromMonth = 8) {
    if (!S.isConnected()) {
      toast("Conecte sua conta Google primeiro para ler as abas da planilha.", "warn");
      await connectAndSync();
      if (!S.isConnected()) return;
    }

    const periodLabel = fromMonth === 8 ? "Ago–Dez/2026" : "Jun–Dez/2026";
    openModal({
      title: `📥 Importar Histórico (${periodLabel} • Somente Leitura)`,
      bodyHtml: `<div class="empty-state" style="padding:24px;">⏳ Lendo abas a partir de <strong>${fromMonth === 8 ? "VENDAS AGOSTO" : "VENDAS JUNHO"}</strong> até <strong>VENDAS DEZEMBRO</strong> sem alterar nada na base original...</div>`,
      footerHtml: `<button class="btn" id="mCancel">Fechar</button>`,
      onOpen: () => { document.getElementById("mCancel").onclick = closeModal; }
    });

    try {
      const parsed = await S.readLegacyBase(null, { fromMonth });
      const totalVal = E.round2(parsed.sales.reduce((s, v) => s + v.valor_total, 0));
      const totalPend = E.round2(parsed.sales.reduce((s, v) => s + v.saldo_devedor, 0));
      const monthRows = Object.entries(parsed.perMonth)
        .map(([k, count]) => `<span class="badge badge-muted">${E.escapeHtml(k.replace("VENDAS ", ""))}: ${count}</span>`)
        .join(" ");

      openModal({
        title: `📥 Prévia da Importação (${periodLabel})`,
        bodyHtml: `
          <div style="background:var(--green-soft);color:var(--green);padding:10px 12px;border-radius:10px;font-size:0.84rem;font-weight:700;margin-bottom:12px;">
            ✓ Leitura concluída (${periodLabel})! Suas abas originais continuam 100% intactas.
          </div>
          <div class="kpi-grid" style="margin-bottom:12px;">
            <div class="kpi-card" style="padding:10px 12px;">
              <span class="kpi-label">Pedidos Lidos</span>
              <span class="kpi-value num" style="font-size:1.15rem;">${parsed.sales.length}</span>
            </div>
            <div class="kpi-card" style="padding:10px 12px;">
              <span class="kpi-label">Clientes Únicos</span>
              <span class="kpi-value num" style="font-size:1.15rem;">${parsed.customers.length}</span>
            </div>
            <div class="kpi-card" style="padding:10px 12px;">
              <span class="kpi-label">Faturado (${periodLabel})</span>
              <span class="kpi-value num" style="font-size:1.15rem;">${E.formatBRL(totalVal)}</span>
            </div>
            <div class="kpi-card" style="padding:10px 12px;">
              <span class="kpi-label">Pendências (${periodLabel})</span>
              <span class="kpi-value num text-amber" style="font-size:1.15rem;">${E.formatBRL(totalPend)}</span>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;">${monthRows}</div>
          <p class="muted" style="font-size:0.82rem;margin:0;">
            ${fromMonth === 8 ? "<strong>Junho e Julho/2026 foram ignorados</strong> conforme solicitado, mantendo apenas vendas e pendências a partir de Agosto/2026. " : ""}Nomes com variações de acento, maiúsculas/minúsculas e letras duplicadas são padronizados automaticamente. Escolha como deseja importar:
          </p>
        `,
        footerHtml: `
          <button class="btn" id="mCancel">Cancelar</button>
          <button class="btn" id="mOnlyClients">Só Clientes (${parsed.customers.length})</button>
          <button class="btn btn-primary" id="mImportAll">✓ Importar Tudo (${periodLabel})</button>
        `,
        onOpen: () => {
          document.getElementById("mCancel").onclick = closeModal;

          const applyClients = () => {
            const existingNames = new Set(E.activeClientes(db).map((c) => c.nome.toLowerCase()));
            let added = 0;
            for (const c of parsed.customers) {
              if (!existingNames.has(c.nome.toLowerCase())) {
                db.clientes.push(c);
                existingNames.add(c.nome.toLowerCase());
                added++;
              }
            }
            return added;
          };

          document.getElementById("mOnlyClients").onclick = async () => {
            const addedC = applyClients();
            closeModal();
            commitChange(false);
            toast(`${addedC} cliente(s) importado(s) para o sistema!`, "success");
            render();
          };

          document.getElementById("mImportAll").onclick = async () => {
            if (fromMonth === 8) {
              E.pruneSalesBefore(db, "2026-08-01");
            }
            const addedC = applyClients();
            const existingIds = new Set((db.vendas || []).map((v) => v.id));
            let addedS = 0;
            for (const s of parsed.sales) {
              if (!existingIds.has(s.id)) {
                db.vendas.push(s);
                existingIds.add(s.id);
                addedS++;
              }
            }
            ui.dashMode = "month";
            ui.dashMonth = "2026-12";
            closeModal();
            commitChange(false);
            toast(`Importados ${addedS} pedidos e ${addedC} clientes! Sincronizando com Google Sheets...`, "success", 4500);
            render();
          };
        }
      });
    } catch (err) {
      closeModal();
      toast("Erro ao ler abas antigas: " + err.message, "error", 6000);
    }
  }

  function openStockBroadcastModal(initialTab = "geral") {
    let tab = initialTab;
    let includeQty = true;

    function renderBroadcast() {
      const { lote, items } = E.getAvailableStockItems(db);
      const generalMsg = E.buildStockBroadcastMessage(db, { includeQty });
      const vips = E.getVipStockSuggestions(db, 12);

      openModal({
        title: "📣 Divulgar Estoque no WhatsApp",
        bodyHtml: `
          <div class="chips-row" style="margin-top:0;margin-bottom:12px;">
            <button type="button" class="chip ${tab === "geral" ? "active" : ""}" id="sbTabGeral">📢 Lista Geral</button>
            <button type="button" class="chip ${tab === "vip" ? "active" : ""}" id="sbTabVip">🌟 Abordagem VIP (${vips.length})</button>
          </div>

          ${!lote ? `
            <div class="empty-state" style="padding:18px;">
              <h3>Nenhum lote semanal ativo</h3>
              <p>Abra um Lote Semanal informando o que você trouxe hoje para gerar automaticamente a lista disponível e as sugestões VIP!</p>
              <button class="btn btn-primary btn-sm" id="sbOpenNewLote">+ Abrir Lote Agora</button>
            </div>
          ` : (tab === "geral" ? `
            <div style="margin-bottom:10px;">
              <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:6px;">
                DISPONÍVEL AGORA EM "${E.escapeHtml(lote.nome.toUpperCase())}"
              </div>
              ${items.length === 0
                ? `<span class="badge badge-red">Estoque esgotado neste lote!</span>`
                : `<div style="display:flex;flex-wrap:wrap;gap:6px;">${items.map((it) => `<span class="stock-pill ${it.disponivel <= 3 ? "low" : ""}">${renderProdThumb(it.produto_id, it.nome, it.emoji, true)} ${E.escapeHtml(it.nome)}: <strong>${it.disponivel}</strong> (${E.formatBRL(it.preco_venda)})</span>`).join("")}</div>`
              }
            </div>

            <label style="display:flex;align-items:center;gap:8px;font-size:0.84rem;font-weight:600;margin-bottom:10px;cursor:pointer;">
              <input type="checkbox" id="sbIncludeQty" ${includeQty ? "checked" : ""} style="width:auto;" />
              Mostrar quantidades restantes no texto (ex: "últimas 3 un.!")
            </label>

            <div class="form-group" style="margin-bottom:0;">
              <label>Texto pronto para grupos, lista de transmissão ou Status</label>
              <textarea id="sbGeneralText" rows="9">${E.escapeHtml(generalMsg)}</textarea>
            </div>
          ` : `
            <p class="muted" style="font-size:0.82rem;margin-top:0;margin-bottom:10px;">
              Baseado no histórico dos <strong>maiores consumidores</strong> e no que ainda tem disponível hoje. Se o favorito acabou, o sistema sugere outro sabor da mesma categoria (Doce/Salgado)!
            </p>
            ${vips.length === 0 ? `
              <div class="empty-state" style="padding:18px;">Ainda não há histórico de vendas suficiente para identificar os maiores consumidores.</div>
            ` : vips.map((v, i) => {
              const badgeCls = v.matchType === "favorite" ? "badge-green" : (v.matchType === "category" ? "badge-blue" : "badge-muted");
              return `
                <div class="vip-card">
                  <div class="vip-card-head">
                    <div>
                      <strong>🌟 #${i + 1} ${E.escapeHtml(v.cliente)}</strong>
                      <div class="muted" style="font-size:0.75rem;">${v.pedidos} pedidos (${E.formatBRL(v.totalGasto)}) • Ama: <strong>${E.escapeHtml(v.favProdName)}</strong> (${E.escapeHtml(v.favCat)})</div>
                    </div>
                    <span class="badge ${badgeCls}">${E.escapeHtml(v.badgeText)}</span>
                  </div>
                  <textarea data-vip-txt="${i}">${E.escapeHtml(v.message)}</textarea>
                  <div style="display:flex;gap:6px;justify-content:flex-end;">
                    <button type="button" class="btn btn-xs" data-vip-copy="${i}">📋 Copiar</button>
                    <button type="button" class="btn btn-xs btn-whatsapp" data-vip-wa="${i}">💬 Enviar WhatsApp</button>
                  </div>
                </div>
              `;
            }).join("")}
          `)}
        `,
        footerHtml: tab === "geral" && lote ? `
          <button class="btn" id="mCancel">Fechar</button>
          <button class="btn" id="sbCopyGeneral">📋 Copiar Texto</button>
          <button class="btn btn-whatsapp" id="sbSendGeneral">💬 Abrir no WhatsApp</button>
        ` : `<button class="btn" id="mCancel">Fechar</button>`,
        onOpen: () => {
          document.getElementById("mCancel").onclick = closeModal;
          document.getElementById("sbTabGeral").onclick = () => { tab = "geral"; renderBroadcast(); };
          document.getElementById("sbTabVip").onclick = () => { tab = "vip"; renderBroadcast(); };

          const openNew = document.getElementById("sbOpenNewLote");
          if (openNew) openNew.onclick = () => { closeModal(); openLoteModal(null); };

          const chkQty = document.getElementById("sbIncludeQty");
          if (chkQty) chkQty.onchange = () => { includeQty = chkQty.checked; renderBroadcast(); };

          const btnCopyGen = document.getElementById("sbCopyGeneral");
          if (btnCopyGen) {
            btnCopyGen.onclick = async () => {
              const txt = document.getElementById("sbGeneralText").value;
              try {
                await navigator.clipboard.writeText(txt);
                toast("Lista copiada!", "success");
              } catch {
                toast("Selecione e copie o texto acima.", "warn");
              }
            };
          }

          const btnSendGen = document.getElementById("sbSendGeneral");
          if (btnSendGen) {
            btnSendGen.onclick = () => {
              const txt = document.getElementById("sbGeneralText").value;
              window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, "_blank", "noopener");
            };
          }

          document.querySelectorAll("[data-vip-copy]").forEach((btn) => {
            btn.onclick = async () => {
              const idx = btn.dataset.vipCopy;
              const ta = document.querySelector(`[data-vip-txt="${idx}"]`);
              if (!ta) return;
              try {
                await navigator.clipboard.writeText(ta.value);
                toast(`Mensagem para ${vips[idx].cliente} copiada!`, "success");
              } catch {
                toast("Selecione e copie o texto manualmente.", "warn");
              }
            };
          });

          document.querySelectorAll("[data-vip-wa]").forEach((btn) => {
            btn.onclick = () => {
              const idx = Number(btn.dataset.vipWa);
              const ta = document.querySelector(`[data-vip-txt="${idx}"]`);
              if (!ta || !vips[idx]) return;
              let phone = String(vips[idx].whatsapp || "").replace(/\D/g, "");
              if (phone && phone.length <= 11 && !phone.startsWith("55")) phone = "55" + phone;
              const url = phone
                ? `https://wa.me/${phone}?text=${encodeURIComponent(ta.value)}`
                : `https://wa.me/?text=${encodeURIComponent(ta.value)}`;
              window.open(url, "_blank", "noopener");
            };
          });
        }
      });
    }

    renderBroadcast();
  }

  function openDailyReportModal(initialDate) {
    let selectedDate = initialDate || E.todayISO();

    function renderReportModal() {
      const rep = E.getDailyReport(db, selectedDate);
      const cfg = S.loadConfig();
      const isSyncedNow = S.isConnected() && !E.isDirty();
      const syncStatusText = isSyncedNow
        ? `✓ Sincronizado na Planilha Google${cfg.lastSyncAt ? ` (${new Date(cfg.lastSyncAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })})` : ""}`
        : (S.isConnected() ? "⏳ Alterações locais aguardando envio — clique em Sincronizar + Backup" : "⚠️ Offline — clique em Sincronizar + Backup para enviar à Planilha Google");
      const waText = E.buildDailyReportWhatsApp(rep, syncStatusText);

      openModal({
        title: `📋 Fechamento & Relatório do Dia`,
        bodyHtml: `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
            <label style="font-size:0.82rem;font-weight:700;color:var(--text-muted);">Data do relatório:</label>
            <input type="date" id="drDateInp" value="${E.escapeHtml(selectedDate)}" style="width:auto;padding:6px 10px;" />
          </div>

          <div style="padding:10px 12px;border-radius:10px;margin-bottom:12px;font-size:0.82rem;font-weight:700;background:${isSyncedNow ? "var(--green-soft)" : "var(--amber-soft)"};color:${isSyncedNow ? "var(--green)" : "var(--amber)"};">
            ${E.escapeHtml(syncStatusText)}
          </div>

          <div class="kpi-grid" style="margin-bottom:12px;">
            <div class="kpi-card" style="padding:10px 12px;">
              <span class="kpi-label">Faturado</span>
              <span class="kpi-value num" style="font-size:1.15rem;">${E.formatBRL(rep.faturado)}</span>
              <span class="kpi-sub">${rep.qtdPedidos} ped. • ${rep.unidades} un.</span>
            </div>
            <div class="kpi-card" style="padding:10px 12px;">
              <span class="kpi-label">Recebido</span>
              <span class="kpi-value num text-green" style="font-size:1.15rem;">${E.formatBRL(rep.recebido)}</span>
              <span class="kpi-sub">PIX ${E.formatBRL(rep.byMethod.PIX)} • Din ${E.formatBRL(rep.byMethod.DINHEIRO)}</span>
            </div>
            <div class="kpi-card" style="padding:10px 12px;">
              <span class="kpi-label">Fiado Hoje</span>
              <span class="kpi-value num ${rep.pendente > 0 ? "text-amber" : ""}" style="font-size:1.15rem;">${E.formatBRL(rep.pendente)}</span>
              <span class="kpi-sub">${rep.pendingList.length} pendente(s)</span>
            </div>
            <div class="kpi-card" style="padding:10px 12px;">
              <span class="kpi-label">Gastos / Lucro</span>
              <span class="kpi-value num ${rep.lucroDia >= 0 ? "text-green" : "text-red"}" style="font-size:1.15rem;">${E.formatBRL(rep.lucroDia)}</span>
              <span class="kpi-sub">Gastos: ${E.formatBRL(rep.gastos)}</span>
            </div>
          </div>

          ${rep.byProduct.length > 0 ? `
            <div style="margin-bottom:10px;">
              <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:5px;">ITENS VENDIDOS NO DIA</div>
              <div style="display:flex;flex-wrap:wrap;gap:6px;">
                ${rep.byProduct.map((p) => `<span class="badge badge-muted">${p.qtd}x ${E.escapeHtml(p.nome)} (${E.formatBRL(p.total)})</span>`).join("")}
              </div>
            </div>
          ` : `<div class="muted" style="text-align:center;padding:8px 0;font-size:0.84rem;">Nenhuma venda registrada em ${E.formatDateBR(selectedDate)}.</div>`}

          ${rep.pendingList.length > 0 ? `
            <div style="margin-bottom:10px;">
              <div style="font-size:0.78rem;font-weight:700;color:var(--amber);margin-bottom:5px;">FIADO DE HOJE</div>
              ${rep.pendingList.map((p) => `<div style="font-size:0.82rem;padding:4px 8px;background:var(--surface-alt);border-radius:7px;margin-bottom:4px;display:flex;justify-content:space-between;"><span><strong>${E.escapeHtml(p.cliente)}</strong> — ${E.escapeHtml(p.itens)}</span><strong class="num text-amber">${E.formatBRL(p.valor)}</strong></div>`).join("")}
            </div>
          ` : ""}

          <div class="form-group" style="margin-bottom:0;">
            <label>Resumo pronto para WhatsApp (comprovante diário)</label>
            <textarea id="drWaText" rows="6">${E.escapeHtml(waText)}</textarea>
          </div>
        `,
        footerHtml: `
          <button class="btn btn-sm" id="drSyncBackup">☁️ Sincronizar + Backup</button>
          <button class="btn btn-sm" id="drPrintPdf">🖨️ PDF</button>
          <button class="btn btn-sm" id="drCopy">📋 Copiar</button>
          <button class="btn btn-whatsapp btn-sm" id="drSendWa">💬 Enviar WhatsApp</button>
        `,
        onOpen: () => {
          document.getElementById("drDateInp").onchange = (e) => {
            selectedDate = e.target.value || E.todayISO();
            renderReportModal();
          };
          document.getElementById("drSyncBackup").onclick = async () => {
            try {
              if (!S.isConnected()) await connectAndSync();
              else await runSync({ silent: false });
              if (S.isConnected()) {
                await S.saveDriveBackup(db);
                toast("Planilha sincronizada e backup salvo no Google Drive! 🛡️", "success", 4000);
              }
              renderReportModal();
            } catch (err) {
              toast(err.message || "Erro ao fazer backup.", "error");
            }
          };
          document.getElementById("drCopy").onclick = async () => {
            try {
              await navigator.clipboard.writeText(document.getElementById("drWaText").value);
              toast("Relatório copiado!", "success");
            } catch {
              toast("Selecione e copie o texto acima.", "warn");
            }
          };
          document.getElementById("drSendWa").onclick = () => {
            const text = document.getElementById("drWaText").value;
            window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
          };
          document.getElementById("drPrintPdf").onclick = () => {
            const win = window.open("", "_blank");
            if (!win) { toast("Permita pop-ups para gerar o PDF do dia.", "warn"); return; }
            const rowsHtml = rep.sales.map((v) => `
              <tr>
                <td>${E.escapeHtml(v.hora || "")}</td>
                <td><strong>${E.escapeHtml(v.cliente)}</strong></td>
                <td>${E.escapeHtml(v.itens_resumo)}</td>
                <td>${E.escapeHtml(v.forma_pgto)} / ${E.escapeHtml(v.status)}</td>
                <td style="text-align:right;">${E.formatBRL(v.valor_total)}</td>
              </tr>
            `).join("");
            win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Relatório ${E.formatDateBR(selectedDate)} — Tortinhas da Ester</title>
              <style>
                body{font-family:Segoe UI,Arial,sans-serif;color:#1c2115;margin:28px;line-height:1.45;}
                h1{color:#3f5221;margin:0 0 4px;font-size:20px;}
                .sub{color:#5b634d;font-size:13px;margin-bottom:18px;}
                .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px;}
                .box{border:1px solid #dce2ce;border-radius:10px;padding:10px 12px;background:#f6f7f2;}
                .lbl{font-size:11px;text-transform:uppercase;color:#5b634d;font-weight:700;}
                .val{font-size:17px;font-weight:800;margin-top:3px;color:#3f5221;}
                table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:10px;}
                th,td{border-bottom:1px solid #dce2ce;padding:7px 8px;text-align:left;}
                th{background:#556b2f;color:#fff;font-size:11px;text-transform:uppercase;}
              </style></head><body>
              <h1>🥧 Tortinhas da Ester — Relatório Diário de Vendas</h1>
              <div class="sub">Data: <strong>${E.formatDateBR(selectedDate)}</strong> • Gerado em ${E.formatDateBR(E.todayISO())} às ${E.nowTimeHM()} • ${E.escapeHtml(syncStatusText)}</div>
              <div class="grid">
                <div class="box"><div class="lbl">Faturado</div><div class="val">${E.formatBRL(rep.faturado)}</div><div>${rep.qtdPedidos} pedidos (${rep.unidades} un.)</div></div>
                <div class="box"><div class="lbl">Recebido</div><div class="val">${E.formatBRL(rep.recebido)}</div><div>PIX ${E.formatBRL(rep.byMethod.PIX)} | Din ${E.formatBRL(rep.byMethod.DINHEIRO)}</div></div>
                <div class="box"><div class="lbl">Fiado Hoje</div><div class="val">${E.formatBRL(rep.pendente)}</div><div>${rep.pendingList.length} pendente(s)</div></div>
                <div class="box"><div class="lbl">Gastos / Lucro</div><div class="val">${E.formatBRL(rep.lucroDia)}</div><div>Gastos: ${E.formatBRL(rep.gastos)}</div></div>
              </div>
              <table><thead><tr><th>Hora</th><th>Cliente</th><th>Itens</th><th>Pgto / Status</th><th style="text-align:right;">Valor</th></tr></thead>
              <tbody>${rowsHtml || '<tr><td colspan="5">Nenhuma venda registrada nesta data.</td></tr>'}</tbody></table>
              </body></html>`);
            win.document.close();
            win.focus();
            setTimeout(() => win.print(), 250);
          };
        }
      });
    }

    renderReportModal();
  }

  function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================
  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    document.getElementById("btnTheme").onclick = toggleTheme;
    document.getElementById("btnGoogleSync").onclick = connectAndSync;
    document.getElementById("modalClose").onclick = closeModal;
    document.getElementById("modalBackdrop").onclick = (e) => {
      if (e.target.id === "modalBackdrop") closeModal();
    };

    document.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });

    // Select latest month with data for dashboard
    const months = E.getAvailableMonths(db);
    if (months.length > 0) ui.dashMonth = months[0];

    render();

    // Auto-sync on startup if Google session was restored from localStorage
    if (S.isConnected()) {
      runSync({ silent: true });
    }

    // Auto-sync when returning to the app on mobile (after camera/gallery or switching apps)
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && S.isConnected() && !syncInFlight) {
        if (E.isDirty() || Date.now() - lastAutoSyncMs > 25000) {
          runSync({ silent: true });
        }
      }
    });
  });
})();
