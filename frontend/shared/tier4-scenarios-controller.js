(function(root){
  'use strict';
  function mount(getGroups){
    const $=id=>document.getElementById(id);
    let session=null,suppliers={general:null,t53:null},scenarios=[],selected=null,generation=0,approvals={};
    const requests={general:0,t53:0};
    function calculate(){
      selected=null;
      scenarios=root.ProviderScenarios.build(session?getGroups():[],suppliers,{cutoff:session?.dashboardData.cutoff||'',branch:'JUAREZ_TOTAL',erpFile:session?.sources?.[0]?.name||session?.fileName||'',partialERP:session?.status==='lista parcial'},approvals);
      $('supplierSummary').textContent=session?`Corte ${session.dashboardData.cutoff} | Juárez total | ${session.status==='lista parcial'?'ERP parcial':'ERP completo'} | Misma necesidad para ambos proveedores. Lead time sin definir.`:'Publica primero el ERP de Juárez.';
      $('compareSuppliersButton').disabled=!session;
      root.ProviderScenariosUI.render(scenarios,null);
    }
    for(const kind of ['general','t53']){
      const input=$(kind==='general'?'generalSupplierInput':'t53SupplierInput'),status=$(kind==='general'?'generalSupplierStatus':'t53SupplierStatus');
      input.addEventListener('change',async event=>{
        const file=event.target.files[0];if(!file||!session)return;
        const token=++requests[kind],version=generation;$('supplierError').hidden=true;status.textContent='Validando '+file.name+'; se conserva la lista anterior.';
        try{
          const next=await root.Tier4ProviderImport.read(file,kind);if(token!==requests[kind]||version!==generation)return;
          suppliers[kind]=next;delete approvals[kind];root.ProviderScenariosUI.clearReview();status.textContent=file.name+' | '+next.offers.length+' ofertas válidas';calculate();
        }catch(error){if(token!==requests[kind]||version!==generation)return;status.textContent=suppliers[kind]?.fileName||'Sin lista válida';$('supplierError').hidden=false;$('supplierError').textContent='No se sustituyó la lista: '+error.message;}
        finally{if(token===requests[kind]&&version===generation)input.value='';}
      });
    }
    $('compareSuppliersButton').addEventListener('click',calculate);
    $('scenarioCards').addEventListener('click',event=>{
      const button=event.target.closest('[data-scenario]');if(!button||button.disabled)return;
      const s=scenarios.find(s=>s.id===button.dataset.scenario);if(!s?.loaded)return;
      selected=s.id;root.ProviderScenariosUI.render(scenarios,selected);
    });
    $('exportSupplierButton').addEventListener('click',()=>root.ProviderScenariosUI.exportSelected(scenarios.find(s=>s.id===selected)));
    function setSession(next){generation++;approvals={};root.ProviderScenariosUI.clearReview();session=next;suppliers={general:null,t53:null};$('supplierError').hidden=true;
      for(const kind of ['general','t53']){const input=$(kind==='general'?'generalSupplierInput':'t53SupplierInput');input.value='';input.disabled=!session;$(kind==='general'?'generalSupplierStatus':'t53SupplierStatus').textContent='Sin archivo cargado';}calculate();}
    root.ProviderScenariosUI.connectReview((provider,measure,approval)=>{approvals[provider]??={};approvals[provider][measure]=[approval];calculate();});
    setSession(null);return {setSession};
  }
  root.Tier4ScenariosController=Object.freeze({mount});
})(globalThis);
