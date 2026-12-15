# Jaleca: mapa de palavras comerciais e plano para o top 3

Base: coleta do Rank Tracker de 14/12/2026 (celular, Brasil, uma leitura por palavra, 719 de 738 palavras).
Detalhe por palavra: `jaleca-mapa-palavras.csv`. Páginas não comerciais: `/cid/`, `/cid-*/` e `/blog/`. As páginas de cidade contam como comerciais.

As posições vêm de uma leitura só. Em palavras com muito Shopping elas oscilam (ver tarefa 085). O mapeamento palavra → página-alvo foi feito por regra automática sobre os endereços das páginas e deve ser revisado a olho.

## Situação geral

| Situação | Palavras | Volume/mês |
|---|---|---|
| Página certa ranqueando | 52 | 186.660 |
| Outra página comercial ranqueia (não é a mais indicada) | 81 | 126.130 |
| Blog ranqueia no lugar da página comercial | 36 | 22.590 |
| Página-alvo existe, mas sem posição no top 20 | 523 | 188.670 |
| Falta página dedicada | 26 | 5.940 |

## Prioridade 1: grandes palavras perto do topo

| Palavra | Volume | Posição | Página hoje | Página-alvo | Ação |
|---|---|---|---|---|---|
| jalecos | 60.500 | 5 | /cidade/jaleco-fortaleza | /jaleco | Fortalecer /jaleco (título, H1, texto, links do menu e da home) para virar a página nacional |
| scrub | 60.500 | 7 | /uniforme/sao-paulo | /scrub | Idem para /scrub |
| scrub feminino | 40.500 | 5* | /uniforme/sao-paulo | /scrub-feminino | Otimizar /scrub-feminino; *posição instável |
| jaleco feminino | 40.500 | 11 | /categoria/jalecos-femininos | /categoria/jalecos-femininos | Texto de categoria, FAQ, links internos; corrigir as 2 cadeias de redirecionamento de /categoria/jalecos-femininos/* |
| scrubs | 60.500 | 17 | /scrub-medico | /scrub | Consolidar em /scrub |
| pijama cirurgico | 14.800 | 13 | /pijama-cirurgico-feminino | /pijama-cirurgico | Decidir a página principal (geral ou feminino) e alinhar links |
| scrub masculino | 9.900 | 2 | /scrub-masculino-azul | /scrub-masculino | Apontar links para /scrub-masculino |

## Prioridade 2: blog ranqueando no lugar da página comercial

O blog pega 36 palavras comerciais. Em cada caso, o post deve linkar com destaque para a página comercial, e a página comercial deve ter o conteúdo de compra que hoje está no post.

| Palavra | Volume | Posição | Post | Página comercial |
|---|---|---|---|---|
| pijama cirurgico feminino | 8.100 | 13 | /blog/pijama-cirurgico-feminino-guia | /pijama-cirurgico-feminino |
| jaleco enfermeira | 2.900 | 7 | /blog/jaleco-para-enfermeira-regras-cofen | /jaleco-enfermeira |
| jaleco fisioterapia | 1.900 | 4 | /blog/jaleco-para-fisioterapeuta-guia | /jaleco-fisioterapia |
| bordar jaleco | 1.900 | 5 | /blog/qual-lado-bordar-jaleco | /jaleco-personalizado |
| jaleco veterinaria / estética / esteticista | 880 cada | 6–9 | /blog/…-guia | /jaleco-veterinaria, /jaleco-esteticista |

## Prioridade 3: página existe, mas não aparece

Palavras de volume alto com página-alvo pronta e sem posição no top 20: jaleco masculino (12.100), jaleco branco (5.400), dólmã chef (3.600), jaleco infantil (2.900), jaleco personalizado (2.900), pijama cirúrgico masculino (2.900), jaleco odontologia (1.600), dólmã feminino (1.600), jaleco feminino manga curta (1.300). Nessas páginas, verificar indexação, título, H1, quantidade de texto, links internos e dados estruturados de produto.

## Prioridade 4: falta página

Bordado (onde bordar, jaleco bordado, bordado com nome), jaleco 100% algodão, pijama cirúrgico por tecido (malha tecnológica, malha fria, dry fit, two way, gabardine com elastano), pijama cirúrgico manga longa e veterinária. Avaliar uma página de bordado/personalização e páginas de pijama cirúrgico por tecido.

## Cidades

Buscas locais ("loja de jaleco", "onde vende jaleco perto de mim", "jaleco Belém") já trazem páginas de cidade ao top 10 (ex.: loja de jaleco: 3º com /cidade/jaleco-campo-grande). Manter e reforçar.
