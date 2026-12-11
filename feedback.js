// =====================================================================
// CENTRAL DE FEEDBACK — botão e janela comuns a todos os módulos
// (11/12/2026, pedido do Ander: "o feedback pode estender a todos os
// módulos"). O CRM tem a sua própria versão, com a aba "Solicitações" do
// administrador, que mostra as solicitações de TODOS os módulos.
//
// Como funciona:
// - Cada módulo carrega este arquivo com <script src="feedback.js"></script>
//   no fim da página. Nada mais precisa mudar no módulo.
// - Usa o que todo módulo já tem: a função lerToken() (crachá) e a
//   constante SUPA_SISTEMA (de qual registro é a página: "compras",
//   "compras_teste"...). O Worker anota o módulo a partir dela.
// - Quem decide o que cada pessoa vê é o Worker (feedback-listar devolve só
//   as próprias, menos para o admin). Aqui é só a tela.
// - Todo texto vindo do servidor passa por escapar() antes de entrar na tela.
// - Não guarda nada no navegador.
// =====================================================================
(function(){
  'use strict';
  var WORKER_DO_FEEDBACK='https://daluminium-api.daluminium2.workers.dev';
  var TIPOS=[['erro','Erro no sistema'],['melhoria','Sugestão de melhoria'],['funcao','Nova função'],['dificuldade','Dificuldade de uso'],['elogio','👏 Elogio'],['outro','Outro']];
  var STATUS=[['recebido','Recebido'],['lido','Lido'],['analise','Em análise'],['aprovado','Aprovado'],['desenvolvimento','Em desenvolvimento'],['implementado','Implementado'],['descartado','Descartado']];
  var COR_STATUS={recebido:'#6B7280',lido:'#15803D',analise:'#2563EB',aprovado:'#7C3AED',desenvolvimento:'#B45309',implementado:'#15803D',descartado:'#B91C1C'};
  var estado={tipo:'',itens:[],carregado:false,erro:''};

  // ---- regras (puras) ----
  function escapar(t){ return String(t==null?'':t).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function rotulo(lista,id){ for(var i=0;i<lista.length;i++){ if(lista[i][0]===id) return lista[i][1]; } return id||'—'; }
  function dataHora(ts){ var d=new Date(ts); if(!ts||isNaN(d)) return '—'; return d.toLocaleDateString('pt-BR')+' '+d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}); }
  function validar(f){
    if(!f.tipo) return 'Escolha o tipo da solicitação.';
    if(String(f.titulo||'').trim().length<3) return 'Escreva o assunto.';
    if(String(f.descricao||'').trim().length<5) return 'Explique o que aconteceu, nem que seja em poucas palavras.';
    return '';
  }

  // ---- crachá e registro (do próprio módulo) ----
  function cracha(){ try{ return (typeof lerToken==='function')?lerToken():null; }catch(e){ return null; } }
  function meuLogin(){ var t=cracha(); return String((t&&t.dados&&t.dados.u)||'').toLowerCase(); }
  // O Portal nao tem SUPA_SISTEMA: la so serve para o aviso ao admin, e a
  // lista e pedida pelo registro do CRM (o Worker devolve todas ao admin).
  function registroDaPagina(){
    try{
      if(typeof SUPA_SISTEMA!=='undefined') return SUPA_SISTEMA;
      if(typeof ambienteDeTeste==='function') return ambienteDeTeste()?'crm_teste':'crm';
    }catch(e){}
    return '';
  }
  // Pagina que so quer o aviso (CRM e Portal): sem o botao flutuante.
  function soAviso(){ try{ return (typeof FEEDBACK_SO_AVISO!=='undefined') && !!FEEDBACK_SO_AVISO; }catch(e){ return false; } }
  // Conforto de tela: quem e admin quem decide e o Worker (so ele devolve todas).
  function souAdmin(){ var t=cracha(); return String((t&&t.dados&&t.dados.r)||'').toLowerCase()==='admin'; }

  // ---- acesso ao Worker ----
  function pedir(acao,corpo){
    var t=cracha();
    if(!t) return Promise.reject(new Error('sua sessão expirou: entre de novo pelo Portal'));
    var ctl=new AbortController(); var limite=setTimeout(function(){ ctl.abort(); },20000);
    return fetch(WORKER_DO_FEEDBACK,{method:'POST',cache:'no-store',signal:ctl.signal,
      headers:{'Content-Type':'application/json','X-Action':acao,'X-Sistema':registroDaPagina(),'Authorization':'Bearer '+t.token},
      body:JSON.stringify(corpo||{})})
    .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){
      if(!r.ok) throw new Error((j&&j.erro)||('erro '+r.status+' no servidor'));
      return j||{};
    }); })
    .catch(function(e){ throw (e&&e.name==='AbortError')?new Error('o servidor demorou demais para responder'):e; })
    .finally(function(){ clearTimeout(limite); });
  }

  // ---- tela ----
  var CSS=''+
  '#fbd-botao.fbd-flutuante{position:fixed;right:18px;bottom:18px;z-index:8000;background:#994B22;color:#fff;border:0;border-radius:22px;padding:9px 15px;font:600 13px/1 inherit;font-family:inherit;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer}'+
  '#fbd-botao.fbd-flutuante:hover{background:#7E3D1B}'+
  '#fbd-fundo{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:none;align-items:center;justify-content:center;padding:16px}'+
  '#fbd-fundo.aberto{display:flex}'+
  '#fbd-janela{background:#fff;color:#1F2937;border-radius:14px;width:min(640px,100%);max-height:92vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3);font-size:14px;text-align:left}'+
  '#fbd-janela *{box-sizing:border-box}'+
  '.fbd-topo{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #E5E7EB;font-weight:700;font-size:15.5px}'+
  '.fbd-x{background:none;border:0;font-size:22px;cursor:pointer;color:#6B7280;line-height:1}'+
  '.fbd-corpo{padding:14px 18px;overflow:auto}'+
  '.fbd-pe{display:flex;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid #E5E7EB}'+
  '.fbd-bt{border-radius:8px;padding:8px 14px;font:600 13px inherit;font-family:inherit;cursor:pointer;border:1.5px solid #D1D5DB;background:#fff;color:#374151}'+
  '.fbd-bt.forte{background:#994B22;border-color:#994B22;color:#fff}'+
  '.fbd-bt:disabled{opacity:.6;cursor:default}'+
  '.fbd-abas{display:flex;gap:4px;border-bottom:2px solid #E5E7EB;margin-bottom:12px}'+
  '.fbd-abas button{background:none;border:0;border-bottom:3px solid transparent;margin-bottom:-2px;padding:8px 12px;font:600 13.5px inherit;font-family:inherit;color:#6B7280;cursor:pointer}'+
  '.fbd-abas button.ativa{color:#994B22;border-bottom-color:#994B22}'+
  '.fbd-rot{display:block;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:#4B5563;margin:12px 0 5px}'+
  '.fbd-campo{width:100%;border:1.5px solid #D1D5DB;border-radius:8px;padding:8px 10px;font:14px inherit;font-family:inherit;color:#111827;background:#fff}'+
  'textarea.fbd-campo{resize:vertical;min-height:92px}'+
  '.fbd-tipos{display:flex;gap:6px;flex-wrap:wrap}'+
  '.fbd-tipo{border:1.5px solid #D1D5DB;background:#fff;color:#374151;border-radius:20px;padding:6px 12px;font:600 12.5px inherit;font-family:inherit;cursor:pointer}'+
  '.fbd-tipo.on{background:#994B22;border-color:#994B22;color:#fff}'+
  '.fbd-dica{font-size:12px;color:#6B7280;margin-top:5px;line-height:1.4}'+
  '.fbd-msg{margin-top:10px;font-size:13px;color:#B91C1C;min-height:1em}'+
  '.fbd-cartao{border:1px solid #E5E7EB;border-radius:10px;padding:10px 12px;margin-bottom:8px}'+
  '.fbd-cartao-topo{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}'+
  '.fbd-pill{font-size:11.5px;font-weight:700;border:1.5px solid;border-radius:20px;padding:2px 9px;white-space:nowrap}'+
  '.fbd-linha{font-size:12px;color:#6B7280;margin-top:3px}'+
  '.fbd-resp{margin-top:7px;background:#F6ECE5;border-radius:8px;padding:7px 10px;font-size:12.5px}'+
  '.fbd-vazio{padding:24px 8px;text-align:center;color:#6B7280;font-size:13px}'+
  '.fbd-num{display:inline-block;min-width:18px;padding:0 5px;margin-left:6px;border-radius:9px;background:#DC2626;color:#fff;font-size:11px;line-height:18px;text-align:center}'+
  '#fbd-aviso{position:fixed;right:18px;bottom:66px;z-index:8500;background:#fff;color:#1F2937;border-left:5px solid #994B22;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.25);padding:12px 38px 12px 14px;max-width:340px;font-size:13.5px;line-height:1.45;display:none}'+
  '#fbd-aviso b{color:#994B22}'+
  '#fbd-aviso .fbd-x{position:absolute;top:6px;right:8px;font-size:20px}'+
  '#fbd-aviso .fbd-bt{margin-top:8px;padding:6px 12px}'+
  '@media print{#fbd-botao,#fbd-fundo,#fbd-aviso{display:none!important}}';

  function montar(){
    if(document.getElementById('fbd-botao')) return;
    var st=document.createElement('style'); st.textContent=CSS; document.head.appendChild(st);
    var bt=document.createElement('button'); bt.id='fbd-botao'; bt.type='button'; bt.style.display='none';
    bt.title='Avisar um erro, dar uma ideia ou contar uma dificuldade com o sistema';
    bt.textContent=painelAdmin()?'📋 Feedbacks':'💬 Feedback';
    bt.setAttribute('data-rotulo',bt.textContent);
    if(painelAdmin()) bt.title='Ver e responder as solicitações de todos os módulos';
    bt.addEventListener('click',function(){ if(painelAdmin()) abrirPainel(); else abrir(); });
    // No topo, logo antes do "Sair" do módulo e com o mesmo visual (pedido do
    // Ander, 11/12/2026). Sem "Sair" achado, fica no canto da tela.
    var sair=botaoSairDoTopo();
    if(sair){ bt.className=sair.className; sair.parentNode.insertBefore(bt,sair); }
    else { bt.className='fbd-flutuante'; document.body.appendChild(bt); }
    var fundo=document.createElement('div'); fundo.id='fbd-fundo';
    fundo.innerHTML=''+
      '<div id="fbd-janela" role="dialog" aria-modal="true" aria-labelledby="fbd-titulo-janela">'+
        '<div class="fbd-topo"><span id="fbd-titulo-janela">💬 Feedback e Suporte</span><button type="button" class="fbd-x" data-fbd="fechar" title="Fechar">×</button></div>'+
        '<div class="fbd-corpo">'+
          '<div class="fbd-abas"><button type="button" class="ativa" data-fbd="aba-nova">Nova solicitação</button><button type="button" data-fbd="aba-minhas">Minhas solicitações</button></div>'+
          '<div id="fbd-nova">'+
            '<div class="fbd-dica" style="margin-top:0;font-size:13px">Encontrou um erro, tem uma ideia ou uma dificuldade? Conte aqui: vai para o administrador do sistema.</div>'+
            '<span class="fbd-rot">Tipo de solicitação *</span><div class="fbd-tipos" id="fbd-tipos"></div>'+
            '<label class="fbd-rot" for="fbd-assunto">Assunto *</label><input class="fbd-campo" id="fbd-assunto" maxlength="120" placeholder="Ex.: Não consigo achar o pedido que fiz ontem">'+
            '<div id="fbd-caixa-prioridade"><label class="fbd-rot" for="fbd-prioridade">Prioridade</label><select class="fbd-campo" id="fbd-prioridade" style="max-width:220px"><option value="baixa">Baixa</option><option value="media" selected>Média</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></div>'+
            '<label class="fbd-rot" for="fbd-descricao">O que aconteceu? *</label><textarea class="fbd-campo" id="fbd-descricao" maxlength="2000" placeholder="O que você estava tentando fazer, o que aconteceu e o que esperava que acontecesse."></textarea>'+
            '<div class="fbd-dica">Não precisa colocar nome, telefone ou CPF de cliente: descreva a situação. Vai junto, sozinho: quem enviou, a data e a hora e o módulo.</div>'+
            '<div class="fbd-msg" id="fbd-msg" role="alert"></div>'+
          '</div>'+
          '<div id="fbd-minhas" style="display:none"></div>'+
        '</div>'+
        '<div class="fbd-pe"><button type="button" class="fbd-bt" data-fbd="fechar">Fechar</button><button type="button" class="fbd-bt forte" id="fbd-enviar" data-fbd="enviar">Enviar solicitação</button></div>'+
      '</div>';
    document.body.appendChild(fundo);
    fundo.addEventListener('click',function(ev){
      if(ev.target===fundo){ fechar(); return; }
      var alvo=ev.target.closest('[data-fbd]'); if(!alvo) return;
      var o=alvo.getAttribute('data-fbd');
      if(o==='fechar') fechar();
      else if(o==='aba-nova') aba('nova');
      else if(o==='aba-minhas') aba('minhas');
      else if(o==='enviar') enviar();
      else if(o.indexOf('tipo:')===0){ estado.tipo=o.slice(5); desenharTipos(); }
      // Elogio nao tem prioridade: o campo some e vai "baixa".
      document.getElementById('fbd-caixa-prioridade').style.display=estado.tipo==='elogio'?'none':'';
    });
    document.addEventListener('keydown',function(ev){ if(ev.key==='Escape' && fundo.classList.contains('aberto')) fechar(); });
    var aviso=document.createElement('div'); aviso.id='fbd-aviso'; aviso.setAttribute('role','status');
    document.body.appendChild(aviso);
    aviso.addEventListener('click',function(ev){
      var alvo=ev.target.closest('[data-fbd]'); if(!alvo) return;
      var o=alvo.getAttribute('data-fbd');
      if(o==='fechar-aviso') aviso.style.display='none';
      else if(o==='ver-solicitacoes'){
        aviso.style.display='none';
        if(typeof setView==='function' && document.getElementById('vb-solicitacoes')){ try{ setView('solicitacoes'); }catch(e){} }
        else abrirPainel();
      }
    });
    mostrarBotao(); setInterval(mostrarBotao,5000);
    setTimeout(verificarNovas,3000); setInterval(verificarNovas,5*60*1000);
  }
  // ---- aviso ao admin: solicitações novas (andamento "Recebido") ----
  // Mostra uma vez cada leva nova (guarda só os ids na sessão desta aba).
  function verificarNovas(){
    if(!souAdmin() || !registroDaPagina() || document.hidden) return;
    pedir('feedback-listar',{}).then(function(j){
      if(!j || !j.admin || !Array.isArray(j.itens)) return;
      var novas=j.itens.filter(function(it){ return it.status==='recebido'; });
      var b=document.getElementById('fbd-botao');
      if(b) b.innerHTML=escapar(b.getAttribute('data-rotulo')||'💬 Feedback')+(novas.length?'<span class="fbd-num">'+novas.length+'</span>':'');
      if(!novas.length) return;
      var chave=novas.map(function(it){ return it.id; }).sort().join(',');
      var jaVi=''; try{ jaVi=sessionStorage.getItem('fbd-avisadas')||''; }catch(e){}
      if(chave===jaVi) return;
      try{ sessionStorage.setItem('fbd-avisadas',chave); }catch(e){}
      var elogios=novas.filter(function(it){ return it.tipo==='elogio'; }).length;
      var outras=novas.length-elogios;
      var partes=[];
      if(outras) partes.push(outras+(outras===1?' pedido ou reclamação':' pedidos ou reclamações'));
      if(elogios) partes.push(elogios+(elogios===1?' elogio':' elogios'));
      var av=document.getElementById('fbd-aviso');
      av.innerHTML='<button type="button" class="fbd-x" data-fbd="fechar-aviso" title="Fechar">×</button>'+
        '🔔 <b>Você tem '+novas.length+(novas.length===1?' solicitação nova':' solicitações novas')+'</b> no Feedback: '+escapar(partes.join(' e '))+'.'+
        '<br><button type="button" class="fbd-bt forte" data-fbd="ver-solicitacoes">Ver solicitações</button>';
      av.style.display='block';
    }).catch(function(){});
  }
  function botaoSairDoTopo(){
    var lista=document.querySelectorAll('button[onclick^="doLogout"],button[onclick^="sairDo"],button[onclick^="sairDa"]');
    for(var i=0;i<lista.length;i++){ if(lista[i].closest('.topbar,header,.top-bar,.topo,.header')) return lista[i]; }
    return lista[0]||null;
  }
  // O botão só aparece com crachá válido (some na tela de entrada).
  function mostrarBotao(){
    var b=document.getElementById('fbd-botao'); if(!b) return;
    var pode=cracha()&&registroDaPagina()&&!soAviso()&&(!painelAdmin()||souAdmin());
    b.style.display=pode?(b.className==='fbd-flutuante'?'block':''):'none';
  }
  function desenharTipos(){
    document.getElementById('fbd-tipos').innerHTML=TIPOS.map(function(t){
      return '<button type="button" class="fbd-tipo'+(estado.tipo===t[0]?' on':'')+'" data-fbd="tipo:'+t[0]+'">'+escapar(t[1])+'</button>';
    }).join('');
  }
  function abrir(){
    estado.tipo='';
    document.getElementById('fbd-assunto').value='';
    document.getElementById('fbd-descricao').value='';
    document.getElementById('fbd-prioridade').value='media';
    document.getElementById('fbd-msg').textContent='';
    document.getElementById('fbd-nova').querySelector('.fbd-dica').textContent='Encontrou um erro, tem uma ideia ou uma dificuldade? Conte aqui: vai para o administrador do sistema.';
    document.getElementById('fbd-caixa-prioridade').style.display='';
    desenharTipos(); aba('nova');
    document.getElementById('fbd-fundo').classList.add('aberto');
    setTimeout(function(){ document.getElementById('fbd-assunto').focus(); },50);
  }
  function fechar(){ document.getElementById('fbd-fundo').classList.remove('aberto'); }
  function aba(qual){
    var bts=document.querySelectorAll('#fbd-janela .fbd-abas button');
    bts[0].classList.toggle('ativa',qual==='nova'); bts[1].classList.toggle('ativa',qual==='minhas');
    document.getElementById('fbd-nova').style.display=qual==='nova'?'':'none';
    document.getElementById('fbd-minhas').style.display=qual==='minhas'?'':'none';
    document.getElementById('fbd-enviar').style.display=qual==='nova'?'':'none';
    if(qual==='minhas') carregarMinhas();
  }
  function enviar(){
    var f={tipo:estado.tipo,titulo:document.getElementById('fbd-assunto').value,
      descricao:document.getElementById('fbd-descricao').value,prioridade:estado.tipo==='elogio'?'baixa':document.getElementById('fbd-prioridade').value,
      tela:String(document.title||'').slice(0,40)};
    var msg=document.getElementById('fbd-msg'); var erro=validar(f);
    if(erro){ msg.textContent=erro; return; }
    msg.textContent='';
    var bt=document.getElementById('fbd-enviar'); bt.disabled=true; bt.textContent='Enviando...';
    pedir('feedback-enviar',f).then(function(){
      document.getElementById('fbd-nova').querySelector('.fbd-dica').textContent='Solicitação enviada. Obrigado! Acompanhe em "Minhas solicitações".';
      estado.carregado=false; aba('minhas');
    }).catch(function(e){ msg.textContent='Não consegui enviar: '+((e&&e.message)||e); })
    .finally(function(){ bt.disabled=false; bt.textContent='Enviar solicitação'; });
  }
  function carregarMinhas(){
    var el=document.getElementById('fbd-minhas'); el.innerHTML='<div class="fbd-vazio">Carregando...</div>';
    pedir('feedback-listar',{}).then(function(j){
      if(j.desligada){ el.innerHTML='<div class="fbd-vazio">A Central ainda está sendo ligada. Tente mais tarde.</div>'; return; }
      var eu=meuLogin();
      var minhas=(Array.isArray(j.itens)?j.itens:[]).filter(function(it){ return it.por===eu; });
      if(!minhas.length){ el.innerHTML='<div class="fbd-vazio">Você ainda não enviou nenhuma solicitação.</div>'; return; }
      el.innerHTML=minhas.map(function(it){
        var cor=COR_STATUS[it.status]||'#6B7280';
        return '<div class="fbd-cartao"><div class="fbd-cartao-topo"><b>'+escapar(it.titulo)+'</b>'+
          '<span class="fbd-pill" style="color:'+cor+';border-color:'+cor+'">'+escapar(rotulo(STATUS,it.status))+'</span></div>'+
          '<div class="fbd-linha">'+escapar(rotulo(TIPOS,it.tipo))+' · enviada em '+escapar(dataHora(it.criadoEm))+'</div>'+
          (it.resposta?'<div class="fbd-resp"><b>Resposta:</b> '+escapar(it.resposta)+'</div>':'')+'</div>';
      }).join('');
    }).catch(function(e){ el.innerHTML='<div class="fbd-vazio">Não consegui carregar: '+escapar((e&&e.message)||e)+'</div>'; });
  }

  // ---- painel do Admin: todas as solicitações (Portal e "Ver solicitações") ----
  // Quem pode ver todas e mudar o andamento é o Worker que decide (crachá de
  // admin); aqui é só a tela.
  var MODULOS={crm:'CRM',compras:'Compras',financeiro:'Financeiro',fabrica:'Fábrica',obra:'Obra',acompanhamento:'Acompanhamento',estoque:'Estoque'};
  var PRIORIDADES={baixa:'Baixa',media:'Média',alta:'Alta',urgente:'Urgente'};
  var painel={itens:[],filtroAndamento:'__abertas',filtroModulo:'',filtroTipo:'',aberta:''};
  function painelAdmin(){ try{ return (typeof FEEDBACK_PAINEL_ADMIN!=='undefined') && !!FEEDBACK_PAINEL_ADMIN; }catch(e){ return false; } }
  function encerrada(it){ return it.status==='implementado'||it.status==='descartado'||it.status==='lido'; }
  function filtrarPainel(itens){
    var peso={urgente:0,alta:1,media:2,baixa:3};
    return itens.filter(function(it){
      if(painel.filtroAndamento==='__abertas' && encerrada(it)) return false;
      if(painel.filtroAndamento && painel.filtroAndamento!=='__abertas' && it.status!==painel.filtroAndamento) return false;
      if(painel.filtroModulo && it.modulo!==painel.filtroModulo) return false;
      if(painel.filtroTipo && it.tipo!==painel.filtroTipo) return false;
      return true;
    }).sort(function(a,b){
      var na=a.status==='recebido'?0:1, nb=b.status==='recebido'?0:1; if(na!==nb) return na-nb;
      var pa=peso[a.prioridade]==null?9:peso[a.prioridade], pb=peso[b.prioridade]==null?9:peso[b.prioridade]; if(pa!==pb) return pa-pb;
      return String(b.criadoEm||'').localeCompare(String(a.criadoEm||''));
    });
  }
  function montarPainel(){
    if(document.getElementById('fbp-fundo')) return;
    var st=document.createElement('style'); st.textContent=''+
      '#fbp-fundo{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:none;align-items:center;justify-content:center;padding:16px}'+
      '#fbp-fundo.aberto{display:flex}'+
      '#fbp-janela{background:#fff;color:#1F2937;border-radius:14px;width:min(900px,100%);max-height:92vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.3);font-size:14px;text-align:left}'+
      '#fbp-janela *{box-sizing:border-box}'+
      '.fbp-cartoes{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}'+
      '.fbp-cartao{border:1px solid #E5E7EB;border-top:3px solid #994B22;border-radius:10px;padding:8px 10px}'+
      '.fbp-cartao b{display:block;font-size:20px;color:#1F2937}'+
      '.fbp-cartao span{font-size:11.5px;color:#6B7280;text-transform:uppercase;font-weight:700;letter-spacing:.03em}'+
      '.fbp-filtros{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}'+
      '.fbp-filtros label{font-size:11px;font-weight:700;text-transform:uppercase;color:#4B5563;display:block;margin-bottom:3px}'+
      '.fbp-item{border:1px solid #E5E7EB;border-radius:10px;padding:9px 12px;margin-bottom:7px;cursor:pointer;display:flex;justify-content:space-between;gap:10px;align-items:flex-start}'+
      '.fbp-item:hover{border-color:#994B22;background:#FBF6F2}'+
      '.fbp-item.nova{border-left:4px solid #DC2626}'+
      '.fbp-pills{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}'+
      '.fbp-texto{white-space:pre-wrap;background:#F9FAFB;border-radius:8px;padding:10px 12px;line-height:1.5}'+
      '@media(max-width:640px){.fbp-cartoes{grid-template-columns:repeat(2,1fr)}}';
    document.head.appendChild(st);
    var fundo=document.createElement('div'); fundo.id='fbp-fundo';
    fundo.innerHTML='<div id="fbp-janela" role="dialog" aria-modal="true" aria-labelledby="fbp-titulo">'+
      '<div class="fbd-topo"><span id="fbp-titulo">📋 Solicitações do Feedback</span><button type="button" class="fbd-x" data-fbp="fechar" title="Fechar">×</button></div>'+
      '<div class="fbd-corpo" id="fbp-corpo"></div>'+
      '<div class="fbd-pe" id="fbp-pe"></div></div>';
    document.body.appendChild(fundo);
    fundo.addEventListener('click',function(ev){
      if(ev.target===fundo){ fecharPainel(); return; }
      var alvo=ev.target.closest('[data-fbp]'); if(!alvo) return;
      var o=alvo.getAttribute('data-fbp');
      if(o==='fechar') fecharPainel();
      else if(o==='voltar'){ painel.aberta=''; desenharPainel(); }
      else if(o==='atualizar') carregarPainel();
      else if(o==='salvar') salvarAndamento();
      else if(o.indexOf('abrir:')===0){ painel.aberta=o.slice(6); desenharPainel(); }
    });
    fundo.addEventListener('change',function(ev){
      var f=ev.target.getAttribute('data-fbp-filtro'); if(!f) return;
      painel[f]=ev.target.value; desenharPainel();
    });
    document.addEventListener('keydown',function(ev){ if(ev.key==='Escape' && fundo.classList.contains('aberto')) fecharPainel(); });
  }
  function abrirPainel(){
    montarPainel(); painel.aberta='';
    var av=document.getElementById('fbd-aviso'); if(av) av.style.display='none';
    document.getElementById('fbp-fundo').classList.add('aberto');
    carregarPainel();
  }
  function fecharPainel(){ var f=document.getElementById('fbp-fundo'); if(f) f.classList.remove('aberto'); }
  function carregarPainel(){
    document.getElementById('fbp-corpo').innerHTML='<div class="fbd-vazio">Carregando...</div>';
    document.getElementById('fbp-pe').innerHTML='';
    pedir('feedback-listar',{}).then(function(j){
      if(j.desligada){ document.getElementById('fbp-corpo').innerHTML='<div class="fbd-vazio">A Central ainda não foi ligada no banco.</div>'; return; }
      if(!j.admin){ document.getElementById('fbp-corpo').innerHTML='<div class="fbd-vazio">Só o administrador vê todas as solicitações.</div>'; return; }
      painel.itens=Array.isArray(j.itens)?j.itens:[];
      desenharPainel(); verificarNovas();
    }).catch(function(e){ document.getElementById('fbp-corpo').innerHTML='<div class="fbd-vazio">Não consegui carregar: '+escapar((e&&e.message)||e)+'</div>'; });
  }
  function pill(texto,cor){ return '<span class="fbd-pill" style="color:'+cor+';border-color:'+cor+'">'+escapar(texto)+'</span>'; }
  function opcoes(lista,atual,primeiras){
    return primeiras+lista.map(function(o){ return '<option value="'+escapar(o[0])+'"'+(atual===o[0]?' selected':'')+'>'+escapar(o[1])+'</option>'; }).join('');
  }
  function desenharPainel(){
    var corpo=document.getElementById('fbp-corpo'), pe=document.getElementById('fbp-pe');
    if(painel.aberta){ desenharDetalhe(); return; }
    var it=painel.itens;
    var novas=it.filter(function(x){ return x.status==='recebido'; }).length;
    var andamento=it.filter(function(x){ return x.status==='analise'||x.status==='aprovado'||x.status==='desenvolvimento'; }).length;
    var elogios=it.filter(function(x){ return x.tipo==='elogio'; }).length;
    var lista=filtrarPainel(it);
    var mods=Object.keys(MODULOS).map(function(k){ return [k,MODULOS[k]]; });
    corpo.innerHTML='<div class="fbp-cartoes">'+
        '<div class="fbp-cartao"><b>'+novas+'</b><span>Novas</span></div>'+
        '<div class="fbp-cartao"><b>'+andamento+'</b><span>Em andamento</span></div>'+
        '<div class="fbp-cartao"><b>'+elogios+'</b><span>Elogios</span></div>'+
        '<div class="fbp-cartao"><b>'+it.length+'</b><span>Total</span></div></div>'+
      '<div class="fbp-filtros">'+
        '<div><label for="fbp-f1">Andamento</label><select class="fbd-campo" id="fbp-f1" data-fbp-filtro="filtroAndamento">'+opcoes(STATUS,painel.filtroAndamento,'<option value="__abertas"'+(painel.filtroAndamento==='__abertas'?' selected':'')+'>Em aberto</option><option value=""'+(painel.filtroAndamento===''?' selected':'')+'>Todas</option>')+'</select></div>'+
        '<div><label for="fbp-f2">Módulo</label><select class="fbd-campo" id="fbp-f2" data-fbp-filtro="filtroModulo">'+opcoes(mods,painel.filtroModulo,'<option value="">Todos</option>')+'</select></div>'+
        '<div><label for="fbp-f3">Tipo</label><select class="fbd-campo" id="fbp-f3" data-fbp-filtro="filtroTipo">'+opcoes(TIPOS,painel.filtroTipo,'<option value="">Todos</option>')+'</select></div>'+
      '</div>'+
      (!lista.length?'<div class="fbd-vazio">Nenhuma solicitação aqui. Mude os filtros para ver as encerradas.</div>':
      lista.map(function(x){
        var cor=COR_STATUS[x.status]||'#6B7280';
        return '<div class="fbp-item'+(x.status==='recebido'?' nova':'')+'" data-fbp="abrir:'+escapar(x.id)+'">'+
          '<div><b>'+escapar(x.titulo)+'</b>'+(x.anexo?' 📎':'')+
          '<div class="fbd-linha">'+escapar(MODULOS[x.modulo]||x.modulo||'—')+' · '+escapar(rotulo(TIPOS,x.tipo))+' · '+escapar(x.porNome||x.por||'')+' · '+escapar(dataHora(x.criadoEm))+'</div></div>'+
          '<div class="fbp-pills">'+(x.tipo!=='elogio'?pill(PRIORIDADES[x.prioridade]||x.prioridade||'—','#6B7280'):'')+pill(rotulo(STATUS,x.status),cor)+'</div></div>';
      }).join(''));
    pe.innerHTML='<button type="button" class="fbd-bt" data-fbp="atualizar">⟳ Atualizar</button><button type="button" class="fbd-bt forte" data-fbp="fechar">Fechar</button>';
  }
  function desenharDetalhe(){
    var x=null; for(var i=0;i<painel.itens.length;i++){ if(painel.itens[i].id===painel.aberta) x=painel.itens[i]; }
    if(!x){ painel.aberta=''; desenharPainel(); return; }
    document.getElementById('fbp-corpo').innerHTML=
      '<div style="font-weight:700;font-size:15px;margin-bottom:4px">'+escapar(x.titulo)+'</div>'+
      '<div class="fbd-linha" style="margin-bottom:10px">'+escapar(MODULOS[x.modulo]||x.modulo||'—')+' · '+escapar(rotulo(TIPOS,x.tipo))+
        (x.tipo!=='elogio'?' · prioridade '+escapar(PRIORIDADES[x.prioridade]||x.prioridade||'—'):'')+
        ' · enviada por <b>'+escapar(x.porNome||x.por||'')+'</b> em '+escapar(dataHora(x.criadoEm))+(x.tela?' · tela: '+escapar(x.tela):'')+'</div>'+
      '<div class="fbp-texto">'+escapar(x.descricao)+'</div>'+
      (x.anexo?'<div class="fbd-dica">📎 Tem print anexado: abra pelo CRM, na aba Solicitações.</div>':'')+
      '<label class="fbd-rot" for="fbp-andamento">Andamento</label><select class="fbd-campo" id="fbp-andamento" style="max-width:260px">'+opcoes(STATUS,x.status,'')+'</select>'+
      '<label class="fbd-rot" for="fbp-resposta">Resposta para quem enviou</label><textarea class="fbd-campo" id="fbp-resposta" maxlength="500" placeholder="Ex.: Corrigido, já está no ar. Obrigado!">'+escapar(x.resposta||'')+'</textarea>'+
      '<div class="fbd-dica">Quem enviou vê a resposta em 💬 Feedback → Minhas solicitações.</div>'+
      '<div class="fbd-msg" id="fbp-msg" role="alert"></div>';
    document.getElementById('fbp-pe').innerHTML='<button type="button" class="fbd-bt" data-fbp="voltar">← Voltar</button><button type="button" class="fbd-bt forte" id="fbp-salvar" data-fbp="salvar">Salvar</button>';
  }
  function salvarAndamento(){
    var bt=document.getElementById('fbp-salvar'); bt.disabled=true;
    pedir('feedback-status',{id:painel.aberta,status:document.getElementById('fbp-andamento').value,resposta:document.getElementById('fbp-resposta').value})
    .then(function(j){
      if(j.item){ for(var i=0;i<painel.itens.length;i++){ if(painel.itens[i].id===j.item.id) painel.itens[i]=j.item; } }
      painel.aberta=''; desenharPainel(); verificarNovas();
    }).catch(function(e){ document.getElementById('fbp-msg').textContent='Não consegui salvar: '+((e&&e.message)||e); bt.disabled=false; });
  }

  window.FeedbackDal={abrir:abrir,abrirPainel:abrirPainel};
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',montar); else montar();
})();
