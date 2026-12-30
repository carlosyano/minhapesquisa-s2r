# SPEC: mensagem do descarte na página de demonstração

Nível: ELEVADO
Dados: PESSOAL

## Contexto
A leitura de resultados descarta a importação inteira quando a IA vê uma folha em outra página ou não reconhece uma folha (RF-024, RF-025, ERR-049). A API já devolve `mensagem_descarte` na aplicação descartada (RF-033, CA-122), mas a página de demonstração, única tela hoje, mostra só "Estado: descartada (aviso ERR-049)". A usuária não sabe o que fazer. Esta tarefa mostra a mensagem na seção "4. Resultado" da página de demonstração. A tela real de envio (TL-005) ainda não existe como código; o RF-040 da REQ v2.20 registra o que ela deverá mostrar.

## Requisitos
- RF-035 [FUNCIONAL][MUST][USUARIO] Quando a aplicação mostrada na página de demonstração está `descartada` e a resposta da API traz `mensagem_descarte`, a seção "4. Resultado" mostra um quadro em destaque com essa frase.
- RF-036 [FUNCIONAL][MUST][USUARIO] O quadro mostra só a frase de `mensagem_descarte`, sem nome de arquivo, sem código técnico e sem outro texto dentro dele. O "(aviso ERR-049)" continua ao lado do estado, fora do quadro.
- RF-037 [FUNCIONAL][MUST][USUARIO] O quadro continua visível enquanto a tela mostrar essa aplicação, mesmo depois de outras ações que só exibem mensagem, e some quando a usuária começa um novo envio.
- RF-038 [FUNCIONAL][MUST][USUARIO] Sem `mensagem_descarte` na resposta (aplicação em outro estado, ou descartada manualmente), o quadro não aparece.
- RF-039 [SEGURANCA][MUST][USUARIO] A frase entra na tela como texto simples, sem negrito nem link, e nunca como HTML.
- RF-040 [FUNCIONAL][SHOULD][USUARIO] A especificação registra que a tela real de envio de imagens (TL-005) também deverá mostrar a mensagem do descarte.

## Critérios de aceite
- CA-124 (RF-035) Dado a página de demonstração e uma aplicação `descartada` com `mensagem_descarte` igual a "A folha 2 parece ser a página 3 do formulário. Confira a ordem, confira todas as folhas e envie de novo, do início" Quando a tela mostra essa aplicação Então a seção "4. Resultado" tem um quadro visível com exatamente essa frase
- CA-125 (RF-036) Dado o quadro visível com a frase do descarte Quando se lê o conteúdo do quadro Então ele não contém "ERR-049" nem nome de arquivo, e o aviso ERR-049 continua ao lado do estado, fora do quadro
- CA-126 (RF-037) Dado o quadro visível Quando a tela exibe uma mensagem de falha da consulta Então o quadro continua visível; e Quando a usuária envia novas folhas Então o quadro some.
- CA-127 (RF-038) Dado uma aplicação em `em_leitura`, uma em `em_revisao` e uma `descartada` sem `mensagem_descarte` Quando a tela mostra cada uma Então o quadro não aparece, e, se estava visível, some.
- CA-128 (RF-039) Dado `mensagem_descarte` igual a "<b>folha</b> 2" Quando a tela mostra a aplicação Então o quadro exibe esse texto literal e não cria nenhum elemento `b` nem link.
- CA-129 (RF-040) Dado a REQ v2.20 Quando se lê o RF-040 Então ele cita a TL-005 e a mensagem do descarte.

## Casos de erro
- ERR-049 (RF-035) aplicação descartada pela conferência -> a tela mostra a frase no quadro e não cria erro novo; sem a frase na resposta, só o estado, como hoje

## Perguntas abertas
Nenhuma.
