// MODO CLARO E ESCURO (11/12/2026, pedido do Vitor). Arquivo comum a todos os
// módulos: a pessoa escolhe no Portal, em "Meu perfil", e vale em todos.
// - A escolha fica neste navegador (localStorage 'dalum-tema': 'claro'/'escuro').
// - No claro este arquivo não muda nada.
// - No escuro ele lê as cores que o módulo já usa e cria as versões escuras,
//   conforme o uso: fundo claro vira escuro, letra escura vira clara, e os
//   fundos fortes (terracota, verde, vermelho) ficam como são.
// - Tudo dentro de "@media screen": impressão e PDF continuam claros.
// Ao mudar este arquivo, trocar nos 8 repositórios (como o feedback.js).
(function(){
  'use strict';
  var CHAVE='dalum-tema', ID='tema-escuro-css';
  var NOMES={white:'#ffffff',black:'#000000'};
  var COR=/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|\bwhite\b|\bblack\b/gi;
  var variaveis={};

  function lerTema(){ try{ return localStorage.getItem(CHAVE)==='escuro'?'escuro':'claro'; }catch(e){ return 'claro'; } }

  // ---- regras de cor (puras) ----
  function paraRgb(cor){
    var h=(NOMES[cor.toLowerCase()]||cor).slice(1);
    if(h.length===3) h=h.replace(/./g,'$&$&');
    return [0,2,4].map(function(i){ return parseInt(h.substr(i,2),16); });
  }
  function paraHsl(rgb){
    var r=rgb[0]/255,g=rgb[1]/255,b=rgb[2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,l=(mx+mn)/2,h=0,s=0;
    if(d){ s=d/(1-Math.abs(2*l-1)); h=mx===r?((g-b)/d+6)%6:mx===g?(b-r)/d+2:(r-g)/d+4; h*=60; }
    return [h,s,l];
  }
  function hsl(h,s,l){ return 'hsl('+Math.round(h)+','+Math.round(s*100)+'%,'+Math.round(l*100)+'%)'; }
  // uso: 'fundo', 'letra' ou 'borda'
  function corEscura(cor,uso){
    var c=paraHsl(paraRgb(cor)), h=c[0], s=c[1], l=c[2], neutra=s<0.2||l>0.985;
    if(uso==='letra'){
      if(l>=0.72) return cor;
      if(neutra) return hsl(215,0.12,Math.min(0.92,Math.max(0.64,0.98-l*0.55)));
      return hsl(h,Math.min(s,0.75),0.7);
    }
    if(uso==='borda') return l<0.65?cor:(neutra?hsl(215,0.1,0.27):hsl(h,Math.min(s,0.35),0.34));
    if(l<0.68) return cor;
    if(neutra) return hsl(215,0.12,l>0.985?0.15:l>0.955?0.11:l>0.9?0.2:0.26);
    return hsl(h,Math.min(s,0.35),l>0.88?0.19:0.27);
  }
  function usoDe(prop){
    if(/^background(-color|-image)?$/.test(prop)) return 'fundo';
    if(/^(color|fill|stroke)$/.test(prop)) return 'letra';
    if(/^(border|outline)/.test(prop) && !/radius|width|style|collapse|spacing|image/.test(prop)) return 'borda';
    return '';
  }
  function resolver(valor){
    for(var i=0;i<4 && valor.indexOf('var(')>=0;i++)
      valor=valor.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g,function(tudo,nome,reserva){
        // Variável que não está no :root (ex.: --cor posta em cada cartão): fica como
        // está, para o navegador usar a cor do próprio elemento. Antes virava "inherit"
        // e os cartões coloridos da Obra ficavam sem cor no escuro (17/12/2026).
        return variaveis[nome]||(reserva||'').trim()||tudo; });
    return valor;
  }
  // rgb(...) sem transparência vira #hex, para passar pela mesma regra
  function normalizar(valor){
    return valor.replace(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/g,function(_,r,g,b){
      return '#'+[r,g,b].map(function(n){ return ('0'+(+n).toString(16)).slice(-2); }).join(''); });
  }
  function valorEscuro(valor,uso){
    return normalizar(resolver(valor)).replace(COR,function(c){ return corEscura(c,uso); });
  }

  // ---- folhas de estilo do módulo ----
  function lerVariaveis(){
    Array.prototype.forEach.call(document.styleSheets,function(f){
      if(f.ownerNode && f.ownerNode.id===ID) return;
      var regras; try{ regras=f.cssRules; }catch(e){ return; }
      Array.prototype.forEach.call(regras||[],function(r){
        if(r.selectorText!==':root') return;
        for(var i=0;i<r.style.length;i++) if(r.style[i].indexOf('--')===0) variaveis[r.style[i]]=r.style.getPropertyValue(r.style[i]).trim();
      });
    });
  }
  function separar(css){ // "a: b; c: d" respeitando parênteses e aspas
    var saida=[],ini=0,nivel=0,aspas='';
    for(var i=0;i<=css.length;i++){
      var c=css[i];
      if(aspas){ if(c===aspas) aspas=''; continue; }
      if(c==='"'||c==="'") aspas=c; else if(c==='(') nivel++; else if(c===')') nivel--;
      else if((c===';'&&!nivel)||i===css.length){ saida.push(css.slice(ini,i).trim()); ini=i+1; }
    }
    return saida.filter(Boolean);
  }
  function regrasEscuras(regras){
    var css='';
    Array.prototype.forEach.call(regras||[],function(r){
      if(r.type===4){ // @media
        if(/print/.test(r.conditionText||r.media.mediaText)) return;
        var dentro=regrasEscuras(r.cssRules); if(dentro) css+='@media '+(r.conditionText||r.media.mediaText)+'{'+dentro+'}';
        return;
      }
      if(!r.selectorText || !r.style) return;
      // Todas as cores entram, mesmo as que não mudam, para manter a ordem
      // em que uma regra vence a outra.
      var d=separar(r.style.cssText).map(function(x){
        var p=x.indexOf(':'), prop=x.slice(0,p).trim(), valor=x.slice(p+1).trim(), uso=usoDe(prop);
        return uso?prop+':'+(valor.indexOf('url(')>=0?valor:valorEscuro(valor,uso)):'';
      }).filter(Boolean);
      if(d.length) css+=r.selectorText+'{'+d.join(';')+'}';
    });
    return css;
  }

  // ---- cores escritas direto nos elementos (style="...") ----
  function seletor(prop,valor){
    var t=valor.replace(/\\/g,'\\\\').replace(/"/g,'\\"');
    if(prop==='color') return ['^="color:'+t,'^="color: '+t,'*=";color:'+t,'*=" color:'+t,'*=" color: '+t,'*=";color: '+t].map(function(x){ return '[style'+x+'" i]'; }).join(',');
    return '[style*="'+prop+':'+t+'" i],[style*="'+prop+': '+t+'" i]';
  }
  function regrasDosElementos(){
    var texto='', vistos={}, lista=[];
    Array.prototype.forEach.call(document.scripts,function(s){ if(!s.src) texto+=s.textContent+'\n'; });
    Array.prototype.forEach.call(document.querySelectorAll('[style]'),function(e){ texto+=e.getAttribute('style')+'\n'; });
    function juntar(prop,valor){
      var chave=prop+'|'+valor.toLowerCase(); if(vistos[chave]) return; vistos[chave]=1;
      var uso=usoDe(prop); if(!uso) return;
      var novo=valorEscuro(valor,uso);
      if(uso==='borda'){
        var m=novo.match(/hsl\([^)]*\)|#[0-9a-f]{3,6}|white|black/i); if(!m) return;
        lista.push([prop,valor,/color$/.test(prop)?prop:prop+'-color',m[0]]);
      } else lista.push([prop,valor,prop==='background'&&!/gradient/.test(novo)?'background-color':prop,novo]);
    }
    var m, re=/\b(background(?:-color)?|(?:border|outline)(?:-(?:top|right|bottom|left))?(?:-color)?|color)\s*:\s*([^;"'`<>{}+\\\n]*(?:#[0-9a-f]{3,6}\b|\bwhite\b|\bblack\b|var\(--[\w-]+\))[^;"'`<>{}+\\\n]*)/gi;
    while((m=re.exec(texto))) juntar(m[1].toLowerCase(),m[2].trim());
    // Cor que vem de variável no código (style="color:'+cor+'"): todas as do módulo.
    var soltas={}; (texto.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|var\(--[\w-]+\)/gi)||[]).forEach(function(c){ soltas[c.toLowerCase()]=1; });
    Object.keys(soltas).concat('white').forEach(function(c){
      juntar('color',c); juntar('background',c);
      if(c[0]==='#'||c==='white'){ var r='rgb('+paraRgb(c).join(', ')+')'; juntar('color',r); juntar('background',r); juntar('background-color',r); }
    });
    // O mais curto primeiro: "#fff" também casa com "#fff8e1", e a última vence.
    lista.sort(function(a,b){ return a[0].length-b[0].length || a[1].length-b[1].length; });
    return lista.map(function(x){ return seletor(x[0],x[1])+'{'+x[2]+':'+x[3].replace(/\s*!important/,'')+' !important}'; }).join('\n');
  }

  // ---- ligar e desligar ----
  var montando=false;
  function aplicar(){
    var escuro=lerTema()==='escuro', st=document.getElementById(ID);
    document.documentElement.setAttribute('data-tema',escuro?'escuro':'claro');
    if(!escuro){ if(st) st.remove(); return; }
    montando=true;
    try{
      lerVariaveis();
      var css='html{color-scheme:dark;background:#16181c;color:#e6e9ee}'+
        'img[src$="marca/logo-horizontal.png"]{content:url(marca/logo-horizontal-branca.png)}'+
        'img:not([src*="marca/"]){background:#fff}'; // figura de perfil e croqui: traco preto em fundo transparente
      Array.prototype.forEach.call(document.styleSheets,function(f){
        if(f.ownerNode && f.ownerNode.id===ID) return;
        var regras; try{ regras=f.cssRules; }catch(e){ return; }
        css+=regrasEscuras(regras);
      });
      css+='\n'+regrasDosElementos();
      if(!st){ st=document.createElement('style'); st.id=ID; }
      st.textContent='@media screen{'+css+'}';
      document.head.appendChild(st); // sempre por último
    } finally { montando=false; }
  }
  function escolher(tema){
    try{ localStorage.setItem(CHAVE,tema==='escuro'?'escuro':'claro'); }catch(e){}
    aplicar();
  }
  aplicar();
  document.addEventListener('DOMContentLoaded',aplicar);
  // Outra aba (ou o Portal em volta do módulo) trocou o tema.
  window.addEventListener('storage',function(ev){ if(ev.key===CHAVE||ev.key===null) aplicar(); });
  // Estilo novo criado depois (ex.: janela do Feedback) também ganha versão escura.
  new MutationObserver(function(ms){
    if(montando||lerTema()!=='escuro') return;
    var novo=ms.some(function(m){ return Array.prototype.some.call(m.addedNodes,function(n){ return n.nodeName==='STYLE'&&n.id!==ID; }); });
    if(novo) aplicar();
  }).observe(document.head,{childList:true});

  window.TemaDal={ler:lerTema,escolher:escolher,corEscura:corEscura};
})();
