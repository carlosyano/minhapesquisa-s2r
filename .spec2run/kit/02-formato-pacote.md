## 4. Formato do pacote da story

Um único texto. O cabeçalho vem logo abaixo do título; depois vêm os blocos, cada um iniciado por `# BLOCO: nome`. Os blocos `spec` e `design` seguem o formato da SPEC e do DESIGN do Spec2Run. Nada fora de bloco além do cabeçalho.

**Cabeçalho (uma linha por campo, `Campo: valor`)**
- `Tipo:` `STORY`, `STORY_TECNICA` ou `TAREFA` (mudança avulsa, fora de feature).
- `Epico:`, `Feature:`, `Story:` só em STORY e STORY_TECNICA. `Story` é `<id da feature>-S<n>`, como no plano.
- `Versao:` inteiro a partir de 1; sobe a cada nova versão do pacote.
- `Kit:` a versão deste kit (a do título acima, ex.: `{{VERSAO}}`). Copie; não invente.
- `IA:` seu fornecedor e modelo, como o PO informar.
- `Base:` e `Base-hash:` copiados do recorte, sem alterar. `Plano-hash:` copiado do plano aprovado, quando for STORY (a seção 5 diz como obtê-lo).

**Blocos**
- `spec` (obrigatório): `# SPEC: título`, `Nível:` (PADRAO ou ELEVADO), `Dados:` (SINTETICO, INTERNO, PESSOAL ou SENSIVEL), e as seções `## Contexto`, `## Requisitos`, `## Critérios de aceite`, `## Casos de erro`, `## Perguntas abertas` (deve ficar `Nenhuma.`).
- `design`: as decisões (`## Componentes`, `## Dados`, `## Decisões` com ADR, `## Arquivos previstos`, `## Plano`; em Nível ELEVADO também `## Ameaças`). Em `## Arquivos previstos` um arquivo por linha, e `(novo)` quando o arquivo ainda não existe; os arquivos de teste novos **contam** no limite de arquivos da story. **Todo requisito `MUST` que não é `FUNCIONAL`** (segurança, privacidade, operacional, não funcional) precisa ser citado por ao menos uma ADR em `## Decisões`, no formato `- ADR-003 (NREQ-004) decisão. Alternativas: ... Por quê: ...`; ameaça ou critério de aceite não substituem a ADR. Sem trechos de código grandes: o código é de quem implementa. Só o **pacote mínimo** pode dispensar o design: 1 requisito funcional, até 2 critérios, Nível PADRAO e sem mudança normativa.
- `normativa`: só quando a story muda ou cria itens nos documentos normativos. Uma linha por item: `- ADDED NREQ-001 texto`, `- MODIFIED REQ-050 texto novo`, `- REMOVED RN-009 motivo`. Item **novo** usa o prefixo provisório que o recorte informa (aqui `N`); `MODIFIED` e `REMOVED` só valem para ID que já existe.

  **Se o recorte tem a seção `Formato dos itens normativos`** (o repositório aplica a normativa por código), o delta tem de ser aplicável, e a conferência recusa o que for só descrição:
  - `ADDED`: o item **completo**, como vai ficar no arquivo, em linhas indentadas com 2 espaços sob a linha do delta; a primeira é o título no formato do recorte, com o ID provisório. Exemplo: `- ADDED NCA-001` e, sob ela, `  NCA-001 — título (NREQ-001)`, `  Dado ...`, `  Quando ...`, `  Então ...`.
  - `MODIFIED`: ou **o item inteiro** como ficará (mesma forma do `ADDED`, com o ID que já existe), ou pares de trechos: sob a linha do delta, `  ANTES: <trecho copiado do recorte, caractere por caractere>` e `  DEPOIS: <o trecho novo>`. O ANTES tem de aparecer uma única vez no item (aumente o trecho até ser único); copie do bloco do recorte, sem o que o chat acrescentar. Pode haver vários pares.
  - `REMOVED`: o motivo, em uma linha.
  - Nunca escreva "acrescentar às causas…", "mudar o exemplo 2" ou outra descrição no lugar do texto: o código não adivinha o que mudar.
  - Só mude um item cujo texto completo está no recorte (seção `item completo`). Se não está, peça ao PO um recorte com o ID e espere.
- `decisoes` (obrigatório): `- D-001 decisão. Alternativas: ... Por quê: ...`, ou `- nenhuma`. **Mais uma linha por aprovação do PO:** `- PO NREQ-001, NREQ-002: «a resposta dele, com as palavras dele» | pergunta: «a pergunta que você fez, que ele respondeu»`. Nada fora das aspas; resposta curta como «Ok» ou «Sim para todos» vale, desde que a pergunta diga a que ele respondeu e liste os pontos aprovados. Todo requisito `USUARIO` tem de aparecer numa linha `- PO`; sem resposta citada a conferência recusa.
- `fora_de_escopo` (obrigatório): o que **não** entra, uma linha com `- `.

**Exemplo completo** (valores de exemplo; os seus vêm do recorte e do plano):

~~~pacote-exemplo
# PACOTE: Guardar e mostrar o histórico de somas
Tipo: STORY
Epico: Calculadora
Feature: F2
Story: F2-S1
Versao: 1
Kit: {{VERSAO}}
IA: Claude (exemplo)
Base: docs/spec/REQ.md=1.0
Base-hash: sha256:copie-do-recorte
Plano-hash: sha256:copie-do-plano-aprovado

# BLOCO: spec
# SPEC: histórico de somas

Nível: ELEVADO
Dados: INTERNO

## Contexto
Quem usa a calculadora quer rever as últimas somas depois de reabrir o programa.

## Requisitos
- NREQ-001 [FUNCIONAL][MUST][USUARIO] guardar as últimas 10 somas
- NREQ-002 [SEGURANCA][MUST][IA_RECOMENDADO] não aceitar entrada acima de 1000 caracteres

## Critérios de aceite
- NCA-001 (NREQ-001) Dado 11 somas feitas Quando consulta o histórico Então mostra só as 10 últimas
- NCA-002 (NREQ-002) Dado entrada de 1001 caracteres Quando envia Então recusa com mensagem

## Casos de erro
- NERR-001 (NREQ-002) entrada acima do limite -> recusa sem gravar

## Perguntas abertas
Nenhuma.

# BLOCO: design
# DESIGN: histórico de somas

## Componentes
- módulo de histórico em `src/historico.py`, chamado pela tela de soma

## Dados
- lista em arquivo local com no máximo 10 itens; sem dado pessoal

## Decisões
- ADR-001 (NREQ-002) limitar a entrada na borda da tela. Alternativas: limitar no armazenamento. Por quê: recusa mais cedo.

## Arquivos previstos
- `src/historico.py` (novo)
- `src/tela_soma.py`

## Ameaças
- AME-001 entrada gigante para esgotar memória. Mitigação: limite de 1000 caracteres na borda.

## Plano
1. criar o histórico
2. ligar à tela

# BLOCO: normativa
- ADDED NREQ-001 guardar as últimas 10 somas
- ADDED NREQ-002 não aceitar entrada acima de 1000 caracteres
- ADDED NCA-001 mostra só as 10 últimas
- ADDED NCA-002 recusa entrada acima do limite
- ADDED NERR-001 entrada acima do limite recusada sem gravar

# BLOCO: decisoes
- D-001 guardar o histórico em arquivo local. Alternativas: banco de dados. Por quê: são só 10 itens.
- PO NREQ-001: «quero ver as últimas 10 somas ao reabrir o programa» | pergunta: «o que o programa deve mostrar ao reabrir?»

# BLOCO: fora_de_escopo
- exportar o histórico
~~~
