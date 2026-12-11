(function (root) {
  'use strict';
  const common = ['CVE_ART','DESCRIPCION','CTRL_ALM','MEDIDA','MARCA','TIER','ULT_COSTO','EXIST','FCH_ULTCOM','FCH_ULTVTA','ACUM_VTS_3M'];
  const aliases = {ULT_COSTO:['ULT_COST','ULTIMO_COSTO','ULTIMO_COST','COSTO_ULTIMO','ULT_COSTO_NETO'], DESCRIPCION:['DESCR'], PRECIO_PUBLICO:['Precio público']};
  function profile(id, label, branches, sales, controls) {
    const fieldPolicies=id==='general'?Object.freeze({
      ACUM_VTS_3M:Object.freeze({empty:'zero'}),
      'ACUM_VTS_6M.SUM':Object.freeze({empty:'zero'}),
      ULT_COSTO:Object.freeze({empty:'warning',zero:'warning'})
    }):Object.freeze({ACUM_VTS_3M:Object.freeze({empty:'zero'})});
    return Object.freeze({id, label, version:id==='chihuahua'?4:2, sheet:'Consulta1', branches, sales, controls, aliases,fieldPolicies,
      required:[...common,...branches,...sales], numeric:['TIER','ULT_COSTO','EXIST','ACUM_VTS_3M',...branches,...sales],
      dates:['FCH_ULTCOM','FCH_ULTVTA'], optional:['LIN_PROD','PRECIO_PUBLICO']});
  }
  root.ErpProfiles = Object.freeze({general:profile('general','General',['SAT','INS','CUE','TOR'],['ACUM_VTS_6M.SUM'],['PLT']),
    chihuahua:profile('chihuahua','Chihuahua',['FCO','PIS','JUV','PAR','CAMP','TYL'],['ACUM_VTS_PAR'],['PLT','CVT'])});
})(globalThis);
