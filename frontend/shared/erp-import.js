(function (root) {
  'use strict';
  const header = value => String(value ?? '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,'');
  const empty = value => value === null || value === undefined || (typeof value === 'string' && !value.trim());
  function number(value) {
    if (empty(value)) return {state:'empty',value:null};
    if (typeof value !== 'number' && (typeof value !== 'string' || !/^[+-]?(?:\d+(?:\.\d+)?|\d{1,3}(?:,\d{3})+(?:\.\d+)?)$/.test(value.trim()))) return {state:'invalid',value:null};
    const result = Number(String(value).replaceAll(',',''));
    return Number.isFinite(result) ? {state:'valid',value:result} : {state:'invalid',value:null};
  }
  function date(value, date1904 = false) {
    if (empty(value)) return {state:'empty',value:null};
    let y,m,d;
    if (typeof value === 'number') {
      const parts = root.XLSX.SSF.parse_date_code(value, {date1904});
      if (parts) ({y,m,d} = parts);
    } else {
      if (value instanceof Date && Number.isNaN(value.valueOf())) return {state:'invalid',value:null};
      const text = value instanceof Date ? value.toISOString() : String(value).trim();
      let match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)?$/);
      if (match) [,y,m,d] = match;
      else if ((match = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) [,d,m,y] = match;
    }
    const result = new Date(Date.UTC(Number(y),Number(m)-1,Number(d)));
    if (!y || result.getUTCFullYear() !== Number(y) || result.getUTCMonth()+1 !== Number(m) || result.getUTCDate() !== Number(d)) return {state:'invalid',value:null};
    return {state:'valid',value:result.toISOString().slice(0,10)};
  }
  function normalize(matrix, {profile:profileId, cutoffDate, file = {}, date1904 = false}) {
    const profile = root.ErpProfiles[profileId];
    if (!profile) throw new Error('Perfil ERP desconocido.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cutoffDate || '') || date(cutoffDate).state !== 'valid') throw new Error('Selecciona una fecha de corte válida.');
    const diagnostics = [], rows = [], quality = {read:0,accepted:0,outOfScope:0,rejected:0,warnings:0};
    const source = {sourceId:'erp-1',name:file.name || '',size:file.size ?? null,lastModified:file.lastModified ?? null,profile:profileId,profileVersion:profile.version,sheet:profile.sheet,cutoffDate};
    const issue = (code,severity,row,column,raw,message) => diagnostics.push({code,severity,sourceId:source.sourceId,fileName:source.name,sheet:profile.sheet,row,column,raw:raw ?? null,message});
    const lookup = {};
    [...profile.required,...profile.optional].forEach(key => { lookup[header(key)] = key; });
    Object.entries(profile.aliases).forEach(([key,values]) => values.forEach(value => { lookup[header(value)] = key; }));
    const candidates = matrix.slice(0,25).map((cells,index) => ({index,score:cells.reduce((n,value)=>n+(lookup[header(value)] ? 1 : 0),0)}));
    const best = Math.max(0,...candidates.map(item=>item.score));
    const matches = candidates.filter(item=>item.score===best);
    if (!best || matches.length !== 1) {
      issue('HEADER_AMBIGUOUS','blocking',null,null,null,'No se encontró una fila de encabezados inequívoca.');
      return {profile:profileId,cutoffDate,source,rows,diagnostics,quality};
    }
    const headerIndex = matches[0].index, columns = matrix[headerIndex].map(value=>lookup[header(value)] || header(value));
    source.headerRow = headerIndex+1;
    source.mapping = columns.map((field,index)=>({column:index+1,original:matrix[headerIndex][index],field}));
    columns.forEach((field,index)=> { if (field && columns.indexOf(field)!==index) issue('COLUMN_COLLISION','blocking',headerIndex+1,index+1,matrix[headerIndex][index],'Dos columnas representan el mismo campo: '+field); });
    profile.required.forEach(field=> { if (!columns.includes(field)) issue('MISSING_COLUMN','blocking',headerIndex+1,null,field,'Falta columna obligatoria: '+field); });
    if (diagnostics.some(item=>item.severity==='blocking')) {
      quality.read=matrix.slice(headerIndex+1).filter(cells=>!cells.every(empty)).length;
      quality.rejected=quality.read;
      return {profile:profileId,cutoffDate,source,rows,diagnostics,quality};
    }
    const seen = new Set();
    matrix.slice(headerIndex+1).forEach((cells,offset)=> {
      if (cells.every(empty)) return;
      quality.read++;
      const rowNumber = headerIndex+offset+2, raw = Object.fromEntries(columns.map((field,index)=>[field,cells[index]]));
      const control = String(raw.CTRL_ALM ?? '').trim().toUpperCase();
      if (control && !profile.controls.includes(control)) { quality.outOfScope++; return; }
      const before = diagnostics.length, row = {...raw,CTRL_ALM:control,_sourceRow:rowNumber};
      function fieldIssue(field,code,severity,message) { issue(code,severity,rowNumber,columns.indexOf(field)+1,raw[field],message); }
      ['CVE_ART','CTRL_ALM'].forEach(field=> { row[field]=String(raw[field] ?? '').trim(); if (!row[field]) fieldIssue(field,'EMPTY_REQUIRED','error','Falta '+field); });
      row.CTRL_ALM = control;
      if (row.CVE_ART) { if (seen.has(row.CVE_ART)) fieldIssue('CVE_ART','DUPLICATE_SKU','blocking','SKU duplicado; no se sumarán ni elegirán filas automáticamente.'); seen.add(row.CVE_ART); }
      ['DESCRIPCION','MEDIDA','MARCA','LIN_PROD'].forEach(field=> { row[field]=String(raw[field] ?? '').trim(); if (!row[field] && field!=='LIN_PROD') fieldIssue(field,'EMPTY_OPTIONAL','warning','Dato descriptivo ausente: '+field); });
      profile.numeric.forEach(field=> {
        const parsed=number(raw[field]); row[field]=parsed.value;
        const policy=profile.fieldPolicies?.[field];
        if(parsed.state==='empty' && policy?.empty==='zero') {
          row[field]=0;
          fieldIssue(field,'EMPTY_AS_ZERO','warning','Ventas vacías interpretadas como cero: '+field);
          return;
        }
        if((parsed.state==='empty' && policy?.empty==='warning') || (parsed.state==='valid' && parsed.value===0 && policy?.zero==='warning')) {
          fieldIssue(field,'MISSING_REFERENCE_COST','warning','Costo de referencia ausente o cero; se conserva el inventario: '+field);
          return;
        }
        if (parsed.state!=='valid') fieldIssue(field,parsed.state==='empty'?'EMPTY_NUMBER':'INVALID_NUMBER','error','Cantidad '+(parsed.state==='empty'?'vacía':'inválida')+': '+field);
        else if (parsed.value<0 || (field==='ULT_COSTO' && parsed.value===0)) fieldIssue(field,'NUMBER_RANGE','error','Valor fuera de rango: '+field);
        else if (field==='TIER' && (!Number.isInteger(parsed.value) || parsed.value<1 || parsed.value>4)) fieldIssue(field,'TIER_RANGE','warning','Tier fuera de 1–4; se conserva para las reglas actuales.');
      });
      const price=number(raw.PRECIO_PUBLICO); row.PRECIO_PUBLICO=price.value;
      if (price.state==='invalid' || (price.value!==null && price.value<0)) fieldIssue('PRECIO_PUBLICO','INVALID_PRICE','error','Precio público inválido.');
      else if (price.state==='empty') fieldIssue('PRECIO_PUBLICO','MISSING_PRICE','warning','Precio público ausente; salida compatible sin precio.');
      profile.dates.forEach(field=> {
        const parsed=date(raw[field],date1904); row[field]=parsed.value;
        if (parsed.state==='invalid') fieldIssue(field,'INVALID_DATE','error','Fecha inválida: '+field);
        else if (parsed.state==='empty') fieldIssue(field,'MISSING_DATE','warning','Fecha desconocida: '+field);
        else if (parsed.value>cutoffDate) fieldIssue(field,'DATE_AFTER_CUTOFF','error','Fecha posterior al corte: '+field);
      });
      if (row['ACUM_VTS_6M.SUM'] < row.ACUM_VTS_3M || row.ACUM_VTS_PAR > row.ACUM_VTS_3M) fieldIssue('ACUM_VTS_3M','SALES_INCONSISTENT','error','Ventas acumuladas inconsistentes.');
      const stock=root.Inventory.calculate(row.EXIST,profile.branches.map(key=>row[key]));
      stock.stockDiagnostics.forEach(code=>fieldIssue('EXIST',code,'warning','EXIST es inferior a la suma de sucursales; se conserva el contrato actual.'));
      if (diagnostics.slice(before).some(item=>['error','blocking'].includes(item.severity))) quality.rejected++;
      else { rows.push(row); quality.accepted++; }
    });
    quality.warnings=diagnostics.filter(item=>item.severity==='warning').length;
    if (!rows.length) issue('NO_ACCEPTED_ROWS','blocking',null,null,null,'No hay registros válidos dentro del alcance.');
    return {profile:profileId,cutoffDate,source,rows,diagnostics,quality};
  }
  async function read(file, options) {
    const workbook=root.XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false});
    const profile=root.ErpProfiles[options.profile];
    if (!workbook.Sheets[profile.sheet]) throw new Error('El archivo no contiene la hoja '+profile.sheet+'.');
    const sheet=workbook.Sheets[profile.sheet];
    const matrix=root.XLSX.utils.sheet_to_json(sheet,{header:1,defval:null,raw:true,range:0,blankrows:true});
    matrix.forEach((cells,row)=>cells.forEach((value,column)=> {
      const cell=sheet[root.XLSX.utils.encode_cell({r:row,c:column})];
      if(cell?.t==='e') cells[column]='#ERROR_EXCEL:'+String(cell.w??cell.v);
    }));
    // Preserve Excel display formatting for text identifiers, without converting quantities to strings.
    matrix.slice(0,25).forEach((cells,index)=>cells.forEach((value,column)=> {
      if (header(value)!=='CVE_ART') return;
      for (let row=index+1;row<matrix.length;row++) {
        const cell=sheet[root.XLSX.utils.encode_cell({r:row,c:column})];
        if (cell && cell.t==='n' && cell.w) matrix[row][column]=cell.w;
      }
    }));
    return normalize(matrix,{...options,file,date1904:!!workbook.Workbook?.WBProps?.date1904});
  }
  root.ErpImport=Object.freeze({header,number,date,normalize,read});
})(globalThis);
