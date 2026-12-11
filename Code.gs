/**
 * ============================================================================
 * SERVIÇOS DO BAIRRO — Loja Mercado Musical Curitiba
 * Backend Apps Script (Web App) — VERSÃO 1.2 (2026-12-10)
 * ============================================================================
 * Portal de profissionais do bairro (começando pelo Campo de Santana):
 * o morador procura pintor, encanador, eletricista etc. no bairro, chama
 * no WhatsApp e depois avalia com estrelas. Empresas do bairro patrocinam
 * o portal (R$ 150 a R$ 250/mês).
 * v1.1 — BUSCA DE LOJAS (Diego, 2026-12-10 17:23): nova aba "Lojas" e
 * busca "Encontra a loja mais perto" no portal. A loja aparece pelo NOME
 * FANTASIA (o nome da placa), com endereço, bairro e telefone. Cadastro
 * de loja é gratuito, como o de profissional.
 * v1.2 — AVALIAÇÃO COM CONFIRMAÇÃO DO PROFISSIONAL (Diego,
 * 2026-12-10 21:08): só avalia quem contratou o profissional. O cliente
 * pede a avaliação (ação `solicitarAvaliacao`, sem estrelas ainda) e o
 * profissional confirma num link único (ação `confirmarAvaliacao`); só
 * depois a ação `avaliar` aceita as estrelas. Pedidos ficam na nova aba
 * "AvaliacoesPendentes". EXCEÇÃO à regra "só adiciona linhas": confirmar
 * um pedido atualiza a célula Status dele (Pendente → Aprovado) — é a
 * única edição que o backend faz em linha existente; nada mais é editado
 * ou apagado. BAIRROS (Diego, 2026-12-10 21:08): só Campo de Santana,
 * Tatuquara e Caximba — teste na região primeiro. (A aba Bairros da
 * planilha ainda precisa ser atualizada para esses 3; sem isso o backend
 * continua devolvendo os bairros antigos, pois a planilha é a fonte da
 * verdade.)
 *
 * Fonte da verdade: planilha "Serviços do Bairro - Mercado Musical"
 *   https://docs.google.com/spreadsheets/d/14CDj31CQoAq2vsEZwoU9klwRr-1MBCzUz77_XO16eDg/edit
 *   Dona: mercadomusical7@gmail.com — SÓ o Diego tem acesso à planilha.
 *   O Apps Script roda como o Diego e serve de ponte (mesmo padrão do
 *   sistema de contratos e do Avise-me): o portal, estático no GitHub
 *   Pages, chama este Web App; a planilha continua privada.
 *
 * ABAS E CABEÇALHOS (linha 1):
 *   Profissionais:  Nome | WhatsApp | Categoria | Bairro | CEP | Descrição
 *                    | Instagram | Data cadastro | Status
 *   Avaliacoes:      Profissional WhatsApp | Avaliador nome
 *                    | Avaliador WhatsApp | Estrelas | Data
 *   AvaliacoesPendentes: Profissional WhatsApp | Cliente nome
 *                    | Cliente WhatsApp | Token | Status | Data
 *                    (Status: "Pendente" ou "Aprovado". O backend cria
 *                    a aba sozinho, com esse cabeçalho, se ela não existir.)
 *   Patrocinadores:  Empresa | Bairro | Contato WhatsApp | Valor mensal
 *                    | Início | Fim | Status | Banner (link da imagem)
 *                    | Link de destino
 *   Bairros:         Bairro
 *   Categorias:      Categoria
 *   Lojas:           Nome fantasia | Categoria | Endereço | Bairro | CEP
 *                    | Telefone | Instagram | Data cadastro | Status
 *   Cliques:         Data | Tipo | Identificador | Contagem do mês
 *                    (uma linha por clique real no portal; "Contagem do
 *                    mês" é o total acumulado daquele identificador
 *                    naquele mês, logo após esse clique — a última linha
 *                    de cada identificador é o total do mês dele.)
 *
 * RASTREAMENTO DE CLIQUES + FOLLOW-UP MENSAL (Diego, 2026-12-10 11:17):
 *   Cada clique no botão de WhatsApp de um profissional/loja e cada
 *   clique num banner de patrocinador conta 1 e cai na aba "Cliques"
 *   (ação `clique`). Uma vez por mês o Diego faz follow-up de venda
 *   com o dono/gerente de cada estabelecimento com base nos cliques
 *   ("esse mês vocês receberam mil cliques... já pensou em fazer o
 *   seu patrocinado esse mês?"). A ação `cliques` devolve os totais
 *   do mês por profissional/empresa, já com o nome e o WhatsApp de
 *   contato do dono/gerente (que já existem nas abas Profissionais e
 *   Patrocinadores — nenhum campo novo foi criado para isso).
 *   O contador começa zerado e só conta cliques reais, depois que o
 *   portal estiver no ar. Nenhum número é inventado.
 *
 * COMO PUBLICAR (deploy — fazer no navegador, na conta do Diego):
 *   1. No Apps Script, crie um NOVO projeto (não edite o script de
 *      nenhuma planilha — este arquivo é um projeto separado).
 *   2. Cole este arquivo como Code.gs.
 *   3. Implantar > Nova implantação > Tipo: Aplicativo da Web.
 *      "Executar como": Eu (mercadomusical7@gmail.com).
 *      "Quem tem acesso": Qualquer pessoa.
 *   4. Copie a URL do Web App (termina em /exec) e cole em BACKEND_URL
 *      no arquivo do portal (servicos-do-bairro-prototipo / index.html).
 *
 * O frontend (estático no GitHub Pages) chama este Web App por fetch
 * POST com Content-Type: text/plain (para não disparar o preflight de
 * CORS do Apps Script) e corpo JSON. O corpo é JSON, mas o Content-Type
 * é text/plain: o Apps Script não responde ao preflight (OPTIONS) que o
 * navegador manda quando o Content-Type é application/json, e o envio
 * nunca chegaria. Com text/plain não há preflight e o servidor lê o
 * JSON de e.postData.contents do mesmo jeito.
 * (Mesmo truque do avaliador de usados e do Avise-me.)
 *
 * AÇÕES (POST, corpo JSON; GET aceita as mesmas por query string):
 *   dados
 *     -> { ok, profissionais: [{ nome, servico, bairro, cep, desc,
 *          whats, instagram, s, n }], lojas: [{ nome, categoria,
 *          endereco, bairro, cep, telefone, instagram }],
 *          patrocinadores: [{ empresa,
 *          bairro, whatsapp, valorMensal, inicio, fim, banner, link }],
 *          bairros: [...], categorias: [...], categoriasLojas: [...] }
 *        profissionais: só Status vazio ou "Ativo"; s = soma das
 *        estrelas, n = número de avaliações (da aba Avaliacoes).
 *        lojas: só Status vazio ou "Ativo"; nome é o NOME FANTASIA
 *        (o nome da placa). categoriasLojas = ramos distintos das
 *        lojas ativas (ou ["Material de construção"] quando não há
 *        nenhuma loja — a aba "Lojas" pode ainda não existir; nesse
 *        caso dados devolve lojas [] sem quebrar).
 *        patrocinadores: só Status "Ativo" e dentro do período
 *        Início/Fim (data vazia = sem limite).
 *   cadastrar
 *     { nome, servico, bairro, cep, whats, desc, instagram }
 *     -> grava o profissional (Status "Ativo", Data cadastro = agora).
 *        Devolve { ok, linha }.
 *        Bloqueia: palavrão em nome/descrição, WhatsApp inválido,
 *        CEP inválido, categoria/bairro fora da lista, cadastro
 *        duplicado (mesmo WhatsApp + mesma categoria já ativo).
 *     { tipo: 'loja', nome, categoria, endereco, bairro, cep, telefone,
 *       instagram }
 *     -> grava a loja (Status "Ativo", Data cadastro = agora).
 *        Devolve { ok, linha }.
 *        CEP é OPCIONAL para loja (sem ele, a loja fica no fim da
 *        ordenação por proximidade); telefone também é opcional, mas
 *        se informado tem que ter DDD (10 ou 11 dígitos). Bloqueia:
 *        palavrão no nome fantasia ou no ramo, bairro fora da lista,
 *        cadastro duplicado (mesmo nome fantasia + mesmo endereço
 *        já ativo). O ramo é digitado livremente (com sugestões dos
 *        ramos já cadastrados) e reaproveita a grafia de um ramo igual
 *        já existente — não depende da aba Categorias.
 *   avaliar
 *     { profissionalWhats, avaliadorNome, avaliadorWhats, estrelas }
 *     -> grava a avaliação (SÓ com pedido APROVADO na aba
 *        "AvaliacoesPendentes" para esse profissional + avaliador).
 *        Devolve { ok, media, total }.
 *        Bloqueia: estrelas fora de 1 a 5, avaliador sem nome ou sem
 *        WhatsApp válido, palavrão no nome do avaliador, profissional
 *        não encontrado, e DUPLICATA (mesmo WhatsApp avaliando o mesmo
 *        profissional — devolve ok:false com jaAvaliou:true), e SEM
 *        PEDIDO APROVADO (devolve ok:false com precisaConfirmacao:true).
 *        Lojas NÃO têm avaliação por estrelas (só profissionais).
 *   solicitarAvaliacao
 *     { profissionalWhats, clienteNome, clienteWhats, portalUrl }
 *     -> grava o PEDIDO de avaliação (sem estrelas) na aba
 *        "AvaliacoesPendentes" (Status "Pendente") e devolve
 *        { ok, token, link, profissionalNome } — o link é
 *        portalUrl + "?confirmar=" + token. Pedido pendente existente
 *        devolve o mesmo link (jaSolicitado:true); pedido aprovado
 *        existente devolve { ok, aprovado:true } para o portal abrir
 *        as estrelas direto. Bloqueia: profissional não encontrado,
 *        cliente sem nome ou sem WhatsApp válido, palavrão no nome do
 *        cliente, e quem já avaliou (jaAvaliou:true).
 *   buscarPedido
 *     { token } -> { ok, profissionalNome, clienteNome, status }
 *        (status: "Pendente" ou "Aprovado"). Usado pela tela de
 *        confirmação do profissional. Não devolve WhatsApps.
 *   confirmarAvaliacao
 *     { token } -> marca o pedido como "Aprovado" e devolve
 *        { ok, profissionalNome, clienteNome }. Pedido já aprovado
 *        devolve { ok, jaAprovado:true, ... }.
 *   clique
 *     { tipo: 'profissional'|'patrocinador'|'loja', identificador }
 *     -> grava UM clique na aba "Cliques" (Data = agora, Tipo,
 *        Identificador = WhatsApp do profissional, nome da empresa
 *        patrocinadora, ou telefone da loja — sem telefone, o nome
 *        fantasia da loja; Contagem do mês = total acumulado daquele
 *        identificador no mês, logo após esse clique).
 *        Devolve { ok, contagemMes }.
 *   cliques
 *     { mes: 'AAAA-MM' (opcional, padrão = mês atual) }
 *     -> totais do mês por profissional/empresa/loja, do maior para o
 *        menor: { ok, mes, totalGeral, cliques: [{ tipo,
 *        identificador, nome, whatsappContato, total }] }.
 *        whatsappContato é o WhatsApp do dono/gerente, para o
 *        follow-up mensal do Diego.
 *
 * REGRAS (Diego, 2026-12-10):
 *   - Avaliação é ANÔNIMA: o profissional só vê média e total — nunca
 *     quem avaliou. Nome/WhatsApp do avaliador servem só para garantir
 *     uma avaliação por pessoa. Sem comentários.
 *   - CONFIRMAÇÃO (Diego, 2026-12-10 21:08): só avalia quem contratou
 *     o profissional, e quem confirma é o próprio profissional no
 *     WhatsApp (link único com token). O pedido fica pendente até ele
 *     confirmar; sem pedido aprovado, `avaliar` recusa.
 *   - O profissional cadastra só o CEP (um campo a mais) — a ordenação
 *     por proximidade NÃO existe ainda; o CEP só é guardado.
 *   - LOJAS (v1.1): a loja aparece pelo NOME FANTASIA (o nome da placa),
 *     nunca pela razão social. O telefone da loja pode ser fixo (10
 *     dígitos) ou celular (11 dígitos) — no portal, o botão de WhatsApp
 *     só aparece para celular; para fixo, só o botão "Ligar". Lojas não
 *     têm avaliação por estrelas. O CEP da loja é opcional: sem ele, a
 *     ordenação por proximidade usa o CEP de referência do bairro (só
 *     uma aproximação — o CEP real, quando cadastrado, vale mais).
 *     O ramo da loja é texto livre (com sugestões dos ramos já usados).
 *   - Este backend só ADICIONA linhas. Nunca edita nem apaga linhas
 *     existentes. O Diego gerencia tudo editando a planilha (Status
 *     "Inativo" esconde o profissional/patrocinador/loja do portal).
 * ============================================================================
 */

