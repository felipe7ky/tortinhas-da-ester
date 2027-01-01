/**
 * Tortinhas da Ester — Business Logic, Stock, Receivables & Profit Engine
 * Pure client-side engine with zero external dependencies.
 */

const TortinhasEngine = (() => {
  const LOCAL_DB_KEY = "tortinhas_ester_db_v1";
  const DIRTY_KEY = "tortinhas_ester_dirty_v1";

  const EXPENSE_CATEGORIES = [
    { id: "Ingredientes", label: "Ingredientes", emoji: "🥛", color: "#d97706" },
    { id: "Embalagens", label: "Embalagens", emoji: "📦", color: "#2563eb" },
    { id: "Gás/Energia", label: "Gás / Energia", emoji: "🔥", color: "#dc2626" },
    { id: "Transporte", label: "Transporte", emoji: "🚗", color: "#7c3aed" },
    { id: "Equipamentos", label: "Equipamentos / Formas", emoji: "🧁", color: "#0891b2" },
    { id: "Marketing", label: "Marketing / Adesivos", emoji: "✨", color: "#db2777" },
    { id: "Outros", label: "Outros Gastos", emoji: "🧾", color: "#64748b" }
  ];

  const PAYMENT_METHODS = [
    { id: "PIX", label: "PIX", emoji: "❖", color: "#059669" },
    { id: "DINHEIRO", label: "Dinheiro", emoji: "💵", color: "#16a34a" },
    { id: "CARTAO", label: "Cartão", emoji: "💳", color: "#2563eb" },
    { id: "PENDENTE", label: "Fiado / Pendente", emoji: "⏳", color: "#d97706" }
  ];

  const PRODUCT_IMAGES = {
    prod_tortinha_lc: "img/tortinha_leite_cond.jpg",
    prod_salgadinho: "img/salgadinho.jpg",
    prod_lolita: "img/lolita.jpg",
    prod_frango: "img/empada_frango.jpg",
    prod_tortinha_choc: "img/tortinha_chocolate.jpg",
    prod_tortinha_limao: "img/tortinha_limao.jpg"
  };

  function getProductImage(prodOrId, nomeFallback = "") {
    if (typeof prodOrId === "object" && prodOrId && prodOrId.foto) {
      return prodOrId.foto;
    }
    const id = typeof prodOrId === "string" ? prodOrId : (prodOrId && prodOrId.id) || "";
    const nome = (typeof prodOrId === "object" && prodOrId ? prodOrId.nome : nomeFallback) || "";
    if (id && PRODUCT_IMAGES[id]) return PRODUCT_IMAGES[id];
    const n = String(nome).toLowerCase();
    if (n.includes("chocolate") || n.includes("choc")) return PRODUCT_IMAGES.prod_tortinha_choc;
    if (n.includes("lim")) return PRODUCT_IMAGES.prod_tortinha_limao;
    if (n.includes("leite") || n.includes("tortinha")) return PRODUCT_IMAGES.prod_tortinha_lc;
    if (n.includes("salgad")) return PRODUCT_IMAGES.prod_salgadinho;
    if (n.includes("lolita")) return PRODUCT_IMAGES.prod_lolita;
    if (n.includes("frango") || n.includes("empada")) return PRODUCT_IMAGES.prod_frango;
    return "";
  }

  /**
   * Resizes & center-crops any uploaded photo (camera/gallery) to a crisp 280x280 JPEG Data URL
   * small enough (< 35 KB) to sync directly inside Google Sheets across all devices.
   */
  function compressProductPhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith("image/")) {
        reject(new Error("Selecione um arquivo de imagem válido (JPG, PNG, WEBP ou HEIC)."));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Falha ao ler a foto selecionada."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Não foi possível processar esta imagem. Tente formato JPG ou PNG."));
        img.onload = () => {
          const size = 280;
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          // Center square crop
          const minSide = Math.min(img.width, img.height);
          const sx = Math.floor((img.width - minSide) / 2);
          const sy = Math.floor((img.height - minSide) / 2);
          ctx.fillStyle = "#f7f4ee";
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

          let quality = 0.76;
          let dataUrl = canvas.toDataURL("image/jpeg", quality);
          while (dataUrl.length > 36000 && quality > 0.35) {
            quality -= 0.1;
            dataUrl = canvas.toDataURL("image/jpeg", quality);
          }
          if (dataUrl.length > 46000) {
            // Fallback slightly smaller dimension if photo is extremely complex
            canvas.width = 220;
            canvas.height = 220;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 220, 220);
            dataUrl = canvas.toDataURL("image/jpeg", 0.65);
          }
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const DEFAULT_PRODUCTS = [
    { id: "prod_tortinha_lc", nome: "Tortinha Leite Cond.", categoria: "Doce", preco_venda: 4.00, custo_unitario: 1.50, cor: "#6b843b", emoji: "🥧", ativo: true, ordem: 1, updated_at: "2026-01-01T00:00:00.000Z", deleted: false },
    { id: "prod_salgadinho", nome: "Salgadinho", categoria: "Salgado", preco_venda: 3.50, custo_unitario: 1.30, cor: "#9c7a3c", emoji: "🥟", ativo: true, ordem: 2, updated_at: "2026-01-01T00:00:00.000Z", deleted: false },
    { id: "prod_lolita", nome: "Lolita", categoria: "Doce", preco_venda: 3.50, custo_unitario: 1.30, cor: "#a85648", emoji: "🍬", ativo: true, ordem: 3, updated_at: "2026-01-01T00:00:00.000Z", deleted: false },
    { id: "prod_frango", nome: "Empada de Frango", categoria: "Salgado", preco_venda: 5.50, custo_unitario: 2.20, cor: "#556b2f", emoji: "🍗", ativo: true, ordem: 4, updated_at: "2026-01-01T00:00:00.000Z", deleted: false },
    { id: "prod_tortinha_choc", nome: "Tortinha Chocolate", categoria: "Doce", preco_venda: 4.00, custo_unitario: 1.60, cor: "#6d4c3d", emoji: "🍫", ativo: true, ordem: 5, updated_at: "2026-01-01T00:00:00.000Z", deleted: false },
    { id: "prod_tortinha_limao", nome: "Tortinha Limão", categoria: "Doce", preco_venda: 4.00, custo_unitario: 1.50, cor: "#7a9a3d", emoji: "🍋", ativo: true, ordem: 6, updated_at: "2026-01-01T00:00:00.000Z", deleted: false }
  ];

  const DEFAULT_CONFIG = {
    nome_negocio: "Tortinhas da Ester",
    chave_pix: "",
    nome_pix: "Ester Vitoria",
    meta_semanal: "300",
    meta_mensal: "1200",
    lote_ativo_id: "",
    mensagem_cobranca: "Oi {cliente}! Tudo bem? 😊\nPassando só para enviar o resuminho das *Tortinhas da Ester* em aberto:\n\n{detalhes}\n*Total em aberto: {valor}*\n\n❖ Chave PIX: {pix}\n({nome_pix})\n\nQualquer dúvida estou por aqui! Obrigada 💛"
  };

  function createEmptyDb() {
    return {
      vendas: [],
      gastos: [],
      lotes: [],
      clientes: [],
      produtos: DEFAULT_PRODUCTS.map((p) => ({ ...p })),
      pagamentos: [],
      config: { ...DEFAULT_CONFIG },
      configTimestamps: {}
    };
  }

  function loadLocalDb() {
    try {
      const raw = localStorage.getItem(LOCAL_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = createEmptyDb();
        return {
          vendas: Array.isArray(parsed.vendas) ? parsed.vendas : [],
          gastos: Array.isArray(parsed.gastos) ? parsed.gastos : [],
          lotes: Array.isArray(parsed.lotes) ? parsed.lotes : [],
          clientes: Array.isArray(parsed.clientes) ? parsed.clientes : [],
          produtos: Array.isArray(parsed.produtos) && parsed.produtos.length > 0 ? parsed.produtos : base.produtos,
          pagamentos: Array.isArray(parsed.pagamentos) ? parsed.pagamentos : [],
          config: { ...DEFAULT_CONFIG, ...(parsed.config || {}) },
          configTimestamps: parsed.configTimestamps || {}
        };
      }
    } catch {
      // ignore
    }
    return createEmptyDb();
  }

  function saveLocalDb(db, markDirty = true) {
    try {
      localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(db));
      if (markDirty) {
        localStorage.setItem(DIRTY_KEY, String(Date.now()));
      }
    } catch {
      // ignore quota errors
    }
  }

  function clearDirty() {
    try { localStorage.removeItem(DIRTY_KEY); } catch {}
  }

  function isDirty() {
    try { return !!localStorage.getItem(DIRTY_KEY); } catch { return false; }
  }

  // Formatting & Date Utilities
  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function formatBRL(v) {
    const n = Number(v) || 0;
    return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function formatPct(v) {
    return `${(Number(v) || 0).toFixed(1).replace(".", ",")}%`;
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function nowTimeHM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }

  function formatDateBR(iso) {
    if (!iso) return "—";
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return String(iso);
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function formatMonthLabel(ym) {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || "";
    const [y, m] = ym.split("-");
    const names = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    return `${names[Number(m) - 1] || m}/${y}`;
  }

  function daysBetween(isoA, isoB) {
    if (!isoA || !isoB) return 0;
    const a = new Date(isoA + "T12:00:00");
    const b = new Date(isoB + "T12:00:00");
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
    return Math.max(0, Math.round((b - a) / 86400000));
  }

  function uid(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Active filters
  function activeVendas(db) { return (db.vendas || []).filter((x) => !x.deleted); }
  function activeGastos(db) { return (db.gastos || []).filter((x) => !x.deleted); }
  function activeLotes(db) { return (db.lotes || []).filter((x) => !x.deleted); }
  function activeClientes(db) { return (db.clientes || []).filter((x) => !x.deleted); }
  function activeProdutos(db) {
    return (db.produtos || [])
      .filter((x) => !x.deleted)
      .sort((a, b) => (a.ordem || 99) - (b.ordem || 99) || a.nome.localeCompare(b.nome, "pt-BR"));
  }
  function activePagamentos(db) { return (db.pagamentos || []).filter((x) => !x.deleted); }

  function ensureCustomerExists(db, rawName) {
    const nome = String(rawName || "").replace(/\s+/g, " ").trim();
    if (!nome) return null;
    const low = nome.toLowerCase();
    const existing = activeClientes(db).find((c) => c.nome.toLowerCase() === low);
    if (existing) return existing;
    const created = {
      id: uid("cli"),
      nome,
      setor_obs: "",
      whatsapp: "",
      combinado_pgto: "Na hora",
      ativo: true,
      updated_at: new Date().toISOString(),
      deleted: false
    };
    db.clientes.push(created);
    return created;
  }

  function setConfigValue(db, key, val) {
    if (!db.config) db.config = {};
    if (!db.configTimestamps) db.configTimestamps = {};
    db.config[key] = String(val == null ? "" : val);
    db.configTimestamps[key] = new Date().toISOString();
  }

  // =========================================================================
  // SALES OPERATIONS
  // =========================================================================
  function registerSale(db, payload, userLabel = "Local") {
    const nowIso = new Date().toISOString();
    const clienteNome = String(payload.cliente || "").replace(/\s+/g, " ").trim();
    if (!clienteNome) throw new Error("Informe o nome do cliente.");

    const itens = (payload.itens || []).filter((i) => Number(i.qtd) > 0).map((i) => {
      const qtd = Math.round(Number(i.qtd));
      const preco = round2(i.preco_unit);
      return {
        produto_id: i.produto_id,
        nome: i.nome,
        qtd,
        preco_unit: preco,
        subtotal: round2(qtd * preco)
      };
    });

    if (itens.length === 0) throw new Error("Adicione pelo menos 1 produto ao pedido.");

    const qtdTotal = itens.reduce((s, i) => s + i.qtd, 0);
    const bruto = round2(itens.reduce((s, i) => s + i.subtotal, 0));
    const desconto = Math.max(0, round2(payload.desconto || 0));
    const valorTotal = Math.max(0, round2(bruto - desconto));

    const formaPgto = String(payload.forma_pgto || "PIX").toUpperCase();
    let valorPago = 0;
    if (payload.valor_pago != null && payload.valor_pago !== "") {
      valorPago = Math.min(valorTotal, Math.max(0, round2(payload.valor_pago)));
    } else if (formaPgto === "PENDENTE") {
      valorPago = 0;
    } else {
      valorPago = valorTotal;
    }

    const saldoDevedor = round2(Math.max(0, valorTotal - valorPago));
    let status = "PAGO";
    if (saldoDevedor <= 0.005) {
      status = "PAGO";
      valorPago = valorTotal;
    } else if (valorPago > 0.005) {
      status = "PARCIAL";
    } else {
      status = "PENDENTE";
    }

    const dataVenda = payload.data || todayISO();
    const horaVenda = payload.hora || nowTimeHM();
    const clienteObj = ensureCustomerExists(db, clienteNome);
    const canonicalName = clienteObj ? clienteObj.nome : clienteNome;

    const sale = {
      id: uid("vnd"),
      data: dataVenda,
      hora: horaVenda,
      lote_id: payload.lote_id || db.config.lote_ativo_id || "",
      cliente: canonicalName,
      itens,
      itens_resumo: itens.map((i) => `${i.qtd}x ${i.nome}`).join(", "),
      qtd_total: qtdTotal,
      valor_total: valorTotal,
      desconto,
      forma_pgto: formaPgto,
      status,
      valor_pago: valorPago,
      saldo_devedor: saldoDevedor,
      data_pgto: status === "PAGO" ? dataVenda : "",
      forma_pgto_quitacao: valorPago > 0 ? (formaPgto === "PENDENTE" ? "PIX" : formaPgto) : "",
      obs: String(payload.obs || "").trim(),
      registrado_por: userLabel,
      updated_at: nowIso,
      deleted: false
    };

    db.vendas.push(sale);

    if (valorPago > 0) {
      db.pagamentos.push({
        id: uid("pgt"),
        data: dataVenda,
        hora: horaVenda,
        cliente: canonicalName,
        venda_id: sale.id,
        valor: valorPago,
        forma_pgto: formaPgto === "PENDENTE" ? "PIX" : formaPgto,
        obs: status === "PARCIAL" ? "Entrada / pagamento parcial na venda" : "Pagamento no ato da venda",
        registrado_por: userLabel,
        updated_at: nowIso,
        deleted: false
      });
    }

    return sale;
  }

  function updateSale(db, saleId, patch) {
    const s = (db.vendas || []).find((v) => v.id === saleId);
    if (!s) throw new Error("Venda não encontrada.");
    const nowIso = new Date().toISOString();

    if (patch.cliente != null) {
      const c = ensureCustomerExists(db, patch.cliente);
      s.cliente = c ? c.nome : String(patch.cliente).trim();
    }
    if (patch.data != null) s.data = patch.data;
    if (patch.lote_id != null) s.lote_id = patch.lote_id;
    if (patch.obs != null) s.obs = String(patch.obs).trim();

    if (Array.isArray(patch.itens) && patch.itens.length > 0) {
      const itens = patch.itens.filter((i) => Number(i.qtd) > 0).map((i) => ({
        produto_id: i.produto_id,
        nome: i.nome,
        qtd: Math.round(Number(i.qtd)),
        preco_unit: round2(i.preco_unit),
        subtotal: round2(Math.round(Number(i.qtd)) * round2(i.preco_unit))
      }));
      s.itens = itens;
      s.itens_resumo = itens.map((i) => `${i.qtd}x ${i.nome}`).join(", ");
      s.qtd_total = itens.reduce((sum, i) => sum + i.qtd, 0);
      const bruto = round2(itens.reduce((sum, i) => sum + i.subtotal, 0));
      const desc = patch.desconto != null ? Math.max(0, round2(patch.desconto)) : round2(s.desconto || 0);
      s.desconto = desc;
      s.valor_total = Math.max(0, round2(bruto - desc));
    } else if (patch.desconto != null) {
      const bruto = round2((s.itens || []).reduce((sum, i) => sum + round2(i.subtotal), 0)) || round2(s.valor_total + (s.desconto || 0));
      s.desconto = Math.max(0, round2(patch.desconto));
      s.valor_total = Math.max(0, round2(bruto - s.desconto));
    }

    if (patch.forma_pgto != null) s.forma_pgto = String(patch.forma_pgto).toUpperCase();
    if (patch.valor_pago != null) {
      s.valor_pago = Math.min(s.valor_total, Math.max(0, round2(patch.valor_pago)));
    } else if (patch.status === "PAGO") {
      s.valor_pago = s.valor_total;
    } else if (patch.status === "PENDENTE") {
      s.valor_pago = 0;
    }

    s.saldo_devedor = round2(Math.max(0, s.valor_total - s.valor_pago));
    if (s.saldo_devedor <= 0.005) {
      s.status = "PAGO";
      s.valor_pago = s.valor_total;
      s.saldo_devedor = 0;
      if (!s.data_pgto) s.data_pgto = todayISO();
    } else if (s.valor_pago > 0.005) {
      s.status = "PARCIAL";
    } else {
      s.status = "PENDENTE";
      s.data_pgto = "";
    }

    s.updated_at = nowIso;
    return s;
  }

  function softDeleteSale(db, saleId) {
    const s = (db.vendas || []).find((v) => v.id === saleId);
    if (!s) return;
    s.deleted = true;
    s.updated_at = new Date().toISOString();
    // Also soft-delete payments attached directly to this sale
    for (const p of (db.pagamentos || [])) {
      if (p.venda_id === saleId && !p.deleted) {
        p.deleted = true;
        p.updated_at = s.updated_at;
      }
    }
  }

  // =========================================================================
  // RECEIVABLES ("QUEM DEVE") & SETTLEMENTS
  // =========================================================================
  function getDebtors(db) {
    const today = todayISO();
    const cliByName = new Map();
    for (const c of activeClientes(db)) {
      cliByName.set(c.nome.toLowerCase(), c);
    }

    const map = new Map();
    for (const v of activeVendas(db)) {
      const saldo = round2(v.saldo_devedor);
      if (saldo <= 0.005) continue;
      const key = String(v.cliente || "Sem nome").trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          key,
          cliente: v.cliente,
          clienteObj: cliByName.get(key) || null,
          totalDevido: 0,
          qtdPedidos: 0,
          dataMaisAntiga: v.data || today,
          vendas: []
        });
      }
      const entry = map.get(key);
      entry.totalDevido = round2(entry.totalDevido + saldo);
      entry.qtdPedidos += 1;
      if (v.data && v.data < entry.dataMaisAntiga) {
        entry.dataMaisAntiga = v.data;
      }
      entry.vendas.push(v);
    }

    const list = Array.from(map.values()).map((d) => {
      d.vendas.sort((a, b) => (a.data || "").localeCompare(b.data || "") || (a.hora || "").localeCompare(b.hora || ""));
      d.diasAtraso = daysBetween(d.dataMaisAntiga, today);
      return d;
    });

    list.sort((a, b) => b.totalDevido - a.totalDevido || b.diasAtraso - a.diasAtraso);
    return list;
  }

  function settleCustomerDebt(db, { cliente, valor, formaPgto = "PIX", obs = "", userLabel = "Local", saleId = null, dataPgto = null }) {
    const nowIso = new Date().toISOString();
    const payDate = dataPgto || todayISO();
    const payTime = nowTimeHM();
    const method = String(formaPgto || "PIX").toUpperCase();

    const targetSales = activeVendas(db)
      .filter((v) => {
        if (round2(v.saldo_devedor) <= 0.005) return false;
        if (saleId) return v.id === saleId;
        return String(v.cliente || "").trim().toLowerCase() === String(cliente || "").trim().toLowerCase();
      })
      .sort((a, b) => (a.data || "").localeCompare(b.data || "") || (a.hora || "").localeCompare(b.hora || ""));

    if (targetSales.length === 0) {
      throw new Error("Nenhuma pendência em aberto encontrada para este cliente.");
    }

    const totalOpen = round2(targetSales.reduce((s, v) => s + round2(v.saldo_devedor), 0));
    let remaining = valor != null ? Math.min(totalOpen, round2(valor)) : totalOpen;
    if (remaining <= 0) throw new Error("Informe um valor de pagamento maior que zero.");

    const appliedTotal = remaining;
    for (const v of targetSales) {
      if (remaining <= 0.005) break;
      const due = round2(v.saldo_devedor);
      const payHere = Math.min(due, remaining);
      v.valor_pago = round2((v.valor_pago || 0) + payHere);
      v.saldo_devedor = round2(Math.max(0, v.valor_total - v.valor_pago));
      v.forma_pgto_quitacao = method;
      if (v.forma_pgto === "PENDENTE" && v.saldo_devedor <= 0.005) {
        v.forma_pgto = method;
      }
      if (v.saldo_devedor <= 0.005) {
        v.status = "PAGO";
        v.saldo_devedor = 0;
        v.valor_pago = v.valor_total;
        v.data_pgto = payDate;
      } else {
        v.status = "PARCIAL";
      }
      v.updated_at = nowIso;
      remaining = round2(remaining - payHere);
    }

    const payRecord = {
      id: uid("pgt"),
      data: payDate,
      hora: payTime,
      cliente: targetSales[0].cliente,
      venda_id: saleId || "CONSOLIDADO",
      valor: appliedTotal,
      forma_pgto: method,
      obs: obs || (appliedTotal >= totalOpen - 0.005 ? "Quitação total de pendências" : "Abatimento parcial de pendências"),
      registrado_por: userLabel,
      updated_at: nowIso,
      deleted: false
    };
    db.pagamentos.push(payRecord);
    return { appliedTotal, remainingDebt: round2(totalOpen - appliedTotal), payment: payRecord };
  }

  function buildWhatsAppMessage(db, debtor) {
    const cfg = db.config || DEFAULT_CONFIG;
    const tpl = cfg.mensagem_cobranca || DEFAULT_CONFIG.mensagem_cobranca;
    const details = debtor.vendas
      .map((v) => {
        const itemsTxt = v.itens_resumo || `${v.qtd_total} un.`;
        const desc = round2(v.desconto || 0);
        const pago = round2(v.valor_pago || 0);
        const bruto = round2(v.valor_total + desc);
        const parts = [];
        if (desc > 0.005) {
          parts.push(`Subtotal: ${formatBRL(bruto)}`);
          parts.push(`Desconto: -${formatBRL(desc)}`);
          parts.push(`Total: ${formatBRL(v.valor_total)}`);
        } else if (pago > 0.005) {
          parts.push(`Total: ${formatBRL(v.valor_total)}`);
        }
        if (pago > 0.005) {
          parts.push(`Já pago: ${formatBRL(pago)}`);
          parts.push(`Resta: ${formatBRL(v.saldo_devedor)}`);
        }
        if (parts.length > 0) {
          return `• ${formatDateBR(v.data)}: ${itemsTxt} (${parts.join(" | ")})`;
        }
        return `• ${formatDateBR(v.data)}: ${itemsTxt} — ${formatBRL(v.saldo_devedor)}`;
      })
      .join("\n");
    return tpl
      .replace(/\{cliente\}/g, debtor.cliente)
      .replace(/\{valor\}/g, formatBRL(debtor.totalDevido))
      .replace(/\{detalhes\}/g, details)
      .replace(/\{pix\}/g, cfg.chave_pix || "(informar chave PIX nas Configurações)")
      .replace(/\{nome_pix\}/g, cfg.nome_pix || "Ester");
  }

  // =========================================================================
  // BATCHES / WEEKLY STOCK ("LOTES")
  // =========================================================================
  function getActiveLote(db) {
    const lotes = activeLotes(db);
    if (db.config && db.config.lote_ativo_id) {
      const found = lotes.find((l) => l.id === db.config.lote_ativo_id);
      if (found) return found;
    }
    const open = lotes.filter((l) => l.status === "ATIVO").sort((a, b) => (b.data_inicio || "").localeCompare(a.data_inicio || ""));
    return open[0] || null;
  }

  function getLoteMetrics(db, loteId) {
    const lote = activeLotes(db).find((l) => l.id === loteId);
    if (!lote) return null;

    const sales = activeVendas(db).filter((v) => v.lote_id === loteId);
    const expenses = activeGastos(db).filter((g) => g.lote_id === loteId);
    const products = activeProdutos(db);
    const prodById = new Map(products.map((p) => [p.id, p]));

    const soldByProd = {};
    let totalSoldUnits = 0;
    let faturado = 0;
    let recebido = 0;
    let pendente = 0;

    for (const v of sales) {
      faturado = round2(faturado + v.valor_total);
      recebido = round2(recebido + v.valor_pago);
      pendente = round2(pendente + v.saldo_devedor);
      for (const it of (v.itens || [])) {
        soldByProd[it.produto_id] = (soldByProd[it.produto_id] || 0) + (Number(it.qtd) || 0);
        totalSoldUnits += Number(it.qtd) || 0;
      }
    }

    const estoque = lote.estoque || {};
    const allProdIds = new Set([...Object.keys(estoque), ...Object.keys(soldByProd)]);
    const stockRows = [];
    let totalTrouxe = 0;

    for (const pid of allProdIds) {
      const trouxe = Number(estoque[pid] || 0);
      const vendido = Number(soldByProd[pid] || 0);
      if (trouxe <= 0 && vendido <= 0) continue;
      const p = prodById.get(pid);
      totalTrouxe += trouxe;
      stockRows.push({
        produto_id: pid,
        nome: p ? p.nome : pid,
        emoji: p ? p.emoji : "🥧",
        cor: p ? p.cor : "#d97706",
        trouxe,
        vendido,
        disponivel: trouxe - vendido,
        pctVendido: trouxe > 0 ? Math.min(100, (vendido / trouxe) * 100) : 100
      });
    }

    const gastos = round2(expenses.reduce((s, g) => s + g.valor, 0));
    const custoRef = gastos > 0 ? gastos : round2(lote.custo_estimado || 0);
    const lucroCaixa = round2(recebido - custoRef);
    const lucroProjetado = round2(faturado - custoRef);
    const margemPct = faturado > 0 ? (lucroProjetado / faturado) * 100 : 0;

    return {
      lote,
      totalTrouxe,
      totalSoldUnits,
      totalDisponivel: totalTrouxe - totalSoldUnits,
      pctVendidoGeral: totalTrouxe > 0 ? Math.min(100, (totalSoldUnits / totalTrouxe) * 100) : 0,
      stockRows,
      qtdVendas: sales.length,
      faturado,
      recebido,
      pendente,
      gastos,
      custoEstimado: round2(lote.custo_estimado || 0),
      lucroCaixa,
      lucroProjetado,
      margemPct
    };
  }

  // =========================================================================
  // ANALYTICS & DASHBOARD METRICS
  // =========================================================================
  function getAvailableMonths(db) {
    const set = new Set();
    set.add(todayISO().slice(0, 7));
    for (const v of activeVendas(db)) {
      if (v.data && v.data.length >= 7) set.add(v.data.slice(0, 7));
    }
    for (const g of activeGastos(db)) {
      if (g.data && g.data.length >= 7) set.add(g.data.slice(0, 7));
    }
    return Array.from(set).sort().reverse();
  }

  function getPeriodMetrics(db, filter = { mode: "all" }) {
    const today = todayISO();
    const weekAgo = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);

    const matchDate = (iso) => {
      if (!iso) return filter.mode === "all";
      if (filter.mode === "today") return iso === today;
      if (filter.mode === "week") return iso >= weekAgo && iso <= today;
      if (filter.mode === "month") return iso.slice(0, 7) === filter.month;
      if (filter.mode === "range") {
        if (filter.dateFrom && iso < filter.dateFrom) return false;
        if (filter.dateTo && iso > filter.dateTo) return false;
        return true;
      }
      return true;
    };

    const vendas = activeVendas(db).filter((v) => {
      if (filter.mode === "lote") return v.lote_id === filter.loteId;
      return matchDate(v.data);
    });

    const gastos = activeGastos(db).filter((g) => {
      if (filter.mode === "lote") return g.lote_id === filter.loteId;
      return matchDate(g.data);
    });

    let faturado = 0, recebido = 0, pendente = 0, qtdUnidades = 0, custoUnitarioEstimado = 0;
    const byPayment = { PIX: 0, DINHEIRO: 0, CARTAO: 0, PENDENTE: 0 };
    const prodMap = new Map();
    const custMap = new Map();
    const prodCatalog = new Map(activeProdutos(db).map((p) => [p.id, p]));

    for (const v of vendas) {
      faturado = round2(faturado + v.valor_total);
      recebido = round2(recebido + v.valor_pago);
      pendente = round2(pendente + v.saldo_devedor);
      qtdUnidades += Number(v.qtd_total || 0);

      // Breakdown by payment method
      if (v.valor_pago > 0) {
        const m = (v.forma_pgto_quitacao || v.forma_pgto || "PIX").toUpperCase();
        if (m === "DINHEIRO") byPayment.DINHEIRO = round2(byPayment.DINHEIRO + v.valor_pago);
        else if (m === "CARTAO") byPayment.CARTAO = round2(byPayment.CARTAO + v.valor_pago);
        else byPayment.PIX = round2(byPayment.PIX + v.valor_pago);
      }
      if (v.saldo_devedor > 0) {
        byPayment.PENDENTE = round2(byPayment.PENDENTE + v.saldo_devedor);
      }

      // Product aggregation
      for (const it of (v.itens || [])) {
        const key = it.produto_id || it.nome;
        const catProd = prodCatalog.get(it.produto_id);
        if (!prodMap.has(key)) {
          prodMap.set(key, {
            id: key,
            nome: catProd ? catProd.nome : it.nome,
            emoji: catProd ? catProd.emoji : "🥧",
            cor: catProd ? catProd.cor : "#d97706",
            qtd: 0,
            receita: 0
          });
        }
        const pe = prodMap.get(key);
        pe.qtd += Number(it.qtd || 0);
        pe.receita = round2(pe.receita + Number(it.subtotal || 0));
        if (catProd && catProd.custo_unitario) {
          custoUnitarioEstimado = round2(custoUnitarioEstimado + (Number(it.qtd || 0) * catProd.custo_unitario));
        }
      }

      // Customer aggregation
      const ck = String(v.cliente || "").trim().toLowerCase();
      if (ck) {
        if (!custMap.has(ck)) {
          custMap.set(ck, { cliente: v.cliente, pedidos: 0, unidades: 0, total: 0, pendente: 0 });
        }
        const ce = custMap.get(ck);
        ce.pedidos += 1;
        ce.unidades += Number(v.qtd_total || 0);
        ce.total = round2(ce.total + v.valor_total);
        ce.pendente = round2(ce.pendente + v.saldo_devedor);
      }
    }

    const totalGastos = round2(gastos.reduce((s, g) => s + g.valor, 0));
    const expCatMap = new Map();
    for (const g of gastos) {
      const cat = g.categoria || "Outros";
      expCatMap.set(cat, round2((expCatMap.get(cat) || 0) + g.valor));
    }

    const lucroCaixa = round2(recebido - totalGastos);
    const lucroProjetado = round2(faturado - totalGastos);
    const margemPct = faturado > 0 ? (lucroProjetado / faturado) * 100 : 0;
    const ticketMedio = vendas.length > 0 ? round2(faturado / vendas.length) : 0;

    // Monthly series across whole DB for trend chart
    const monthAgg = new Map();
    for (const v of activeVendas(db)) {
      const ym = (v.data || "").slice(0, 7);
      if (!ym) continue;
      if (!monthAgg.has(ym)) monthAgg.set(ym, { ym, faturado: 0, recebido: 0, pendente: 0, gastos: 0, unidades: 0 });
      const m = monthAgg.get(ym);
      m.faturado = round2(m.faturado + v.valor_total);
      m.recebido = round2(m.recebido + v.valor_pago);
      m.pendente = round2(m.pendente + v.saldo_devedor);
      m.unidades += Number(v.qtd_total || 0);
    }
    for (const g of activeGastos(db)) {
      const ym = (g.data || "").slice(0, 7);
      if (!ym) continue;
      if (!monthAgg.has(ym)) monthAgg.set(ym, { ym, faturado: 0, recebido: 0, pendente: 0, gastos: 0, unidades: 0 });
      monthAgg.get(ym).gastos = round2(monthAgg.get(ym).gastos + g.valor);
    }
    const monthlySeries = Array.from(monthAgg.values())
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .slice(-8)
      .map((m) => ({ ...m, lucro: round2(m.faturado - m.gastos) }));

    return {
      qtdVendas: vendas.length,
      qtdUnidades,
      faturado,
      recebido,
      pendente,
      gastos: totalGastos,
      custoUnitarioEstimado,
      lucroCaixa,
      lucroProjetado,
      margemPct,
      ticketMedio,
      byPayment,
      byProduct: Array.from(prodMap.values()).sort((a, b) => b.receita - a.receita),
      topCustomers: Array.from(custMap.values()).sort((a, b) => b.total - a.total),
      byExpenseCategory: Array.from(expCatMap.entries())
        .map(([categoria, valor]) => ({ categoria, valor }))
        .sort((a, b) => b.valor - a.valor),
      monthlySeries
    };
  }

  function countSalesBefore(db, cutoffIso = "2026-08-01") {
    return activeVendas(db).filter((v) => v.data && v.data < cutoffIso).length;
  }

  function pruneSalesBefore(db, cutoffIso = "2026-08-01") {
    const nowIso = new Date().toISOString();
    let removed = 0;
    const removedIds = new Set();
    for (const v of (db.vendas || [])) {
      if (!v.deleted && v.data && v.data < cutoffIso) {
        v.deleted = true;
        v.updated_at = nowIso;
        removedIds.add(v.id);
        removed++;
      }
    }
    for (const p of (db.pagamentos || [])) {
      if (!p.deleted && ((p.data && p.data < cutoffIso) || removedIds.has(p.venda_id))) {
        p.deleted = true;
        p.updated_at = nowIso;
      }
    }
    return removed;
  }

  // Merge duplicate customer into another
  function mergeCustomers(db, sourceName, targetName) {
    const srcLow = String(sourceName || "").trim().toLowerCase();
    const tgtClean = String(targetName || "").trim();
    if (!srcLow || !tgtClean || srcLow === tgtClean.toLowerCase()) return 0;

    const nowIso = new Date().toISOString();
    let count = 0;
    for (const v of (db.vendas || [])) {
      if (!v.deleted && String(v.cliente || "").trim().toLowerCase() === srcLow) {
        v.cliente = tgtClean;
        v.updated_at = nowIso;
        count++;
      }
    }
    for (const p of (db.pagamentos || [])) {
      if (!p.deleted && String(p.cliente || "").trim().toLowerCase() === srcLow) {
        p.cliente = tgtClean;
        p.updated_at = nowIso;
      }
    }
    for (const c of (db.clientes || [])) {
      if (!c.deleted && String(c.nome || "").trim().toLowerCase() === srcLow) {
        c.deleted = true;
        c.updated_at = nowIso;
      }
    }
    ensureCustomerExists(db, tgtClean);
    return count;
  }

  function getDailyReport(db, dateIso) {
    const targetDate = dateIso || todayISO();
    const sales = activeVendas(db)
      .filter((v) => v.data === targetDate)
      .sort((a, b) => (a.hora || "").localeCompare(b.hora || ""));
    const expenses = activeGastos(db).filter((g) => g.data === targetDate);
    const settlements = activePagamentos(db).filter((p) => p.data === targetDate && p.venda_id === "CONSOLIDADO");

    let faturado = 0, recebido = 0, pendente = 0, unidades = 0;
    const byMethod = { PIX: 0, DINHEIRO: 0, CARTAO: 0 };
    const prodMap = new Map();
    const pendingList = [];

    for (const v of sales) {
      faturado = round2(faturado + v.valor_total);
      recebido = round2(recebido + v.valor_pago);
      pendente = round2(pendente + v.saldo_devedor);
      unidades += Number(v.qtd_total || 0);

      if (v.valor_pago > 0) {
        const m = (v.forma_pgto_quitacao || v.forma_pgto || "PIX").toUpperCase();
        if (m === "DINHEIRO") byMethod.DINHEIRO = round2(byMethod.DINHEIRO + v.valor_pago);
        else if (m === "CARTAO") byMethod.CARTAO = round2(byMethod.CARTAO + v.valor_pago);
        else byMethod.PIX = round2(byMethod.PIX + v.valor_pago);
      }
      if (v.saldo_devedor > 0.005) {
        pendingList.push({ cliente: v.cliente, valor: v.saldo_devedor, itens: v.itens_resumo });
      }
      for (const it of (v.itens || [])) {
        const k = it.nome || it.produto_id;
        if (!prodMap.has(k)) prodMap.set(k, { nome: k, qtd: 0, total: 0 });
        const pe = prodMap.get(k);
        pe.qtd += Number(it.qtd || 0);
        pe.total = round2(pe.total + Number(it.subtotal || 0));
      }
    }

    const quitacoesAnteriores = round2(settlements.reduce((s, p) => s + p.valor, 0));
    const gastos = round2(expenses.reduce((s, g) => s + g.valor, 0));
    const lucroDia = round2(faturado - gastos);

    return {
      date: targetDate,
      sales,
      expenses,
      settlements,
      qtdPedidos: sales.length,
      unidades,
      faturado,
      recebido,
      pendente,
      quitacoesAnteriores,
      gastos,
      lucroDia,
      byMethod,
      byProduct: Array.from(prodMap.values()).sort((a, b) => b.qtd - a.qtd),
      pendingList
    };
  }

  function buildDailyReportWhatsApp(report, syncLabel = "") {
    const lines = [
      `🥧 *RELATÓRIO DO DIA — TORTINHAS DA ESTER*`,
      `📅 Data: *${formatDateBR(report.date)}*`,
      ``,
      `📊 *RESUMO FINANCEIRO*`,
      `• Pedidos: *${report.qtdPedidos}* (${report.unidades} unidades)`,
      `• Faturado hoje: *${formatBRL(report.faturado)}*`,
      `• Recebido hoje: *${formatBRL(report.recebido)}*`,
      `   ❖ PIX: ${formatBRL(report.byMethod.PIX)}`,
      `   💵 Dinheiro: ${formatBRL(report.byMethod.DINHEIRO)}`,
      ...(report.byMethod.CARTAO > 0 ? [`   💳 Cartão: ${formatBRL(report.byMethod.CARTAO)}`] : []),
      `• A receber (Fiado hoje): *${formatBRL(report.pendente)}*`,
      ...(report.quitacoesAnteriores > 0 ? [`• Quitações de fiados antigos recebidas hoje: *${formatBRL(report.quitacoesAnteriores)}*`] : []),
      ...(report.gastos > 0 ? [`• Gastos hoje: *${formatBRL(report.gastos)}*`, `• Lucro do dia: *${formatBRL(report.lucroDia)}*`] : [])
    ];

    if (report.byProduct.length > 0) {
      lines.push(``, `🧁 *ITENS VENDIDOS*`);
      for (const p of report.byProduct) {
        lines.push(`• ${p.qtd}x ${p.nome} (${formatBRL(p.total)})`);
      }
    }

    if (report.pendingList.length > 0) {
      lines.push(``, `⏳ *FIADO REGISTRADO HOJE*`);
      for (const pend of report.pendingList) {
        lines.push(`• ${pend.cliente}: ${formatBRL(pend.valor)} (${pend.itens})`);
      }
    }

    if (syncLabel) {
      lines.push(``, `☁️ Status nuvem: ${syncLabel}`);
    }
    return lines.join("\n");
  }

  // =========================================================================
  // SMART STOCK BROADCAST & VIP PERSONALIZED OUTREACH
  // =========================================================================
  function inferProductCategory(prodObj, nomeFallback = "") {
    if (prodObj && prodObj.categoria) return prodObj.categoria;
    const n = String((prodObj && prodObj.nome) || nomeFallback || "").toLowerCase();
    if (n.includes("frango") || n.includes("empada") || n.includes("salgad")) return "Salgado";
    return "Doce";
  }

  function getAvailableStockItems(db) {
    const activeLote = getActiveLote(db);
    if (!activeLote) return { lote: null, items: [] };
    const lm = getLoteMetrics(db, activeLote.id);
    if (!lm) return { lote: activeLote, items: [] };
    const prodCatalog = new Map(activeProdutos(db).map((p) => [p.id, p]));

    const items = lm.stockRows
      .filter((r) => r.disponivel > 0)
      .map((r) => {
        const p = prodCatalog.get(r.produto_id);
        return {
          ...r,
          preco_venda: p ? p.preco_venda : 0,
          categoria: inferProductCategory(p, r.nome),
          produtoObj: p || null
        };
      })
      .sort((a, b) => b.disponivel - a.disponivel);

    return { lote: activeLote, items };
  }

  function buildStockBroadcastMessage(db, { includeQty = true } = {}) {
    const { lote, items } = getAvailableStockItems(db);
    if (!lote) {
      return "Oi pessoal! 😊 Passando para avisar das delícias *Caseirinhos Efélix* disponíveis hoje! Me chama aqui para garantir o seu 💛";
    }
    if (items.length === 0) {
      return "Oi pessoal! 😊 Todas as unidades deste lote já esgotaram hoje! Em breve trago fornada nova dos *Caseirinhos Efélix* 💛";
    }

    const doces = items.filter((i) => i.categoria === "Doce");
    const salgados = items.filter((i) => i.categoria === "Salgado");
    const outros = items.filter((i) => i.categoria !== "Doce" && i.categoria !== "Salgado");

    const fmtLine = (it) => {
      const qtyTxt = includeQty
        ? (it.disponivel <= 3 ? ` _(últimas ${it.disponivel} un.!)_` : ` _(${it.disponivel} disp.)_`)
        : "";
      const priceTxt = it.preco_venda > 0 ? ` — *${formatBRL(it.preco_venda)}*` : "";
      return `• ${it.nome}${priceTxt}${qtyTxt}`;
    };

    const lines = [
      `Oi pessoal! Tudo bem? 😊`,
      `Ainda temos delícias fresquinhas dos *Caseirinhos Efélix* disponíveis hoje:`,
      ``
    ];

    if (doces.length > 0) {
      lines.push(`✨ *DOCES*`);
      doces.forEach((it) => lines.push(fmtLine(it)));
      lines.push(``);
    }
    if (salgados.length > 0) {
      lines.push(`✨ *SALGADOS*`);
      salgados.forEach((it) => lines.push(fmtLine(it)));
      lines.push(``);
    }
    if (outros.length > 0) {
      lines.push(`✨ *OUTROS*`);
      outros.forEach((it) => lines.push(fmtLine(it)));
      lines.push(``);
    }

    lines.push(`Quem quiser garantir o seu, é só me responder aqui antes que acabe! 💛`);
    return lines.join("\n");
  }

  function getVipStockSuggestions(db, limit = 12) {
    const { lote, items: availItems } = getAvailableStockItems(db);
    const prodCatalog = new Map(activeProdutos(db).map((p) => [p.id, p]));
    const cliByLow = new Map(activeClientes(db).map((c) => [c.nome.toLowerCase(), c]));

    const custStats = new Map();
    for (const v of activeVendas(db)) {
      const name = String(v.cliente || "").trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!custStats.has(key)) {
        custStats.set(key, {
          cliente: name,
          clienteObj: cliByLow.get(key) || null,
          pedidos: 0,
          totalGasto: 0,
          totalUnidades: 0,
          prodCounts: new Map(), // prodKey -> { id, nome, categoria, qtd }
          catCounts: new Map()   // categoria -> qtd
        });
      }
      const st = custStats.get(key);
      st.pedidos += 1;
      st.totalGasto = round2(st.totalGasto + v.valor_total);
      st.totalUnidades += Number(v.qtd_total || 0);

      for (const it of (v.itens || [])) {
        const pid = it.produto_id || it.nome;
        const pObj = prodCatalog.get(it.produto_id);
        const pName = pObj ? pObj.nome : it.nome;
        const cat = inferProductCategory(pObj, pName);
        const q = Number(it.qtd || 0);
        if (!st.prodCounts.has(pid)) {
          st.prodCounts.set(pid, { id: pid, nome: pName, categoria: cat, qtd: 0 });
        }
        st.prodCounts.get(pid).qtd += q;
        st.catCounts.set(cat, (st.catCounts.get(cat) || 0) + q);
      }
    }

    const ranked = Array.from(custStats.values())
      .sort((a, b) => b.totalGasto - a.totalGasto || b.pedidos - a.pedidos)
      .slice(0, limit);

    return ranked.map((st) => {
      const sortedProds = Array.from(st.prodCounts.values()).sort((a, b) => b.qtd - a.qtd);
      const favProd = sortedProds[0] || null;
      const sortedCats = Array.from(st.catCounts.entries()).sort((a, b) => b[1] - a[1]);
      const favCat = sortedCats[0] ? sortedCats[0][0] : "Doce";
      const firstName = st.cliente.split(" ")[0];

      // Match against available stock
      const exactMatch = favProd
        ? availItems.find((a) => a.produto_id === favProd.id || a.nome.toLowerCase() === favProd.nome.toLowerCase())
        : null;
      const sameCatMatches = availItems.filter((a) => a.categoria === favCat);
      const otherMatches = availItems.filter((a) => !exactMatch || a.produto_id !== exactMatch.produto_id);

      let matchType = "none";
      let highlightItem = null;
      let badgeText = "Sem estoque no lote";
      let message = "";

      if (availItems.length === 0) {
        matchType = "none";
        message = `Oi ${firstName}! Tudo bem? 😊 Passando só pra avisar que a fornada de hoje acabou, mas na próxima já reservo o seu favorito! 💛`;
      } else if (exactMatch) {
        matchType = "favorite";
        highlightItem = exactMatch;
        badgeText = `Tem favorito: ${exactMatch.nome} (${exactMatch.disponivel} rest.)`;
        const extras = otherMatches.slice(0, 3).map((x) => `${x.nome} (${formatBRL(x.preco_venda)})`).join(", ");
        message =
          `Oi ${firstName}! Tudo bem? 😊\n` +
          `Lembrei de você porque ainda tenho *${exactMatch.nome}* fresquinha disponível hoje (${formatBRL(exactMatch.preco_venda)} — restam ${exactMatch.disponivel} un.)!\n` +
          (extras ? `Também temos: ${extras}.\n` : "") +
          `Quer que eu já deixe separadinho pra você? 💛`;
      } else if (sameCatMatches.length > 0) {
        matchType = "category";
        highlightItem = sameCatMatches[0];
        const catAdj = favCat === "Doce" ? "docinho" : "salgadinho";
        badgeText = `Substituto ${favCat}: ${highlightItem.nome} (${highlightItem.disponivel} rest.)`;
        const listSame = sameCatMatches.map((x) => `• ${x.nome} — ${formatBRL(x.preco_venda)} (${x.disponivel} rest.)`).join("\n");
        message =
          `Oi ${firstName}! Tudo bem? 😊\n` +
          `Hoje ${favProd ? `a *${favProd.nome}* acabou` : "o seu favorito acabou"}, mas como sei que você adora um ${catAdj}, ainda tenho essas opções maravilhosas disponíveis:\n\n` +
          `${listSame}\n\n` +
          `Quer que eu separe pra você experimentar? 💛`;
      } else {
        matchType = "other";
        highlightItem = availItems[0];
        badgeText = `Outras opções disponíveis (${availItems.length})`;
        const listAll = availItems.map((x) => `• ${x.nome} — ${formatBRL(x.preco_venda)} (${x.disponivel} rest.)`).join("\n");
        message =
          `Oi ${firstName}! Tudo bem? 😊\n` +
          `Ainda tenho algumas delícias disponíveis hoje:\n\n${listAll}\n\n` +
          `Quer que eu deixe algum separado pra você? 💛`;
      }

      return {
        cliente: st.cliente,
        whatsapp: (st.clienteObj && st.clienteObj.whatsapp) || "",
        pedidos: st.pedidos,
        totalGasto: st.totalGasto,
        totalUnidades: st.totalUnidades,
        favProdName: favProd ? favProd.nome : "Variados",
        favProdQtd: favProd ? favProd.qtd : 0,
        favCat,
        matchType,
        highlightItem,
        badgeText,
        message
      };
    });
  }

  function exportSalesCsv(vendas) {
    const headers = ["Data", "Hora", "Cliente", "Itens", "Qtd", "Valor Total", "Desconto", "Forma Pgto", "Status", "Valor Pago", "Saldo Devedor", "Data Pgto", "Observações", "Registrado Por"];
    const esc = (v) => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const lines = [headers.map(esc).join(";")];
    for (const v of vendas) {
      lines.push([
        formatDateBR(v.data), v.hora || "", v.cliente, v.itens_resumo, v.qtd_total,
        String(round2(v.valor_total)).replace(".", ","),
        String(round2(v.desconto || 0)).replace(".", ","),
        v.forma_pgto, v.status,
        String(round2(v.valor_pago)).replace(".", ","),
        String(round2(v.saldo_devedor)).replace(".", ","),
        v.data_pgto ? formatDateBR(v.data_pgto) : "",
        v.obs || "", v.registrado_por || ""
      ].map(esc).join(";"));
    }
    return "\uFEFF" + lines.join("\r\n");
  }

  return {
    EXPENSE_CATEGORIES,
    PAYMENT_METHODS,
    PRODUCT_IMAGES,
    getProductImage,
    compressProductPhoto,
    DEFAULT_PRODUCTS,
    DEFAULT_CONFIG,
    createEmptyDb,
    loadLocalDb,
    saveLocalDb,
    clearDirty,
    isDirty,
    round2,
    formatBRL,
    formatPct,
    todayISO,
    nowTimeHM,
    formatDateBR,
    formatMonthLabel,
    daysBetween,
    uid,
    escapeHtml,
    activeVendas,
    activeGastos,
    activeLotes,
    activeClientes,
    activeProdutos,
    activePagamentos,
    ensureCustomerExists,
    setConfigValue,
    registerSale,
    updateSale,
    softDeleteSale,
    getDebtors,
    settleCustomerDebt,
    buildWhatsAppMessage,
    getActiveLote,
    getLoteMetrics,
    getAvailableMonths,
    getPeriodMetrics,
    countSalesBefore,
    pruneSalesBefore,
    mergeCustomers,
    getDailyReport,
    buildDailyReportWhatsApp,
    getAvailableStockItems,
    buildStockBroadcastMessage,
    getVipStockSuggestions,
    exportSalesCsv
  };
})();
