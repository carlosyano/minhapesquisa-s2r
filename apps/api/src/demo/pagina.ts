// Página do modo de demonstração (DEC-104, DEC-125, DEC-151). Não é uma tela TL-xxx: só o mínimo
// para entrar, importar um formulário de um modelo (RF-011), baixar o PDF, enviar fotos,
// acompanhar a leitura, revisar e concluir, usando apenas operações do contrato. Texto do servidor entra por textContent, nunca por innerHTML.

export const PAGINA_DEMO = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MinhaPesquisa - Gestor de Formulários de Pesquisa</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 720px; margin: 24px auto; padding: 0 16px; color: #1a1a1a; }
  h1 { font-size: 1.3rem; } h2 { font-size: 1.05rem; margin-top: 28px; }
  .aviso { background: #fff4d6; border: 1px solid #e0b84a; padding: 8px 12px; border-radius: 6px; font-size: .9rem; }
  label { display: block; margin: 10px 0 4px; font-weight: 600; }
  input[type=text], input[type=email], input[type=password], input[type=number] { width: 100%; max-width: 320px; padding: 6px; font-size: 1rem; }
  button, a.botao { margin-top: 12px; padding: 8px 14px; font-size: 1rem; cursor: pointer; }
  pre { background: #f4f4f4; padding: 10px; overflow-x: auto; font-size: .85rem; }
  .erro { color: #a40000; font-weight: 600; } .ok { color: #11632b; font-weight: 600; } [hidden] { display: none; }
  table { border-collapse: collapse; margin-top: 8px; } td, th { border: 1px solid #ccc; padding: 4px 8px; text-align: left; vertical-align: top; }
  #itens input[type=text] { width: 140px; } #itens select { font-size: .9rem; }
  img.recorte { display: block; max-width: 260px; max-height: 160px; margin-top: 6px; border: 1px solid #999; }
  .baixa { background: #fff4d6; } .cota { font-size: .9rem; color: #444; }
  .invalido { outline: 2px solid #b00020; }
  details.importar { margin-top: 20px; border: 1px solid #ccc; border-radius: 6px; padding: 8px 12px; }
  details.importar summary { font-weight: 600; cursor: pointer; }
  .descarte { background: #fde8e8; border: 2px solid #a40000; padding: 10px 14px; border-radius: 6px; margin: 10px 0; font-weight: 600; }
</style>
</head>
<body>
<h1>MinhaPesquisa - Gestor de Formulários de Pesquisa</h1>
<p class="aviso">Ambiente local; os dados ficam entre as execuções. Use só dados sintéticos no formulário (GX-001): nada de nome, CPF ou resposta de pessoa real.</p>

<section id="entrar">
  <h2>1. Entrar</h2>
  <form id="f-login">
    <label for="email">E-mail</label><input id="email" type="email" autocomplete="username" required>
    <label for="senha">Senha (impressa no terminal)</label><input id="senha" type="password" autocomplete="current-password" required>
    <button type="submit">Entrar</button>
  </form>
</section>

<section id="painel" hidden>
  <details class="importar" id="importar">
    <summary>Opcional: criar o formulário a partir de um modelo (importação por IA)</summary>
    <p class="aviso">Envie só o modelo em branco ou preenchido com dados fictícios: a página inteira vai à IA (DEC-133).</p>
    <form id="f-importar">
      <label for="nome-importacao">Nome do formulário novo</label><input id="nome-importacao" type="text" maxlength="200" required>
      <label for="modelo">Modelo (JPEG, PNG ou PDF, até 50 páginas)</label>
      <input id="modelo" type="file" multiple accept="image/jpeg,image/png,application/pdf" required>
      <label><input id="sem-dados" type="checkbox" required> O modelo não tem dados de pessoas reais</label>
      <label><input id="papel-antigo" type="checkbox"> Pesquisa antiga em papel, sem QR (cada pergunta fica na página do original)</label>
      <button type="submit">Importar</button>
    </form>
    <div id="importacao" hidden>
      <p>Importação: <strong id="estado-importacao"></strong> <span id="aviso-importacao"></span></p>
      <div id="avisos-importacao"></div>
      <p id="resultado-conferencia" hidden></p>
      <div id="conferencia" hidden>
        <h3>Conferência da importação</h3>
        <p id="carregando-conferencia" hidden>Carregando perguntas da importação…</p>
        <p id="erro-conferencia" class="erro" hidden></p>
        <p id="sem-permissao-conferencia" class="erro" hidden>Sem permissão para ver esta importação.</p>
        <p id="finalizada-conferencia" hidden>Importação já finalizada.</p>
        <div id="conteudo-conferencia" hidden>
          <table>
            <thead><tr><th>Pág.</th><th>Código</th><th>Enunciado</th><th>Tipo</th><th>Obrig.</th><th>Opções</th><th>Linhas</th><th>Faixa</th></tr></thead>
            <tbody id="perguntas-conferencia"></tbody>
          </table>
          <div id="avisos-conferencia"></div>
          <button type="button" id="confirmar-importacao">Confirmar importação</button>
          <button type="button" id="cancelar-importacao">Cancelar</button>
        </div>
      </div>
      <div id="rascunho" hidden>
        <p>Rascunho criado. Confira as perguntas; para ajustar enunciados ou tipos, edite a versão pela API antes de publicar.</p>
        <table><thead><tr><th>Pág.</th><th>Código</th><th>Enunciado</th><th>Tipo</th><th>Obrig.</th></tr></thead><tbody id="perguntas-importadas"></tbody></table>
        <button type="button" id="publicar">Publicar e usar este formulário</button>
      </div>
    </div>
  </details>

  <h2>2. Imprimir o formulário</h2>
  <label for="form-atual">Formulário atual</label>
  <select id="form-atual"></select>
  <p id="texto-pdf">Baixe o PDF, imprima, preencha com dados sintéticos e digitalize ou fotografe cada página (a página 1 precisa mostrar o QR).</p>
  <a id="pdf" class="botao" download="formulario-demo.pdf">Baixar PDF</a>
  <p id="sem-pdf" class="aviso" hidden>Formulário de papel antigo: não há PDF para imprimir (DEC-175). Digitalize as folhas originais já preenchidas.</p>
  <p class="cota" id="cota"></p>

  <h2>3. Enviar as respostas (uma pessoa por envio)</h2>
  <p>O envio vale para o formulário escolhido no item 2: se alguma folha trouxer o QR de outro projeto ou formulário, o envio é recusado. O normal é um arquivo por pessoa, com todas as páginas (PDF de até 50 páginas); fotos de cada página também servem.</p>
  <form id="f-upload">
    <input id="arquivos" type="file" multiple accept="image/jpeg,image/png,application/pdf" required>
    <label><input id="com-versao" type="checkbox"> Folhas sem QR: enviar também com a versão atual (acima); a IA indica a página de cada folha</label>
    <label for="data-envio">Data da aplicação, se o papel não tem (opcional)</label><input id="data-envio" type="date">
    <label for="local-envio">Local da aplicação, se o papel não tem (opcional)</label><input id="local-envio" type="text" maxlength="200">
    <br><button type="submit">Enviar</button>
  </form>

  <section id="resultado" hidden>
    <h2>4. Resultado</h2>
    <p>Estado: <strong id="estado"></strong> <span id="aviso"></span></p>
    <div id="descarte" class="descarte" hidden></div>
    <table><thead><tr><th>Imagem</th><th>Arquivo</th><th>Tipo</th><th>Página</th><th>QR e registro</th><th></th></tr></thead><tbody id="paginas"></tbody></table>
    <form id="f-identificar" hidden>
      <p>Informe o número de cada página do formulário (a identificação automática falhou):</p>
      <div id="campos-identificar"></div>
      <button type="submit">Identificar</button>
    </form>

    <section id="revisao" hidden>
      <h2>5. Revisão</h2>
      <p>Itens em amarelo esperam a sua conferência. <strong>Abrir revisão</strong> mostra o CPF completo (fica auditado).</p>
      <button type="button" id="abrir">Abrir revisão</button>
      <table><thead><tr><th>Campo</th><th>Lido pela IA</th><th>Confiança</th><th>Estado</th><th>Ação</th></tr></thead><tbody id="itens"></tbody></table>
      <button type="button" id="salvar">Salvar revisão</button>
      <div id="divergencias"></div>
      <label for="assinatura">Assinatura na página 1</label>
      <select id="assinatura"><option value="presente">presente</option><option value="ausente">ausente</option></select>
      <br><button type="button" id="concluir">Concluir</button>
    </section>
    <button type="button" id="tentar" hidden>Tentar a leitura de novo</button>
    <details><summary>Resposta da API</summary><pre id="json"></pre></details>
  </section>

  <h2>6. Exportar (uma linha por item)</h2>
  <p>Planilha das aplicações concluídas com assinatura, pronta para tabela dinâmica. Aplicação ainda em revisão não entra: sem nenhuma concluída, a planilha vem só com o cabeçalho. Traz nome e CPF completos (fica auditado).</p>
  <form id="f-exportar">
    <label for="formato">Formato</label>
    <select id="formato"><option value="xlsx">Excel (XLSX)</option><option value="csv">CSV</option></select>
    <br><button type="submit">Exportar</button>
  </form>
  <p id="exportacao" hidden>Exportação: <strong id="estado-exportacao"></strong> <a id="baixar" class="botao" hidden>Baixar arquivo</a></p>
</section>
<p id="mensagem" class="erro" role="alert"></p>

<script>
const DADOS = __DADOS__;
const $ = (id) => document.getElementById(id);
$('email').value = DADOS.email;
/** Formulário impresso e usado na identificação manual: a versão escolhida na lista. */
function usarFormulario(versaoId) {
  const o = [...$('form-atual').options].find((x) => x.value === versaoId);
  if (!o) return;
  o.selected = true;
  DADOS.formId = o.dataset.form; DADOS.versaoId = versaoId;
  // Papel antigo não tem PDF (DEC-175): o link daria ERR-018 e o navegador acusaria falha no download.
  const papelAntigo = o.dataset.papelAntigo === 'true';
  $('pdf').hidden = papelAntigo; $('texto-pdf').hidden = papelAntigo; $('sem-pdf').hidden = !papelAntigo;
  $('pdf').href = '/forms/' + DADOS.formId + '/versions/' + versaoId + '/pdf';
}
$('form-atual').addEventListener('change', () => usarFormulario($('form-atual').value));

/** Versões publicadas do projeto (listForms), a mais recente primeiro; escolhe a preferida ou a primeira. */
async function carregarFormularios(preferida) {
  const versoes = [];
  for (let pagina = 1; ; pagina++) {
    const r = await chamar('GET', '/projects/' + DADOS.projetoId + '/forms?limite=100&pagina=' + pagina);
    for (const f of r.itens) for (const v of f.versoes) if (v.status === 'publicada') versoes.push({ f, v });
    if (pagina * r.meta.limite >= r.meta.total) break;
  }
  versoes.sort((a, b) => (b.v.publicada_em || '').localeCompare(a.v.publicada_em || ''));
  const sel = $('form-atual'); sel.replaceChildren();
  for (const { f, v } of versoes) {
    const o = document.createElement('option');
    o.value = v.id; o.dataset.form = f.id; o.dataset.papelAntigo = String(!!v.papel_antigo); o.textContent = f.nome + ' (versão ' + v.numero + ')' + (v.papel_antigo ? ' — papel antigo' : '');
    sel.appendChild(o);
  }
  usarFormulario(preferida || (versoes[0] && versoes[0].v.id));
}

function csrf() {
  const m = document.cookie.match(/(?:^|; )mp_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : '';
}
function mensagem(texto, ok) { $('mensagem').textContent = texto || ''; $('mensagem').className = ok ? 'ok' : 'erro'; }

let etag = null; // ETag da última resposta da aplicação (If-Match da revisão e da conclusão, RN-043)

async function chamar(metodo, caminho, corpo, idempotente, extra) {
  const headers = { accept: 'application/json, application/problem+json', 'x-csrf-token': csrf(), ...(extra || {}) };
  if (idempotente) headers['idempotency-key'] = crypto.randomUUID();
  let body;
  if (corpo instanceof FormData) body = corpo;
  else if (corpo !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(corpo); }
  const r = await fetch(caminho, { method: metodo, headers, body, credentials: 'same-origin' });
  const texto = await r.text();
  const dados = texto ? JSON.parse(texto) : undefined;
  if (!r.ok) {
    const p = dados || {};
    throw new Error((p.errorCode || r.status) + ': ' + (p.detail || p.title || 'falha') + (p.campos && p.campos.length ? ' (campo: ' + p.campos.join(', ') + ')' : '') + (p.projeto_qr ? ' (QR lido: projeto ' + p.projeto_qr + ', formulário ' + p.formulario_qr + ')' : ''));
  }
  if (r.headers.get('etag')) etag = r.headers.get('etag');
  return dados;
}

$('f-login').addEventListener('submit', async (e) => {
  e.preventDefault(); mensagem();
  try {
    await chamar('POST', '/auth/login', { email: $('email').value, senha: $('senha').value });
    $('entrar').hidden = true; $('painel').hidden = false;
    cota();
    await carregarFormularios();
  } catch (err) { mensagem(err.message); }
});

let aplicacao = null;
let espera = null;
const idDe = (a) => a.aplicacao_id || a.id;
const EDITAVEL = ['em_revisao', 'aguardando_cpf'];
const consultar = (id) => chamar('GET', '/applications/' + id);

async function cota() {
  try {
    const c = await chamar('GET', '/tenant/quota');
    $('cota').textContent = 'Cota de IA do mês: R$ ' + c.consumido + ' de R$ ' + c.teto + (c.atingido ? ' (atingida)' : '');
  } catch (err) { $('cota').textContent = ''; }
}

/** Enquanto a leitura roda, consulta a cada 2 s (o worker roda a cada 1 s). */
function acompanhar(id) {
  clearTimeout(espera);
  espera = setTimeout(async () => {
    try { mostrar(await consultar(id)); } catch (err) { mensagem(err.message); }
  }, 2000);
}

function mostrar(a) {
  aplicacao = a;
  if (a.estado === 'em_leitura' || a.estado === 'aguardando_cota') acompanhar(idDe(a));
  else cota();
  mostrarItens(a);
  $('tentar').hidden = a.estado !== 'erro_leitura';
  $('resultado').hidden = false;
  $('estado').textContent = a.estado;
  $('aviso').textContent = a.aviso ? '(aviso ' + a.aviso + ')' : '';
  const mensagemDescarte = a.estado === 'descartada' && typeof a.mensagem_descarte === 'string' ? a.mensagem_descarte : '';
  $('descarte').textContent = mensagemDescarte;
  $('descarte').hidden = mensagemDescarte === '';
  $('json').textContent = JSON.stringify(a, null, 2);
  const corpo = $('paginas'); corpo.replaceChildren();
  const campos = $('campos-identificar'); campos.replaceChildren();
  // As páginas vêm na ordem de envio (ordem_envio), com o arquivo de onde vieram (DEC-198); a
  // numeração não muda quando a página do formulário é identificada.
  for (const [n, p] of (a.paginas || []).entries()) {
    const tr = document.createElement('tr');
    for (const v of [p.ordem_envio ?? n + 1, p.nome_arquivo ?? '—', p.tipo, p.numero_pagina ?? '—', p.registro_ok ? 'ok' : 'falhou']) {
      const td = document.createElement('td'); td.textContent = String(v); tr.appendChild(td);
    }
    const td = document.createElement('td'); tr.appendChild(td); corpo.appendChild(tr);
    // A imagem só é liberada em identificacao_pendente ou para o titular da reserva (DEC-099).
    if (a.estado === 'identificacao_pendente') {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Ver imagem';
      b.addEventListener('click', async () => {
        mensagem();
        try {
          const img = await chamar('GET', '/applications/' + (a.aplicacao_id || a.id) + '/pages/' + p.imagem_id + '/image');
          window.open(img.url, '_blank', 'noopener');
        } catch (err) { mensagem(err.message); }
      });
      td.appendChild(b);
    }
    if (p.tipo === 'formulario') {
      const l = document.createElement('label'); l.textContent = 'Imagem ' + (n + 1);
      const i = document.createElement('input'); i.type = 'number'; i.min = '1'; i.required = true;
      i.dataset.imagem = p.imagem_id; if (p.numero_pagina) i.value = p.numero_pagina;
      campos.append(l, i);
    }
  }
  $('f-identificar').hidden = a.estado !== 'identificacao_pendente';
}

const ACOES = { confirmar: 'confirmar', corrigir: 'corrigir para…', em_branco: 'em branco', ilegivel: 'ilegível', rasurado: 'rasurado', nao_se_aplica: 'não se aplica' };
const revisavel = (i) => i.estado !== 'pendente_leitura' && i.estado !== 'aguardando_condicao';

function celula(texto) { const td = document.createElement('td'); td.textContent = texto; return td; }

// Tipo de cada pergunta por versão: a resposta da aplicação não traz o tipo, e a página precisa dele
// para não oferecer "confirmar" num valor lido fora do formato (DEC-128).
const tiposPorVersao = {};
async function carregarTipos(a) {
  if (!a.versao_id || tiposPorVersao[a.versao_id]) return;
  const opcao = document.querySelector('option[value="' + a.versao_id + '"]');
  if (!opcao || !opcao.dataset.form) return;
  const etagAplicacao = etag; // o GET da versão traz o ETag dela; o da aplicação continua valendo
  try {
    const v = await chamar('GET', '/forms/' + opcao.dataset.form + '/versions/' + a.versao_id);
    tiposPorVersao[a.versao_id] = Object.fromEntries(((v.conteudo && v.conteudo.perguntas) || []).map((p) => [p.codigo, p.tipo]));
  } catch { return; } finally { etag = etagAplicacao; }
  if (aplicacao && idDe(aplicacao) === idDe(a)) mostrarItens(aplicacao);
}

function dataValida(v) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

// CPF com os dígitos verificadores corretos, como a API confere (RN-012); sequências repetidas não valem.
function cpfOk(cpf) {
  if (!/^[0-9]{11}$/.test(cpf) || cpf.split('').every((c) => c === cpf[0])) return false;
  const digito = (base) => { let soma = 0; for (let k = 0; k < base.length; k++) soma += Number(base[k]) * (base.length + 1 - k); return ((soma * 10) % 11) % 10; };
  return digito(cpf.slice(0, 9)) === Number(cpf[9]) && digito(cpf.slice(0, 10)) === Number(cpf[10]);
}

// Valor digitado em "corrigir para…" no formato da API (REQ §5.4): data DD/MM/AAAA vira AAAA-MM-DD;
// CPF sem pontos e traço. Devolve null quando não serve, para a página destacar o item antes de enviar.
function valorCorrigido(tipo, v) {
  const t = String(v || '').trim();
  if (tipo === 'data') {
    const br = t.match(/^([0-9]{1,2})[/.-]([0-9]{1,2})[/.-]([0-9]{4})$/);
    const iso = br ? br[3] + '-' + br[2].padStart(2, '0') + '-' + br[1].padStart(2, '0') : t;
    return dataValida(iso) ? iso : null;
  }
  if (tipo === 'cpf') { const d = t.replace(/[^0-9]/g, ''); return cpfOk(d) ? d : null; }
  return t;
}

function mostrarItens(a) {
  carregarTipos(a);
  const tipos = tiposPorVersao[a.versao_id] || {};
  const corpo = $('itens'); corpo.replaceChildren();
  const itens = a.itens || [];
  $('revisao').hidden = itens.length === 0 || a.estado === 'em_leitura';
  const editavel = EDITAVEL.includes(a.estado);
  for (const b of ['abrir', 'salvar', 'concluir']) $(b).disabled = !editavel;
  for (const i of itens) {
    const tr = document.createElement('tr');
    if (i.estado === 'a_revisar') tr.className = 'baixa';
    // O complemento aparece logo abaixo da pergunta, com a pergunta e a opção ao lado da qual foi
    // escrito (DEC-197): um formulário pode ter várias perguntas com "Outro".
    const campo = celula(i.opcao_codigo
      ? i.pergunta_codigo + ' ↳ texto ao lado de "' + i.opcao_codigo + '"'
      : i.pergunta_codigo + (i.linha_codigo ? '.' + i.linha_codigo : ''));
    if (i.opcao_codigo && i.estado === 'aguardando_condicao' && editavel) {
      const nota = document.createElement('small');
      nota.textContent = 'resolva a pergunta acima e salve; depois este texto fica disponível para revisar';
      campo.append(document.createElement('br'), nota);
    }
    let lido = i.valor_ia ?? '—';
    if (i.valor_final !== null && i.valor_final !== i.valor_ia) lido += ' → ' + i.valor_final;
    const acao = document.createElement('td');
    if (editavel && revisavel(i)) {
      // Recorte do campo ao lado do valor lido (CA-007), pedido só quando a usuária quer ver.
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Ver recorte';
      b.addEventListener('click', async () => {
        mensagem();
        try {
          const r = await chamar('GET', '/applications/' + idDe(a) + '/items/' + i.id + '/image');
          const img = document.createElement('img'); img.className = 'recorte'; img.alt = 'recorte do campo'; img.src = r.url;
          b.replaceWith(img);
        } catch (err) { mensagem(err.message); }
      });
      campo.append(document.createElement('br'), b);
      const sel = document.createElement('select'); sel.dataset.item = i.id; sel.dataset.codigo = i.opcao_codigo ? '' : i.pergunta_codigo;
      sel.dataset.rotulo = i.opcao_codigo ? i.pergunta_codigo + ' (texto ao lado de "' + i.opcao_codigo + '")' : i.pergunta_codigo;
      const vazio = document.createElement('option'); vazio.value = ''; vazio.textContent = i.estado === 'a_revisar' ? '— escolha —' : '(manter)';
      sel.appendChild(vazio);
      // Lido em branco não se confirma (DEC-128): sem "confirmar", a escolha é "em branco" ou "corrigir para…".
      const lidoEmBranco = i.valor_ia === null || String(i.valor_ia).trim() === '';
      // Data lida fora do formato AAAA-MM-DD: não se confirma; corrige-se (DEC-128).
      const foraDoFormato = !lidoEmBranco && !i.opcao_codigo && tipos[i.pergunta_codigo] === 'data' && !dataValida(String(i.valor_ia));
      if (foraDoFormato) {
        const nota = document.createElement('small');
        nota.textContent = 'o valor lido não é uma data válida; use "corrigir para…" (AAAA-MM-DD)';
        campo.append(document.createElement('br'), nota);
      }
      // Texto ao lado de uma opção não marcada na pergunta: só "não se aplica" (DEC-205).
      const pergunta = i.opcao_codigo ? itens.find((x) => x.pergunta_codigo === i.pergunta_codigo && !x.opcao_codigo && !x.linha_codigo) : null;
      const opcaoDesmarcada = pergunta ? !String(pergunta.valor_final ?? pergunta.valor_ia ?? '').split(';').includes(i.opcao_codigo) : false;
      for (const [v, t] of Object.entries(ACOES)) {
        if (v === 'confirmar' && (lidoEmBranco || foraDoFormato)) continue;
        if (opcaoDesmarcada && v !== 'nao_se_aplica') continue;
        const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o);
      }
      // Com confiança de 0,80 ou mais, a ação já vem escolhida: "confirmar" o lido, ou "em branco" se a
      // IA leu em branco; só é gravada ao salvar a revisão.
      if (i.estado === 'a_revisar' && i.confianca !== null && Number(i.confianca) >= 0.8 && !foraDoFormato) sel.value = lidoEmBranco ? 'em_branco' : 'confirmar';
      const valor = document.createElement('input'); valor.type = 'text'; valor.hidden = true; valor.value = i.valor_final ?? i.valor_ia ?? '';
      sel.addEventListener('change', () => { valor.hidden = sel.value !== 'corrigir'; });
      acao.append(sel, valor);
    }
    tr.append(campo, celula(lido), celula(i.confianca === null ? '—' : Number(i.confianca).toFixed(2)), celula(i.estado), acao);
    corpo.appendChild(tr);
  }
  // Atributos que divergem do cadastro do mesmo CPF: a escolha é obrigatória na conclusão (CA-014).
  const div = $('divergencias'); div.replaceChildren();
  for (const atributo of a.divergencias_cadastro || []) {
    const atual = a.cadastro_existente ? a.cadastro_existente[atributo] : null;
    const l = document.createElement('label');
    l.textContent = 'Cadastro diverge em ' + atributo + (atual ? ' (atual: ' + atual + ')' : ' (abra a revisão para ver o atual)') + '. Manter:';
    const sel = document.createElement('select'); sel.dataset.atributo = atributo;
    for (const [v, t] of [['aplicacao', 'o valor desta aplicação'], ['existente', 'o cadastro atual']]) {
      const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o);
    }
    div.append(l, sel);
  }
}

$('abrir').addEventListener('click', async () => {
  mensagem();
  try { mostrar(await chamar('POST', '/applications/' + idDe(aplicacao) + '/review/open')); }
  catch (err) { mensagem(err.message); }
});

$('salvar').addEventListener('click', async () => {
  mensagem();
  const itens = [];
  const recusados = [];
  const tipos = tiposPorVersao[aplicacao.versao_id] || {};
  for (const sel of $('itens').querySelectorAll('select')) {
    const linha = sel.closest('tr'); if (linha) linha.classList.remove('invalido');
    if (!sel.value) continue;
    const item = { item_id: sel.dataset.item, acao: sel.value };
    if (sel.value === 'corrigir') {
      const tipo = tipos[sel.dataset.codigo];
      const v = valorCorrigido(tipo, sel.nextElementSibling.value);
      if (v === null || v === '') {
        recusados.push(sel.dataset.rotulo + (tipo === 'data' ? ' (data: use DD/MM/AAAA ou AAAA-MM-DD)' : tipo === 'cpf' ? ' (CPF com dígito verificador inválido)' : ' (valor vazio)'));
        if (linha) linha.classList.add('invalido');
        continue;
      }
      item.valor_final = v;
    }
    itens.push(item);
  }
  if (recusados.length) { mensagem('Nada foi gravado. Corrija os campos destacados: ' + recusados.join('; ') + '.'); return; }
  if (itens.length === 0) { mensagem('Escolha a ação de pelo menos um item.'); return; }
  try {
    mostrar(await chamar('PATCH', '/applications/' + idDe(aplicacao) + '/review', { itens }, false, { 'if-match': etag || '' }));
    mensagem('Formulário salvo.', true);
  }
  catch (err) {
    // A API não diz qual item (ERR-001): a causa comum é "confirmar" num valor lido fora do tipo.
    mensagem(err.message + (err.message.startsWith('ERR-001') ? ' Nada foi gravado. Veja os itens com "confirmar": se o valor lido não estiver no formato do campo (data, CPF, opção), use "corrigir para…".' : ''));
  }
});

$('concluir').addEventListener('click', async () => {
  mensagem();
  const corpo = { assinatura: $('assinatura').value };
  const escolhas = [...$('divergencias').querySelectorAll('select')];
  if (escolhas.length) corpo.manter_cadastro = Object.fromEntries(escolhas.map((s) => [s.dataset.atributo, s.value]));
  try {
    const id = idDe(aplicacao);
    await consultar(id); // ETag atual
    await chamar('POST', '/applications/' + id + '/confirm', corpo, true, { 'if-match': etag || '' });
    limpar();
    mensagem('Aplicação concluída. Envie a próxima pessoa ou peça a exportação.', true);
  } catch (err) { mensagem(err.message); }
});

/** Depois de concluir: tira da tela o envio, o resultado e a revisão, para o próximo envio ou a exportação. */
function limpar() {
  clearTimeout(espera);
  aplicacao = null; etag = null;
  $('f-upload').reset();
  for (const id of ['paginas', 'campos-identificar', 'itens', 'divergencias', 'json']) $(id).replaceChildren();
  $('resultado').hidden = true; $('revisao').hidden = true; $('exportacao').hidden = true;
  $('descarte').textContent = ''; $('descarte').hidden = true;
  $('assinatura').selectedIndex = 0;
}

$('tentar').addEventListener('click', async () => {
  mensagem();
  try {
    const id = idDe(aplicacao);
    await chamar('POST', '/applications/' + id + '/retry', undefined, true);
    mostrar(await consultar(id));
  } catch (err) { mensagem(err.message); }
});

$('f-upload').addEventListener('submit', async (e) => {
  e.preventDefault(); mensagem();
  $('descarte').textContent = ''; $('descarte').hidden = true;
  const fd = new FormData();
  // Campos de texto antes dos arquivos (DEC-169, DEC-179). O formulário escolhido vai sempre (DEC-215).
  if (!DADOS.formId) { mensagem('Escolha o formulário (item 2) antes de enviar.'); return; }
  fd.append('formulario_id', DADOS.formId);
  if ($('com-versao').checked && DADOS.versaoId) fd.append('versao_id', DADOS.versaoId);
  if ($('data-envio').value) fd.append('data_aplicacao', $('data-envio').value);
  if ($('local-envio').value.trim()) fd.append('local_aplicacao', $('local-envio').value.trim());
  for (const f of $('arquivos').files) fd.append('arquivos', f, f.name);
  try { mostrar(await chamar('POST', '/projects/' + DADOS.projetoId + '/applications/upload', fd, true)); }
  catch (err) { mensagem(err.message); }
});

// Importação de formulário (RF-011): acompanha a cada 2 s até concluir ou falhar.
const MOTIVOS = { descartada: 'pergunta descartada', tipo_incerto: 'tipo incerto (virou texto livre)', texto_cortado: 'texto cortado no limite',
  campo_repetido: 'campo padrão repetido (virou pergunta comum)', nao_cabe: 'não cabe numa página (descartada)' };
let importacao = null;
let esperaImportacao = null;

function resultadoConferencia(texto, ok) {
  const el = $('resultado-conferencia');
  el.textContent = texto || '';
  el.className = ok ? 'ok' : 'erro';
  el.hidden = !texto;
}

async function mostrarConferencia(i) {
  $('carregando-conferencia').hidden = false;
  $('erro-conferencia').hidden = true;
  $('sem-permissao-conferencia').hidden = true;
  $('finalizada-conferencia').hidden = true;
  $('conteudo-conferencia').hidden = true;
  try {
    const r = await chamar('GET', '/form-imports/' + i.id + '/review');
    const corpo = $('perguntas-conferencia'); corpo.replaceChildren();
    for (const p of r.perguntas || []) {
      const opcoes = (p.opcoes || []).map((o) => o.rotulo || o.codigo).join(', ');
      const linhas = (p.linhas || []).map((l) => l.rotulo || l.codigo).join(', ');
      const temFaixa = p.valor_min !== null && p.valor_min !== undefined || p.valor_max !== null && p.valor_max !== undefined;
      const faixa = temFaixa ? String(p.valor_min ?? '') + ' a ' + String(p.valor_max ?? '') : '';
      const tr = document.createElement('tr');
      tr.append(celula(String(p.pagina)), celula(p.codigo), celula(p.enunciado), celula(p.tipo),
        celula(p.obrigatorio ? 'sim' : 'não'), celula(opcoes), celula(linhas), celula(faixa));
      corpo.appendChild(tr);
    }
    const avisos = $('avisos-conferencia'); avisos.replaceChildren();
    for (const a of r.avisos || []) {
      const p = document.createElement('p');
      p.textContent = 'Página ' + a.pagina + ', posição ' + a.posicao + ': ' + (MOTIVOS[a.motivo] || a.motivo);
      avisos.appendChild(p);
    }
    $('conteudo-conferencia').hidden = false;
  } catch (err) {
    const msg = String(err && err.message || err);
    if (msg.startsWith('ERR-015') || msg.startsWith('ERR-016') || msg.startsWith('ERR-002')) {
      $('sem-permissao-conferencia').hidden = false;
    } else if (msg.startsWith('ERR-018')) {
      $('finalizada-conferencia').hidden = false;
    } else {
      $('erro-conferencia').textContent = 'Erro ao carregar a conferência: ' + msg;
      $('erro-conferencia').hidden = false;
    }
  } finally {
    $('carregando-conferencia').hidden = true;
  }
}

async function mostrarImportacao(i) {
  importacao = i;
  clearTimeout(esperaImportacao);
  if (['enfileirada', 'em_andamento', 'aguardando_cota'].includes(i.estado)) {
    esperaImportacao = setTimeout(async () => {
      try { await mostrarImportacao(await chamar('GET', '/form-imports/' + i.id)); } catch (err) { mensagem(err.message); }
    }, 2000);
  } else cota();
  $('importacao').hidden = false;
  if (i.estado === 'em_andamento' && i.pagina_em_analise !== null && i.pagina_em_analise !== undefined) {
    $('estado-importacao').textContent = 'Analisando a página ' + i.pagina_em_analise + ' de ' + i.total_paginas;
  } else {
    $('estado-importacao').textContent = i.estado + ' (' + i.total_paginas + ' página(s))';
  }
  $('aviso-importacao').textContent = i.aviso ? '(aviso ' + i.aviso + ')' : '';
  const avisos = $('avisos-importacao'); avisos.replaceChildren();
  if ((i.avisos || []).length) {
    const t = document.createElement('table');
    const cab = document.createElement('tr');
    for (const h of ['Página', 'Posição no original', 'Ajuste']) { const th = document.createElement('th'); th.textContent = h; cab.appendChild(th); }
    t.appendChild(cab);
    for (const a of i.avisos) {
      const tr = document.createElement('tr');
      tr.append(celula(String(a.pagina)), celula(String(a.posicao)), celula(MOTIVOS[a.motivo] || a.motivo));
      t.appendChild(tr);
    }
    avisos.appendChild(t);
  }
  const emConferencia = i.estado === 'aguardando_conferencia';
  $('conferencia').hidden = !emConferencia;
  if (emConferencia) {
    $('rascunho').hidden = true;
    await mostrarConferencia(i);
    return;
  }
  if (i.estado === 'concluida' || i.estado === 'cancelada' || i.estado === 'falhou') {
    $('finalizada-conferencia').hidden = true;
  }
  $('rascunho').hidden = i.estado !== 'concluida';
  if (i.estado !== 'concluida') return;
  const v = await chamar('GET', '/forms/' + i.formulario_id + '/versions/' + i.versao_id);
  const corpo = $('perguntas-importadas'); corpo.replaceChildren();
  for (const p of [...((v.conteudo && v.conteudo.perguntas) || [])].sort((a, b) => a.ordem - b.ordem)) {
    const tr = document.createElement('tr');
    tr.append(celula(String(p.pagina)), celula(p.codigo), celula(p.enunciado), celula(p.tipo), celula(p.obrigatorio ? 'sim' : 'não'));
    corpo.appendChild(tr);
  }
  $('publicar').disabled = (v.resumo && v.resumo.status) !== 'rascunho';
}

$('confirmar-importacao').addEventListener('click', async () => {
  mensagem();
  resultadoConferencia('', true);
  try {
    const r = await chamar('POST', '/form-imports/' + importacao.id + '/confirm', {}, true);
    resultadoConferencia('OK: importação confirmada.', true);
    await mostrarImportacao(await chamar('GET', '/form-imports/' + importacao.id));
    await carregarFormularios(r.versao_id);
  } catch (err) {
    resultadoConferencia('Not OK: ' + err.message, false);
  }
});

$('cancelar-importacao').addEventListener('click', async () => {
  mensagem();
  resultadoConferencia('', true);
  try {
    await chamar('POST', '/form-imports/' + importacao.id + '/cancel', {}, true);
    resultadoConferencia('OK: importação cancelada.', true);
    await mostrarImportacao(await chamar('GET', '/form-imports/' + importacao.id));
  } catch (err) {
    resultadoConferencia('Not OK: ' + err.message, false);
  }
});

$('f-importar').addEventListener('submit', async (e) => {
  e.preventDefault(); mensagem();
  const fd = new FormData();
  fd.append('nome_formulario', $('nome-importacao').value);
  fd.append('sem_dados_reais', $('sem-dados').checked ? 'true' : 'false');
  if ($('papel-antigo').checked) fd.append('papel_antigo', 'true');
  for (const f of $('modelo').files) fd.append('arquivos', f, f.name);
  try { await mostrarImportacao(await chamar('POST', '/projects/' + DADOS.projetoId + '/form-imports', fd, true)); }
  catch (err) { mensagem(err.message); }
});

$('publicar').addEventListener('click', async () => {
  mensagem();
  try {
    await chamar('POST', '/forms/' + importacao.formulario_id + '/versions/' + importacao.versao_id + '/publish');
    await carregarFormularios(importacao.versao_id);
    $('publicar').disabled = true;
    $('importar').open = false;
  } catch (err) { mensagem(err.message); }
});

// Exportação em formato longo (RF-012): acompanha a cada 1 s até concluir ou falhar.
async function acompanharExportacao(id) {
  const e = await chamar('GET', '/exports/' + id);
  $('exportacao').hidden = false;
  $('estado-exportacao').textContent = e.status;
  $('baixar').hidden = !e.url_download;
  if (e.url_download) $('baixar').href = e.url_download; // link de 5 min (DEC-113)
  if (['enfileirada', 'em_andamento'].includes(e.status)) setTimeout(() => acompanharExportacao(id).catch((err) => mensagem(err.message)), 1000);
}

$('f-exportar').addEventListener('submit', async (e) => {
  e.preventDefault(); mensagem();
  try {
    const r = await chamar('POST', '/exports', { formato: $('formato').value, escopo: 'linha_por_item', projeto_ids: [DADOS.projetoId] }, true);
    await acompanharExportacao(r.id);
  } catch (err) { mensagem(err.message); }
});

$('f-identificar').addEventListener('submit', async (e) => {
  e.preventDefault(); mensagem();
  const paginas = [...$('campos-identificar').querySelectorAll('input')].map((i) => ({ imagem_id: i.dataset.imagem, numero_pagina: Number(i.value) }));
  try { mostrar(await chamar('POST', '/applications/' + (aplicacao.aplicacao_id || aplicacao.id) + '/identify', { versao_id: DADOS.versaoId, paginas }, true)); }
  catch (err) { mensagem(err.message); }
});
</script>
</body>
</html>
`;
