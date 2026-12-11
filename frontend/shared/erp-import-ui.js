(function(root) {
  'use strict';
  function mount({profile,onPublish,onClear}) {
    const store=root.AnalysisSession.create(),$=id=>document.getElementById(id);
    let selected=null,request=0;
    const label=root.ErpProfiles[profile].label;
    const exportIds=['exportButton','exportMeasuresButton'];
    function refresh() {
      const session=store.active;
      $('cutoffDate').textContent=session?session.dashboardData.cutoff:'--';
      $('sourceStatus').textContent=session?`Análisis publicado | Corte: ${session.dashboardData.cutoff} | ERP: ${session.sources[0].name} | Perfil: ${label} | Estado: ${session.status==='lista parcial'?'Parcial':'Completo'}`:'Sin sesión de análisis. Carga un Excel ERP.';
      exportIds.forEach(id=>{const button=$(id);if(button)button.disabled=!session;});
    }
    function resetCandidate() {
      request++;store.cancel();$('publishErpButton').disabled=true;$('publishPartialButton').hidden=true;
      $('qualitySummary').textContent='';$('qualityDetail').textContent='';$('candidateStatus').textContent='';$('sourceError').hidden=true;
    }
    function showQuality(c) {
      const q=c.quality;
      $('qualitySummary').textContent=`Leídas: ${q.read} | Aceptadas: ${q.accepted} | Fuera de alcance: ${q.outOfScope} | Rechazadas: ${q.rejected} | Advertencias: ${q.warnings}`;
      $('qualityDetail').textContent=c.diagnostics.length?c.diagnostics.map(d=>`${d.severity} | ${d.code} | ${d.fileName} | ${d.sheet} | fila ${d.row??'—'}, columna ${d.column??'—'} | ${d.message} | Valor: ${String(d.raw??'vacío')}`).join('\n'):'Sin diagnósticos.';
      const blocked=c.diagnostics.some(d=>d.severity==='blocking');
      $('publishErpButton').disabled=blocked||q.rejected>0;
      $('publishPartialButton').hidden=blocked||q.rejected===0;
      $('publishPartialButton').textContent=`Publicar excluyendo ${q.rejected} registros (lista parcial)`;
    }
    $('erpProfile').textContent=label;
    $('excelInput').addEventListener('change',event=>{resetCandidate();selected=event.target.files[0]||null;$('candidateStatus').textContent=selected?`Archivo por validar: ${selected.name}`:'';});
    $('erpCutoff').addEventListener('change',resetCandidate);
    $('validateErpButton').addEventListener('click',async()=>{
      resetCandidate();const token=request;
      if(!selected){$('sourceError').textContent='Selecciona un archivo ERP.';$('sourceError').hidden=false;return;}
      const file=selected,cutoffDate=$('erpCutoff').value;
      $('candidateStatus').textContent=`Validando candidato: ${file.name} | Corte: ${cutoffDate||'sin seleccionar'} | Perfil: ${label}. El análisis publicado no cambia.`;
      try {
        if(root.ErpImport.date(cutoffDate).state!=='valid')throw new Error('Selecciona una fecha de corte válida.');
        const c=await store.prepare(()=>root.ErpImport.read(file,{profile,cutoffDate}));
        if(!c||token!==request)return;
        $('candidateStatus').textContent=`Candidato validado: ${file.name} | Corte: ${cutoffDate} | Perfil: ${label}. Pendiente de publicación.`;
        showQuality(c);
      } catch(error){if(token!==request)return;$('sourceError').textContent=`No se publicó la nueva carga: ${error.message}${store.active?' Continúa activo el análisis identificado arriba.':''}`;$('sourceError').hidden=false;}
    });
    function publish(partial) {
      try {
        store.publish(root.ErpDashboardAdapter.build,partial,onPublish);
        $('candidateStatus').textContent='Sesión publicada.';$('publishErpButton').disabled=true;$('publishPartialButton').hidden=true;$('sourceError').hidden=true;
        refresh();
      } catch(error){$('sourceError').textContent='No se publicó la nueva carga: '+error.message;$('sourceError').hidden=false;refresh();}
    }
    $('publishErpButton').addEventListener('click',()=>publish(false));
    $('publishPartialButton').addEventListener('click',()=>publish(true));
    $('restoreDataButton').addEventListener('click',()=>{resetCandidate();onClear();store.clear();selected=null;$('excelInput').value='';$('erpCutoff').value='';refresh();});
    refresh();return {store,refresh};
  }
  const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  root.ErpImportUI=Object.freeze({mount,escapeHtml});
})(globalThis);
