/**
 * MURAL MUSICAL — Loja Mercado Musical Curitiba
 * Backend Apps Script (Web App) — VERSÃO 1.0 (2026-12-11)
 * Regra do Diego: escola de música (categoria "aulas") e estúdio
 * ("estudio") postam DIRETO, sem aprovação, mas só UMA vez por
 * WhatsApp. Demais categorias seguem aprovação pelo WhatsApp da loja
 * (frontend) e NÃO são aceitas aqui.
 *
 * Planilha: "Mural Musical - Mercado Musical" (criar, privada,
 * dona mercadomusical7@gmail.com). Cole o ID em CONFIG.SPREADSHEET_ID.
 * Aba: Anuncios
 * Cabeçalho (linha 1): Nome | Categoria | Instrumento | Descrição |
 *   WhatsApp | Instagram | Bairro | CEP | Data | Status
 * Status: "Ativo" aparece no mural; Diego pode mudar p/ "Oculto"
 * na planilha para tirar do ar. Backend só adiciona linhas.
 *
 * Ações:
 *  GET ?acao=dados -> {ok, anuncios:[{nome,procura,instrumento,
 *    descricao,whats,insta,bairro,cep,data}]} só Status Ativo/vazio.
 *  POST {acao:"publicar", nome, procura, instrumento, descricao,
 *    whats, insta, bairro, cep} -> {ok:true} ou
 *    {ok:false, erro:"ja_publicou"|"categoria_nao_direta"|...}
 * POST via fetch text/plain + JSON (sem preflight CORS, padrão
 * Serviços do Bairro).
 */
var CONFIG = { SPREADSHEET_ID: '17SqaxSLwKwOuuIUl_QHcAho5ELhD1w743aBYkIbUmIs' }; // <-- colar ID da planilha nova
var ABA = 'Anuncios';
var CABECALHO = ['Nome','Categoria','Instrumento','Descrição','WhatsApp','Instagram','Bairro','CEP','Data','Status'];
var CATEGORIAS_DIRETAS = { aulas: true, estudio: true };
var PALAVRAS_PROIBIDAS = [
        // palavrões e termos obscenos (pt-BR)
        "porra", "caralho", "caralha", "cacete", "caceta", "kct",
        "merda", "bosta",
        "foder", "foda", "fodase", "fodido", "fodida",
        "puta", "putaria", "puto", "putinha", "putona",
        "buceta", "boceta", "bucetao",
        "cu", "cuzao", "piroca", "pirocao", "xoxota", "xana",
        "punheta", "boquete", "arrombado", "arrombada",
        "fdp", "pqp", "vsf", "tnc",
        // ofensas e insultos
        "desgraca", "corno", "cornudo", "babaca", "otario", "otaria",
        "idiota", "imbecil", "trouxa", "safado", "safada",
        "vadia", "piranha", "vagabundo", "vagabunda", "escroto", "escrota",
        // discurso de ódio / termos discriminatórios
        "viado", "viadinho", "bicha", "bichona", "boiola",
        "sapatao", "sapatona", "traveco",
        "macaco", "macaca",
        "retardado", "retardada", "mongoloide", "aleijado", "aleijada",
        // palavrões comuns em inglês
        "fuck", "fucking", "fucker", "shit", "bitch",
        "dick", "pussy", "asshole", "whore", "slut",
        "nigger", "nigga", "faggot"
      ];

