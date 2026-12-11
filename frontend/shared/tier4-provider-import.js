(function(root){
  'use strict';
  const normalizeColumn = ErpImport.header;
  const asNumber = (value) => {
    if (value === null || value === undefined || value === "") return 0;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  function normalizeMeasure(value) {
    const text = String(value || "").toUpperCase().replace(/,/g, ".").replace(/\bZR\b/g, "R");
    const passenger = text.match(/(?:^|\D)(\d{3})\s*[\/\- ]?\s*(\d{2})\s*(?:Z?R|RIN|[- ])?\s*(\d{2})(?:\D|$)/);
    if (!passenger) return null;
    const width = Number(passenger[1]); const profile = Number(passenger[2]); const rim = Number(passenger[3]);
    if (width < 125 || width > 395 || profile < 20 || profile > 95 || rim < 10 || rim > 26) return null;
    return `${width}/${profile}R${rim}`;
  }

  function classifyTire(value) {
    const text = normalizeColumn(value).replaceAll("_", " ");
    const loadEvidence = [];
    if (/(^| )LT ?\d{3}/.test(text)) loadEvidence.push("LT");
    if (/\d{3} ?\/? ?\d{2} ?R ?\d{2} ?C( |$)/.test(text)) loadEvidence.push("Medida C");
    if (/(^| )(CARGO|VAN)( |$)/.test(text)) loadEvidence.push("Cargo/Van");
    const construction = loadEvidence.length ? "Carga ligera" : "Pasajero";
    let tread = "General"; let treadEvidence = "Sin marca explicita"; let confidence = loadEvidence.length ? "Alta" : "Media";
    if (/(^| )(M T|MT)( |$)|MUD TERRAIN/.test(text)) { tread = "MT"; treadEvidence = "MT/Mud Terrain"; confidence = "Alta"; }
    else if (/(^| )(A T)( |$)|ALL TERRAIN/.test(text)) { tread = "AT"; treadEvidence = "A/T o All Terrain"; confidence = "Alta"; }
    else if (/(^| )AT( |$)/.test(text)) { tread = "AT"; treadEvidence = "Token AT"; confidence = /(^| )AT \d/.test(text) ? "Revisar" : "Media"; }
    else if (/(^| )(H T|HT)( |$)|HIGHWAY TERRAIN/.test(text)) { tread = "HT"; treadEvidence = "H/T o Highway Terrain"; confidence = "Alta"; }
    return { construction, tread, confidence, evidence: [...loadEvidence, treadEvidence].join(", ") };
  }

  async function readSupplier(file, kind) {
    const RULES=root.INVENTORY_RULES;
    if (typeof XLSX === "undefined") throw new Error("No se pudo cargar el lector local de Excel.");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
    const sheetName = kind === "general" ? "Inventario" : "T53";
    if (!workbook.SheetNames.includes(sheetName)) throw new Error(`${file.name} no contiene la hoja ${sheetName}.`);
    const firstDataRow = kind === "general" ? 4 : 10;
    const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: null, raw: true }).slice(firstDataRow);
    const offers = []; let excludedMeasure = 0; let excludedStock = 0; let excludedCost = 0; let excludedRetread = 0;
    rawRows.forEach((row) => {
      const type = String(row[(kind === "general" ? 5 : 6) - 1] || "").trim().toUpperCase();
      if (kind === "general" ? type !== "AUTO" : !["AUTO", "CAMIONETA"].includes(type)) return;
      const sku = String(row[(kind === "general" ? 1 : 2) - 1] || "").trim();
      const description = String(row[(kind === "general" ? 2 : 3) - 1] || "").trim();
      const subtype = String(row[5] || "").trim();
      if (kind === "general" && normalizeColumn(subtype) === "REENCAUCHE") { excludedRetread++; return; }
      const measureSource = kind === "general" ? description : `${row[6] || ""}/${row[7] || ""}${row[8] || ""} ${description}`;
      const measure = normalizeMeasure(measureSource);
      const stock = asNumber(row[(kind === "general" ? 10 : 17) - 1]);
      const rawCost = asNumber(row[(kind === "general" ? 17 : 13) - 1]);
      const cost = kind === "general" ? rawCost / RULES.suppliers.generalCostDivisor : rawCost;
      if (!measure) { excludedMeasure++; return; }
      if (!(stock > 0)) { excludedStock++; return; }
      if (!(cost > 0)) { excludedCost++; return; }
      offers.push({ provider: kind === "general" ? "Tire Direct" : "Regio", sku, description, measure, stock: Math.floor(stock), cost: Math.round(cost * 100) / 100, ...classifyTire(description) });
    });
    return { fileName: file.name, offers, quality: { total: rawRows.length, excludedMeasure, excludedStock, excludedCost, excludedRetread } };
  }

  root.Tier4ProviderImport=Object.freeze({read:readSupplier});
})(globalThis);
