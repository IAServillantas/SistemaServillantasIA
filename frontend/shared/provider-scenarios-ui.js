(function(root){
  'use strict';
  const $=id=>document.getElementById(id),esc=v=>root.ErpImportUI.escapeHtml(v);
  const number=v=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:1}).format(v);
  const money=v=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(v);
  let current=[],review=null,onConfirm=null;
  function renderReview(){
    const box=$('scenarioReview');if(!box)return;
    const scenario=current.find(s=>s.id===review?.provider),line=scenario?.lines.find(l=>l.measure===review?.measure);
    if(!line){box.hidden=true;box.innerHTML='';return;}
    box.hidden=false;
    box.innerHTML=`<h3>Revisar ${esc(scenario.name)} · ${esc(line.measure)}</h3><p>Necesidad del grupo: ${number(line.need)} piezas. Esta confirmación solo aplica a este proveedor, grupo y sesión; no cambia el inventario.</p><h4>Productos del ERP en este grupo</h4><ul>${line.internalProducts.map(p=>`<li>${esc(p.sku)} · ${esc(p.description)}</li>`).join('')}</ul><label for="reviewOffer">Oferta del proveedor</label><select id="reviewOffer"><option value="">Selecciona una oferta para revisar</option>${line.candidates.map(o=>`<option value="${esc(o.sku)}">${esc(o.sku)} · ${esc(o.description)} · ${number(o.stock)} piezas · ${money(o.cost)}${o.confirmed?' · Confirmada':''}</option>`).join('')}</select><p id="reviewOfferDetail"></p><p>Verifica modelo, aplicación, carga y velocidad antes de confirmar que puede cubrir la necesidad de este grupo.</p><label><input id="reviewConsent" type="checkbox"> Confirmo que la oferta seleccionada es una alternativa válida para este grupo.</label><div><button id="confirmScenarioMatch" type="button" disabled>Confirmar equivalencia y recalcular</button> <button id="closeScenarioReview" type="button">Cerrar revisión</button></div>`;
    const update=()=>{const offer=line.candidates.find(o=>o.sku===$('reviewOffer').value);$('reviewOfferDetail').textContent=offer?`${offer.description} | Disponible: ${offer.stock} | Costo: ${money(offer.cost)}`:'';$('confirmScenarioMatch').disabled=!offer||!$('reviewConsent').checked;};
    $('reviewOffer').addEventListener('change',()=>{$('reviewConsent').checked=false;update();});$('reviewConsent').addEventListener('change',update);
    $('closeScenarioReview').addEventListener('click',()=>{review=null;renderReview();});
    $('confirmScenarioMatch').addEventListener('click',()=>{
      const offer=line.candidates.find(o=>o.sku===$('reviewOffer').value);if(!offer||!$('reviewConsent').checked||!onConfirm)return;
      onConfirm(scenario.id,line.measure,{sku:offer.sku,confirmedAt:new Date().toISOString()});
      $('scenarioReview').scrollIntoView?.({behavior:'smooth',block:'center'});
    });
  }
  function connectReview(callback){
    onConfirm=callback;
    $('supplierBody').addEventListener('click',event=>{const button=event.target.closest('[data-review-provider]');if(!button)return;review={provider:button.dataset.reviewProvider,measure:button.dataset.reviewMeasure};renderReview();$('scenarioReview').scrollIntoView?.({behavior:'smooth',block:'center'});});
  }
  function clearReview(){review=null;renderReview();}
  function render(scenarios,selected){
    current=scenarios;
    $('scenarioSelected').textContent=selected?'Escenario seleccionado: '+scenarios.find(s=>s.id===selected)?.name+' (un solo proveedor).':scenarios.some(s=>s.loaded&&!s.pieces&&s.pendingNeeds)?'Las listas están cargadas, pero no hay asignaciones confirmadas. Usa Revisar coincidencias en el detalle; también puedes seleccionar y exportar el escenario con sus faltantes.':'Selecciona un escenario completo; no se combinarán proveedores.';
    $('scenarioCards').innerHTML=scenarios.map(s=>`<article class="scenario-card"><h3>${esc(s.name)}</h3><p>Principal · Tier 4 · Misma prioridad</p><p>${esc(s.fileName||'Lista no cargada')}</p><dl><dt>Necesidades completas / parciales</dt><dd>${s.loaded?`${s.complete} / ${s.partial} de ${s.totalNeeds}`:'—'}</dd><dt>Productos del proveedor</dt><dd>${s.loaded?s.products:'—'}</dd><dt>Piezas sugeridas</dt><dd>${s.loaded?s.pieces:'—'}</dd><dt>Cobertura por piezas</dt><dd>${s.loaded&&s.coverage!==null?number(s.coverage*100)+'%':'—'}</dd><dt>Importe estimado de piezas cubiertas</dt><dd>${s.loaded?money(s.amount):'—'}</dd><dt>Lead time</dt><dd>Sin definir</dd><dt>Urgentes completos / parciales</dt><dd>${s.loaded?`${s.urgentComplete} / ${s.urgentPartial} de ${s.urgentTotal}`:'—'}</dd><dt>Sin cubrir</dt><dd>${s.loaded?`${s.pendingNeeds} necesidades / ${s.pendingPieces} piezas`:'—'}</dd></dl><button type="button" data-scenario="${s.id}" ${!s.loaded?'disabled':''}>${selected===s.id?'Seleccionado':'Seleccionar escenario'}</button></article>`).join('');
    $('supplierBody').innerHTML=scenarios.flatMap(s=>s.lines.map(l=>`<tr><td>${esc(s.name)}</td><td>${esc(l.measure)}</td><td>${l.urgent?'Quiebre':'Reposición'}</td><td>${number(l.need)}</td><td>${number(l.need-l.pending)}</td><td>${number(l.pending)}</td><td>${esc(l.allocations.map(a=>a.sku+' × '+a.quantity).join('; ')||'—')}</td><td>${esc(l.reason)} ${l.candidates.length?`<button type="button" data-review-provider="${s.id}" data-review-measure="${esc(l.measure)}">Revisar coincidencias</button>`:""}</td></tr>`)).join('')||'<tr><td colspan="8">No hay necesidades de compra en PLT tier 4 para esta unidad.</td></tr>';
    $('exportSupplierButton').disabled=!selected;renderReview();
    $('supplierQuality').textContent=scenarios.map(s=>{const q=s.quality;return `${s.name}: ${!s.loaded?'sin lista':`${q?.total??0} filas; excluidas por medida ${q?.excludedMeasure??0}, existencia ${q?.excludedStock??0}, costo ${q?.excludedCost??0}, reencauche ${q?.excludedRetread??0}; códigos duplicados sin asignar ${s.duplicateCodes}`}`;}).join(' | ');
  }
  function exportSelected(s){
    if(!s||!s.loaded)return;
    const context={Proveedor:s.name,Tier:4,Corte:s.cutoff,Unidad:s.branch,Archivo_ERP:s.erpFile,Archivo_proveedor:s.fileName,Estado_ERP:s.partialERP?'Parcial':'Completo',Lead_time:'Sin definir'};
    const order=s.lines.flatMap(l=>l.allocations.map(a=>({...context,Medida:l.measure,SKU_proveedor:a.sku,Descripcion:a.description,Coincidencia:a.matchMethod,Confirmada_en:a.confirmedAt||"",Compra:a.quantity,Costo:a.cost,Importe:a.quantity*a.cost,Necesidad:l.need,Urgente:l.urgent?'Si':'No'})));
    const missing=s.lines.filter(l=>l.pending>0).map(l=>({...context,Medida:l.measure,Necesidad:l.need,Pendiente:l.pending,Motivo:l.reason}));
    const book=root.XLSX.utils.book_new();root.XLSX.utils.book_append_sheet(book,root.XLSX.utils.json_to_sheet(order.length?order:[{...context,Mensaje:'Sin asignaciones confirmadas; revisar faltantes.'}]),'Pedido');root.XLSX.utils.book_append_sheet(book,root.XLSX.utils.json_to_sheet(missing.length?missing:[{Mensaje:'Sin necesidades pendientes'}]),'Sin cubrir');
    root.XLSX.writeFile(book,`${s.pieces?"pedido":"revision"}_${s.id}_tier4_${s.branch}_${s.cutoff.replaceAll('/','-')}${s.partialERP?'_erp_parcial':''}.xlsx`);
  }
  root.ProviderScenariosUI=Object.freeze({render,exportSelected,connectReview,clearReview});
})(globalThis);