function doGet(e){ return tratar_((e && e.parameter) || {}); }
function doPost(e){
  var d = {};
  try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch(err){}
  return tratar_(d);
}
function json_(o){ return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function tratar_(d){
  try {
    if (d.acao === 'dados') return json_({ ok:true, versao:'1.0', anuncios: listar_() });
    if (d.acao === 'publicar') return json_(publicar_(d));
    return json_({ ok:true, versao:'1.0', servico:'Mural Musical' });
  } catch(err){ return json_({ ok:false, erro:'interno', detalhe:String(err && err.message || err) }); }
}
function planilha_(){
  if (!CONFIG.SPREADSHEET_ID) throw new Error('CONFIG.SPREADSHEET_ID vazio');
  var ss = SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
  var aba = ss.getSheetByName(ABA);
  if (!aba){ aba = ss.insertSheet(ABA); aba.appendRow(CABECALHO); }
  return aba;
}
function linhas_(){
  var aba = planilha_(); var n = aba.getLastRow();
  return n < 2 ? [] : aba.getRange(2,1,n-1,CABECALHO.length).getValues();
}
function listar_(){
  return linhas_().filter(function(r){
    var st = String(r[9]||'').trim().toLowerCase();
    return st === '' || st === 'ativo';
  }).map(function(r){
    return { nome:String(r[0]||''), procura:String(r[1]||''), instrumento:String(r[2]||''),
      descricao:String(r[3]||''), whats:normalizarWhats_(r[4]), insta:String(r[5]||'').replace(/^@+/,''),
      bairro:String(r[6]||''), cep:String(r[7]||''),
      data: r[8] instanceof Date ? Utilities.formatDate(r[8],'America/Sao_Paulo','yyyy-MM-dd') : String(r[8]||'') };
  }).reverse();
}
function publicar_(d){
  var procura = String(d.procura||'').trim().toLowerCase();
  var direta = true; // Diego 2026-12-11: todo mundo posta direto, 1x por WhatsApp
  if (procura !== 'aulas' && procura !== 'estudio' && procura !== 'banda' && procura !== 'musico') return { ok:false, erro:'categoria' };
  var nome = String(d.nome||'').trim(), instrumento = String(d.instrumento||'').trim();
  var descricao = String(d.descricao||'').trim(), bairro = String(d.bairro||'').trim();
  var insta = String(d.insta||'').trim().replace(/^@+/,'');
  var whats = normalizarWhats_(d.whats);
  var cepDig = String(d.cep||'').replace(/\D/g,'');
  if (nome.length < 2 || nome.length > 60) return { ok:false, erro:'nome' };
  if (!instrumento) return { ok:false, erro:'instrumento' };
  if (descricao.length < 10 || descricao.length > 140) return { ok:false, erro:'descricao' };
  if (bairro.length < 2) return { ok:false, erro:'bairro' };
  if (!whats) return { ok:false, erro:'whatsapp' };
  if (cepDig && cepDig.length !== 8) return { ok:false, erro:'cep' };
  if (contemProibida_(nome) || contemProibida_(instrumento) || contemProibida_(descricao) || contemProibida_(bairro))
    return { ok:false, erro:'palavra_nao_permitida' };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var ja = linhas_().some(function(r){
      var st = String(r[9]||'').trim().toLowerCase();
      if (normalizarWhats_(r[4]) !== whats) return false;
      if (direta) return st === '' || st === 'ativo' || st === 'pendente';
      return st === 'pendente' && String(r[1]||'').trim().toLowerCase() === procura;
    });
    if (ja) return { ok:false, erro:'ja_publicou' };
    var cep = cepDig ? cepDig.slice(0,5)+'-'+cepDig.slice(5) : '';
    var status = direta ? 'Ativo' : 'Pendente';
    planilha_().appendRow([nome, procura, instrumento, descricao, whats, insta, bairro, cep, new Date(), status]);
    return { ok:true, status:status };
  } finally { lock.releaseLock(); }
}
function normalizarWhats_(v){
  var d = String(v||'').replace(/\D/g,'');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return (d.length === 12 || d.length === 13) && d.slice(0,2) === '55' ? d : '';
}
function normalizarTexto_(s){
  return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
}
function colapsar_(s){ return s.replace(/(.)\1+/g,'$1'); }
var PROIBIDAS_SET_ = (function(){
  var set = {};
  PALAVRAS_PROIBIDAS.forEach(function(p){
    var w = normalizarTexto_(p); set[w] = true;
    var c = colapsar_(w); if (w.length >= 4 && c.length >= 3) set[c] = true;
  });
  return set;
})();
function contemProibida_(texto){
  var t = normalizarTexto_(texto).replace(/0/g,'o').replace(/1/g,'i').replace(/3/g,'e')
    .replace(/4/g,'a').replace(/5/g,'s').replace(/7/g,'t').replace(/@/g,'a').replace(/\$/g,'s');
  var tokens = t.split(/[^a-z0-9]+/);
  for (var i=0;i<tokens.length;i++){
    var tok = tokens[i]; if (!tok) continue;
    if (PROIBIDAS_SET_[tok]) return true;
    if (tok.length >= 4){ var c = colapsar_(tok); if (c.length >= 3 && PROIBIDAS_SET_[c]) return true; }
  }
  return false;
}
