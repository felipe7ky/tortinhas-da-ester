/**
 * Tortinhas da Ester — Google Sheets + Google Drive Sync Module
 *
 * - Client-side OAuth2 via Google Identity Services (GIS)
 * - Scopes:
 *     - https://www.googleapis.com/auth/spreadsheets  (read/write shared native Google Sheet)
 *     - https://www.googleapis.com/auth/drive.file    (optional private JSON backup in Drive)
 *     - https://www.googleapis.com/auth/userinfo.email
 *     - https://www.googleapis.com/auth/userinfo.profile
 * - NEVER modifies any legacy sheet (VENDAS JUNHO..VENDAS DEZEMBRO).
 * - Creates & manages only dedicated SYS_* tabs inside the connected spreadsheet.
 */

const SheetsSync = (() => {
  const SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive.file",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile"
  ].join(" ");

  const CFG_KEY = "tortinhas_ester_sync_cfg_v1";
  const TOKEN_KEY = "tortinhas_ester_token_v1";
  const BACKUP_FILE_NAME = "tortinhas-da-ester-backup.json";

  const SCHEMAS = {
    SYS_Vendas: [
      "id", "data", "hora", "lote_id", "cliente", "itens_json", "itens_resumo",
      "qtd_total", "valor_total", "desconto", "forma_pgto", "status",
      "valor_pago", "saldo_devedor", "data_pgto", "forma_pgto_quitacao",
      "obs", "registrado_por", "updated_at", "deleted"
    ],
    SYS_Gastos: [
      "id", "data", "lote_id", "categoria", "descricao", "fornecedor",
      "valor", "forma_pgto", "obs", "registrado_por", "updated_at", "deleted"
    ],
    SYS_Lotes: [
      "id", "nome", "data_inicio", "data_fim", "status", "estoque_json",
      "custo_estimado", "obs", "updated_at", "deleted"
    ],
    SYS_Clientes: [
      "id", "nome", "setor_obs", "whatsapp", "combinado_pgto", "ativo",
      "updated_at", "deleted"
    ],
    SYS_Produtos: [
      "id", "nome", "categoria", "preco_venda", "custo_unitario", "cor",
      "emoji", "ativo", "ordem", "updated_at", "deleted", "foto"
    ],
    SYS_Pagamentos: [
      "id", "data", "hora", "cliente", "venda_id", "valor", "forma_pgto",
      "obs", "registrado_por", "updated_at", "deleted"
    ],
    SYS_Config: [
      "chave", "valor", "updated_at"
    ]
  };

  const SUMMARY_SHEET = "SYS_Resumo";

  let tokenClient = null;
  let accessToken = null;
  let tokenExpiresAt = 0;
  let gisLoaded = false;
  let currentUser = null;

  function restoreSession() {
    try {
      const raw = localStorage.getItem(TOKEN_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.accessToken && Number(parsed.tokenExpiresAt) > Date.now() + 30000) {
        accessToken = parsed.accessToken;
        tokenExpiresAt = Number(parsed.tokenExpiresAt);
        currentUser = parsed.currentUser || null;
        return true;
      }
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
    return false;
  }

  function persistSession() {
    try {
      if (accessToken && tokenExpiresAt > Date.now() + 30000) {
        localStorage.setItem(TOKEN_KEY, JSON.stringify({
          accessToken,
          tokenExpiresAt,
          currentUser
        }));
      } else {
        localStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      // ignore
    }
  }

  restoreSession();

  function loadConfig() {
    const pre = window.__TORTINHAS_CONFIG__ || {};
    try {
      const raw = localStorage.getItem(CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          clientId: (parsed.clientId || pre.googleClientId || "").trim(),
          spreadsheetId: (parsed.spreadsheetId || pre.defaultSpreadsheetId || "").trim(),
          spreadsheetTitle: parsed.spreadsheetTitle || pre.defaultSpreadsheetName || "CLIENTES - ESTER",
          backupFileId: parsed.backupFileId || null,
          lastSyncAt: parsed.lastSyncAt || null,
          lastUserEmail: parsed.lastUserEmail || "",
          lastUserName: parsed.lastUserName || ""
        };
      }
    } catch {
      // ignore storage errors
    }
    return {
      clientId: (pre.googleClientId || "").trim(),
      spreadsheetId: (pre.defaultSpreadsheetId || "").trim(),
      spreadsheetTitle: pre.defaultSpreadsheetName || "CLIENTES - ESTER",
      backupFileId: null,
      lastSyncAt: null,
      lastUserEmail: "",
      lastUserName: ""
    };
  }

  function saveConfig(patch) {
    const cur = loadConfig();
    const next = { ...cur, ...patch };
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    return next;
  }

  function extractSpreadsheetId(input) {
    const str = String(input || "").trim();
    const m = str.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return m ? m[1] : str;
  }

  function isConnected() {
    return !!accessToken && Date.now() < tokenExpiresAt - 20000;
  }

  function getUser() {
    return currentUser;
  }

  function ensureGisScript() {
    return new Promise((resolve, reject) => {
      if (window.google && window.google.accounts && window.google.accounts.oauth2) {
        gisLoaded = true;
        resolve();
        return;
      }
      if (gisLoaded) {
        resolve();
        return;
      }
      const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener("load", () => { gisLoaded = true; resolve(); });
        existing.addEventListener("error", () => reject(new Error("Falha ao carregar login Google.")));
        return;
      }
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = () => { gisLoaded = true; resolve(); };
      s.onerror = () => reject(new Error("Sem internet para carregar Google Identity Services."));
      document.head.appendChild(s);
    });
  }

  async function fetchUserProfile() {
    try {
      const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (res.ok) {
        const u = await res.json();
        currentUser = {
          email: u.email || "",
          name: u.name || u.given_name || u.email || "Usuário",
          picture: u.picture || ""
        };
        saveConfig({ lastUserEmail: currentUser.email, lastUserName: currentUser.name });
        persistSession();
        return currentUser;
      }
    } catch {
      // non-fatal
    }
    return currentUser;
  }

  async function signIn({ interactive = true } = {}) {
    const cfg = loadConfig();
    if (!cfg.clientId) {
      throw new Error("Client ID do Google não configurado em Configurações.");
    }
    await ensureGisScript();

    await new Promise((resolve, reject) => {
      tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: cfg.clientId,
        scope: SCOPES,
        callback: (resp) => {
          if (resp.error) {
            if (resp.error === "access_denied") {
              reject(new Error("Acesso negado pelo Google. Verifique se o e-mail está na lista de 'Usuários de teste' no Google Cloud Console."));
            } else {
              reject(new Error(resp.error_description || resp.error));
            }
            return;
          }
          accessToken = resp.access_token;
          tokenExpiresAt = Date.now() + Number(resp.expires_in || 3600) * 1000;
          persistSession();
          resolve(accessToken);
        },
        error_callback: (err) => {
          reject(new Error((err && err.message) || "Login cancelado ou pop-up bloqueado pelo navegador."));
        }
      });

      tokenClient.requestAccessToken({ prompt: interactive ? "consent" : "" });
    });

    await fetchUserProfile();
    return currentUser;
  }

  function signOut() {
    if (accessToken && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(accessToken);
      } catch {
        // ignore
      }
    }
    accessToken = null;
    tokenExpiresAt = 0;
    currentUser = null;
    persistSession();
  }

  async function apiFetch(url, options = {}) {
    if (!isConnected()) {
      throw new Error("Sessão Google expirada. Clique em 'Conectar Google'.");
    }
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      ...(options.headers || {})
    };
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      accessToken = null;
      tokenExpiresAt = 0;
      persistSession();
      throw new Error("Sessão Google expirada. Faça login novamente.");
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      if (res.status === 403 && (txt.includes("sheets.googleapis.com") || txt.includes("SERVICE_DISABLED") || txt.includes("has not been used"))) {
        throw new Error("A Google Sheets API ainda não está ativada no seu projeto Google Cloud. Ative 'Google Sheets API' em console.cloud.google.com/apis/library/sheets.googleapis.com e tente novamente.");
      }
      if (res.status === 403 && txt.includes("PERMISSION_DENIED")) {
        throw new Error("Sua conta Google não tem permissão de Editor nesta planilha. Compartilhe a planilha como Editor com este e-mail.");
      }
      if (res.status === 404) {
        throw new Error("Planilha não encontrada. Confira o ID da planilha nas Configurações.");
      }
      throw new Error(`Erro Google API (${res.status}): ${txt.slice(0, 220)}`);
    }
    return res;
  }

  async function getSpreadsheetMeta(spreadsheetId) {
    const id = spreadsheetId || loadConfig().spreadsheetId;
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}?fields=spreadsheetId,properties.title,sheets(properties(sheetId,title,index,gridProperties))`;
    const res = await apiFetch(url);
    const meta = await res.json();
    if (meta && meta.properties && meta.properties.title) {
      saveConfig({ spreadsheetTitle: meta.properties.title });
    }
    return meta;
  }

  /**
   * Ensures all SYS_* tabs exist inside the spreadsheet.
   * NEVER touches any non-SYS_* tab (such as VENDAS JUNHO..VENDAS DEZEMBRO).
   */
  async function ensureSystemTabs(spreadsheetId) {
    const id = spreadsheetId || loadConfig().spreadsheetId;
    const meta = await getSpreadsheetMeta(id);
    const existing = new Map((meta.sheets || []).map((s) => [s.properties.title, s.properties.sheetId]));

    const tabsNeeded = [...Object.keys(SCHEMAS), SUMMARY_SHEET];
    const missing = tabsNeeded.filter((t) => !existing.has(t));

    if (missing.length > 0) {
      const requests = missing.map((title) => ({
        addSheet: {
          properties: {
            title,
            tabColorStyle: title === SUMMARY_SHEET
              ? { rgbColor: { red: 0.33, green: 0.42, blue: 0.18 } }
              : { rgbColor: { red: 0.42, green: 0.52, blue: 0.24 } },
            gridProperties: { frozenRowCount: 1 }
          }
        }
      }));

      const res = await apiFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}:batchUpdate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requests })
      });
      const updated = await res.json();
      for (const reply of (updated.replies || [])) {
        if (reply.addSheet && reply.addSheet.properties) {
          existing.set(reply.addSheet.properties.title, reply.addSheet.properties.sheetId);
        }
      }

      // Write headers for newly created data tabs
      const headerData = [];
      for (const title of missing) {
        if (SCHEMAS[title]) {
          headerData.push({
            range: `'${title}'!A1`,
            values: [SCHEMAS[title]]
          });
        }
      }
      if (headerData.length > 0) {
        await apiFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchUpdate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            valueInputOption: "USER_ENTERED",
            data: headerData
          })
        });
      }

      // Format headers & initialize SYS_Resumo formulas
      const fmtRequests = [];
      for (const title of missing) {
        const sid = existing.get(title);
        if (sid == null) continue;
        if (SCHEMAS[title]) {
          fmtRequests.push({
            repeatCell: {
              range: { sheetId: sid, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: SCHEMAS[title].length },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.33, green: 0.42, blue: 0.18 },
                  textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } }
                }
              },
              fields: "userEnteredFormat(backgroundColor,textFormat)"
            }
          });
        }
      }
      if (fmtRequests.length > 0) {
        await apiFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}:batchUpdate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ requests: fmtRequests })
        }).catch(() => {});
      }

      if (missing.includes(SUMMARY_SHEET)) {
        await writeSummaryDashboard(id, existing.get(SUMMARY_SHEET)).catch(() => {});
      }
    }

    return { meta, sheetMap: existing, createdTabs: missing };
  }

  async function writeSummaryDashboard(spreadsheetId, summarySheetId) {
    const rows = [
      ["TORTINHAS DA ESTER — PAINEL AUTOMÁTICO (NÃO EDITAR FÓRMULAS)", "", "", ""],
      ["Indicador Geral", "Valor", "Detalhes", ""],
      ["Total Faturado (Vendas Ativas)", '=SUMIFS(SYS_Vendas!I2:I,SYS_Vendas!T2:T,"<>TRUE")', "Soma de todas as vendas não excluídas", ""],
      ["Total Recebido (Caixa)", '=SUMIFS(SYS_Vendas!M2:M,SYS_Vendas!T2:T,"<>TRUE")', "PIX + Dinheiro + Cartão + Quitações", ""],
      ["Total a Receber (Fiado / Pendente)", '=SUMIFS(SYS_Vendas!N2:N,SYS_Vendas!T2:T,"<>TRUE")', "Saldo em aberto de clientes", ""],
      ["Total de Gastos / Insumos", '=SUMIFS(SYS_Gastos!G2:G,SYS_Gastos!L2:L,"<>TRUE")', "Ingredientes, embalagens, gás, transporte", ""],
      ["Lucro Líquido (Caixa - Gastos)", "=B4-B6", "Dinheiro efetivamente em caixa menos gastos", ""],
      ["Lucro Projetado (Faturado - Gastos)", "=B3-B6", "Considerando recebimento de todos os pendentes", ""],
      ["Margem de Lucro (%)", '=IF(B3>0,B8/B3,0)', "Percentual de lucro sobre o faturamento", ""],
      ["Total de Unidades Vendidas", '=SUMIFS(SYS_Vendas!H2:H,SYS_Vendas!T2:T,"<>TRUE")', "Soma de tortinhas/salgadinhos/lolitas/empadas", ""],
      ["Total de Pedidos Registrados", '=COUNTIFS(SYS_Vendas!A2:A,"<>",SYS_Vendas!T2:T,"<>TRUE")', "Pedidos ativos na base do sistema", ""],
      ["", "", "", ""],
      ["Resumo por Forma de Pagamento", "Valor (R$)", "Qtd Pedidos", ""],
      ["PIX", '=SUMIFS(SYS_Vendas!M2:M,SYS_Vendas!K2:K,"PIX",SYS_Vendas!T2:T,"<>TRUE")', '=COUNTIFS(SYS_Vendas!K2:K,"PIX",SYS_Vendas!T2:T,"<>TRUE")', ""],
      ["DINHEIRO", '=SUMIFS(SYS_Vendas!M2:M,SYS_Vendas!K2:K,"DINHEIRO",SYS_Vendas!T2:T,"<>TRUE")', '=COUNTIFS(SYS_Vendas!K2:K,"DINHEIRO",SYS_Vendas!T2:T,"<>TRUE")', ""],
      ["CARTÃO", '=SUMIFS(SYS_Vendas!M2:M,SYS_Vendas!K2:K,"CARTAO",SYS_Vendas!T2:T,"<>TRUE")', '=COUNTIFS(SYS_Vendas!K2:K,"CARTAO",SYS_Vendas!T2:T,"<>TRUE")', ""],
      ["PENDENTE / FIADO (em aberto)", '=SUMIFS(SYS_Vendas!N2:N,SYS_Vendas!N2:N,">0",SYS_Vendas!T2:T,"<>TRUE")', '=COUNTIFS(SYS_Vendas!N2:N,">0",SYS_Vendas!T2:T,"<>TRUE")', ""]
    ];

    await apiFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/'${SUMMARY_SHEET}'!A1?valueInputOption=USER_ENTERED`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ values: rows })
    });

    if (summarySheetId != null) {
      const requests = [
        {
          repeatCell: {
            range: { sheetId: summarySheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 4 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.33, green: 0.42, blue: 0.18 },
                textFormat: { bold: true, fontSize: 12, foregroundColor: { red: 1, green: 1, blue: 1 } }
              }
            },
            fields: "userEnteredFormat(backgroundColor,textFormat)"
          }
        },
        {
          repeatCell: {
            range: { sheetId: summarySheetId, startRowIndex: 2, endRowIndex: 8, startColumnIndex: 1, endColumnIndex: 2 },
            cell: { userEnteredFormat: { numberFormat: { type: "CURRENCY", pattern: '"R$" #,##0.00' }, textFormat: { bold: true } } },
            fields: "userEnteredFormat(numberFormat,textFormat)"
          }
        },
        {
          repeatCell: {
            range: { sheetId: summarySheetId, startRowIndex: 8, endRowIndex: 9, startColumnIndex: 1, endColumnIndex: 2 },
            cell: { userEnteredFormat: { numberFormat: { type: "PERCENT", pattern: "0.0%" }, textFormat: { bold: true } } },
            fields: "userEnteredFormat(numberFormat,textFormat)"
          }
        },
        {
          repeatCell: {
            range: { sheetId: summarySheetId, startRowIndex: 13, endRowIndex: 17, startColumnIndex: 1, endColumnIndex: 2 },
            cell: { userEnteredFormat: { numberFormat: { type: "CURRENCY", pattern: '"R$" #,##0.00' } } },
            fields: "userEnteredFormat(numberFormat)"
          }
        },
        {
          autoResizeDimensions: {
            dimensions: { sheetId: summarySheetId, dimension: "COLUMNS", startIndex: 0, endIndex: 4 }
          }
        }
      ];
      await apiFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requests })
      }).catch(() => {});
    }
  }

  function rowsToObjects(rows, schema) {
    if (!rows || rows.length <= 1) return [];
    const header = rows[0].map((h) => String(h || "").trim());
    const idxMap = new Map();
    header.forEach((h, i) => idxMap.set(h, i));
    const list = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.every((c) => c === "" || c == null)) continue;
      const obj = {};
      for (const col of schema) {
        const idx = idxMap.has(col) ? idxMap.get(col) : schema.indexOf(col);
        obj[col] = idx >= 0 && idx < row.length ? row[idx] : "";
      }
      list.push(obj);
    }
    return list;
  }

  function parseBool(v) {
    if (typeof v === "boolean") return v;
    const s = String(v || "").trim().toUpperCase();
    return s === "TRUE" || s === "1" || s === "SIM";
  }

  function parseNum(v) {
    if (typeof v === "number") return Number.isFinite(v) ? v : 0;
    const s = String(v || "").replace(/R\$/gi, "").replace(/\s+/g, "").trim();
    if (!s || s === "-") return 0;
    // Handle Brazilian 1.234,56 vs US 1234.56
    if (s.includes(",") && s.includes(".")) {
      return Number(s.replace(/\./g, "").replace(",", ".")) || 0;
    }
    if (s.includes(",")) {
      return Number(s.replace(",", ".")) || 0;
    }
    return Number(s) || 0;
  }

  function parseJsonSafe(v, fallback) {
    if (typeof v === "object" && v !== null) return v;
    try {
      return JSON.parse(String(v || ""));
    } catch {
      return fallback;
    }
  }

  function deserializeDb(rawTabs) {
    const vendas = rowsToObjects(rawTabs.SYS_Vendas, SCHEMAS.SYS_Vendas)
      .filter((r) => r.id)
      .map((r) => ({
        id: String(r.id),
        data: String(r.data || ""),
        hora: String(r.hora || ""),
        lote_id: String(r.lote_id || ""),
        cliente: String(r.cliente || ""),
        itens: parseJsonSafe(r.itens_json, []),
        itens_resumo: String(r.itens_resumo || ""),
        qtd_total: parseNum(r.qtd_total),
        valor_total: parseNum(r.valor_total),
        desconto: parseNum(r.desconto),
        forma_pgto: String(r.forma_pgto || "PIX").toUpperCase(),
        status: String(r.status || "PAGO").toUpperCase(),
        valor_pago: parseNum(r.valor_pago),
        saldo_devedor: parseNum(r.saldo_devedor),
        data_pgto: String(r.data_pgto || ""),
        forma_pgto_quitacao: String(r.forma_pgto_quitacao || ""),
        obs: String(r.obs || ""),
        registrado_por: String(r.registrado_por || ""),
        updated_at: String(r.updated_at || "2026-01-01T00:00:00.000Z"),
        deleted: parseBool(r.deleted)
      }));

    const gastos = rowsToObjects(rawTabs.SYS_Gastos, SCHEMAS.SYS_Gastos)
      .filter((r) => r.id)
      .map((r) => ({
        id: String(r.id),
        data: String(r.data || ""),
        lote_id: String(r.lote_id || ""),
        categoria: String(r.categoria || "Ingredientes"),
        descricao: String(r.descricao || ""),
        fornecedor: String(r.fornecedor || ""),
        valor: parseNum(r.valor),
        forma_pgto: String(r.forma_pgto || "PIX").toUpperCase(),
        obs: String(r.obs || ""),
        registrado_por: String(r.registrado_por || ""),
        updated_at: String(r.updated_at || "2026-01-01T00:00:00.000Z"),
        deleted: parseBool(r.deleted)
      }));

    const lotes = rowsToObjects(rawTabs.SYS_Lotes, SCHEMAS.SYS_Lotes)
      .filter((r) => r.id)
      .map((r) => ({
        id: String(r.id),
        nome: String(r.nome || ""),
        data_inicio: String(r.data_inicio || ""),
        data_fim: String(r.data_fim || ""),
        status: String(r.status || "ATIVO").toUpperCase(),
        estoque: parseJsonSafe(r.estoque_json, {}),
        custo_estimado: parseNum(r.custo_estimado),
        obs: String(r.obs || ""),
        updated_at: String(r.updated_at || "2026-01-01T00:00:00.000Z"),
        deleted: parseBool(r.deleted)
      }));

    const clientes = rowsToObjects(rawTabs.SYS_Clientes, SCHEMAS.SYS_Clientes)
      .filter((r) => r.id)
      .map((r) => ({
        id: String(r.id),
        nome: String(r.nome || ""),
        setor_obs: String(r.setor_obs || ""),
        whatsapp: String(r.whatsapp || ""),
        combinado_pgto: String(r.combinado_pgto || "Na hora"),
        ativo: r.ativo === "" ? true : parseBool(r.ativo),
        updated_at: String(r.updated_at || "2026-01-01T00:00:00.000Z"),
        deleted: parseBool(r.deleted)
      }));

    const produtos = rowsToObjects(rawTabs.SYS_Produtos, SCHEMAS.SYS_Produtos)
      .filter((r) => r.id)
      .map((r) => ({
        id: String(r.id),
        nome: String(r.nome || ""),
        categoria: String(r.categoria || "Doce"),
        preco_venda: parseNum(r.preco_venda),
        custo_unitario: parseNum(r.custo_unitario),
        cor: String(r.cor || "#d97706"),
        emoji: String(r.emoji || "🥧"),
        ativo: r.ativo === "" ? true : parseBool(r.ativo),
        ordem: parseNum(r.ordem),
        updated_at: String(r.updated_at || "2026-01-01T00:00:00.000Z"),
        deleted: parseBool(r.deleted),
        foto: String(r.foto || "")
      }));

    const pagamentos = rowsToObjects(rawTabs.SYS_Pagamentos, SCHEMAS.SYS_Pagamentos)
      .filter((r) => r.id)
      .map((r) => ({
        id: String(r.id),
        data: String(r.data || ""),
        hora: String(r.hora || ""),
        cliente: String(r.cliente || ""),
        venda_id: String(r.venda_id || ""),
        valor: parseNum(r.valor),
        forma_pgto: String(r.forma_pgto || "PIX").toUpperCase(),
        obs: String(r.obs || ""),
        registrado_por: String(r.registrado_por || ""),
        updated_at: String(r.updated_at || "2026-01-01T00:00:00.000Z"),
        deleted: parseBool(r.deleted)
      }));

    const configRows = rowsToObjects(rawTabs.SYS_Config, SCHEMAS.SYS_Config);
    const config = {};
    const configTimestamps = {};
    for (const r of configRows) {
      if (!r.chave) continue;
      config[String(r.chave)] = r.valor;
      configTimestamps[String(r.chave)] = String(r.updated_at || "2026-01-01T00:00:00.000Z");
    }

    return { vendas, gastos, lotes, clientes, produtos, pagamentos, config, configTimestamps };
  }

  function serializeDb(db) {
    const num2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

    return {
      SYS_Vendas: [
        SCHEMAS.SYS_Vendas,
        ...(db.vendas || []).map((v) => [
          v.id, v.data || "", v.hora || "", v.lote_id || "", v.cliente || "",
          JSON.stringify(v.itens || []), v.itens_resumo || "",
          Number(v.qtd_total || 0), num2(v.valor_total), num2(v.desconto),
          v.forma_pgto || "PIX", v.status || "PAGO",
          num2(v.valor_pago), num2(v.saldo_devedor),
          v.data_pgto || "", v.forma_pgto_quitacao || "",
          v.obs || "", v.registrado_por || "", v.updated_at || "", v.deleted ? "TRUE" : "FALSE"
        ])
      ],
      SYS_Gastos: [
        SCHEMAS.SYS_Gastos,
        ...(db.gastos || []).map((g) => [
          g.id, g.data || "", g.lote_id || "", g.categoria || "Outros",
          g.descricao || "", g.fornecedor || "", num2(g.valor),
          g.forma_pgto || "PIX", g.obs || "", g.registrado_por || "",
          g.updated_at || "", g.deleted ? "TRUE" : "FALSE"
        ])
      ],
      SYS_Lotes: [
        SCHEMAS.SYS_Lotes,
        ...(db.lotes || []).map((l) => [
          l.id, l.nome || "", l.data_inicio || "", l.data_fim || "",
          l.status || "ATIVO", JSON.stringify(l.estoque || {}),
          num2(l.custo_estimado), l.obs || "", l.updated_at || "",
          l.deleted ? "TRUE" : "FALSE"
        ])
      ],
      SYS_Clientes: [
        SCHEMAS.SYS_Clientes,
        ...(db.clientes || []).map((c) => [
          c.id, c.nome || "", c.setor_obs || "", c.whatsapp || "",
          c.combinado_pgto || "Na hora", c.ativo !== false ? "TRUE" : "FALSE",
          c.updated_at || "", c.deleted ? "TRUE" : "FALSE"
        ])
      ],
      SYS_Produtos: [
        SCHEMAS.SYS_Produtos,
        ...(db.produtos || []).map((p) => [
          p.id, p.nome || "", p.categoria || "Doce",
          num2(p.preco_venda), num2(p.custo_unitario),
          p.cor || "#d97706", p.emoji || "🥧",
          p.ativo !== false ? "TRUE" : "FALSE", Number(p.ordem || 0),
          p.updated_at || "", p.deleted ? "TRUE" : "FALSE",
          String(p.foto || "").slice(0, 48000)
        ])
      ],
      SYS_Pagamentos: [
        SCHEMAS.SYS_Pagamentos,
        ...(db.pagamentos || []).map((p) => [
          p.id, p.data || "", p.hora || "", p.cliente || "",
          p.venda_id || "", num2(p.valor), p.forma_pgto || "PIX",
          p.obs || "", p.registrado_por || "", p.updated_at || "",
          p.deleted ? "TRUE" : "FALSE"
        ])
      ],
      SYS_Config: [
        SCHEMAS.SYS_Config,
        ...Object.keys(db.config || {}).map((k) => [
          k,
          db.config[k] == null ? "" : String(db.config[k]),
          (db.configTimestamps && db.configTimestamps[k]) || new Date().toISOString()
        ])
      ]
    };
  }

  function mergeById(localArr, remoteArr) {
    const map = new Map();
    for (const item of (remoteArr || [])) {
      if (item && item.id) map.set(item.id, item);
    }
    for (const item of (localArr || [])) {
      if (!item || !item.id) continue;
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
      } else {
        const localTs = String(item.updated_at || "");
        const remoteTs = String(existing.updated_at || "");
        if (localTs >= remoteTs) {
          map.set(item.id, item);
        }
      }
    }
    return Array.from(map.values());
  }

  function mergeDatabases(localDb, remoteDb) {
    const mergedConfig = { ...(remoteDb.config || {}) };
    const mergedCfgTs = { ...(remoteDb.configTimestamps || {}) };
    for (const k of Object.keys(localDb.config || {})) {
      const lTs = (localDb.configTimestamps && localDb.configTimestamps[k]) || "";
      const rTs = mergedCfgTs[k] || "";
      if (!(k in mergedConfig) || lTs >= rTs) {
        mergedConfig[k] = localDb.config[k];
        mergedCfgTs[k] = lTs || new Date().toISOString();
      }
    }

    // If remote already has produtos, merge normally; avoid overwriting customized prices with factory defaults
    const remoteHasProducts = (remoteDb.produtos || []).length > 0;
    const localProdFiltered = remoteHasProducts
      ? (localDb.produtos || []).filter((p) => p.updated_at !== "2026-01-01T00:00:00.000Z")
      : (localDb.produtos || []);

    return {
      vendas: mergeById(localDb.vendas, remoteDb.vendas),
      gastos: mergeById(localDb.gastos, remoteDb.gastos),
      lotes: mergeById(localDb.lotes, remoteDb.lotes),
      clientes: mergeById(localDb.clientes, remoteDb.clientes),
      produtos: mergeById(localProdFiltered, remoteDb.produtos),
      pagamentos: mergeById(localDb.pagamentos, remoteDb.pagamentos),
      config: mergedConfig,
      configTimestamps: mergedCfgTs
    };
  }

  async function pullAll(spreadsheetId) {
    const id = spreadsheetId || loadConfig().spreadsheetId;
    await ensureSystemTabs(id);

    const ranges = Object.keys(SCHEMAS).map((t) => `'${t}'!A1:Z`).join("&ranges=");
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchGet?ranges=${ranges}&valueRenderOption=UNFORMATTED_VALUE`;
    const res = await apiFetch(url);
    const json = await res.json();

    const rawTabs = {};
    const names = Object.keys(SCHEMAS);
    (json.valueRanges || []).forEach((vr, idx) => {
      rawTabs[names[idx]] = vr.values || [];
    });

    const db = deserializeDb(rawTabs);
    saveConfig({ lastSyncAt: new Date().toISOString() });
    return { db, rawRowCounts: Object.fromEntries(names.map((n) => [n, (rawTabs[n] || []).length])) };
  }

  /**
   * Pull-merge-push sync: safe when Lucas and Ester use the app concurrently on different phones.
   */
  async function syncMergeAndPush(localDb, spreadsheetId) {
    const id = spreadsheetId || loadConfig().spreadsheetId;
    const { db: remoteDb, rawRowCounts } = await pullAll(id);
    const merged = mergeDatabases(localDb, remoteDb);
    const serialized = serializeDb(merged);

    // Clear only excess rows if a tab shrunk, then write full updated rows
    const clearRanges = [];
    for (const tab of Object.keys(SCHEMAS)) {
      const prevRows = rawRowCounts[tab] || 0;
      const nextRows = serialized[tab].length;
      if (prevRows > nextRows) {
        clearRanges.push(`'${tab}'!A${nextRows + 1}:Z${prevRows + 5}`);
      }
    }
    if (clearRanges.length > 0) {
      await apiFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchClear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ranges: clearRanges })
      });
    }

    const data = Object.keys(SCHEMAS).map((tab) => ({
      range: `'${tab}'!A1`,
      values: serialized[tab]
    }));

    await apiFetch(`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchUpdate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        valueInputOption: "RAW",
        data
      })
    });

    const nowIso = new Date().toISOString();
    saveConfig({ lastSyncAt: nowIso });
    return { merged, syncedAt: nowIso };
  }

  // =========================================================================
  // GOOGLE DRIVE JSON BACKUP (private file in user's Drive via drive.file)
  // =========================================================================
  async function saveDriveBackup(dbObj) {
    const cfg = loadConfig();
    const payload = JSON.stringify({
      exportedAt: new Date().toISOString(),
      exportedBy: currentUser ? currentUser.email : "",
      spreadsheetId: cfg.spreadsheetId,
      data: dbObj
    }, null, 2);

    let fileId = cfg.backupFileId;
    if (!fileId) {
      const q = encodeURIComponent(`name='${BACKUP_FILE_NAME}' and trashed=false`);
      const listRes = await apiFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=3`);
      const listJson = await listRes.json();
      if (listJson.files && listJson.files.length > 0) {
        fileId = listJson.files[0].id;
      }
    }

    if (fileId) {
      const res = await apiFetch(`https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media&fields=id,modifiedTime`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: payload
      });
      const meta = await res.json();
      saveConfig({ backupFileId: meta.id });
      return meta;
    }

    const boundary = "-------tortinhasbackup" + Date.now();
    const metadata = JSON.stringify({
      name: BACKUP_FILE_NAME,
      mimeType: "application/json",
      description: "Backup automático do sistema Tortinhas da Ester"
    });
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${payload}\r\n` +
      `--${boundary}--`;

    const res = await apiFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime", {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body
    });
    const meta = await res.json();
    saveConfig({ backupFileId: meta.id });
    return meta;
  }

  // =========================================================================
  // READ-ONLY LEGACY IMPORTER (reads VENDAS JUNHO..DEZEMBRO without editing!)
  // =========================================================================
  const MONTH_MAP = {
    "VENDAS JUNHO": 6,
    "VENDAS JULHO": 7,
    "VENDAS AGOSTO": 8,
    "VENDAS SETEMBRO": 9,
    "VENDAS OUTUBRO": 10,
    "VENDAS NOVEMBRO": 11,
    "VENDAS DEZEMBRO": 12
  };

  function fuzzyNameKey(name) {
    return String(name || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\./g, " ")
      .replace(/[^a-z0-9\s]/g, "")
      .replace(/(.)\1+/g, "$1")
      .replace(/y/g, "i")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeCustomerName(raw) {
    let cleaned = String(raw || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return "";
    // Standardize "DRA NOME" -> "Dra. NOME" and "DR NOME" -> "Dr. NOME"
    cleaned = cleaned.replace(/^dra\.?\s+/i, "Dra. ").replace(/^dr\.?\s+/i, "Dr. ");
    const preps = new Set(["de", "da", "do", "das", "dos", "e"]);
    return cleaned
      .split(" ")
      .map((w, i) => {
        if (/^Dra?\.$/i.test(w)) return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
        const lw = w.toLowerCase();
        if (i > 0 && preps.has(lw)) return lw;
        return lw.charAt(0).toUpperCase() + lw.slice(1);
      })
      .join(" ");
  }

  function mapLegacyProduct(colHeader, monthNum) {
    const h = String(colHeader || "").trim().toUpperCase();
    if (h.includes("LEITE") || h.includes("TORTINHA")) {
      return { id: "prod_tortinha_lc", nome: "Tortinha Leite Cond.", price: 4.0 };
    }
    if (h.includes("CHOCOLATE")) {
      return { id: "prod_tortinha_choc", nome: "Tortinha Chocolate", price: 4.0 };
    }
    if (h.includes("LIM")) {
      return { id: "prod_tortinha_limao", nome: "Tortinha Limão", price: 4.0 };
    }
    if (h.includes("SALGAD")) {
      return { id: "prod_salgadinho", nome: "Salgadinho", price: monthNum === 6 ? 2.5 : 3.5 };
    }
    if (h.includes("LOLITA")) {
      return { id: "prod_lolita", nome: "Lolita", price: 3.5 };
    }
    if (h.includes("FRANGO") || h.includes("EMPADA")) {
      const price = monthNum === 6 ? 7.0 : (monthNum === 9 ? 8.0 : 5.5);
      return { id: "prod_frango", nome: "Empada de Frango", price };
    }
    return null;
  }

  function parseLegacyDate(raw, monthNum, year = 2026) {
    const s = String(raw || "").trim();
    if (!s) return null;
    // Matches M/D/YYYY (e.g. 6/8/2026)
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) {
      const mo = Number(m[1]);
      const da = Number(m[2]);
      const yr = Number(m[3]);
      // Sheet locale is pt_BR or US M/D/YYYY
      const finalMonth = mo === monthNum ? mo : (da === monthNum ? da : monthNum);
      const finalDay = mo === monthNum ? da : (da === monthNum ? mo : da);
      return `${yr}-${String(finalMonth).padStart(2, "0")}-${String(finalDay).padStart(2, "0")}`;
    }
    // Matches DIA 06, DIA27, etc.
    m = s.match(/DIA\s*(\d{1,2})/i);
    if (m) {
      const da = Number(m[1]);
      return `${year}-${String(monthNum).padStart(2, "0")}-${String(da).padStart(2, "0")}`;
    }
    // Matches Excel serial date number (e.g. 46181 = 2026-06-08)
    if (/^\d{5}$/.test(s)) {
      const serial = Number(s);
      const utcDays = serial - 25569;
      const dt = new Date(utcDays * 86400 * 1000);
      if (!Number.isNaN(dt.getTime())) {
        return dt.toISOString().slice(0, 10);
      }
    }
    return null;
  }

  function parseLegacySheet(sheetName, rows) {
    const monthNum = MONTH_MAP[sheetName] || 6;
    const sales = [];
    if (!rows || rows.length === 0) return sales;

    const isSummaryLabel = (txt) => {
      const u = String(txt || "").trim().toUpperCase();
      return !u || u.startsWith("QUANT") || u.startsWith("VALOR") || u.startsWith("FATURAMENTO") ||
        u === "CLIENTES" || u === "TOTAL" || u.startsWith("MERCADORIA");
    };

    // Detect if this is July's multi-table horizontal layout (multiple CLIENTES headers in row 2)
    const row2 = rows[1] || [];
    const horizontalBlocks = [];
    for (let c = 0; c < row2.length; c++) {
      if (String(row2[c] || "").trim().toUpperCase() === "CLIENTES") {
        // Find TIPO DE PG to the right (skip manual pending summary block that lacks TIPO DE PG)
        let pgCol = -1;
        for (let k = c + 1; k < Math.min(row2.length, c + 10); k++) {
          const hk = String(row2[k] || "").trim().toUpperCase();
          if (hk.includes("TIPO DE PG") || hk.includes("PG")) {
            pgCol = k;
            break;
          }
        }
        if (pgCol === -1) continue;
        const valCol = pgCol + 1;
        const statusCol = pgCol + 2;
        const prodCols = [];
        for (let k = c + 1; k < pgCol; k++) {
          const prod = mapLegacyProduct(row2[k], monthNum);
          if (prod) prodCols.push({ col: k, ...prod });
        }
        const dateStr = parseLegacyDate(row2[c - 1], monthNum) || `2026-${String(monthNum).padStart(2, "0")}-01`;
        horizontalBlocks.push({ clientCol: c, pgCol, valCol, statusCol, prodCols, dateStr });
      }
    }

    if (horizontalBlocks.length > 1) {
      // Multi-column horizontal layout (e.g. VENDAS JULHO)
      horizontalBlocks.forEach((blk, bIdx) => {
        for (let r = 2; r < rows.length; r++) {
          const row = rows[r] || [];
          const rawClient = String(row[blk.clientCol] || "").trim();
          if (isSummaryLabel(rawClient)) continue;
          const items = [];
          let calcTotal = 0;
          let qtdTotal = 0;
          for (const pc of blk.prodCols) {
            const q = Math.round(parseNum(row[pc.col]));
            if (q > 0) {
              const sub = Math.round(q * pc.price * 100) / 100;
              items.push({ produto_id: pc.id, nome: pc.nome, qtd: q, preco_unit: pc.price, subtotal: sub });
              calcTotal += sub;
              qtdTotal += q;
            }
          }
          if (qtdTotal <= 0) continue;
          const sheetVal = parseNum(row[blk.valCol]);
          const valorTotal = sheetVal > 0 ? sheetVal : Math.round(calcTotal * 100) / 100;
          const rawPg = String(row[blk.pgCol] || "").trim().toUpperCase();
          const rawSt = String(row[blk.statusCol] || "").trim().toUpperCase();
          const isPending = rawSt === "PENDENTE" || rawPg === "PENDENTE";
          const forma = isPending ? "PENDENTE" : (rawPg.includes("DINHEIRO") ? "DINHEIRO" : "PIX");
          sales.push({
            id: `leg_m${monthNum}_b${bIdx}_r${r + 1}`,
            data: blk.dateStr,
            hora: "12:00",
            lote_id: "",
            cliente: normalizeCustomerName(rawClient),
            itens: items,
            itens_resumo: items.map((i) => `${i.qtd}x ${i.nome}`).join(", "),
            qtd_total: qtdTotal,
            valor_total: valorTotal,
            desconto: 0,
            forma_pgto: forma,
            status: isPending ? "PENDENTE" : "PAGO",
            valor_pago: isPending ? 0 : valorTotal,
            saldo_devedor: isPending ? valorTotal : 0,
            data_pgto: isPending ? "" : blk.dateStr,
            forma_pgto_quitacao: isPending ? "" : forma,
            obs: `Importado de ${sheetName}`,
            registrado_por: "Importação Base",
            updated_at: "2026-12-31T12:00:00.000Z",
            deleted: false
          });
        }
      });
      return sales;
    }

    // Vertical layout (June stacked tables OR Aug–Dec continuous table)
    let activeHeader = null;
    let currentDate = `2026-${String(monthNum).padStart(2, "0")}-01`;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [];
      const colB = String(row[1] || "").trim().toUpperCase();

      // Detect header row
      if (colB === "CLIENTES") {
        let pgCol = -1;
        for (let k = 2; k < Math.min(row.length, 10); k++) {
          const hk = String(row[k] || "").trim().toUpperCase();
          if (hk.includes("TIPO DE PG") || hk === "PG") {
            pgCol = k;
            break;
          }
        }
        if (pgCol > 2) {
          const prodCols = [];
          for (let k = 2; k < pgCol; k++) {
            const prod = mapLegacyProduct(row[k], monthNum);
            if (prod) prodCols.push({ col: k, ...prod });
          }
          activeHeader = {
            pgCol,
            valCol: pgCol + 1,
            statusCol: pgCol + 2,
            obsCol: pgCol + 3,
            prodCols
          };
          const d = parseLegacyDate(row[0], monthNum);
          if (d) currentDate = d;
        }
        continue;
      }

      if (!activeHeader) continue;

      const maybeDate = parseLegacyDate(row[0], monthNum);
      if (maybeDate) currentDate = maybeDate;

      const rawClient = String(row[1] || "").trim();
      if (isSummaryLabel(rawClient)) continue;

      const items = [];
      let calcTotal = 0;
      let qtdTotal = 0;
      for (const pc of activeHeader.prodCols) {
        const q = Math.round(parseNum(row[pc.col]));
        if (q > 0) {
          const sub = Math.round(q * pc.price * 100) / 100;
          items.push({ produto_id: pc.id, nome: pc.nome, qtd: q, preco_unit: pc.price, subtotal: sub });
          calcTotal += sub;
          qtdTotal += q;
        }
      }
      if (qtdTotal <= 0) continue;

      const sheetVal = parseNum(row[activeHeader.valCol]);
      const valorTotal = sheetVal > 0 ? sheetVal : Math.round(calcTotal * 100) / 100;
      const rawPg = String(row[activeHeader.pgCol] || "").trim().toUpperCase();
      const rawSt = String(row[activeHeader.statusCol] || "").trim().toUpperCase();
      const rawObs = String(row[activeHeader.obsCol] || "").trim();
      const isPending = rawSt === "PENDENTE" || rawPg === "PENDENTE";
      const forma = isPending ? "PENDENTE" : (rawPg.includes("DINHEIRO") ? "DINHEIRO" : "PIX");

      // Avoid grabbing summary sidebar labels/numbers as obs (e.g. "Quant. Vendida", "45,5", "R$ 53,50")
      const cleanObs = rawObs && !/^(QUANT|VALOR|FATURAMENTO|TORTINHA|TORTONHA|SALGADINHO|LOLITA|FRANGO|EMPADA|TOTAL|MERCADORIA|R\$|\d+([.,]\d+)?$)/i.test(rawObs)
        ? rawObs
        : "";

      sales.push({
        id: `leg_m${monthNum}_r${r + 1}`,
        data: currentDate,
        hora: "12:00",
        lote_id: "",
        cliente: normalizeCustomerName(rawClient),
        itens: items,
        itens_resumo: items.map((i) => `${i.qtd}x ${i.nome}`).join(", "),
        qtd_total: qtdTotal,
        valor_total: valorTotal,
        desconto: 0,
        forma_pgto: forma,
        status: isPending ? "PENDENTE" : "PAGO",
        valor_pago: isPending ? 0 : valorTotal,
        saldo_devedor: isPending ? valorTotal : 0,
        data_pgto: isPending ? "" : currentDate,
        forma_pgto_quitacao: isPending ? "" : forma,
        obs: cleanObs ? `${cleanObs} • Base ${sheetName}` : `Base ${sheetName}`,
        registrado_por: "Importação Base",
        updated_at: "2026-12-31T12:00:00.000Z",
        deleted: false
      });
    }

    return sales;
  }

  async function readLegacyBase(spreadsheetId, { fromMonth = 8 } = {}) {
    const id = spreadsheetId || loadConfig().spreadsheetId;
    const meta = await getSpreadsheetMeta(id);
    const available = new Set((meta.sheets || []).map((s) => s.properties.title));
    const targets = Object.keys(MONTH_MAP)
      .filter((t) => MONTH_MAP[t] >= fromMonth && available.has(t));

    if (targets.length === 0) {
      throw new Error("Nenhuma aba histórica (VENDAS AGOSTO..DEZEMBRO) encontrada nesta planilha.");
    }

    const ranges = targets.map((t) => `'${t}'!A1:AZ220`).join("&ranges=");
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values:batchGet?ranges=${ranges}&valueRenderOption=FORMATTED_VALUE`;
    const res = await apiFetch(url);
    const json = await res.json();

    const allSales = [];
    const perMonth = {};
    (json.valueRanges || []).forEach((vr, idx) => {
      const tabName = targets[idx];
      const parsed = parseLegacySheet(tabName, vr.values || []);
      perMonth[tabName] = parsed.length;
      allSales.push(...parsed);
    });

    // Algorithmic fuzzy deduplication (merges spelling variants like double letters/accents to most frequent form)
    const variantCounts = new Map(); // fuzzyKey -> Map(displayName -> count)
    for (const s of allSales) {
      if (!s.cliente) continue;
      const fk = fuzzyNameKey(s.cliente);
      if (!variantCounts.has(fk)) variantCounts.set(fk, new Map());
      const m = variantCounts.get(fk);
      m.set(s.cliente, (m.get(s.cliente) || 0) + 1);
    }
    const canonicalByFuzzy = new Map();
    for (const [fk, m] of variantCounts.entries()) {
      let best = "";
      let bestCount = -1;
      for (const [name, cnt] of m.entries()) {
        if (cnt > bestCount || (cnt === bestCount && name.length > best.length)) {
          best = name;
          bestCount = cnt;
        }
      }
      canonicalByFuzzy.set(fk, best);
    }
    for (const s of allSales) {
      if (!s.cliente) continue;
      const fk = fuzzyNameKey(s.cliente);
      if (canonicalByFuzzy.has(fk)) s.cliente = canonicalByFuzzy.get(fk);
    }

    // Extract unique customers with their payment hints (e.g. "FINAL DO MÊS")
    const customerMap = new Map();
    for (const s of allSales) {
      if (!s.cliente) continue;
      const key = s.cliente.toLowerCase();
      if (!customerMap.has(key)) {
        customerMap.set(key, {
          id: "cli_" + key.replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""),
          nome: s.cliente,
          setor_obs: s.cliente.includes("(") ? s.cliente.match(/\(([^)]+)\)/)[1] : "",
          whatsapp: "",
          combinado_pgto: s.obs && s.obs.toUpperCase().includes("FINAL DO MÊS") ? "Final do mês" : "Na hora",
          ativo: true,
          updated_at: "2026-12-31T12:00:00.000Z",
          deleted: false
        });
      } else if (s.obs && s.obs.toUpperCase().includes("FINAL DO MÊS")) {
        customerMap.get(key).combinado_pgto = "Final do mês";
      }
    }

    return {
      sales: allSales,
      customers: Array.from(customerMap.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
      perMonth
    };
  }

  return {
    SCHEMAS,
    loadConfig,
    saveConfig,
    extractSpreadsheetId,
    isConnected,
    getUser,
    signIn,
    signOut,
    getSpreadsheetMeta,
    ensureSystemTabs,
    pullAll,
    syncMergeAndPush,
    saveDriveBackup,
    readLegacyBase,
    // Exposed for unit testing / verification
    _parseLegacySheet: parseLegacySheet,
    _normalizeCustomerName: normalizeCustomerName
  };
})();