/* ------------------------------------------------------------------ */
/* CONFIG                                                             */
/* ------------------------------------------------------------------ */
var CONFIG = {
  // ID da planilha "Serviços do Bairro - Mercado Musical"
  // (o trecho entre /d/ e /edit na URL da planilha).
  SPREADSHEET_ID: '14CDj31CQoAq2vsEZwoU9klwRr-1MBCzUz77_XO16eDg',
  ABAS: {
    PROFISSIONAIS: 'Profissionais',
    AVALIACOES: 'Avaliacoes',
    AVALIACOES_PENDENTES: 'AvaliacoesPendentes',
    PATROCINADORES: 'Patrocinadores',
    BAIRROS: 'Bairros',
    CATEGORIAS: 'Categorias',
    LOJAS: 'Lojas',
    CLIQUES: 'Cliques'
  },
  HEADER_ROW: 1,
  STATUS_ATIVO: 'Ativo',
  STATUS_INATIVO: 'Inativo',
  DESC_MAX: 110
};

/** Listas de reserva, usadas só se as abas Bairros/Categorias estiverem vazias. */
var BAIRROS_PADRAO = ['Campo de Santana', 'Tatuquara', 'Caximba'];
var CATEGORIAS_PADRAO = ['Pintor', 'Encanador', 'Eletricista', 'Faz tudo', 'Marido de aluguel', 'Pedreiro', 'Marceneiro', 'Diarista', 'Frete'];
/** Ramos de loja de reserva, usados só se a aba Lojas estiver vazia ou não existir. */
var CATEGORIAS_LOJAS_PADRAO = ['Material de construção'];

/** Mesma lista de bloqueio do protótipo (palavras proibidas em anúncios). */
var PALAVRAS_PROIBIDAS = ['porra', 'caralho', 'merda', 'puta', 'puto', 'putaria', 'buceta', 'cacete', 'bosta', 'foda', 'foder', 'fodase', 'arrombado', 'desgracado', 'viado', 'corno', 'cuzao', 'fdp'];

/* ------------------------------------------------------------------ */
/* ENTRADA HTTP                                                       */
/* ------------------------------------------------------------------ */

/** GET: status do serviço + ações somente-leitura via query string. */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action) {
    return json_(rotear_(p.action, p));
  }
  return json_({ ok: true, servico: 'Serviços do Bairro — Mercado Musical', versao: '1.2' });
}

/** POST: as ações chegam como JSON no corpo (Content-Type text/plain). */
function doPost(e) {
  var body = {};
  try {
    body = JSON.parse((e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, erro: 'Corpo JSON inválido.' });
  }
  return json_(rotear_(body.action || 'dados', body));
}

