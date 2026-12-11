(function(root){
  'use strict';
  function mount(getGroups){
    const $=id=>document.getElementById(id),escape=root.ErpImportUI.escapeHtml;
    const money=v=>v===null?'No calculable':new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(v);
    const number=v=>v===null?'Sin demanda':new Intl.NumberFormat('es-MX',{maximumFractionDigits:2}).format(v);
    let session=null,supplier=null,pending=null,generation=0,results=[];
    function render(){
      results=session?root.ProviderLP224.recommend(getGroups(),supplier):[];
      $('lpInput').disabled=!session;
      $('lpContext').textContent=session?`Corte ${session.dashboardData.cutoff} | ERP: ${session.sources?.[0]?.name||session.fileName||'Supabase'} | ${session.status==='lista parcial'?'ERP parcial: recomendaciones sobre registros aceptados':'ERP completo'} | Proveedor: ${supplier?.name||'sin cargar'}${supplier?.quality.rejected?' (lista parcial)':''}`:'Publica primero un análisis ERP.';
      $('lpSummary').textContent=`${results.length} necesidades | ${results.filter(r=>r.status==='Coincidencia válida').length} con coincidencia válida | ${results.filter(r=>r.status==='Requiere revisión'||r.status==='Revisar modelo').length} por revisar. Cantidades del análisis por medida/tier, sin recalcularlas.`;
      const filter=$('lpFilter').value||'ALL';
      $('lpBody').innerHTML=results.filter(r=>filter==='ALL'||(filter==='SAVINGS'?r.options.some(o=>o.savingsRate>=root.INVENTORY_RULES.suppliers.minimumSavingsRate):r.status===filter)).map(r=>{
        const g=r.group,options=r.options.length?r.options:[null];
        return options.map((o,i)=>`<tr><td>${escape(g.measure)}</td><td>${g.tier}</td><td>${escape(o?.model||'Sin modelo confirmado')}</td><td>${number(g.exist)}</td><td>${number(g.monthlyDemand)}</td><td>${number(g.coverage)}</td><td>${number(g.purchase)}${i?' (misma necesidad)':''}</td><td>${escape(o?.provider||r.status)}</td><td>${escape(o?.sku||'—')}</td><td>${o?number(o.stock):'—'}</td><td>${o?money(o.cost)+' ('+o.priceColumn+')':'—'}</td><td>${o?money(o.reference):'—'}</td><td>${o?money(o.savings):'—'}</td><td>${o?.savingsRate!=null?number(o.savingsRate*100)+'%':'No calculable'}</td><td>${o?number(o.quantity):0}</td><td>${number(r.pending)}</td><td>${escape(o?.reason||r.status)}</td></tr>`).join('');
      }).join('')||'<tr><td colspan="17">Sin necesidades para mostrar con el filtro actual.</td></tr>';
    }
    $('lpFilter').addEventListener('change',render);
    function publish(candidate){const previous=supplier;supplier=candidate;try{render();}catch(error){supplier=previous;render();throw error;}}
    $('lpPartialButton').addEventListener('click',()=>{if(!pending)return;try{publish(pending);pending=null;$('lpPartialButton').hidden=true;$('lpError').textContent='Lista parcial publicada: se excluyeron las filas indicadas.';}catch(error){$('lpError').textContent=error.message;}});
    $('lpInput').addEventListener('change',async e=>{
      const file=e.target.files[0];if(!file||!session)return;
      const token=++generation;pending=null;$('lpPartialButton').hidden=true;$('lpError').textContent='Validando '+file.name+'; la lista publicada sigue activa.';
      try{
        const candidate=await root.ProviderLP224.read(file);if(token!==generation)return;
        const q=candidate.quality;
        if(q.rejected){pending=candidate;$('lpPartialButton').hidden=false;$('lpPartialButton').textContent=`Usar ${q.accepted} ofertas válidas y excluir ${q.rejected} (lista parcial)`;$('lpError').textContent=`No se sustituyó la lista: ${q.rejected} filas rechazadas. Revisa el detalle antes de continuar.`;$('lpDetail').textContent=candidate.diagnostics.map(d=>`Fila ${d.row}: ${d.message}`).join('\n');return;}
        publish(candidate);
        $('lpError').textContent='';$('lpDetail').textContent=`Ofertas aceptadas: ${q.accepted}. Filas fuera de las tres marcas: ${q.outside}. AE positivo sustituye AB; AE cero/vacío utiliza AB. AI es la única existencia utilizada.`;
      }catch(error){if(token===generation)$('lpError').textContent='No se sustituyó la lista: '+error.message;}
      finally{if(token===generation)$('lpInput').value='';}
    });
    render();return {setSession(next){generation++;session=next;supplier=null;pending=null;$('lpPartialButton').hidden=true;$('lpInput').value='';$('lpError').textContent='';$('lpDetail').textContent='';render();}};
  }
  root.PurchaseOpportunities=Object.freeze({mount});
})(globalThis);
