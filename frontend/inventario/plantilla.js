(() => {
  'use strict';
  const $=id=>document.getElementById(id),escape=ErpImportUI.escapeHtml;
  const fields=[['sku','SKU'],['description','Descripción / modelo'],['measure','Medida'],['tier','Tier'],['brand','Marca'],['lastPurchase','Última compra'],['lastSale','Última venta'],['daysSincePurchase','Días desde compra'],['daysSinceSale','Días desde venta'],['systemStock','EXIST ERP'],['sat','SAT'],['ins','INS'],['cue','CUE'],['tor','TOR'],['availableStock','Disponible'],['reservedStock','Apartado / no disponible'],['sales3','Ventas 3M'],['sales6','Ventas 6M'],['monthlyDemand','Demanda mensual'],['coverage','Cobertura días'],['purchase','Compra recomendada por artículo'],['cost','Último costo'],['purchaseAmount','Importe estimado compra'],['quality','Observaciones de calidad']];
  let session=null,articles=[],visible=[],page=1;
  const format=new Intl.NumberFormat('es-MX',{maximumFractionDigits:2});
  function prepare(next){
    const raw=new Map((next.normalizedRows||[]).map(r=>[r.CVE_ART,r]));
    const diagnostics=new Map();
    for(const d of (next.diagnostics||[])){if(!diagnostics.has(d.row))diagnostics.set(d.row,[]);diagnostics.get(d.row).push(d.message);}
    return next.dashboardData.rows.map(row=>{
      const original=raw.get(row.sku)||{};
      const lastSale=original.FCH_ULTVTA||row.lastSale||null;
      const cutoffTs=Date.parse(next.cutoffDate||next.dashboardData.cutoff||'');
      const saleTs=lastSale?Date.parse(lastSale):NaN;
      return {...row,
        lastSale:lastSale?String(lastSale).includes('-')?String(lastSale).split('-').reverse().join('/'):lastSale:null,
        daysSinceSale:Number.isFinite(cutoffTs)&&Number.isFinite(saleTs)?Math.floor((cutoffTs-saleTs)/86400000):(row.daysSinceSale??null),
        cost:row.cost>0?row.cost:null,
        purchaseAmount:row.cost>0?Math.round(row.purchase*row.cost*100)/100:null,
        quality:(diagnostics.get(original._sourceRow)||[]).join(' | ')};
    });
  }
  function render(){
    const pages=Math.max(1,Math.ceil(visible.length/100));page=Math.max(1,Math.min(page,pages));
    $('rows').innerHTML=visible.slice((page-1)*100,page*100).map(row=>'<tr>'+fields.map(([key])=>'<td>'+escape(row[key]===null||row[key]===undefined?'—':typeof row[key]==='number'?format.format(row[key]):row[key])+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="24">Carga y publica un ERP para consultar artículos, o ajusta los filtros.</td></tr>';
    $('summary').textContent=session?`${visible.length} de ${articles.length} artículos · ${format.format(visible.reduce((s,r)=>s+r.availableStock,0))} disponibles · ${format.format(visible.reduce((s,r)=>s+r.reservedStock,0))} apartadas · ${visible.filter(r=>r.purchase>0).length} artículos con compra recomendada`:'Sin artículos publicados.';
    $('exportButton').disabled=!session;
    $('page').textContent=`Página ${page} de ${pages}`;$('previous').disabled=page===1;$('next').disabled=page===pages;
  }
  function filter(){
    const q=$('search').value.trim().toLocaleLowerCase('es-MX');
    visible=articles.filter(r=>(!q||[r.sku,r.description,r.measure,r.brand].join(' ').toLocaleLowerCase('es-MX').includes(q))&&(!$('measure').value||r.measure===$('measure').value)&&(!$('tier').value||r.tier===Number($('tier').value))&&(!$('purchase').value||($('purchase').value==='yes'?r.purchase>0:r.purchase===0)));
    page=1;render();
  }
  function reset(){for(const id of ['search','measure','tier','purchase'])$(id).value='';filter();}
  function publish(next){
    const prepared=prepare(next).sort((a,b)=>a.measure.localeCompare(b.measure,'es-MX',{numeric:true})||a.tier-b.tier||a.sku.localeCompare(b.sku));
    const previous={session,articles,visible,page,options:$('measure').innerHTML,filters:['search','measure','tier','purchase'].map(id=>[id,$(id).value])};
    try{session=next;articles=prepared;$('cutoffDate').textContent=next.dashboardData.cutoff||'—';$('measure').innerHTML='<option value="">Todas</option>'+[...new Set(articles.map(r=>r.measure))].filter(Boolean).map(m=>`<option value="${escape(m)}">${escape(m)}</option>`).join('');reset();}
    catch(error){session=previous.session;articles=previous.articles;visible=previous.visible;page=previous.page;$('measure').innerHTML=previous.options;previous.filters.forEach(([id,value])=>$(id).value=value);render();throw error;}
  }
  const importer=ErpImportUI.mount({profile:'general',onPublish:publish,onClear(){session=null;articles=[];$('cutoffDate').textContent='—';$('measure').innerHTML='<option value="">Todas</option>';reset();}});
  $('columns').innerHTML='<tr>'+fields.map(([,label])=>'<th scope="col">'+escape(label)+'</th>').join('')+'</tr>';
  for(const id of ['search','measure','tier','purchase'])$(id).addEventListener(id==='search'?'input':'change',filter);
  $('resetFilters').addEventListener('click',reset);$('previous').addEventListener('click',()=>{page--;render();});$('next').addEventListener('click',()=>{page++;render();});
  $('exportButton').addEventListener('click',()=>{
    if(!session)return;
    const context={Corte:session.dashboardData.cutoff,Archivo_ERP:session.sources?.[0]?.name||session.fileName||'Supabase',Perfil:'General / Juárez',Estado:session.status==='lista parcial'?'Parcial':'Completo',Alcance:'Por artículo; no sumar como compra agrupada'};
    const output=visible.map(row=>({...context,...Object.fromEntries(fields.map(([key,label])=>[label,row[key]??'']))}));
    const book=XLSX.utils.book_new();
    const sheet=XLSX.utils.json_to_sheet(output.length?output:[{...context,Mensaje:'Sin artículos para los filtros seleccionados'}]);
    sheet['!cols']=Object.keys(output[0]||context).map(()=>({wch:22}));
    XLSX.utils.book_append_sheet(book,sheet,'Artículos');
    XLSX.writeFile(book,`articulos_juarez_${session.cutoffDate||session.dashboardData.cutoff||'snapshot'}${session.status==='lista parcial'?'_parcial':''}.xlsx`);
  });
  render();

  (async () => {
    if (window.Auth) {
      const auth = await Auth.requireAuth({ page: '/inventario/' });
      if (!auth) return;
      if (window.AppNav) AppNav.mountTopNav({ auth, page: '/inventario/' });
    }
    if (window.InventorySync) {
      try {
        const remote = await InventorySync.loadActive('general');
        if (remote && Array.isArray(remote.rows) && remote.rows.length) {
          const upgraded = Inventory.upgrade(remote);
          publish({
            dashboardData: upgraded,
            cutoffDate: upgraded.cutoff || '',
            fileName: upgraded.fileName || 'Supabase',
            sources: [{ name: upgraded.fileName || 'Supabase' }],
            status: upgraded.partial ? 'lista parcial' : 'completo'
          });
          $('sourceStatus').textContent = `${upgraded.fileName || 'Snapshot'} | ${format.format(upgraded.rows.length)} SKU PLT | corte ${upgraded.cutoff || '--'} (Supabase)`;
        }
      } catch (err) {
        console.warn('Cargar Supabase:', err.message || err);
      }
    }
  })();

  // Pure projection exposed for regression checks; no operational data is persisted.
  window.ArticleTemplate=Object.freeze({prepare,importer});
})();