function rotear_(action, params) {
  try {
    switch (action) {
      case 'dados': return dados_();
      case 'cadastrar': return cadastrar_(params);
      case 'avaliar': return avaliar_(params);
      case 'solicitarAvaliacao': return solicitarAvaliacao_(params);
      case 'buscarPedido': return buscarPedido_(params);
      case 'confirmarAvaliacao': return confirmarAvaliacao_(params);
      case 'clique': return clique_(params);
      case 'cliques': return cliques_(params);
      default: return { ok: false, erro: 'Ação desconhecida: ' + action };
    }
  } catch (err) {
    return { ok: false, erro: String(err && err.message || err) };
  }
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ */
/* UTILITÁRIOS                                                        */
/* ------------------------------------------------------------------ */

/** Normaliza texto: minúsculas, sem acento, sem espaços extras. */
function norm_(s) {
  return String(s == null ? '' : s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Só dígitos. */
function soDigitos_(s) {
  return String(s == null ? '' : s).replace(/\D/g, '');
}

/**
 * Validação do WhatsApp — MESMA lógica do avaliador de usados (v21)
 * e do Avise-me: aceita com ou sem máscara; tira +55 e zero de
 * discagem antes de validar; exige 10 ou 11 dígitos (DDD + número).
 * Devolve só os dígitos ou null quando inválido.
 */
function normalizarWhatsApp_(texto) {
  var d = soDigitos_(texto);
  if (d.length === 12 || d.length === 13) {
    if (d.slice(0, 2) === '55') d = d.slice(2);
    else if (d.charAt(0) === '0') d = d.slice(1);
  } else if (d.length === 11 && d.charAt(0) === '0') {
    d = d.slice(1);
  }
  if (d.length === 10 || d.length === 11) return d;
  return null;
}

/** CEP: 8 dígitos (aceita "81480-000" ou "81480000"). Devolve só os dígitos ou null. */
function normalizarCep_(texto) {
  var d = soDigitos_(texto);
  if (d.length === 8) return d;
  return null;
}

/** Formata Date como dd/mm/aaaa (ou devolve o texto como está). */
function formatarData_(v) {
  if (v instanceof Date) {
    var d = ('0' + v.getDate()).slice(-2);
    var m = ('0' + (v.getMonth() + 1)).slice(-2);
    return d + '/' + m + '/' + v.getFullYear();
  }
  return String(v == null ? '' : v);
}

/** Formata Date como dd/mm/aaaa hh:mm (ou devolve o texto como está). */
function formatarDataHora_(v) {
  if (v instanceof Date) {
    var h = ('0' + v.getHours()).slice(-2);
    var min = ('0' + v.getMinutes()).slice(-2);
    return formatarData_(v) + ' ' + h + ':' + min;
  }
  return String(v == null ? '' : v);
}

/**
 * Converte o valor de uma célula de data para Date (meia-noite) ou null.
 * Aceita Date do Sheets ou texto "dd/mm/aaaa".
 */
function paraData_(v) {
  if (v instanceof Date) {
    return new Date(v.getFullYear(), v.getMonth(), v.getDate());
  }
  var s = String(v == null ? '' : v).trim();
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    var d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

/** Hoje, à meia-noite (para comparar Início/Fim de patrocínio). */
function hoje_() {
  var h = new Date();
  return new Date(h.getFullYear(), h.getMonth(), h.getDate());
}

/** Abre a planilha dos Serviços do Bairro. Falha claro se o ID não foi colado. */
function planilha_() {
  if (!CONFIG.SPREADSHEET_ID) {
    throw new Error('CONFIG.SPREADSHEET_ID vazio — cole o ID da planilha "Serviços do Bairro - Mercado Musical" em CONFIG.');
  }
  return SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID);
}

/**
 * Lê a linha de cabeçalho de uma aba e devolve { nomeNormalizado: nºColuna }.
 * Assim o código não depende da letra da coluna — só do nome do cabeçalho.
 */
function mapaColunas_(aba, cabecalhoEsperado) {
  var sheet = planilha_().getSheetByName(aba);
  if (!sheet) {
    throw new Error('Aba "' + aba + '" não encontrada na planilha. ' + (cabecalhoEsperado || ''));
  }
  var ultimaCol = sheet.getLastColumn();
  var headers = sheet.getRange(CONFIG.HEADER_ROW, 1, 1, ultimaCol).getValues()[0];
  var mapa = {};
  for (var i = 0; i < headers.length; i++) {
    var h = norm_(headers[i]);
    if (h && !mapa[h]) mapa[h] = i + 1; // 1-based
  }
  return { sheet: sheet, mapa: mapa };
}

/** Acha a primeira coluna presente entre os apelidos informados. */
function col_(mapa, apelidos) {
  for (var i = 0; i < apelidos.length; i++) {
    if (mapa[apelidos[i]]) return mapa[apelidos[i]];
  }
  return 0;
}

/** Trava o script para não duplicar/corromper linhas em chamadas juntas. */
var travaAtiva_ = false;
function comTrava_(fn) {
  if (travaAtiva_) return fn(); // já segurando a trava nesta execução — não trava de novo
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  travaAtiva_ = true;
  try { return fn(); } finally { travaAtiva_ = false; lock.releaseLock(); }
}

/** Devolve a palavra proibida encontrada no texto (ou null). Mesma lógica do protótipo. */
function palavraProibida_(txt) {
  var tokens = norm_(txt).split(/[^a-z0-9]+/);
  for (var i = 0; i < tokens.length; i++) {
    if (tokens[i] && PALAVRAS_PROIBIDAS.indexOf(tokens[i]) !== -1) return tokens[i];
  }
  return null;
}

/** Lê uma aba de lista simples (uma coluna, cabeçalho na linha 1): devolve os valores. */
function lerLista_(aba) {
  var sheet = planilha_().getSheetByName(aba);
  if (!sheet) return [];
  var ultimaLinha = sheet.getLastRow();
  if (ultimaLinha < CONFIG.HEADER_ROW + 1) return [];
  var dados = sheet.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLinha - CONFIG.HEADER_ROW, 1).getValues();
  var out = [];
  for (var i = 0; i < dados.length; i++) {
    var v = String(dados[i][0] == null ? '' : dados[i][0]).trim();
    if (v) out.push(v);
  }
  return out;
}

/** Colunas da aba "Profissionais" (por nome de cabeçalho). */
function colunasProfissionais_() {
  var ref = mapaColunas_(CONFIG.ABAS.PROFISSIONAIS,
    'Cabeçalho esperado na linha 1: Nome | WhatsApp | Categoria | Bairro | CEP | Descrição | Instagram | Data cadastro | Status.');
  var mapa = ref.mapa;
  var c = {
    nome: col_(mapa, ['nome']),
    whatsapp: col_(mapa, ['whatsapp', 'telefone', 'fone']),
    categoria: col_(mapa, ['categoria', 'servico', 'serviço']),
    bairro: col_(mapa, ['bairro']),
    cep: col_(mapa, ['cep']),
    descricao: col_(mapa, ['descricao', 'descrição']),
    instagram: col_(mapa, ['instagram']),
    data: col_(mapa, ['data cadastro', 'data', 'data/hora']),
    status: col_(mapa, ['status'])
  };
  if (!c.nome || !c.whatsapp || !c.categoria || !c.bairro || !c.cep || !c.descricao || !c.data || !c.status) {
    throw new Error('Cabeçalho da aba "Profissionais" incompleto. Esperado na linha 1: Nome | WhatsApp | Categoria | Bairro | CEP | Descrição | Instagram | Data cadastro | Status.');
  }
  return { sheet: ref.sheet, c: c };
}

/** Colunas da aba "Avaliacoes" (por nome de cabeçalho). */
function colunasAvaliacoes_() {
  var ref = mapaColunas_(CONFIG.ABAS.AVALIACOES,
    'Cabeçalho esperado na linha 1: Profissional WhatsApp | Avaliador nome | Avaliador WhatsApp | Estrelas | Data.');
  var mapa = ref.mapa;
  var c = {
    profissionalWhats: col_(mapa, ['profissional whatsapp', 'profissional', 'whatsapp do profissional']),
    avaliadorNome: col_(mapa, ['avaliador nome', 'nome do avaliador', 'avaliador']),
    avaliadorWhats: col_(mapa, ['avaliador whatsapp', 'whatsapp do avaliador', 'whatsapp']),
    estrelas: col_(mapa, ['estrelas', 'nota']),
    data: col_(mapa, ['data', 'data/hora'])
  };
  if (!c.profissionalWhats || !c.avaliadorNome || !c.avaliadorWhats || !c.estrelas || !c.data) {
    throw new Error('Cabeçalho da aba "Avaliacoes" incompleto. Esperado na linha 1: Profissional WhatsApp | Avaliador nome | Avaliador WhatsApp | Estrelas | Data.');
  }
  return { sheet: ref.sheet, c: c };
}

/** Colunas da aba "Patrocinadores" (por nome de cabeçalho). */
function colunasPatrocinadores_() {
  var ref = mapaColunas_(CONFIG.ABAS.PATROCINADORES,
    'Cabeçalho esperado na linha 1: Empresa | Bairro | Contato WhatsApp | Valor mensal | Início | Fim | Status | Banner (link da imagem) | Link de destino.');
  var mapa = ref.mapa;
  var c = {
    empresa: col_(mapa, ['empresa', 'nome']),
    bairro: col_(mapa, ['bairro']),
    whatsapp: col_(mapa, ['contato whatsapp', 'whatsapp', 'telefone']),
    valorMensal: col_(mapa, ['valor mensal', 'valor']),
    inicio: col_(mapa, ['inicio', 'início', 'data inicio', 'data início']),
    fim: col_(mapa, ['fim', 'data fim']),
    status: col_(mapa, ['status']),
    banner: col_(mapa, ['banner (link da imagem)', 'banner', 'link da imagem', 'imagem']),
    link: col_(mapa, ['link de destino', 'link', 'destino'])
  };
  if (!c.empresa || !c.bairro || !c.status) {
    throw new Error('Cabeçalho da aba "Patrocinadores" incompleto. Esperado na linha 1: Empresa | Bairro | Contato WhatsApp | Valor mensal | Início | Fim | Status | Banner (link da imagem) | Link de destino.');
  }
  return { sheet: ref.sheet, c: c };
}

/**
 * Colunas da aba "Lojas" (por nome de cabeçalho).
 * Devolve null quando a aba ainda não existe — a aba é criada no deploy
 * da busca de lojas; `dados_` devolve lojas [] nesse caso, sem quebrar.
 */
function colunasLojas_() {
  var sheet = planilha_().getSheetByName(CONFIG.ABAS.LOJAS);
  if (!sheet) return null;
  var ref = mapaColunas_(CONFIG.ABAS.LOJAS,
    'Cabeçalho esperado na linha 1: Nome fantasia | Categoria | Endereço | Bairro | CEP | Telefone | Instagram | Data cadastro | Status.');
  var mapa = ref.mapa;
  var c = {
    nome: col_(mapa, ['nome fantasia', 'nome', 'loja', 'empresa']),
    categoria: col_(mapa, ['categoria', 'ramo']),
    endereco: col_(mapa, ['endereco', 'endereço']),
    bairro: col_(mapa, ['bairro']),
    cep: col_(mapa, ['cep']),
    telefone: col_(mapa, ['telefone', 'whatsapp', 'fone']),
    instagram: col_(mapa, ['instagram']),
    data: col_(mapa, ['data cadastro', 'data', 'data/hora']),
    status: col_(mapa, ['status'])
  };
  if (!c.nome || !c.categoria || !c.endereco || !c.bairro || !c.data || !c.status) {
    throw new Error('Cabeçalho da aba "Lojas" incompleto. Esperado na linha 1: Nome fantasia | Categoria | Endereço | Bairro | CEP | Telefone | Instagram | Data cadastro | Status.');
  }
  return { sheet: ref.sheet, c: c };
}

/** Status conta como ativo quando está vazio ou é "Ativo" (comparação sem acento/maiúscula). */
function statusAtivo_(status) {
  var s = norm_(status);
  return s === '' || s === 'ativo';
}

/* ------------------------------------------------------------------ */
/* DADOS — tudo que o portal precisa para desenhar o quadro.           */
/* ------------------------------------------------------------------ */
function dados_() {
  var bairros = lerLista_(CONFIG.ABAS.BAIRROS);
  if (bairros.length === 0) bairros = BAIRROS_PADRAO.slice();
  var categorias = lerLista_(CONFIG.ABAS.CATEGORIAS);
  if (categorias.length === 0) categorias = CATEGORIAS_PADRAO.slice();

  // Avaliações agregadas por WhatsApp do profissional: { whats: { s, n } }.
  var agreg = {};
  var refAv = colunasAvaliacoes_();
  var sheetAv = refAv.sheet, CA = refAv.c;
  var ultimaAv = sheetAv.getLastRow();
  if (ultimaAv >= CONFIG.HEADER_ROW + 1) {
    var linhasAv = sheetAv.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaAv - CONFIG.HEADER_ROW, sheetAv.getLastColumn()).getValues();
    for (var i = 0; i < linhasAv.length; i++) {
      var r = linhasAv[i];
      var pw = normalizarWhatsApp_(r[CA.profissionalWhats - 1]);
      var estrelas = Number(r[CA.estrelas - 1]);
      if (!pw || !estrelas || estrelas < 1 || estrelas > 5) continue;
      if (!agreg[pw]) agreg[pw] = { s: 0, n: 0 };
      agreg[pw].s += estrelas;
      agreg[pw].n += 1;
    }
  }

  // Profissionais ativos (Status vazio ou "Ativo").
  var refPr = colunasProfissionais_();
  var sheetPr = refPr.sheet, CP = refPr.c;
  var profissionais = [];
  var ultimaPr = sheetPr.getLastRow();
  if (ultimaPr >= CONFIG.HEADER_ROW + 1) {
    var linhasPr = sheetPr.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaPr - CONFIG.HEADER_ROW, sheetPr.getLastColumn()).getValues();
    for (var j = 0; j < linhasPr.length; j++) {
      var p = linhasPr[j];
      var nome = String(p[CP.nome - 1] || '').trim();
      if (!nome) continue;
      if (!statusAtivo_(p[CP.status - 1])) continue;
      var whats = normalizarWhatsApp_(p[CP.whatsapp - 1]);
      if (!whats) continue;
      var a = agreg[whats] || { s: 0, n: 0 };
      profissionais.push({
        nome: nome,
        servico: String(p[CP.categoria - 1] || '').trim(),
        bairro: String(p[CP.bairro - 1] || '').trim(),
        cep: soDigitos_(p[CP.cep - 1]),
        desc: String(p[CP.descricao - 1] || '').trim(),
        whats: whats,
        instagram: CP.instagram ? String(p[CP.instagram - 1] || '').trim() : '',
        s: a.s,
        n: a.n
      });
    }
  }

  // Patrocinadores ativos e dentro do período (Início/Fim vazios = sem limite).
  var refPa = colunasPatrocinadores_();
  var sheetPa = refPa.sheet, CPa = refPa.c;
  var patrocinadores = [];
  var ultimaPa = sheetPa.getLastRow();
  var hoje = hoje_();
  if (ultimaPa >= CONFIG.HEADER_ROW + 1) {
    var linhasPa = sheetPa.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaPa - CONFIG.HEADER_ROW, sheetPa.getLastColumn()).getValues();
    for (var k = 0; k < linhasPa.length; k++) {
      var q = linhasPa[k];
      var empresa = String(q[CPa.empresa - 1] || '').trim();
      if (!empresa) continue;
      if (norm_(q[CPa.status - 1]) !== 'ativo') continue;
      var inicio = paraData_(q[CPa.inicio - 1]);
      var fim = paraData_(q[CPa.fim - 1]);
      if (inicio && hoje < inicio) continue;
      if (fim && hoje > fim) continue;
      patrocinadores.push({
        empresa: empresa,
        bairro: String(q[CPa.bairro - 1] || '').trim(),
        whatsapp: CPa.whatsapp ? normalizarWhatsApp_(q[CPa.whatsapp - 1]) || '' : '',
        valorMensal: CPa.valorMensal ? q[CPa.valorMensal - 1] : '',
        inicio: inicio ? formatarData_(inicio) : '',
        fim: fim ? formatarData_(fim) : '',
        banner: CPa.banner ? String(q[CPa.banner - 1] || '').trim() : '',
        link: CPa.link ? String(q[CPa.link - 1] || '').trim() : ''
      });
    }
  }

  // Lojas ativas (Status vazio ou "Ativo"). A aba "Lojas" pode ainda não
  // existir (é criada no deploy da busca de lojas) — sem ela, devolve
  // lojas [] e o ramo padrão, sem quebrar o portal.
  var lojas = [];
  var categoriasLojas = [];
  var refLj = colunasLojas_();
  if (refLj) {
    var sheetLj = refLj.sheet, CL = refLj.c;
    var ultimaLj = sheetLj.getLastRow();
    if (ultimaLj >= CONFIG.HEADER_ROW + 1) {
      var linhasLj = sheetLj.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLj - CONFIG.HEADER_ROW, sheetLj.getLastColumn()).getValues();
      for (var m = 0; m < linhasLj.length; m++) {
        var l = linhasLj[m];
        var nomeLj = String(l[CL.nome - 1] || '').trim();
        if (!nomeLj) continue;
        if (!statusAtivo_(l[CL.status - 1])) continue;
        var catLj = String(l[CL.categoria - 1] || '').trim() || 'Material de construção';
        if (categoriasLojas.indexOf(catLj) === -1) categoriasLojas.push(catLj);
        var telRaw = String(l[CL.telefone - 1] || '').trim();
        var telLj = normalizarWhatsApp_(telRaw) || soDigitos_(telRaw);
        lojas.push({
          nome: nomeLj,
          categoria: catLj,
          endereco: String(l[CL.endereco - 1] || '').trim(),
          bairro: String(l[CL.bairro - 1] || '').trim(),
          cep: soDigitos_(l[CL.cep - 1]),
          telefone: telLj,
          instagram: CL.instagram ? String(l[CL.instagram - 1] || '').trim() : ''
        });
      }
    }
  }
  if (categoriasLojas.length === 0) categoriasLojas = CATEGORIAS_LOJAS_PADRAO.slice();

  return { ok: true, profissionais: profissionais, lojas: lojas, patrocinadores: patrocinadores, bairros: bairros, categorias: categorias, categoriasLojas: categoriasLojas };
}

