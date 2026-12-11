(function(root) {
  'use strict';
  const freeze=value=> { if (value && typeof value==='object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
  function create() {
    let active=null, pending=null, generation=0, sequence=0;
    return {
      get active(){return active;}, get pending(){return pending;},
      cancel(){generation++;pending=null;},
      clear(){generation++;pending=null;active=null;},
      async prepare(loader) {
        const token=++generation; pending=null;
        try { const candidate=await loader(); if(token!==generation)return null; pending=freeze(candidate);return pending; }
        catch(error){if(token!==generation)return null;throw error;}
      },
      publish(build,allowPartial=false,commit=()=>{}) {
        if(!pending)throw new Error('Valida primero un archivo.');
        if(pending.diagnostics.some(item=>item.severity==='blocking'))throw new Error('Resuelve los errores bloqueantes.');
        if(pending.quality.rejected && !allowPartial)throw new Error('Confirma explícitamente la exclusión de registros.');
        const effectiveRules=JSON.parse(JSON.stringify(root.INVENTORY_RULES));
        const dashboardData=build(pending,effectiveRules);
        const next=freeze({sessionId:'session-'+(++sequence),schemaVersion:1,createdAt:new Date().toISOString(),cutoffDate:pending.cutoffDate,
          profile:pending.profile,sources:[pending.source],normalizedRows:pending.rows,diagnostics:pending.diagnostics,qualitySummary:pending.quality,
          effectiveRules,dashboardData,status:pending.quality.rejected?'lista parcial':'lista'});
        commit(next);
        active=next;pending=null;return next;
      }
    };
  }
  root.AnalysisSession=Object.freeze({create});
})(globalThis);
