# Fila Prioritaria de Melhorias e Correcoes (Prioridade Maxima)

> **Regra de Governanca do Projeto:** A única precedência acima desta fila é a **Prioridade 0 (`P0-CI`) de CI/CD & SonarQube** ([`21-qualidade-de-codigo-sonarqube-e-regras.md`](21-qualidade-de-codigo-sonarqube-e-regras.md) + [`AGENTS.md §0`](../AGENTS.md#0-prioridade-máxima-absoluta-regras-de-cicd--portão-sonarqube-sempre-à-frente-do-resto)): se o CI/CD ou o SonarCloud acusar qualquer issue, vulnerabilidade ou duplicação, ela deve ser corrigida antes de avançar em qualquer item deste backlog.
> Abaixo do portão `P0-CI`, todo item listado neste documento tem **prioridade maxima (P0/P1)** na fila de execucao do PokéVerse OS e deve ser analisado e tratado **antes** da abertura de novas fases do roadmap geral ([`00-visao-geral-e-roadmap.md`](00-visao-geral-e-roadmap.md)).
> Sempre que uma feature nao ficar boa na usabilidade ou visual, ou surgir uma correcao urgente, registre aqui usando o template do final deste arquivo.

---

## 1. Pendencias Prioritarias (Backlog Ativo)

| ID | Prioridade | Area | Item / Descricao | Criterio de Conclusao |
| :--- | :---: | :--- | :--- | :--- |
| **MEL-02** | **P0** | Tela Inicial (`/inicio`) | **Definicao de Identidade e Conteudo do Hub Inicial:** a tela `/inicio` foi entregue enxuta apos a tela classica `Abrir Pokédex` (`/`) para testar rotas e sessao experimental. | Definir se `/inicio` evolui para atalhos da Pokedex e resumo de experimentos ou redireciona direto conforme a direcao de laboratorio. |
| **MEL-11** | **P1** | Pokédex 3D (Aba Mapa & Atlas de Mapas) | **Estudo e Exploracao Completa dos Mapas dos Jogos Canonicos (Atlas Interativo):** evoluir a aba Mapa (`visor-map-tab.component.*`) — hoje restrita a nome da area, nivel, metodo e chance resumida — para permitir estudar os mapas diretamente na Pokedex (integrado a enciclopedia `/locations` e `MEL-05`): mapa nas varias versoes disponiveis (seletor por geracao/remake com zoom/pan), galeria de imagens do local, criaturas presentes no mapa (selvagens, estaticas e especiais) com **chances de encontro (%)** e **chances estimadas de captura** (combinando `captureRate`, Pokebola e status), alem de **itens coletaveis/ocultos e chances de drop** (incluindo *held items* e TMs). | Clique em qualquer area na aba Mapa ou busca de mapa na Pokedex abre dossie interativo do mapa com seletor de versoes, tabela de criaturas (encontro % e captura %) e tabela de itens/drops %, servido via BFF/Redis respeitando CSP e orcamento de bundle. |
| **MEL-06** | **P1** | Pokédex 3D (Busca & Matchups) | **Pesquisa de Forca x Fraqueza na Lista:** adicionar botao de pesquisa por matchups elementais — ao selecionar um Pokemon (ex.: Pikachu), listar Pokemon fortes contra ele e Pokemon fracos contra ele usando a matriz oficial de 18 tipos. | Botao dedicado na busca/ficha alternando ou segmentando a lista entre contadores/ameacas (2x/4x) e alvos vantajosos, com envio direto para o Comparador 1v1 no Holograma. |
| **MEL-05** | **P2** | Pokédex 3D (Enciclopédia — Regiões & História) | **Atlas das Regiões Fase 2 (Mapas & Ginásios):** enriquecer o dossiê limpo de Regiões & História dentro da Pokédex com líderes de ginásio, insígnias e marcos visuais por região sem duplicar listas. | Exibir trilha de ginásios e insígnias por região no inspetor dentro da Pokédex sem recriar cards redundantes. |

---

## 2. Melhorias e Correcoes Entregues no Ciclo Atual

| ID | Area | Mudanca Aplicada | Status |
| :--- | :--- | :--- | :---: |
| **ENT-01** | Fluxo de Entrada (`/`) | Criada Tela de Titulo retro minimalista na rota `/` com foco exclusivo em **Abrir Pokédex** (`Enter`/`Space`/clique) sem topbar. | Concluido |
| **ENT-02** | Tela Inicial (`/inicio`) | Criado Hub inicial separado da Pokedex na rota `/inicio`; marca `PokéVerse OS` na topbar agora volta para `/inicio` em vez da Pokedex. | Concluido |
| **ENT-03** | Pokedex Unificada | Enciclopedia Global, Projetor Holocron 3D, Comparador 1v1 e a nova Calculadora de Atributos movidos para dentro do Visor da Pokedex (`/pokedex`). | Concluido |
| **ENT-04** | Busca -> Modos | Adicionados atalhos diretos na busca e no visor da Pokedex para enviar o Pokemon selecionado diretamente para o **Holocron 3D**, **Comparador 1v1** ou **Calculadora**. | Concluido |
| **ENT-05** | Holocron 3D | Corrigido bug em que o Pokemon girava junto com a camera ficando aparentemente parado: removido espelhamento da rotacao no eixo Y e implementado prisma 3D dupla-face + suporte a modelos `.glb`. | Concluido |
| **ENT-06** | Slots Azuis (Selecao) | Removida a modal de confirmacao ao clicar em botoes azuis ja salvos; clicar em um slot ocupado agora abre o Pokemon imediatamente sem sobrescrever. | Concluido |
| **ENT-07** | Slots Azuis (Reordenacao) | Adicionado **clicar e arrastar** (Drag-and-Drop) e botoes `↑`/`↓` na configuracao de slots para trocar/mover posicoes (persistencia local e `PATCH /api/v1/pokedex/slots/swap` em transacao ACID). | Concluido |
| **ENT-08** | Museu das Regioes (`/museu`) | Removida a grade duplicada de 9 cards abaixo da linha do tempo e reestruturado o dossie com foco unico, hierarquia limpa e integracao direta com Holocron e Enciclopedia dentro da Pokedex. | Concluido |
| **ENT-09** | Pokedex 3D (Visor — `MEL-03`) | Adicionado botao **Expandir / Recolher** (`#btn-visor-expand`) no cabecalho do Visor LCD com modal expandida sobre o backdrop (`Esc`, clique no scrim ou fechamento da tampa recolhem), preservando 100% da carcaca 3D quando recolhido. | Concluido |
| **ENT-10** | Calculadora Fase 2 (`MEL-04`) | Evoluida a calculadora com **25 naturezas oficiais**, **8 presets Smogon OU / VGC**, **Simulador de Dano 1v1** (STAB, eficacia 18 tipos Gen VI–IX, clima, critico, queimado, VGC spread, itens, golpe aprendido e 16 rolls + KO verdict) e **Import/Export Showdown** (`pokemon-battle-calc.ts` + `pokemon-showdown-spread.ts`). | Concluido |
| **ENT-11** | Busca Esquerda | Compactado o bloco de pesquisa em uma linha (`Buscar`) ampliando a area visivel da lista de Pokemon e adicionado scroll vertical temporario em `.painel-busca` para visualizar filtros + lista em telas menores. | Concluido |
| **ENT-12** | Visor Holograma (`MEL-03`) | Corrigido *stacking context* da aba esquerda sobre o visor expandido e adicionada animacao de projecao holografica: a Pokedex desliza para a base inferior como projetor enquanto feixe ciano (`.visor-holo-beam`) e visor translucido abrem acima. | Concluido |
| **ENT-13** | Holocron 3D (`MEL-01`) | Conectado streaming `.glb` (`1..1025`, regular/shiny) da `Pokemon-3D-api/assets` com `DRACOLoader` auto-hospedado (`/assets/draco/` via `scripts/sync-draco-assets.mjs`), `AnimationMixer` com seletor de clipes, animacao procedural *idle* para modelos sem esqueleto e sincronizacao automatica ao buscar outro Pokemon na aba 3D. | Concluido |
| **ENT-14** | Comparador 1v1 | Redesenhado `PokedexComparePanelComponent` para visao comparativa lado a lado (`Lado A` vs `Lado B`) com placar resumido `VS`, barras espelhadas, troca rapida inline e perfil defensivo limpo em layout compacto e expandido. | Concluido |
| **ENT-15** | Visor Holograma-First & Zero Duplicacao | Visor compacto focado no Resumo do Pokemon com lancadores unicos para o Holograma; `Comparar 1v1` (amplo lado a lado com genus e habilidades), `Holocron 3D`, `Calculadora`, `Enciclopedia` e abas detalhadas (`Stats`, `Evolucao`, `Golpes`, `Mapa`) abrem diretamente no Holograma expandido, eliminando barras/botoes duplicados na busca e nos cabecalhos internos. | Concluido |
| **ENT-16** | Lista Esquerda Contextual | Criado `pokedex-catalog-companions.util.ts` (`buildCatalogDisplayList`) e integrado ao `PokedexStore`/`PokedexSearchPanelComponent`: buscas ou filtros que retornam 1 unico Pokemon sao completados automaticamente com evolucoes, mesmo tipo e vizinhos de ID em `Relacionados & Proximos`. | Concluido |
| **ENT-17** | Busca Multi-Atributos | Enriquecido `/catalog/enriched` com `eggGroups`, estendido `PokedexAdvancedQuerySchema` com `region` e `eggGroup`, e adicionado filtro por Elemento (PT-BR), Raca (Grupo de Ovo), Mapa/Regiao/Habitat, Jogo/Versao, Golpe e Habilidade + atalho 1-clique na busca principal (`PokedexAttributeLookupService` + 3 abas em `PokedexFiltersPanelComponent`). | Concluido |
| **ENT-18** | Matriz Defensiva Explicita (`MEL-10`) | Extraido `pokedex-defense-matrix.util.ts` com rotulos explicitos em portugues (`Fraco contra (4x)`, `Fraco contra (2x)`, `Forte contra (0.5x)`, `Forte contra (0.25x)` e `Imune a (0x)`) na aba Stats (`VisorStatsTabComponent`) e alinhamento semantico no Comparador 1v1 (`Fraco contra (4x/2x)`, `Forte contra (0.5x/0.25x)`, `Imune a (0x)` em `PokedexComparePanelComponent`), com layout responsivo sem quebra em Visor/Holograma e cobertura em `pokedex-visor-tabs.spec.ts` e `pokedex-filters-compare.spec.ts`. | Concluido |
| **ENT-19** | Atlas das Regioes Unificado na Pokedex (`RegionsAtlasPanelComponent`) | Removido o modulo isolado `Museu` de `PLATFORM_MODULES` e a pagina autonoma `MuseumPageComponent`, convertendo `/museu` em redirecionamento para `/pokedex?mode=enciclopedia&cat=region`; unificado o design da linha do tempo historica das 9 geracoes (`1996–2022`) e do dossie vivo (`MuseumRegionInspectorComponent` + *version groups* e contadores da Enciclopédia) dentro de `Enciclopedia -> Regioes & Historia` com navegacao interna direta para Ficha, Holocron 3D, Pokedexes e Localizacoes e atalho `Atlas das Regiões` no visor vazio (`#btn-empty-regioes`). | Concluido |
| **ENT-20** | Separação Pokédex × Jogo (`MEL-12`) | Extraído o núcleo de jogo para o repositório próprio [`covenant`](../../covenant/README.md) e removidos `apps/mcp`, `CharactersModule`, `DevkitAgentModule`, `@babylonjs/havok`, `under-construction` (`/personagem`, `/devkit`, `/mundo`, `/arcade`, `/arena`) e `scripts/blender/*` deste repositório, com migração Prisma `20261201180000_remove_game_modules`. | Concluido |
| **ENT-21** | Escopo Pokédex-Only & Lab de Testes | Arquivados docs residuais de jogo e marketing no `covenant`; removidos MinIO/S3 (`@aws-sdk/client-s3`, `pgsty/silo`), stack OTel/Sentry/Grafana/Prometheus/Loki/Tempo/Datadog, rotas `/telemetry/*` e colunas/tabelas fantasmas na migração `20261201200000_simplify_pokedex_only_schema`; mantidos Pokédex 3D completa + experimentos de Auth/Redis/Kafka e atualizado o `README.md` como laboratório experimental sem fins de produto. | Concluido |

---

## 3. Template para Registrar Novas Melhorias ou Feats Ruims

Copie o bloco abaixo para adicionar novos itens no topo da secao 1:

```markdown
| **MEL-XX** | **P0/P1** | Modulo | **Titulo curto:** o que esta ruim hoje e o comportamento esperado. | Criterio objetivo para considerar resolvido. |
```