/* ------------------------------------------------------------------ */
/* CADASTRAR — grava o profissional (Status "Ativo").                 */
/* ------------------------------------------------------------------ */
function cadastrar_(d) {
  // Cadastro de LOJA: mesmo endpoint, outro formulário (tipo: 'loja').
  if (norm_(d.tipo || '') === 'loja') return cadastrarLoja_(d);

  var nome = String(d.nome || '').trim();
  var servico = String(d.servico || '').trim();
  var bairro = String(d.bairro || '').trim();
  var cep = normalizarCep_(d.cep || '');
  var whats = normalizarWhatsApp_(d.whats || d.whatsapp || '');
  var desc = String(d.desc || d.descricao || '').trim();
  var instagram = String(d.instagram || '').trim();

  if (nome.length < 2) return { ok: false, erro: 'Informe o seu nome.' };
  if (!whats) return { ok: false, erro: 'Informe um WhatsApp válido, com DDD. Ex.: (41) 99999-0000.' };
  if (!cep) return { ok: false, erro: 'Informe um CEP válido, com 8 números. Ex.: 81480-000.' };
  if (!bairro) return { ok: false, erro: 'Escolha o bairro onde você atende.' };
  if (!servico) return { ok: false, erro: 'Escolha o seu serviço.' };

  var proibida = palavraProibida_(nome) || palavraProibida_(desc);
  if (proibida) return { ok: false, erro: 'Não foi possível publicar: a palavra "' + proibida + '" não é permitida em anúncios. Troque essa palavra e tente de novo.' };

  // Categoria e bairro têm que estar nas listas da planilha (ou na lista padrão).
  var categorias = lerLista_(CONFIG.ABAS.CATEGORIAS);
  if (categorias.length === 0) categorias = CATEGORIAS_PADRAO.slice();
  var servicoOk = false;
  for (var i = 0; i < categorias.length; i++) {
    if (norm_(categorias[i]) === norm_(servico)) { servico = categorias[i]; servicoOk = true; break; }
  }
  if (!servicoOk) return { ok: false, erro: 'Escolha um serviço da lista.' };
  var bairros = lerLista_(CONFIG.ABAS.BAIRROS);
  if (bairros.length === 0) bairros = BAIRROS_PADRAO.slice();
  var bairroOk = false;
  for (var j = 0; j < bairros.length; j++) {
    if (norm_(bairros[j]) === norm_(bairro)) { bairro = bairros[j]; bairroOk = true; break; }
  }
  if (!bairroOk) return { ok: false, erro: 'Escolha um bairro da lista.' };

  if (desc.length > CONFIG.DESC_MAX) desc = desc.slice(0, CONFIG.DESC_MAX);

  return comTrava_(function () {
    var ref = colunasProfissionais_();
    var sheet = ref.sheet, C = ref.c;
    // Duplicata: mesmo WhatsApp + mesma categoria já ativo.
    var ultimaLinha = sheet.getLastRow();
    if (ultimaLinha >= CONFIG.HEADER_ROW + 1) {
      var linhas = sheet.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLinha - CONFIG.HEADER_ROW, sheet.getLastColumn()).getValues();
      for (var k = 0; k < linhas.length; k++) {
        var r = linhas[k];
        if (!statusAtivo_(r[C.status - 1])) continue;
        if (normalizarWhatsApp_(r[C.whatsapp - 1]) === whats && norm_(r[C.categoria - 1]) === norm_(servico)) {
          return { ok: false, erro: 'Você já tem um anúncio de ' + servico + ' com esse WhatsApp.' };
        }
      }
    }
    var novaLinha = sheet.getLastRow() + 1;
    var linha = [];
    for (var col = 1; col <= sheet.getLastColumn(); col++) linha.push('');
    linha[C.nome - 1] = nome;
    linha[C.whatsapp - 1] = whats;
    linha[C.categoria - 1] = servico;
    linha[C.bairro - 1] = bairro;
    linha[C.cep - 1] = cep;
    linha[C.descricao - 1] = desc;
    if (C.instagram) linha[C.instagram - 1] = instagram;
    linha[C.data - 1] = new Date();
    linha[C.status - 1] = CONFIG.STATUS_ATIVO;
    sheet.getRange(novaLinha, 1, 1, linha.length).setValues([linha]);
    // WhatsApp e CEP como TEXTO (não perdem o zero à esquerda nem viram número).
    sheet.getRange(novaLinha, C.whatsapp).setNumberFormat('@');
    sheet.getRange(novaLinha, C.cep).setNumberFormat('@');
    return { ok: true, linha: novaLinha };
  });
}

