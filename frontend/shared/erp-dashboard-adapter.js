(function(root) {
  'use strict';
  const asNumber=value=>value===null?0:Number(value);
  const asDate=value=>value?new Date(value):null;
  const formatDate=date=>date?new Intl.DateTimeFormat('es-MX',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(date):null;
  const daysBetween=(end,start)=>Math.max(0,Math.floor((end.valueOf()-start.valueOf())/86400000));
  function general(sourceRows,file,cutoff,RULES) {
    const TARGET_COVERAGE_DAYS=RULES.inventory.targetCoverageDays;
    const rows = sourceRows.map((row) => {
      const sat = asNumber(row.SAT); const ins = asNumber(row.INS); const cue = asNumber(row.CUE); const tor = asNumber(row.TOR);
      const stock = Inventory.calculate(asNumber(row.EXIST), [sat, ins, cue, tor]);
      const exist = stock.availableStock;
      const reserved = stock.reservedStock;
      const sales3 = asNumber(row.ACUM_VTS_3M);
      const sales6 = asNumber(row["ACUM_VTS_6M.SUM"]);
      const recentMonthly = sales3 / 3;
      const priorMonthly = Math.max(0, sales6 - sales3) / 3;
      const monthlyDemand = ((2 * recentMonthly) + priorMonthly) / 3;
      const dailyDemand = monthlyDemand / 30;
      const coverage = dailyDemand > 0 ? Math.round(exist / dailyDemand) : null;
      const purchase = Math.max(0, Math.ceil((dailyDemand * TARGET_COVERAGE_DAYS) - exist));
      const lastSale = asDate(row.FCH_ULTVTA);
      const lastPurchase = asDate(row.FCH_ULTCOM);
      const tier = Math.trunc(asNumber(row.TIER));
      return {
        ...stock,
        sku: String(row.CVE_ART || ""), description: String(row.DESCRIPCION || row.DESCR || ""), line: String(row.LIN_PROD || ""), control: "PLT",
        measure: String(row.MEDIDA || ""), brand: String(row.MARCA || ""), tier, type: "LLANTA",
        sat: Math.trunc(sat), ins: Math.trunc(ins), cue: Math.trunc(cue), tor: Math.trunc(tor), exist: Math.trunc(exist), reserved: Math.trunc(reserved),
        cost: Math.round(asNumber(row.ULT_COSTO) * 100) / 100, price: Math.round(asNumber(row.PRECIO_PUBLICO) * 100) / 100,
        sales3: Math.round(sales3 * 100) / 100, sales6: Math.round(sales6 * 100) / 100, monthlyDemand: Math.round(monthlyDemand * 100) / 100,
        coverage, purchase, daysWithoutSale: lastSale ? daysBetween(cutoff, lastSale) : 9999,
        lastPurchase: formatDate(lastPurchase), daysSincePurchase: lastPurchase ? daysBetween(cutoff, lastPurchase) : null
      };
    });
    return { cutoff: formatDate(cutoff), fileName: file.name, loadedAt: new Date().toISOString(), rows };
  }
  function chihuahua(sourceRows,file,cutoff,RULES) {
    const TARGET_COVERAGE_DAYS=RULES.inventory.targetCoverageDays;
    const rows = sourceRows.map((row) => {
      const fco = asNumber(row.FCO); const pis = asNumber(row.PIS); const juv = asNumber(row.JUV); const par = asNumber(row.PAR); const camp = asNumber(row.CAMP); const tyl = asNumber(row.TYL);
      const chih = fco + pis + juv + camp + tyl;
      const stock = Inventory.calculate(asNumber(row.EXIST), [fco, pis, juv, par, camp, tyl]);
      const exist = stock.availableStock;
      const reserved = stock.reservedStock;
      const sales3 = asNumber(row.ACUM_VTS_3M);
      const sales3Par = Math.max(0, asNumber(row.ACUM_VTS_PAR));
      const sales3Chih = Math.max(0, sales3 - sales3Par);
      const lastSale = asDate(row.FCH_ULTVTA);
      const lastPurchase = asDate(row.FCH_ULTCOM);
      const tier = Math.trunc(asNumber(row.TIER));
      const control = String(row.CTRL_ALM || "").trim().toUpperCase();
      return {
        ...stock,
        sku: String(row.CVE_ART || ""), description: String(row.DESCRIPCION || row.DESCR || ""), line: String(row.LIN_PROD || ""), control,
        measure: String(row.MEDIDA || ""), brand: String(row.MARCA || ""), tier, type: control,
        fco: Math.trunc(fco), pis: Math.trunc(pis), juv: Math.trunc(juv), par: Math.trunc(par), camp: Math.trunc(camp), tyl: Math.trunc(tyl), chih: Math.trunc(chih), exist: Math.trunc(exist), reserved: Math.trunc(reserved),
        cost: Math.round(asNumber(row.ULT_COSTO) * 100) / 100, price: Math.round(asNumber(row.PRECIO_PUBLICO) * 100) / 100,
        sales3: Math.round(sales3 * 100) / 100, sales3Chih: Math.round(sales3Chih * 100) / 100, sales3Par: Math.round(sales3Par * 100) / 100,
        daysWithoutSale: lastSale ? daysBetween(cutoff, lastSale) : 9999,
        lastPurchase: formatDate(lastPurchase), daysSincePurchase: lastPurchase ? daysBetween(cutoff, lastPurchase) : null
      };
    });
    return { dataVersion: "servillantas-plt-cvt-v1", cutoff: formatDate(cutoff), fileName: file.name, loadedAt: new Date().toISOString(), rows };
  }
  root.ErpDashboardAdapter=Object.freeze({build(candidate,rules=root.INVENTORY_RULES) {
    const data=(candidate.profile==='general'?general:chihuahua)(candidate.rows,{name:candidate.source.name},new Date(candidate.cutoffDate+'T00:00:00Z'),rules);
    return {...data,partial:candidate.quality.rejected>0,profile:candidate.profile};
  }});
})(globalThis);
