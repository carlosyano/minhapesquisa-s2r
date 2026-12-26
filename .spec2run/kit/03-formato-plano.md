## 5. Formato do plano da feature

Use quando o pedido for maior que uma story. O plano é um texto único, no mesmo estilo do pacote, mas com título `# PLANO: ...` e outros blocos. O PO aprova o plano antes de qualquer story abrir.

**Cabeçalho:** `Epico:`, `Feature:`, `Versao:`, `Kit:`, `IA:`, `Teto-usd:` (o teto de custo de IA da feature, em US$, número maior que zero; **pergunte ao PO**, não invente) e, quando houver recorte, `Base:` e `Base-hash:`.

**Blocos**
- `escopo`: o que a feature entrega, um item por linha: `- E-001 [MUST] texto`.
- `stories`: as stories **em ordem de execução**. Cada uma começa em `- <feature>-S<n> [TIPO] título` e traz abaixo, com 2 espaços de recuo, os campos `cobre` (itens do escopo), `depende` (stories anteriores ou `nenhuma`), `escreve` (arquivos ou pastas que ela pode alterar), `valida` (comando ou teste que prova), `estimativa` (`<n> arquivos`), `aceite` (em alto nível) e `risco` (`ALTO`, `MEDIO` ou `BAIXO`). Tipos: `FUNCIONAL`, `TECNICA`, `NORMATIVA`, `PREPARACAO`, `EXPANDIR`, `MIGRAR`, `CONTRAIR`.
- `normativa` (opcional): só mudanças normativas que cruzam várias stories. As demais ficam no pacote de cada story.
- `decisoes` e `fora_de_escopo`: como no pacote.

**Regras que a conferência aplica:** todo item do escopo é coberto por uma story, e toda story cobre ao menos um item; dependência só para stories **anteriores** na lista; a primeira story deve ser a de maior risco; `EXPANDIR` exige uma story `CONTRAIR` depois dela; story acima do teto de arquivos precisa ser dividida; número de stories por feature tem limite.

~~~plano-exemplo
# PLANO: histórico de somas
Epico: Calculadora
Feature: F2
Versao: 1
Kit: {{VERSAO}}
IA: Claude (exemplo)
Teto-usd: 12.50

# BLOCO: escopo
- E-001 [MUST] guardar as últimas 10 somas
- E-002 [MUST] mostrar o histórico na tela
- E-003 [SHOULD] limpar o histórico

# BLOCO: stories
- F2-S1 [FUNCIONAL] Guardar e mostrar o histórico
  cobre: E-001, E-002
  depende: nenhuma
  escreve: src/historico.py, src/tela_soma.py
  valida: pytest tests/test_historico.py
  estimativa: 3 arquivos
  aceite: as 10 últimas somas aparecem na tela depois de reabrir o programa
  risco: ALTO
- F2-S2 [FUNCIONAL] Limpar o histórico
  cobre: E-003
  depende: F2-S1
  escreve: src/historico.py
  valida: pytest tests/test_limpar.py
  estimativa: 2 arquivos
  aceite: o botão limpar apaga a lista e a tela mostra vazio
  risco: BAIXO

# BLOCO: decisoes
- D-001 o histórico fica em arquivo local. Alternativas: banco. Por quê: são só 10 itens.

# BLOCO: fora_de_escopo
- exportar o histórico
~~~

**Como o plano vira `Plano-hash`, e a story que nasce sem plano**
- O hash do plano é calculado por **código**, sobre o texto exato do plano, quando o PO o confere (`plano-conferir`): o resultado traz a linha `Hash do plano: sha256:...`. Você nunca calcula nem inventa esse valor.
- Por isso, o caminho é: entregue o **plano** primeiro, o PO o confere e o aprova, devolve o hash, e só então você escreve o pacote da primeira story com `Plano-hash:` igual a ele. Mudou uma palavra do plano, o hash muda e os pacotes precisam ser refeitos.
- **Feature já em andamento, sem plano** (algumas stories já foram feitas): pergunte ao PO qual caminho ele quer. (a) Um **plano retroativo curto**, só com as stories que faltam e os itens de escopo que elas cobrem; ou (b) se a mudança é de fato avulsa e não depende do resto da feature, um pacote `TAREFA`. Não finja que existe plano aprovado.