/* ------------------------------------------------------------------ */
/* CADASTRAR LOJA — grava a loja (Status "Ativo").                     */
/* CEP é opcional (sem ele, a loja fica no fim da ordenação por         */
/* proximidade); telefone também é opcional, mas se informado tem que   */
/* ter DDD (10 dígitos = fixo, 11 = celular). O ramo é texto livre     */
/* com sugestões dos ramos já cadastrados — não depende da aba          */
/* Categorias (que é só dos serviços dos profissionais).               */
/* ------------------------------------------------------------------ */
function cadastrarLoja_(d) {
  var nome = String(d.nome || d.nomeFantasia || '').trim();
  var categoria = String(d.categoria || d.servico || '').trim();
  var endereco = String(d.endereco || '').trim();
  var bairro = String(d.bairro || '').trim();
  var cep = d.cep ? normalizarCep_(d.cep) : '';
  var telefone = String(d.telefone || d.whats || d.whatsapp || '').trim();
  var instagram = String(d.instagram || '').trim();

  if (nome.length < 2) return { ok: false, erro: 'Informe o nome fantasia da loja (o nome da placa).' };
  if (!categoria) return { ok: false, erro: 'Informe o ramo da loja. Ex.: Material de construção.' };
  if (categoria.length > 60) return { ok: false, erro: 'O ramo da loja é muito longo (máximo 60 caracteres).' };
  if (!endereco) return { ok: false, erro: 'Informe o endereço da loja.' };
  if (!bairro) return { ok: false, erro: 'Escolha o bairro da loja.' };
  if (d.cep && !cep) return { ok: false, erro: 'Informe um CEP válido, com 8 números. Ex.: 81490-000. (O CEP é opcional — sem ele, a loja aparece no fim da ordenação por proximidade.)' };
  var telDigitos = telefone ? (normalizarWhatsApp_(telefone) || soDigitos_(telefone)) : '';
  if (telefone && telDigitos.length < 10) return { ok: false, erro: 'Informe um telefone válido, com DDD. Ex.: (41) 98501-4057.' };

  var proibida = palavraProibida_(nome) || palavraProibida_(categoria);
  if (proibida) return { ok: false, erro: 'Não foi possível publicar: a palavra "' + proibida + '" não é permitida em anúncios. Troque essa palavra e tente de novo.' };

  // O bairro tem que estar na lista da planilha (ou na lista padrão).
  var bairros = lerLista_(CONFIG.ABAS.BAIRROS);
  if (bairros.length === 0) bairros = BAIRROS_PADRAO.slice();
  var bairroOk = false;
  for (var j = 0; j < bairros.length; j++) {
    if (norm_(bairros[j]) === norm_(bairro)) { bairro = bairros[j]; bairroOk = true; break; }
  }
  if (!bairroOk) return { ok: false, erro: 'Escolha um bairro da lista.' };

  return comTrava_(function () {
    var ref = colunasLojas_();
    if (!ref) return { ok: false, erro: 'Aba "Lojas" não encontrada na planilha. Crie a aba com o cabeçalho: Nome fantasia | Categoria | Endereço | Bairro | CEP | Telefone | Instagram | Data cadastro | Status.' };
    var sheet = ref.sheet, C = ref.c;
    var ultimaLinha = sheet.getLastRow();
    if (ultimaLinha >= CONFIG.HEADER_ROW + 1) {
      var linhas = sheet.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLinha - CONFIG.HEADER_ROW, sheet.getLastColumn()).getValues();
      for (var k = 0; k < linhas.length; k++) {
        var r = linhas[k];
        if (!statusAtivo_(r[C.status - 1])) continue;
        // Reaproveita a grafia do ramo quando já existe um igual (sem acento/maiúscula).
        if (norm_(r[C.categoria - 1]) === norm_(categoria)) categoria = String(r[C.categoria - 1]).trim();
        // Duplicata: mesmo nome fantasia + mesmo endereço já ativo
        // (duas filiais da mesma rede em endereços diferentes podem entrar).
        if (norm_(r[C.nome - 1]) === norm_(nome) && norm_(r[C.endereco - 1]) === norm_(endereco)) {
          return { ok: false, erro: 'Essa loja já está cadastrada com esse endereço.' };
        }
      }
    }
    var novaLinha = sheet.getLastRow() + 1;
    var linha = [];
    for (var col = 1; col <= sheet.getLastColumn(); col++) linha.push('');
    linha[C.nome - 1] = nome;
    linha[C.categoria - 1] = categoria;
    linha[C.endereco - 1] = endereco;
    linha[C.bairro - 1] = bairro;
    linha[C.cep - 1] = cep;
    linha[C.telefone - 1] = telDigitos;
    if (C.instagram) linha[C.instagram - 1] = instagram;
    linha[C.data - 1] = new Date();
    linha[C.status - 1] = CONFIG.STATUS_ATIVO;
    sheet.getRange(novaLinha, 1, 1, linha.length).setValues([linha]);
    // Telefone e CEP como TEXTO (não perdem o zero à esquerda nem viram número).
    if (C.telefone) sheet.getRange(novaLinha, C.telefone).setNumberFormat('@');
    if (C.cep) sheet.getRange(novaLinha, C.cep).setNumberFormat('@');
    return { ok: true, linha: novaLinha };
  });
}

