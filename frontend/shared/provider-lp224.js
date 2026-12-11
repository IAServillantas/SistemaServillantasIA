(function(root) {
  'use strict';
  const tiers={GOODYEAR:1,COOPER:2,KELLY:3};
  const text=v=>String(v??'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/\s+/g,' ');
  const measure=v=>text(v).replace(/\s+/g,'');
  const words=v=>text(v).replace(/[^A-Z0-9]+/g,' ').trim();
  const empty=v=>v==null||String(v).trim()==='';
  function parse(matrix,name) {
    const expected={1:'MARCA',3:'CODIGO',7:'DISENO',8:'MEDIDA',9:'MODELO',27:'MONO BRAND',30:'PROMOCION',34:'INVENTARIO'};
    const header=matrix[8]||[];
    for(const [column,label] of Object.entries(expected))if(!text(header[column]).includes(label))throw Error('Estructura LP 224 incompatible en columna '+root.XLSX.utils.encode_col(Number(column))+'.');
    const offers=[],diagnostics=[],quality={read:0,accepted:0,outside:0,rejected:0};const seen=new Set();
    matrix.slice(9).forEach((r,i)=>{
      if(r.every(empty))return;
      const brand=text(r[1]);if(!tiers[brand]){quality.outside++;return;}quality.read++;
      const row=i+10,sku=String(r[3]??'').trim();
      const ae=empty(r[30])?{state:'empty',value:null}:root.ErpImport.number(r[30]);
      const priceColumn=ae.state==='valid'&&ae.value>0?'AE':'AB';
      const cost=priceColumn==='AE'?ae:root.ErpImport.number(r[27]),stock=root.ErpImport.number(r[34]);
      const errors=[];
      if(!sku||seen.has(sku))errors.push('Código vacío o duplicado');seen.add(sku);
      if(ae.state==='invalid'||(ae.state==='valid'&&ae.value<0))errors.push('AE inválido: no se sustituye por AB');
      if(cost.state!=='valid'||cost.value<=0)errors.push('Costo efectivo inválido');
      if(stock.state!=='valid'||stock.value<0||!Number.isInteger(stock.value))errors.push('Existencia AI inválida');
      if(empty(r[8])||empty(r[7]))errors.push('Falta medida o diseño/modelo');
      if(errors.length){quality.rejected++;diagnostics.push({row,message:errors.join('; ')});return;}
      offers.push({sku,brand,tier:tiers[brand],measure:measure(r[8]),model:text(r[7]),description:String(r[9]??''),loadSpeed:empty(r[11])||empty(r[12])?null:text(r[11])+text(r[12]),construction:text(r[13]),runflat:text(r[14]),cost:cost.value,stock:stock.value,priceColumn,rawAB:r[27],rawAE:r[30],minimum:r[32]??null,row,provider:'LP 224 — '+brand});quality.accepted++;
    });
    if(!offers.length)throw Error('No hay ofertas válidas LP 224.');
    return {name,offers,diagnostics,quality};
  }
  async function read(file){
    const w=root.XLSX.read(await file.arrayBuffer(),{type:'array',cellDates:false}),s=w.Sheets['LP 224-Consumer'];
    if(!s)throw Error('Falta la hoja LP 224-Consumer.');
    const matrix=root.XLSX.utils.sheet_to_json(s,{header:1,range:0,raw:true,defval:null});
    matrix.forEach((r,i)=>r.forEach((v,j)=>{if(s[root.XLSX.utils.encode_cell({r:i,c:j})]?.t==='e')r[j]='#ERROR_EXCEL';}));
    return parse(matrix,file.name);
  }
  function matches(row,offer){
    const model=words(offer.model),description=' '+words(row.description)+' ';
    return row.tier===offer.tier && measure(row.measure)===offer.measure && model.length>0 && description.includes(' '+model+' ');
  }
  function recommend(groups,supplier){
    const remaining=new Map((supplier?.offers||[]).map(o=>[o.sku,o.stock]));
    return groups.filter(g=>g.purchase>0).map(group=>{
      const candidates=(supplier?.offers||[]).filter(o=>o.tier===group.tier&&o.measure===measure(group.measure));
      const compatible=candidates.filter(o=>group.rows.some(r=>matches(r,o)));
      const complete=compatible.filter(o=>group.rows.every(r=>matches(r,o)));
      const offers=complete.length?complete:compatible;
      let pending=group.purchase;
      const options=offers.sort((a,b)=>a.cost-b.cost||a.sku.localeCompare(b.sku)).map(o=>{
        const matched=group.rows.filter(r=>matches(r,o));
        const costs=matched.filter(r=>r.cost>0);
        const dated=costs.filter(r=>r.daysSincePurchase!==null).sort((a,b)=>a.daysSincePurchase-b.daysSincePurchase);
        const units=costs.reduce((s,r)=>s+r.exist,0);
        const reference=dated[0]?.cost??(units>0?costs.reduce((s,r)=>s+r.cost*r.exist,0)/units:costs.length?costs.reduce((s,r)=>s+r.cost,0)/costs.length:null);
        const specs=matched.every(r=>{
          const d=' '+words(r.description)+' ';
          return o.loadSpeed && d.includes(' '+words(o.loadSpeed)+' ') && (!o.construction||o.construction==='-'||d.includes(' '+words(o.construction)+' ')) && (!o.runflat||o.runflat==='-'||d.includes(' '+words(o.runflat)+' '));
        });
        const review=!complete.includes(o)||!empty(o.minimum)||!specs;
        const quantity=review?0:Math.min(pending,remaining.get(o.sku));pending-=quantity;remaining.set(o.sku,remaining.get(o.sku)-quantity);
        const savings=reference===null?null:reference-o.cost;
        return {...o,reference,savings,savingsRate:reference===null?null:savings/reference,quantity,review,
          reason:!complete.includes(o)?'Grupo con varios modelos: revisar asignación':!empty(o.minimum)?'Validar condición de volumen mínimo AG: '+o.minimum:!specs?'Medida y modelo coinciden; verificar carga, velocidad y construcción':o.stock===0?'Coincidencia sin existencias':quantity===0?'Necesidad cubierta por otra oferta':'Medida + modelo, especificaciones y tier compatibles; reposición'};
      });
      return {group,options,pending,status:!supplier?'Sin proveedor cargado':!offers.length?(candidates.length?'Revisar modelo':'Sin coincidencia'):options.some(o=>o.review)?'Requiere revisión':options.some(o=>o.quantity>0)?'Coincidencia válida':'Sin disponibilidad'};
    });
  }
  root.ProviderLP224=Object.freeze({read,parse,recommend,matches});
})(globalThis);
