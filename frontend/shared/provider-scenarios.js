(function(root){
  'use strict';
  const providers=Object.freeze([{id:'general',name:'Tire Direct',tier:4,role:'principal',priority:1,leadTime:null},{id:'t53',name:'Regio',tier:4,role:'principal',priority:1,leadTime:null}]);
  const normalized=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim().replace(/\s+/g,' ');
  function modelKey(product){
    if(product.model)return normalized(product.model);
    let text=' '+normalized(product.description)+' ';
    for(const token of [product.measure,product.brand,'LLANTA']){const key=normalized(token);if(key)text=text.replace(' '+key+' ',' ');}
    return text.trim();
  }
  function matches(row,offer){
    const a=modelKey(row),b=modelKey(offer);
    return normalized(row.measure)===normalized(offer.measure)&&a.length>0&&/[A-Z]/.test(a)&&a===b;
  }
  function build(groups,suppliers,context={},approvals={}){
    const needs=groups.filter(g=>g.tier===4&&g.purchase>0);
    const total=needs.reduce((sum,g)=>sum+g.purchase,0);
    return providers.map(provider=>{
      const list=suppliers[provider.id],offers=list?.offers||[];
      // Duplicated supplier codes are ambiguous; do not double-count their availability.
      const occurrences=new Map();offers.forEach(o=>occurrences.set(o.sku,(occurrences.get(o.sku)||0)+1));
      const valid=offers.filter(o=>o.sku&&occurrences.get(o.sku)===1&&Number.isFinite(o.cost)&&o.cost>0&&Number.isFinite(o.stock)&&o.stock>=0);
      const remaining=new Map(valid.map(o=>[o.sku,Math.floor(o.stock)]));
      const lines=[...needs].sort((a,b)=>Number(b.criterion==='Quiebre')-Number(a.criterion==='Quiebre')||String(a.measure).localeCompare(String(b.measure))).map(g=>{
        const same=valid.filter(o=>normalized(g.measure)===normalized(o.measure));
        // A grouped need cannot be assigned to one model without evidence for every constituent SKU.
        const confirmed=approvals[provider.id]?.[g.measure]||[];
        const compatible=same.filter(o=>confirmed.some(a=>a.sku===o.sku)||(g.rows.length>0&&g.rows.every(r=>matches(r,o)))).sort((a,b)=>a.cost-b.cost||String(a.sku).localeCompare(String(b.sku)));
        let pending=g.purchase;const allocations=[];
        for(const offer of compatible){const quantity=Math.min(pending,remaining.get(offer.sku));if(quantity>0){const approval=confirmed.find(a=>a.sku===offer.sku);allocations.push({...offer,quantity,provider:provider.name,matchMethod:approval?'Confirmada por usuario':'Descriptor coincidente',confirmedAt:approval?.confirmedAt||null});pending-=quantity;remaining.set(offer.sku,remaining.get(offer.sku)-quantity);}if(pending===0)break;}
        return {measure:g.measure,tier:4,need:g.purchase,stock:g.exist,demand:g.monthlyDemand,coverage:g.coverage,urgent:g.criterion==='Quiebre',allocations,pending,
          internalProducts:g.rows.map(r=>({sku:r.sku,description:r.description,model:modelKey(r)})),
          candidates:same.map(o=>({...o,confirmed:confirmed.some(a=>a.sku===o.sku),automatic:g.rows.length>0&&g.rows.every(r=>matches(r,o))})),
          reason:!list?'Lista no cargada':!same.length?'Sin oferta válida en la medida':!compatible.length?'Revisar medida + modelo; no se confirmó equivalencia':pending>0?'Existencia insuficiente':'Necesidad cubierta'};
      });
      const allocations=lines.flatMap(l=>l.allocations),pieces=allocations.reduce((s,a)=>s+a.quantity,0);
      return {...provider,...context,loaded:!!list,fileName:list?.fileName||null,quality:list?.quality||null,duplicateCodes:[...occurrences.values()].filter(n=>n>1).length,
        lines,totalNeeds:needs.length,totalPieces:total,complete:lines.filter(l=>l.pending===0).length,partial:lines.filter(l=>l.pending>0&&l.pending<l.need).length,
        products:new Set(allocations.map(a=>a.sku)).size,pieces,coverage:total?pieces/total:null,amount:allocations.reduce((s,a)=>s+a.quantity*a.cost,0),
        urgentTotal:lines.filter(l=>l.urgent).length,urgentComplete:lines.filter(l=>l.urgent&&l.pending===0).length,urgentPartial:lines.filter(l=>l.urgent&&l.pending>0&&l.pending<l.need).length,
        pendingNeeds:lines.filter(l=>l.pending>0).length,pendingPieces:total-pieces};
    });
  }
  root.ProviderScenarios=Object.freeze({providers,modelKey,matches,build});
})(globalThis);