/* ------------------------------------------------------------------ */
/* AVALIAR — grava a avaliação (uma por WhatsApp por profissional).    */
/* ------------------------------------------------------------------ */
function avaliar_(d) {
  var profissionalWhats = normalizarWhatsApp_(d.profissionalWhats || d.profissional || '');
  var avaliadorNome = String(d.avaliadorNome || d.nome || '').trim();
  var avaliadorWhats = normalizarWhatsApp_(d.avaliadorWhats || d.whats || d.whatsapp || '');
  var estrelas = Number(d.estrelas);

  if (!profissionalWhats) return { ok: false, erro: 'Profissional não informado.' };
  if (avaliadorNome.length < 2) return { ok: false, erro: 'Digite seu nome para continuar.' };
  if (!avaliadorWhats) return { ok: false, erro: 'Digite um WhatsApp válido, com DDD. Ex.: (41) 99999-0000.' };
  if (!estrelas || Math.floor(estrelas) !== estrelas || estrelas < 1 || estrelas > 5) {
    return { ok: false, erro: 'Escolha de 1 a 5 estrelas.' };
  }
  var proibida = palavraProibida_(avaliadorNome);
  if (proibida) return { ok: false, erro: 'O nome informado contém uma palavra não permitida.' };

  return comTrava_(function () {
    // O profissional tem que existir e estar ativo.
    var refPr = colunasProfissionais_();
    var sheetPr = refPr.sheet, CP = refPr.c;
    var existe = false;
    var ultimaPr = sheetPr.getLastRow();
    if (ultimaPr >= CONFIG.HEADER_ROW + 1) {
      var linhasPr = sheetPr.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaPr - CONFIG.HEADER_ROW, sheetPr.getLastColumn()).getValues();
      for (var i = 0; i < linhasPr.length; i++) {
        var p = linhasPr[i];
        if (!statusAtivo_(p[CP.status - 1])) continue;
        if (normalizarWhatsApp_(p[CP.whatsapp - 1]) === profissionalWhats) { existe = true; break; }
      }
    }
    if (!existe) return { ok: false, erro: 'Profissional não encontrado.' };

    // Duplicata: mesmo WhatsApp avaliando o mesmo profissional.
    var refAv = colunasAvaliacoes_();
    var sheetAv = refAv.sheet, CA = refAv.c;
    var ultimaAv = sheetAv.getLastRow();
    if (ultimaAv >= CONFIG.HEADER_ROW + 1) {
      var linhasAv = sheetAv.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaAv - CONFIG.HEADER_ROW, sheetAv.getLastColumn()).getValues();
      for (var j = 0; j < linhasAv.length; j++) {
        var r = linhasAv[j];
        if (normalizarWhatsApp_(r[CA.profissionalWhats - 1]) === profissionalWhats &&
            normalizarWhatsApp_(r[CA.avaliadorWhats - 1]) === avaliadorWhats) {
          return { ok: false, erro: 'Você já avaliou este profissional.', jaAvaliou: true };
        }
      }
    }

    // Confirmação do profissional (v1.2): só avalia quem contratou — tem
    // que haver um pedido APROVADO para esse (profissional + avaliador).
    var pedido = buscarPedidoCliente_(profissionalWhats, avaliadorWhats);
    if (!pedido || norm_(pedido.status) !== 'aprovado') {
      return { ok: false, erro: 'Para avaliar, primeiro peça a confirmação do profissional: toque em "Avaliar", informe seu nome e WhatsApp e envie o pedido de confirmação a ele no WhatsApp.', precisaConfirmacao: true };
    }

    var novaLinha = sheetAv.getLastRow() + 1;
    var linha = [];
    for (var col = 1; col <= sheetAv.getLastColumn(); col++) linha.push('');
    linha[CA.profissionalWhats - 1] = profissionalWhats;
    linha[CA.avaliadorNome - 1] = avaliadorNome;
    linha[CA.avaliadorWhats - 1] = avaliadorWhats;
    linha[CA.estrelas - 1] = estrelas;
    linha[CA.data - 1] = new Date();
    sheetAv.getRange(novaLinha, 1, 1, linha.length).setValues([linha]);
    sheetAv.getRange(novaLinha, CA.profissionalWhats).setNumberFormat('@');
    sheetAv.getRange(novaLinha, CA.avaliadorWhats).setNumberFormat('@');

    // Média e total atualizados do profissional (para o portal redesenhar na hora).
    var s = 0, n = 0;
    var linhas2 = sheetAv.getRange(CONFIG.HEADER_ROW + 1, 1, sheetAv.getLastRow() - CONFIG.HEADER_ROW, sheetAv.getLastColumn()).getValues();
    for (var k = 0; k < linhas2.length; k++) {
      var r2 = linhas2[k];
      var pw = normalizarWhatsApp_(r2[CA.profissionalWhats - 1]);
      var e2 = Number(r2[CA.estrelas - 1]);
      if (pw === profissionalWhats && e2 >= 1 && e2 <= 5) { s += e2; n += 1; }
    }
    return { ok: true, linha: novaLinha, media: n ? s / n : 0, total: n };
  });
}

/* ------------------------------------------------------------------ */
/* AVALIAÇÃO COM CONFIRMAÇÃO DO PROFISSIONAL (v1.2) — Diego, 2026-12-10 21:08. */
/* Só avalia quem contratou o profissional, e quem confirma é o próprio */
/* profissional no WhatsApp. Fluxo:                                    */
/*   1. Cliente pede: `solicitarAvaliacao` grava o pedido (Status        */
/*      "Pendente") na aba "AvaliacoesPendentes" e devolve um link      */
/*      único com token. O cliente envia o link ao profissional no      */
/*      WhatsApp (botão pronto no portal).                              */
/*   2. Profissional confirma: abre o link, vê quem quer avaliar e     */
/*      toca em "Sim, confirmo" — `confirmarAvaliacao` marca o pedido   */
/*      como "Aprovado".                                                */
/*   3. Cliente avalia: `avaliar` só grava as estrelas se houver pedido */
/*      aprovado para aquele (profissional + cliente).                  */
/* EXCEÇÃO à regra "só adiciona linhas": confirmar um pedido atualiza   */
/* a célula Status dele (Pendente → Aprovado). É a única edição que o   */
/* backend faz em linha existente; nada mais é editado ou apagado.      */
/* ------------------------------------------------------------------ */

/** URL do portal (GitHub Pages) — usada no link de confirmação quando o frontend não manda portalUrl. */
var PORTAL_URL_PADRAO = 'https://mercadomusical7-svg.github.io/afinador-online-mercado-musical/servicos-do-bairro.html';

/** Colunas da aba "AvaliacoesPendentes" (por nome de cabeçalho). Cria a aba com o cabeçalho se ela não existir. */
function colunasAvaliacoesPendentes_() {
  var ss = planilha_();
  var sheet = ss.getSheetByName(CONFIG.ABAS.AVALIACOES_PENDENTES);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.ABAS.AVALIACOES_PENDENTES);
    sheet.getRange(1, 1, 1, 6).setValues([['Profissional WhatsApp', 'Cliente nome', 'Cliente WhatsApp', 'Token', 'Status', 'Data']]);
  }
  var ref = mapaColunas_(CONFIG.ABAS.AVALIACOES_PENDENTES,
    'Cabeçalho esperado na linha 1: Profissional WhatsApp | Cliente nome | Cliente WhatsApp | Token | Status | Data.');
  var mapa = ref.mapa;
  var c = {
    profissionalWhats: col_(mapa, ['profissional whatsapp', 'profissional', 'whatsapp do profissional']),
    clienteNome: col_(mapa, ['cliente nome', 'nome do cliente', 'cliente']),
    clienteWhats: col_(mapa, ['cliente whatsapp', 'whatsapp do cliente', 'whatsapp']),
    token: col_(mapa, ['token', 'codigo', 'código']),
    status: col_(mapa, ['status']),
    data: col_(mapa, ['data', 'data/hora'])
  };
  if (!c.profissionalWhats || !c.clienteNome || !c.clienteWhats || !c.token || !c.status || !c.data) {
    throw new Error('Cabeçalho da aba "AvaliacoesPendentes" incompleto. Esperado na linha 1: Profissional WhatsApp | Cliente nome | Cliente WhatsApp | Token | Status | Data.');
  }
  return { sheet: ref.sheet, c: c };
}

/** Nome do profissional ativo pelo WhatsApp (ou '' quando não achado). */
function nomeProfissional_(profissionalWhats) {
  var refPr = colunasProfissionais_();
  var sheetPr = refPr.sheet, CP = refPr.c;
  var ultimaPr = sheetPr.getLastRow();
  if (ultimaPr < CONFIG.HEADER_ROW + 1) return '';
  var linhasPr = sheetPr.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaPr - CONFIG.HEADER_ROW, sheetPr.getLastColumn()).getValues();
  for (var i = 0; i < linhasPr.length; i++) {
    var p = linhasPr[i];
    if (!statusAtivo_(p[CP.status - 1])) continue;
    if (normalizarWhatsApp_(p[CP.whatsapp - 1]) === profissionalWhats) return String(p[CP.nome - 1] || '').trim();
  }
  return '';
}

/** Já existe avaliação desse WhatsApp para esse profissional? */
function jaAvaliou_(profissionalWhats, avaliadorWhats) {
  var refAv = colunasAvaliacoes_();
  var sheetAv = refAv.sheet, CA = refAv.c;
  var ultimaAv = sheetAv.getLastRow();
  if (ultimaAv < CONFIG.HEADER_ROW + 1) return false;
  var linhasAv = sheetAv.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaAv - CONFIG.HEADER_ROW, sheetAv.getLastColumn()).getValues();
  for (var j = 0; j < linhasAv.length; j++) {
    var r = linhasAv[j];
    if (normalizarWhatsApp_(r[CA.profissionalWhats - 1]) === profissionalWhats &&
        normalizarWhatsApp_(r[CA.avaliadorWhats - 1]) === avaliadorWhats) return true;
  }
  return false;
}

/**
 * Procura o pedido de avaliação de um (profissional + cliente).
 * Devolve { linha, status, token } da ÚLTIMA linha encontrada, ou null.
 */
