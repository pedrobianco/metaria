# SDD-13 — Estrutura do repositório e ordem de execução

## Monorepo

```
metaria/
├─ package.json                 npm workspaces
├─ tsconfig.base.json
├─ vitest.config.ts
├─ CHANGELOG.md                 SDD-15
├─ electron-builder.yml         SDD-14
├─ .github/workflows/
│  ├─ ci.yml                    SDD-15 — portão de qualidade
│  └─ release.yml               SDD-15 — tag v* → GitHub Release
├─ build/                       icon.ico e recursos do instalador
├─ dist/                        os .exe gerados (fora do git)
├─ docs/                        estudo (01–12) e specs (sdd/)
├─ data/                        índice de aeroportos gerado (embarcado no .exe)
├─ fixtures/
│  ├─ cases/                    50 casos obrigatórios
│  ├─ corpus/                   corpus real congelado
│  └─ providers/                respostas gravadas
├─ scripts/
│  ├─ build-airport-index.ts
│  ├─ fetch-corpus.ts
│  └─ check-traceability.ts
└─ packages/
   ├─ core/        SDD-01…07   parser + enrichment + regras — PURO, 0 deps
   ├─ airports/    SDD-08      diretório e resolver
   ├─ gateway/     SDD-09      provedores, cache, resiliência
   ├─ viewmodel/   SDD-11      NormalizedObservation → WeatherViewModel
   ├─ desktop/     SDD-10      Electron
   │  ├─ src/main/             processo principal (Node)
   │  ├─ src/preload/          ponte contextBridge
   │  └─ src/shared/           contrato IPC tipado
   └─ web/         SDD-11      React (renderer)
```

- `RNF-REP-1` `core`, `airports`, `gateway` e `viewmodel` **não podem** importar `desktop` nem `web`. `web` **não pode** importar `gateway`, `core` nem `viewmodel` — só os tipos de `desktop/src/shared`. Verificado por regra de lint de dependências no CI.
- `RNF-REP-2` `core` tem `"dependencies": {}` — verificado por teste.
- `RNF-REP-3` TypeScript em `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.
- `RNF-REP-6` `electron` e `electron-builder` são `devDependencies` da raiz; nenhum pacote de domínio depende deles.

## Ordem de execução

| Fase | Specs | Entrega | Portão de saída |
|---|---|---|---|
| **F0** | SDD-00, 13, 15 | Monorepo, CI de qualidade, `core` vazio, casca Electron abrindo uma janela | CI verde; `check-traceability` roda; `npm run dev` abre a janela |
| **F1** | SDD-01, 02 | Tipos, normalização, tokenizer | `CA-MOD-*`, `CA-NRM-*`, `CA-TOK-*` |
| **F2** | SDD-03 | Motor de leitores | `CA-ENG-1..3` |
| **F3** | SDD-04 | Todos os leitores de grupo | 50 casos passando; `CA-RDR-*` |
| **F4** | SDD-05, 12 | Validação + corpus + propriedades + fuzzing | 0 exceções em 50k; cobertura ≥ 95 % |
| **F5** | SDD-08 | Diretório e resolver | `CA-APT-1..6` |
| **F6** | SDD-06 | Enrichment e componentes de vento | `CA-ENR-1..6` |
| **F7** | SDD-07 | Regras de destaque | `CA-HL-1..3` |
| **F8** | SDD-09 | Gateway | `CA-GW-1..5` |
| **F9** | SDD-10 | Processo principal, preload e IPC | `CA-IPC-1..7` |
| **F10** | SDD-11 | ViewModel e interface (renderer) | `CA-VM-*`, `CA-UI-1..3` |
| **F11** | SDD-14, 15 | Empacotamento — os dois `.exe` — e o workflow de release | `CA-PKG-1..6`, `CA-REL-1..5` |

**F1 a F4 são o parser** — o núcleo do projeto e a fase que não pode ser apressada. Nada depois começa antes de F4 fechar.

## Definição de pronto

Uma fase só fecha quando: todos os `CA-*` da fase passam; todo `RF-*` da fase tem teste que nomeia o ID; cobertura dentro da meta; `check-traceability` verde; e nenhum `TODO` sem issue vinculada.

## Convenções

- `RNF-REP-4` Commits em português, no imperativo, referenciando ao menos um ID: `parser: aceita RVR variável (RF-RDR-15)`.
- `RNF-REP-5` Mudança de requisito altera o SDD **antes** do código. Spec desatualizada é bug.
