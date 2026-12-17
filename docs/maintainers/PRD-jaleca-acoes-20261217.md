# Jaleca | Ações da semana e Plano de Ação

17 de dezembro de 2026 · jaleca.com.br · Brasil · mobile

## Resultado de 17/12/2026

O planejamento e as planilhas abaixo refletem a situação **antes** do filtro. Depois da atualização, ficaram 160 pendências, das quais 66 eram ações semanais. A [validação por ID](jaleca-validacao-filtro-20261217.md) registra as quatro saídas adicionais e as quatro entradas (#471 a #474). Conferir o plano atual antes de executar as tarefas do site.

## Objetivo

Aumentar cliques comerciais e compras orgânicas. Identificar consultas na segunda página com possibilidade de entrar no Top 10, recuperar CTR e reduzir disputas entre páginas que atendem à mesma intenção. Preservar cidades e conteúdo informativo útil.

## Premissas comerciais da Jaleca

- Destacar frete grátis para todo o Brasil, sem mínimo, em pedidos com ao menos uma peça regular elegível. Só Outlet, toucas ou faixas de cabelo pagam frete pelo CEP. Um pedido misto com peça regular elegível tem frete grátis.
- Destacar bordado grátis de nome e/ou profissão nas peças que permitem bordado, inclusive no Outlet. Não estender a promessa a logotipos ou a todo o catálogo.
- Para buscas por preço, desconto ou promoção, oferecer link interno para /outlet com âncora descritiva. Informar a condição de frete ao lado da oferta. Não prometer estoque ou desconto fixo.
- Escolher o benefício que responde à busca. Revisar título, descrição, conteúdo e chamadas alterados, sem repetir os três benefícios em toda página. Validar contra lib/frete.ts, lib/bordado-server.ts e app/outlet/page.tsx do site. Registrar no resultado a aplicação ou a razão para omitir.

## Escopo e distribuição

O plano armazenado tem 373 itens abertos, sendo 363 a fazer e 10 na fila. As 265 ações semanais são um subconjunto, com 263 de busca e duas de IA. O restante reúne 57 conflitos, 50 oportunidades de CTR e um alerta técnico.

O OpenSEO 101 aplica o filtro, 102 prepara o deploy, 103 publica e atualiza mediante OK e 104 confere as 213 exclusões previstas (190 CID, 10 de blog no Top 10 e 13 de blog no CTR). O filtro afeta recomendações. Nenhum endereço deve perder indexação. Das 160 restantes, 65 são semanais. No site, 327 cobre o quiz, 328–329 cobrem IA, 330 manicure e plus size, 331 Brasília e Ipatinga e 332 jaleco preto e cabeleireira. Manter os dez vínculos. As novas tarefas cobrem os outros 150 itens.

## Execução no jaleca-nextjs

A fila do site usa main. As dependências evitam edições simultâneas das mesmas páginas. Conferir registros do lote anterior ao mudar novamente uma URL. Os números das tarefas são locais a cada repositório.

| Fila | Entrega                                   | Itens | Depende de    |
| ---- | ----------------------------------------- | ----: | ------------- |
| 333  | Diferenciar páginas de odontologia        |     7 | 329           |
| 334  | Resolver buscas de proximidade            |     8 | 331           |
| 335  | Distinguir cidades e marca                |     9 | 334           |
| 336  | Separar intenção editorial e de compra    |     9 | 328, 330, 332 |
| 337  | Distinguir marca e preço                  |     9 | 335           |
| 338  | Resolver conflitos por profissão e modelo |    12 | 333, 336, 337 |
| 339  | Reforçar cidades no Top 10                |    16 | 335           |
| 340  | Melhorar snippets locais                  |    10 | 339           |
| 341  | Otimizar pijamas e scrubs masculinos      |     9 | 328           |
| 342  | Otimizar scrubs femininos e pediátricos   |    11 | 341           |
| 343  | Revisar profissões e tecidos              |     9 | 338           |
| 344  | Reforçar modelos e personalização         |     7 | 343           |
| 345  | Ajustar cores e demais uniformes          |     7 | 344           |
| 346  | Melhorar CTR de catálogo e produtos       |     6 | 342, 345      |
| 347  | Melhorar CTR de cores e conjuntos         |     7 | 346           |
| 348  | Melhorar CTR de profissões e marca        |    14 | 347, 340      |

## Aceite e medição

- Para cada ID, registrar alteração verificável ou evidência de que já foi atendido, não há disputa real ou a página ainda está em observação. Não criar produto ou página só para encaixar uma consulta. Confirmar redirecionamentos do Google no GSC.
- Obter OK antes de chamadas externas com efeito, publicação ou atualização de status. Validar texto pelo Pangram conforme regras do site. Sem rastreador desktop ou aumento de orçamento. Verificar a coleta mobile prevista para 20/12.
- Antes da publicação, registrar por página e consulta os 28 dias completos anteriores no GSC Brasil mobile. Comparar com 28 dias completos após publicação, anotando sazonalidade de dezembro. Medir termos que passaram de 11–20 para 1–10, CTR em posições comparáveis, cliques totais e fração de cliques na URL principal. Conferir pedidos e receita orgânicos por página no GA4. Para IA, acompanhar citação nos dois prompts e, para o quiz, confirmar conteúdo no HTML inicial.
- Rever se cliques somados ou conversões caírem com volume comparável. Isolar a mudança responsável e propor reversão. Marcar concluído apenas após validar a entrega publicada. Manter pendências sem comprovação identificadas.

## Matriz de rastreabilidade

Cada ID aparece em um único grupo de execução. Consulte os registros originais das [373 pendências](../../Jaleca-pendencias-20261217.csv) e das [265 ações semanais](../../Jaleca-semana-20261217.csv).

### OpenSEO 104 (213)

#184, #164, #293, #352, #315, #344, #15, #58, #62, #77, #122, #272, #278, #357, #387, #435, #89, #189, #294, #348, #372, #425, #431, #21, #29, #128, #176, #233, #238, #256, #355, #380, #410, #446, #79, #120, #183, #186, #235, #299, #359, #378, #379, #14, #25, #27, #46, #60, #76, #97, #108, #111, #185, #232, #258, #341, #391, #2, #4, #9, #16, #31, #65, #70, #140, #162, #195, #218, #227, #236, #260, #274, #281, #286, #287, #288, #309, #311, #319, #326, #327, #346, #358, #368, #376, #382, #412, #448, #460, #461, #13, #19, #22, #41, #43, #50, #69, #71, #78, #102, #109, #114, #116, #165, #178, #220, #229, #234, #237, #261, #271, #276, #280, #301, #302, #307, #317, #324, #354, #388, #400, #426, #427, #17, #30, #49, #75, #90, #95, #99, #112, #127, #141, #153, #154, #155, #173, #174, #177, #181, #198, #207, #240, #241, #245, #251, #252, #257, #273, #285, #289, #298, #304, #310, #362, #366, #369, #377, #381, #395, #402, #404, #423, #430, #438, #439, #444, #447, #449, #456, #463, #464, #199, #205, #338, #350, #398, #7, #255, #343, #363, #48, #399, #462, #159, #452, #91, #191, #297, #413, #12, #156, #313, #465, #305, #88, #134, #179, #129, #283, #147, #200, #418, #107, #211, #104, #318, #219, #118, #308, #8, #152, #432

### Site 327 (1)

#295

### Site 328 (1)

#135

### Site 329 (1)

#44

### Site 330 (2)

#119, #209

### Site 331 (3)

#3, #32, #28

### Site 332 (2)

#36, #68

### Site 333 (7)

#131, #167, #192, #225, #239, #325, #405

### Site 334 (8)

#33, #59, #81, #210, #371, #408, #428, #434

### Site 335 (9)

#23, #80, #87, #222, #253, #265, #339, #385, #411

### Site 336 (9)

#84, #136, #169, #172, #213, #244, #249, #409, #459

### Site 337 (9)

#61, #82, #106, #130, #138, #149, #150, #347, #397

### Site 338 (12)

#74, #194, #212, #215, #262, #329, #333, #360, #401, #403, #440, #470

### Site 339 (16)

#450, #250, #98, #139, #142, #160, #415, #303, #263, #1, #394, #230, #110, #416, #224, #393

### Site 340 (10)

#330, #42, #320, #406, #455, #57, #383, #51, #175, #356

### Site 341 (9)

#34, #454, #322, #146, #193, #321, #248, #115, #445

### Site 342 (11)

#40, #443, #419, #197, #163, #373, #73, #332, #103, #340, #53

### Site 343 (9)

#275, #39, #18, #264, #243, #228, #144, #113, #314

### Site 344 (7)

#35, #204, #5, #214, #86, #441, #361

### Site 345 (7)

#223, #247, #268, #436, #187, #242, #10

### Site 346 (6)

#157, #201, #367, #246, #328, #270

### Site 347 (7)

#292, #101, #100, #133, #466, #468, #469

### Site 348 (14)

#417, #54, #300, #342, #168, #94, #375, #390, #66, #467, #145, #335, #282, #323