function buscarPedidoCliente_(profissionalWhats, clienteWhats) {
  var ref = colunasAvaliacoesPendentes_();
  var sheet = ref.sheet, C = ref.c;
  var ultimaLinha = sheet.getLastRow();
  if (ultimaLinha < CONFIG.HEADER_ROW + 1) return null;
  var linhas = sheet.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLinha - CONFIG.HEADER_ROW, sheet.getLastColumn()).getValues();
  var achado = null;
  for (var i = 0; i < linhas.length; i++) {
    var r = linhas[i];
    if (normalizarWhatsApp_(r[C.profissionalWhats - 1]) === profissionalWhats &&
        normalizarWhatsApp_(r[C.clienteWhats - 1]) === clienteWhats) {
      achado = { linha: CONFIG.HEADER_ROW + 1 + i, status: String(r[C.status - 1] || '').trim(), token: String(r[C.token - 1] || '').trim() };
    }
  }
  return achado;
}

/** Procura o pedido pelo token. Devolve { linha, status, profissionalWhats, profissionalNome, clienteNome, clienteWhats } ou null. */
function buscarPedidoPorToken_(token) {
  token = String(token || '').trim();
  if (!token) return null;
  var ref = colunasAvaliacoesPendentes_();
  var sheet = ref.sheet, C = ref.c;
  var ultimaLinha = sheet.getLastRow();
  if (ultimaLinha < CONFIG.HEADER_ROW + 1) return null;
  var linhas = sheet.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLinha - CONFIG.HEADER_ROW, sheet.getLastColumn()).getValues();
  for (var i = 0; i < linhas.length; i++) {
    var r = linhas[i];
    if (String(r[C.token - 1] || '').trim() === token) {
      var pw = normalizarWhatsApp_(r[C.profissionalWhats - 1]);
      return {
        linha: CONFIG.HEADER_ROW + 1 + i,
        status: String(r[C.status - 1] || '').trim(),
        profissionalWhats: pw,
        profissionalNome: nomeProfissional_(pw),
        clienteNome: String(r[C.clienteNome - 1] || '').trim(),
        clienteWhats: normalizarWhatsApp_(r[C.clienteWhats - 1])
      };
    }
  }
  return null;
}

/**
 * SOLICITAR AVALIAÇÃO — grava o pedido (Status "Pendente") e devolve o link único.
 * Recebe { profissionalWhats, clienteNome, clienteWhats, portalUrl }.
 * Idempotente: pedido pendente existente devolve o mesmo link; pedido aprovado
 * existente devolve { aprovado:true } para o portal abrir as estrelas direto.
 */
function solicitarAvaliacao_(d) {
  var profissionalWhats = normalizarWhatsApp_(d.profissionalWhats || d.profissional || '');
  var clienteNome = String(d.clienteNome || d.nome || '').trim();
  var clienteWhats = normalizarWhatsApp_(d.clienteWhats || d.whats || d.whatsapp || '');
  var portalUrl = String(d.portalUrl || '').trim().replace(/[?#].*$/, '') || PORTAL_URL_PADRAO;

  if (!profissionalWhats) return { ok: false, erro: 'Profissional não informado.' };
  if (clienteNome.length < 2) return { ok: false, erro: 'Digite seu nome para continuar.' };
  if (!clienteWhats) return { ok: false, erro: 'Digite um WhatsApp válido, com DDD. Ex.: (41) 99999-0000.' };
  var proibida = palavraProibida_(clienteNome);
  if (proibida) return { ok: false, erro: 'O nome informado contém uma palavra não permitida.' };

  var profissionalNome = nomeProfissional_(profissionalWhats);
  if (!profissionalNome) return { ok: false, erro: 'Profissional não encontrado.' };

  return comTrava_(function () {
    if (jaAvaliou_(profissionalWhats, clienteWhats)) {
      return { ok: false, erro: 'Você já avaliou este profissional.', jaAvaliou: true };
    }
    var existente = buscarPedidoCliente_(profissionalWhats, clienteWhats);
    if (existente) {
      var linkExistente = portalUrl + '?confirmar=' + encodeURIComponent(existente.token);
      if (norm_(existente.status) === 'aprovado') {
        return { ok: true, aprovado: true, token: existente.token, link: linkExistente, profissionalNome: profissionalNome };
      }
      return { ok: true, jaSolicitado: true, token: existente.token, link: linkExistente, profissionalNome: profissionalNome };
    }
    var token = Utilities.getUuid();
    var ref = colunasAvaliacoesPendentes_();
    var sheet = ref.sheet, C = ref.c;
    var novaLinha = sheet.getLastRow() + 1;
    var linha = [];
    for (var col = 1; col <= sheet.getLastColumn(); col++) linha.push('');
    linha[C.profissionalWhats - 1] = profissionalWhats;
    linha[C.clienteNome - 1] = clienteNome;
    linha[C.clienteWhats - 1] = clienteWhats;
    linha[C.token - 1] = token;
    linha[C.status - 1] = 'Pendente';
    linha[C.data - 1] = new Date();
    sheet.getRange(novaLinha, 1, 1, linha.length).setValues([linha]);
    sheet.getRange(novaLinha, C.profissionalWhats).setNumberFormat('@');
    sheet.getRange(novaLinha, C.clienteWhats).setNumberFormat('@');
    sheet.getRange(novaLinha, C.token).setNumberFormat('@');
    return { ok: true, token: token, link: portalUrl + '?confirmar=' + encodeURIComponent(token), profissionalNome: profissionalNome };
  });
}

/**
 * BUSCAR PEDIDO — dados do pedido pelo token, para a tela de confirmação.
 * Recebe { token } e devolve { ok, profissionalNome, clienteNome, status }.
 * Não devolve WhatsApps (a tela só precisa dos nomes).
 */
function buscarPedido_(d) {
  var pedido = buscarPedidoPorToken_(d.token || '');
  if (!pedido) return { ok: false, erro: 'Pedido de confirmação não encontrado. Peça ao cliente para enviar o link de novo.' };
  return { ok: true, profissionalNome: pedido.profissionalNome, clienteNome: pedido.clienteNome, status: pedido.status };
}

/**
 * CONFIRMAR AVALIAÇÃO — marca o pedido como "Aprovado".
 * Recebe { token }. Idempotente: pedido já aprovado devolve jaAprovado:true.
 * (Única edição de linha existente que o backend faz — ver o cabeçalho.)
 */
function confirmarAvaliacao_(d) {
  var token = String(d.token || '').trim();
  if (!token) return { ok: false, erro: 'Token de confirmação não informado.' };
  return comTrava_(function () {
    var pedido = buscarPedidoPorToken_(token);
    if (!pedido) return { ok: false, erro: 'Pedido de confirmação não encontrado. Peça ao cliente para enviar o link de novo.' };
    if (norm_(pedido.status) === 'aprovado') {
      return { ok: true, jaAprovado: true, profissionalNome: pedido.profissionalNome, clienteNome: pedido.clienteNome };
    }
    var ref = colunasAvaliacoesPendentes_();
    ref.sheet.getRange(pedido.linha, ref.c.status).setValue('Aprovado');
    return { ok: true, profissionalNome: pedido.profissionalNome, clienteNome: pedido.clienteNome };
  });
}

/* ------------------------------------------------------------------ */
/* CLIQUES — rastreamento para o follow-up mensal de venda.            */
/* Uma linha por clique real; "Contagem do mês" é o total acumulado   */
/* daquele identificador naquele mês, logo após esse clique.          */
/* ------------------------------------------------------------------ */

/** Colunas da aba "Cliques" (por nome de cabeçalho). */
function colunasCliques_() {
  var ref = mapaColunas_(CONFIG.ABAS.CLIQUES,
    'Cabeçalho esperado na linha 1: Data | Tipo | Identificador | Contagem do mês.');
  var mapa = ref.mapa;
  var c = {
    data: col_(mapa, ['data', 'data/hora']),
    tipo: col_(mapa, ['tipo']),
    identificador: col_(mapa, ['identificador', 'identificação']),
    contagem: col_(mapa, ['contagem do mes', 'contagem do mês', 'contagem', 'total do mes', 'total do mês'])
  };
  if (!c.data || !c.tipo || !c.identificador || !c.contagem) {
    throw new Error('Cabeçalho da aba "Cliques" incompleto. Esperado na linha 1: Data | Tipo | Identificador | Contagem do mês.');
  }
  return { sheet: ref.sheet, c: c };
}

/** 'AAAA-MM' de uma data (Date do Sheets ou texto "dd/mm/aaaa hh:mm"). */
function mesDeData_(v) {
  var d = paraData_(v);
  if (d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2);
  }
  // Texto com hora ("10/12/2026 11:30"): paraData_ não casa por causa da hora.
  var s = String(v == null ? '' : v).trim();
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return m[3] + '-' + ('0' + Number(m[2])).slice(-2);
  return '';
}

/** 'AAAA-MM' do mês atual. */
function mesAtual_() {
  var h = new Date();
  return h.getFullYear() + '-' + ('0' + (h.getMonth() + 1)).slice(-2);
}

/** Conta quantos cliques um identificador já tem num mês (linhas da aba). */
function contarCliquesMes_(sheet, C, identificador, mes) {
  var ultimaLinha = sheet.getLastRow();
  if (ultimaLinha < CONFIG.HEADER_ROW + 1) return 0;
  var linhas = sheet.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLinha - CONFIG.HEADER_ROW, sheet.getLastColumn()).getValues();
  var n = 0;
  for (var i = 0; i < linhas.length; i++) {
    var r = linhas[i];
    if (String(r[C.identificador - 1] || '').trim() !== identificador) continue;
    if (mesDeData_(r[C.data - 1]) !== mes) continue;
    n += 1;
  }
  return n;
}

