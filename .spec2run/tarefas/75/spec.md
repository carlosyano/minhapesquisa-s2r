# SPEC: Importação: unir a pergunta que continua na página seguinte

Nível: ELEVADO
Dados: SINTETICO

## Contexto
Ao importar um formulário (RF-011), quando uma pergunta começa no fim de uma página e continua no início da seguinte, a importação trata o pedaço da página seguinte como uma pergunta com enunciado vazio e o descarta com o aviso `descartada`. A conferência do PO num arquivo de 8 páginas mostrou "pergunta descartada" nas páginas 3, 4, 6 e 7, posição 1, e as perguntas de origem ficaram com opções faltando. Esta mudança une o trecho de continuação à última pergunta da página anterior, na importação comum e na de papel antigo.

## Requisitos
- NRF-001 [FUNCIONAL][MUST][USUARIO] Na importação de formulário (RF-011), o trecho que abre uma página com enunciado vazio e com opções, linhas de matriz ou faixa é unido à última pergunta da página anterior, sem gerar aviso novo e sem contar como pergunta descartada.

## Regras de negócio
- NRN-001 Na importação de formulário (RN-049), comum e de papel antigo, o trecho que abre uma página com enunciado vazio e com opções, linhas de matriz ou faixa é a continuação da última pergunta da página anterior e é unido a ela: as opções e linhas entram depois das da página anterior, na ordem do original; a pergunta unida fica na página em que começa; a continuação que atravessa mais de uma página é unida inteira; o tipo da pergunta unida é o do primeiro trecho e, se o primeiro trecho não trouxer opções, o do trecho que as trouxer. Trecho com enunciado vazio sem opções, sem linhas e sem faixa continua descartado com o aviso `descartada`, inclusive no começo da página 1, que não tem pergunta anterior. A instrução dada à leitura da página diz que a página pode começar com a continuação de uma pergunta da página anterior, para o trecho vir sem enunciado e com as opções.

## Critérios de aceite
- NCA-001 (NRF-001) Dado uma página 1 que termina com a pergunta "5) …" com as opções A e B e uma página 2 que começa com um trecho sem enunciado com as opções C e D Quando a importação lê as duas páginas Então o resultado é uma só pergunta com as opções A, B, C e D, na página 1, sem aviso e sem pergunta extra.
- NCA-002 (NRF-001) Dado uma pergunta cuja continuação atravessa três páginas Quando a importação lê as três páginas Então todos os trechos são unidos numa só pergunta, com as opções na ordem do original, na página em que a pergunta começa.
- NCA-003 (NRF-001) Dado um trecho sem enunciado, sem opções e sem linhas, ou um trecho sem enunciado no começo da página 1 Quando a importação o lê Então o trecho é descartado com o aviso `descartada`.
- NCA-004 (NRF-001) Dado uma importação com uma continuação unida e com avisos de outras perguntas Quando a importação termina Então as páginas e posições dos avisos das outras perguntas não mudam.
- NCA-005 (NRF-001) Dado uma importação de papel antigo com uma continuação que abre uma página Quando a importação lê as páginas Então a continuação é unida à última pergunta da página anterior, como na importação comum.
- NCA-006 (NRF-001) Dado o mesmo arquivo de 8 páginas reimportado Quando a conferência final é feita Então as linhas "pergunta descartada" das páginas 3, 4, 6 e 7 somem e as perguntas ficam com todas as opções.

## Casos de erro

## Fora do escopo
- Enunciado cujo texto continua na página seguinte.
- Aviso novo para a pergunta unida e edição de pergunta na conferência.
- Mudança no PDF gerado.
- Nova operação na API e mudança em `contracts/openapi.yaml`.

## Perguntas abertas
Nenhuma.
