# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).
Versionamento conforme [SemVer](https://semver.org/lang/pt-BR/). Ver [SDD-15](docs/sdd/SDD-15-ci-e-releases.md).

Cada entrada registra a fase do [SDD-13](docs/sdd/SDD-13-repositorio-e-execucao.md) concluída e os requisitos entregues.

## [0.2.3] — 2026-09-06

### Adicionado

- **Botão de atualizar** no aviso de versão nova (`RF-REL-19..22`). Baixa o instalador da release, confere o SHA-256 contra o `SHA256SUMS.txt` da mesma release, abre o instalador e fecha o app. Continua sem nada automático: o download parte de clique (`DEC-8`, revisado na spec). Falhando, mostra o erro e mantém o link para baixar à mão.
  > É integridade, não autenticidade: pega download corrompido, não release comprometida. Enquanto não houver assinatura de código (`DEC-7`), a autenticidade vem do HTTPS ao GitHub.

### Alterado

- A lista fechada de canais IPC (`RF-IPC-2`) foi de 6 para 7 métodos, com `update:download` — **sem argumento** de propósito, para o renderer não conseguir pedir download de endereço arbitrário. `CA-IPC-1` acompanhou.

## [0.2.2] — 2026-09-06

### Corrigido

- **Idioma pela metade.** Escolher inglês (ou espanhol) traduzia só a casca — botões, Configurações, Sobre — enquanto todo o conteúdo do informe continuava em português: títulos de bloco, fenômenos, nuvens, destaques, explicação de cada token, painel de pista, atribuição e disclaimer. O idioma nunca chegava ao ViewModel, montado no processo principal. Agora `services.getReport` repassa `settings.language`, e os textos saem de tabelas de tradução (`core/highlights/strings.ts`, `viewmodel/strings.ts`) nos 4 idiomas (`RNF-GEN-7`, `RNF-HL-3`). Trocar de idioma recarrega o informe.
- `Locale` era declarado em três lugares independentes (core, desktop/shared, web); agora o `core` é a fonte única e os outros reexportam.
- `CA-HL-1` (proibição de linguagem de aptidão operacional) só varria o português — passou a cobrir os quatro idiomas.

### Alterado

- A GitHub Release passa a ser **publicada automaticamente** quando o job passa, em vez de nascer como rascunho (`RF-REL-13`). Quem protege a publicação são os portões do próprio job: suíte de testes (`RF-REL-9`), conferência de tamanho (`RNF-PKG-2`) e checagem de que os três artefatos e as notas existem antes de publicar (`RF-REL-10`).

### Corrigido

- Release sem binário para anexar agora reprova o job em vez de publicar uma release vazia (`RF-REL-10`, `fail_on_unmatched_files`).

## [0.2.0] — 2026-09-06

Fases **F4 a F11** concluídas: parser validado sobre corpus real, diretório de aeroportos, enrichment, destaques, gateway de provedores, processo principal com IPC, interface e empacotamento `.exe` com workflow de release.

### Adicionado

- **F5** — `@metar/airports`: índice gerado por `scripts/build-airport-index.ts` (OurAirports, ~29.600 aeroportos, ~27.800 pistas) e resolver (`RF-APT-1..13`) com busca exata, por igualdade, prefixo e similaridade por trigramas com índice invertido.
- **F6** — `packages/core/src/enrich/`: derivações (teto, umidade, pressão, altitude-densidade, categoria de voo) e componentes de vento por pista, incluindo VRB, rajada e variação de direção (`RF-ENR-1..20`).
- **F7** — `packages/core/src/highlights/`: motor de regras de destaque (18 regras + composição, `RF-HL-1..21`), com teste de catálogo proibindo linguagem de aptidão operacional (`CA-HL-1`).
- **F8** — `@metar/gateway`: cadeia AWC → REDEMET → tgftp com cache em duas camadas, *circuit breaker*, *token bucket*, coalescência de requisições e retry (`RF-GW-1..8`, `RNF-GW-1..9`); testado só com respostas gravadas.
- **F9** — `@metar/desktop`: processo principal com segurança de janela (`contextIsolation`, `sandbox`, CSP), os 6 canais IPC (`RF-IPC-1..14`), settings e window-state com escrita atômica.
- **F10** — `@metar/viewmodel` (ViewModel, decodificação de tokens, painel de pista) e `@metar/web` (React/Vite) — UI verificada rodando ao vivo.
- **F11** — `electron-builder.yml`, `release.yml`, `npm run build:win`: instalador NSIS e portátil (`RF-PKG-1`, `RF-PKG-2`), ícone próprio (`RF-PKG-7`), índice de aeroportos embarcado (`RF-PKG-5`), conferência de tamanho no release (`RNF-PKG-2`) e corpo da Release com changelog, checksums e aviso do SmartScreen (`RF-REL-11`). Build real: instalador 107,9 MB, portátil 107,5 MB, instalado 377,0 MB.
- **Rastreabilidade de F9–F11 fechada** — os 70 requisitos que faltavam citar o ID no título do teste foram fechados; 0 faltando, 9 adiados com motivo (`npm run check-traceability`). No caminho, 6 lacunas reais de comportamento foram encontradas e corrigidas (não eram só bookkeeping): estado da sessão (`RF-UI-3`, com um bug de carregamento duplicado corrigido), tema nativo do Electron (`RNF-UI-4`), ícone próprio (`RF-PKG-7`, com o logo enviado pelo usuário — placeholder, marca ainda não validada formalmente), aviso de versão nova (`RF-REL-15..18`), corpo da GitHub Release com changelog/checksums/aviso do SmartScreen (`RF-REL-11`) e ícone nos destaques (`RNF-UI-2`).
- **Cache L2 do gateway**: teste que comparava contra o relógio real corrigido (falhava sozinho depois de ~6h, sem relação com bug de produção).
- **Limiar de cobertura recalibrado por pacote** (core linhas ≥95%, demais ≥80% — o que o SDD-12 realmente pede, confirmado que o Vitest 4 aplica limiares por glob corretamente) e `fixtures/airports/test-index.json` criado para os testes de `airports`/`services` pararem de depender do índice real (gitignorado) e rodarem de verdade no CI.
- 427 testes no total.

### Corrigido

- **CI verde de ponta a ponta.** Quatro problemas empilhados, cada um escondendo o próximo (o Actions para no primeiro passo que falha): teste do cache L2 que comparava contra o relógio real; limiar de cobertura mais estrito que o SDD-12; os 70 requisitos de rastreabilidade; e o CI rodando Node 20, que não executa `.ts` (`RNF-CI-3` — agora Node 24, com teste amarrando a versão ao piso de `engines`).
- **Release que não teria funcionado.** Validado rodando `build:win` de verdade antes de cortar a tag: o índice de aeroportos não era gerado no job (`.exe` sairia sem índice, `RF-PKG-5`); os artefatos saíam com os nomes padrão do electron-builder, com espaços, que não casam com os globs que publicam a release (`RF-PKG-1`, `RF-PKG-2`); e o script de tamanho estourava por não criar `fixtures/packaging/`.

- **F4 fechada** — `scripts/fetch-corpus.ts` (`RF-TST-1`, corpus real de 8.193 METAR/SPECI únicos) e `scripts/check-traceability.ts` (`RF-TST-3`/`RF-TST-4`, gate por prefixo de módulo, publicado como artefato do CI). 21 testes novos: gate do corpus real (`packages/core/test/corpus.test.ts`), requisitos de processo/CI verificáveis por arquivo (`packages/core/test/meta.test.ts`), e as lacunas de rastreabilidade que sobraram em F1–F3 (`RF-ENG-3`, `RF-ENG-6`, `RF-RDR-27`, `RF-VAL-1`, `RF-VAL-13` completo). 167 testes no total.

- **SDD-15** — spec de integração contínua e releases: portões de qualidade, versionamento, ritual de tag e publicação no GitHub (`RF-CI-1..7`, `RF-REL-1..18`).
- Workflow `ci.yml` com verificação de tipos, testes e limiares de cobertura.
- `CHANGELOG.md`.

## [0.1.0] — 2026-09-05

Fases **F0 a F3** concluídas. Parser METAR implementado; sem interface ainda.

### Adicionado

- Pesquisa técnica (`docs/01`–`12`): especificação do METAR pela ICA 105-16 (DECEA/COMAER, 2017), estudo dos Airbus A320/A350/A380, arquitetura, fontes de dados testadas ao vivo e roadmap.
- Specs `SDD-00` a `SDD-14`, fonte de verdade da implementação, com requisitos identificados e rastreabilidade obrigatória.
- `@metar/core`: parser METAR puro, sem dependências de runtime.
  - Modelo com três estados por campo — presente, ausente e desconhecido (`RF-MOD-1`, `RF-MOD-7`).
  - Normalização e tokenizer (`RF-NRM-1..7`, `RF-TOK-1..4`).
  - Motor de leitores com índice monotônico (`RF-ENG-1..11`).
  - Os 22 leitores de grupo (`RF-RDR-1..37`).
  - Validação da Tabela 4678 e coerência entre grupos (`RF-VAL-1..23`).
- 146 testes; cobertura de linhas 99,6 % e de ramos 89,5 %; nenhuma exceção em modo LENIENT.

### Decisões

- `DEC-1` Perfis de aeronave fora do escopo.
- `DEC-5` Aplicação de desktop com Electron, sem servidor HTTP.
- `DEC-7` v1 sem assinatura digital.
- `DEC-8` Sem auto-update; apenas aviso de versão nova.