/**
 * CLIQUE — grava um clique real do portal.
 * Recebe { tipo: 'profissional'|'patrocinador'|'loja', identificador }.
 * Profissional: identificador é o WhatsApp (só dígitos, 10 ou 11).
 * Patrocinador: identificador é o nome da empresa.
 * Loja: identificador é o telefone (só dígitos) quando houver;
 * sem telefone, o nome fantasia da loja.
 * Devolve { ok, contagemMes } — o total do identificador no mês, após o clique.
 */
function clique_(d) {
  var tipo = norm_(d.tipo || '');
  if (tipo !== 'profissional' && tipo !== 'patrocinador' && tipo !== 'loja') {
    return { ok: false, erro: 'Tipo de clique inválido (use "profissional", "patrocinador" ou "loja").' };
  }
  var identificador;
  if (tipo === 'profissional') {
    identificador = normalizarWhatsApp_(d.identificador || '');
    if (!identificador) return { ok: false, erro: 'Identificador inválido: para profissional, use o WhatsApp com DDD.' };
  } else if (tipo === 'loja') {
    identificador = normalizarWhatsApp_(d.identificador || '');
    if (!identificador) {
      identificador = String(d.identificador || '').trim();
      if (!identificador) return { ok: false, erro: 'Identificador inválido: para loja, use o telefone ou o nome fantasia.' };
      if (identificador.length > 100) identificador = identificador.slice(0, 100);
    }
  } else {
    identificador = String(d.identificador || '').trim();
    if (!identificador) return { ok: false, erro: 'Identificador inválido: para patrocinador, use o nome da empresa.' };
    if (identificador.length > 100) identificador = identificador.slice(0, 100);
  }

  return comTrava_(function () {
    var ref = colunasCliques_();
    var sheet = ref.sheet, C = ref.c;
    var mes = mesAtual_();
    var contagemMes = contarCliquesMes_(sheet, C, identificador, mes) + 1;
    var novaLinha = sheet.getLastRow() + 1;
    var linha = [];
    for (var col = 1; col <= sheet.getLastColumn(); col++) linha.push('');
    linha[C.data - 1] = new Date();
    linha[C.tipo - 1] = tipo;
    linha[C.identificador - 1] = identificador;
    linha[C.contagem - 1] = contagemMes;
    sheet.getRange(novaLinha, 1, 1, linha.length).setValues([linha]);
    // Identificador só com dígitos (WhatsApp/telefone) vai como TEXTO.
    if (/^\d+$/.test(identificador)) sheet.getRange(novaLinha, C.identificador).setNumberFormat('@');
    return { ok: true, linha: novaLinha, contagemMes: contagemMes };
  });
}

/**
 * CLIQUES — totais do mês por profissional/empresa/loja, para o follow-up
 * mensal do Diego. Recebe { mes: 'AAAA-MM' } (opcional; padrão = mês atual).
 * Devolve { ok, mes, totalGeral, cliques: [{ tipo, identificador, nome,
 * whatsappContato, total }] }, do maior total para o menor.
 * Nome e WhatsApp de contato vêm das abas Profissionais/Patrocinadores/Lojas.
 */
function cliques_(params) {
  var mes = String((params && params.mes) || '').trim();
  if (!mes) mes = mesAtual_();
  if (!/^\d{4}-\d{2}$/.test(mes)) {
    return { ok: false, erro: 'Mês inválido. Use o formato AAAA-MM, ex.: 2026-12.' };
  }

  // Nome por WhatsApp do profissional (todas as linhas — o histórico de
  // cliques vale mesmo se o profissional saiu do ar depois).
  var nomesPorWhats = {};
  var refPr = colunasProfissionais_();
  var sheetPr = refPr.sheet, CP = refPr.c;
  var ultimaPr = sheetPr.getLastRow();
  if (ultimaPr >= CONFIG.HEADER_ROW + 1) {
    var linhasPr = sheetPr.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaPr - CONFIG.HEADER_ROW, sheetPr.getLastColumn()).getValues();
    for (var i = 0; i < linhasPr.length; i++) {
      var p = linhasPr[i];
      var w = normalizarWhatsApp_(p[CP.whatsapp - 1]);
      var nome = String(p[CP.nome - 1] || '').trim();
      if (w && nome && !nomesPorWhats[w]) nomesPorWhats[w] = nome;
    }
  }

  // WhatsApp de contato por nome da empresa patrocinadora.
  var contatoPorEmpresa = {};
  var refPa = colunasPatrocinadores_();
  var sheetPa = refPa.sheet, CPa = refPa.c;
  var ultimaPa = sheetPa.getLastRow();
  if (ultimaPa >= CONFIG.HEADER_ROW + 1) {
    var linhasPa = sheetPa.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaPa - CONFIG.HEADER_ROW, sheetPa.getLastColumn()).getValues();
    for (var j = 0; j < linhasPa.length; j++) {
      var q = linhasPa[j];
      var empresa = String(q[CPa.empresa - 1] || '').trim();
      if (empresa && !contatoPorEmpresa[norm_(empresa)]) {
        contatoPorEmpresa[norm_(empresa)] = CPa.whatsapp ? (normalizarWhatsApp_(q[CPa.whatsapp - 1]) || '') : '';
      }
    }
  }

  // Nome e telefone por nome fantasia da loja (para resolver os cliques
  // de loja: o identificador pode ser o telefone ou o nome fantasia).
  // A aba "Lojas" pode ainda não existir — sem ela, o nome fica sendo o
  // próprio identificador e o contato fica vazio.
  var lojaPorTelefone = {};
  var lojaPorNome = {};
  var refLj = colunasLojas_();
  if (refLj) {
    var sheetLj = refLj.sheet, CLj = refLj.c;
    var ultimaLj = sheetLj.getLastRow();
    if (ultimaLj >= CONFIG.HEADER_ROW + 1) {
      var linhasLj = sheetLj.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLj - CONFIG.HEADER_ROW, sheetLj.getLastColumn()).getValues();
      for (var m = 0; m < linhasLj.length; m++) {
        var lj = linhasLj[m];
        var nomeLj = String(lj[CLj.nome - 1] || '').trim();
        if (!nomeLj) continue;
        var telLj = normalizarWhatsApp_(lj[CLj.telefone - 1]) || soDigitos_(lj[CLj.telefone - 1]);
        if (telLj && !lojaPorTelefone[telLj]) lojaPorTelefone[telLj] = { nome: nomeLj, telefone: telLj };
        if (!lojaPorNome[norm_(nomeLj)]) lojaPorNome[norm_(nomeLj)] = { nome: nomeLj, telefone: telLj };
      }
    }
  }

  // Agrega os cliques do mês por (tipo + identificador).
  var ref = colunasCliques_();
  var sheet = ref.sheet, C = ref.c;
  var mapa = {};
  var totalGeral = 0;
  var ultimaLinha = sheet.getLastRow();
  if (ultimaLinha >= CONFIG.HEADER_ROW + 1) {
    var linhas = sheet.getRange(CONFIG.HEADER_ROW + 1, 1, ultimaLinha - CONFIG.HEADER_ROW, sheet.getLastColumn()).getValues();
    for (var k = 0; k < linhas.length; k++) {
      var r = linhas[k];
      if (mesDeData_(r[C.data - 1]) !== mes) continue;
      var tipo = norm_(r[C.tipo - 1]);
      if (tipo !== 'profissional' && tipo !== 'patrocinador' && tipo !== 'loja') continue;
      var id = String(r[C.identificador - 1] || '').trim();
      if (!id) continue;
      var chave = tipo + '|' + id;
      if (!mapa[chave]) {
        mapa[chave] = { tipo: tipo, identificador: id, nome: '', whatsappContato: '', total: 0 };
        if (tipo === 'profissional') {
          mapa[chave].nome = nomesPorWhats[id] || '';
          mapa[chave].whatsappContato = id;
        } else if (tipo === 'loja') {
          var ljHit = lojaPorTelefone[id] || lojaPorNome[norm_(id)] || null;
          mapa[chave].nome = ljHit ? ljHit.nome : id;
          mapa[chave].whatsappContato = ljHit ? ljHit.telefone : (/^\d+$/.test(id) ? id : '');
        } else {
          mapa[chave].nome = id;
          mapa[chave].whatsappContato = contatoPorEmpresa[norm_(id)] || '';
        }
      }
      mapa[chave].total += 1;
      totalGeral += 1;
    }
  }

  var lista = [];
  for (var chave2 in mapa) lista.push(mapa[chave2]);
  lista.sort(function (a, b) {
    if (b.total !== a.total) return b.total - a.total;
    return (a.nome || a.identificador).localeCompare(b.nome || b.identificador, 'pt-BR');
  });
  return { ok: true, mes: mes, totalGeral: totalGeral, cliques: lista };
}
