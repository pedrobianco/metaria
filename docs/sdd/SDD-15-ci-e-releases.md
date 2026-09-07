# SDD-15 — Integração contínua e releases

Plataforma: **GitHub Actions**. Repositório: `pedrobianco/metaria`.

Dois workflows, com papéis distintos:

| Arquivo | Dispara em | Papel |
|---|---|---|
| `.github/workflows/ci.yml` | `push` e `pull_request` | Portão de qualidade. Não gera artefato. |
| `.github/workflows/release.yml` | tag `v*` | Constrói os `.exe` e publica a Release. |

---

## 1. Workflow de CI

- `RF-CI-1` Roda em `ubuntu-latest` para as fases F0–F10 (o `core` é puro; não precisa de Windows) e passa a incluir `windows-latest` a partir de F11, quando o empacotamento entra.
- `RF-CI-2` Passos, em ordem: `actions/checkout` → `actions/setup-node` (Node 24, `cache: npm`) → `npm ci` → `npm run typecheck` → `npm run coverage`.
  > **Por que Node 24 e não 20:** o repositório executa `.ts` direto (`node scripts/*.ts`, `electron packages/desktop/src/main/index.ts`), apoiado no apaga-tipos nativo do Node. O Node 20 não tem isso e falha com `ERR_UNKNOWN_FILE_EXTENSION` — a versão do CI precisa acompanhar a decisão de arquitetura. Ver `RNF-CI-3`.
- `RF-CI-3` **Portões que reprovam o build** (SDD-12):
  - qualquer teste falhando;
  - cobertura abaixo dos limiares de `vitest.config.ts`;
  - erro de tipo em `strict` + `exactOptionalPropertyTypes`;
  - a partir de F4: exceção em modo LENIENT sobre o corpus, ou mais de 0,5 % de tokens não reconhecidos;
  - a partir de F1: `scripts/check-traceability.ts` acusando `RF-*` sem teste que nomeie o ID (`RF-TST-3`).
- `RF-CI-4` `concurrency` por ref, com `cancel-in-progress: true` — um push novo cancela o anterior.
- `RF-CI-5` Permissões mínimas: `contents: read`.
- `RNF-CI-1` O CI **não acessa a rede** além do registro npm. Nenhum teste chama provedor de METAR (`RNF-TST-1`).
- `RNF-CI-2` Duração alvo: menos de 3 minutos.
- `RNF-CI-3` A versão do Node no CI e no release **não pode ser menor** que a declarada em `engines` do `package.json`, que por sua vez precisa suportar o apaga-tipos nativo sem *flag* — o repositório roda `.ts` direto.

### Proteção de branch (recomendada, configurada na interface do GitHub)

- `RF-CI-6` `main` exige o check de CI verde antes do merge.
- `RF-CI-7` Sem force-push em `main` depois que o repositório for público.

---

## 2. Versionamento

- `RF-REL-1` **SemVer.** `package.json` é a fonte única da versão; a tag é `v<versão>` (`v0.2.0`).
- `RF-REL-2` Enquanto a v1 não sai, o projeto fica em `0.x`: `0.MINOR.PATCH`, em que `MINOR` sobe a cada fase concluída do SDD-13.
- `RF-REL-3` `CHANGELOG.md` na raiz, no formato *Keep a Changelog*, com as seções `Adicionado`, `Alterado`, `Corrigido`, `Removido`. Escrito à mão — a lista de commits não é changelog.
- `RF-REL-4` O changelog registra a fase concluída e os IDs de requisito entregues, para amarrar a release ao SDD.

### Ritual de release

```bash
# 1. changelog e versão
npm version minor --no-git-tag-version    # atualiza package.json
# editar CHANGELOG.md movendo "Não lançado" para a nova versão

# 2. commit e tag
git commit -am "release: v0.2.0 — F5 diretório de aeroportos"
git tag -a v0.2.0 -m "v0.2.0"
git push origin main --follow-tags
```

- `RF-REL-5` A tag é **anotada** (`-a`), nunca leve.
- `RF-REL-6` A versão da tag precisa bater com a de `package.json`; o workflow verifica e falha se divergirem.

---

## 3. Workflow de release

Dispara em `push` de tag `v*`.

- `RF-REL-7` Roda em `windows-latest` — o alvo é `.exe` (SDD-14).
- `RF-REL-8` Ordem: confere tag × `package.json` → `npm ci` → `npm run typecheck` → `npm test` → **`npm run build-airport-index`** → `npm run build:win` → confere tamanho → checksums → notas → publica a Release.
  > O índice de aeroportos (`data/airports.index.json`) é gitignorado e vai embarcado como `extraResources` (`RF-PKG-5`): num checkout limpo ele não existe, então o job **precisa** gerá-lo antes de empacotar, senão o `.exe` sai sem índice e não resolve aeroporto nenhum. Este é o único passo que acessa a rede fora do registro npm — `RNF-CI-1` restringe o workflow de qualidade (§1), não o de release, que por definição precisa da fonte do OurAirports para produzir o artefato.
- `RF-REL-9` **A suíte roda de novo na release.** Uma tag não confia no CI do commit: o build que vai para o usuário é validado no mesmo job que o produz.
- `RF-REL-10` Artefatos anexados (SDD-14):
  - `Metaria-Setup-<versão>.exe` (instalador NSIS)
  - `Metaria-<versão>-portable.exe` (portátil)
  - `SHA256SUMS.txt` com o digest dos dois
- `RF-REL-11` O corpo da Release traz: a seção correspondente do `CHANGELOG.md`, os checksums, e o **aviso do SmartScreen** (`DEC-7`, `RF-PKG-8`) — que o executável não é assinado e o Windows vai alertar na primeira execução.
- `RF-REL-12` Tag contendo `-rc`, `-beta` ou `-alpha` publica como **pre-release**; as demais como release normal.
- `RF-REL-13` A Release é **publicada automaticamente** quando o job passa. O que protege a publicação não é revisão humana, e sim os portões do próprio job: `npm test` (`RF-REL-9`), a conferência de tamanho (`RNF-PKG-2`) e a checagem de que os três artefatos e as notas existem antes de publicar (`RF-REL-10`) — build quebrado reprova o job em vez de expor release vazia.
  > Até 06/09/2026 a release nascia como rascunho, para o autor conferir à mão. Trocado depois que o workflow rodou inteiro pela primeira vez e os portões acima passaram a existir: o rascunho era a rede de segurança enquanto o pipeline não tinha nenhuma. O aviso do SmartScreen no corpo (`RF-REL-11`) continua sendo o que informa o usuário sobre o executável não assinado (`DEC-7`).
- `RF-REL-14` Permissões: `contents: write` **apenas** no job de release. O `GITHUB_TOKEN` padrão basta; nenhum PAT.
- `RNF-REL-1` Nenhum segredo no repositório. Quando houver certificado (`RF-PKG-9`), entra como *secret* do GitHub e é injetado por variável de ambiente.
- `RNF-REL-2` `RNF-PKG-2` é verificado no job: instalador ≤ 150 MB, app instalado ≤ 400 MB.

### Esqueleto do workflow

```yaml
# .github/workflows/release.yml — entra na F11 (SDD-13)
name: release
on:
  push:
    tags: ['v*']
permissions:
  contents: write
jobs:
  build:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: npm }        # RNF-CI-3
      - name: Confere tag contra package.json      # RF-REL-6
        shell: bash
        run: |
          tag="${GITHUB_REF_NAME#v}"
          pkg="$(node -p "require('./package.json').version")"
          [ "$tag" = "$pkg" ] || { echo "tag $tag != package.json $pkg"; exit 1; }
      - run: npm ci
      - run: npm run typecheck
      - run: npm test                               # RF-REL-9
      - run: npm run build:win
      - run: npm run check-package-size             # RNF-PKG-2 / RNF-REL-2
      - name: Checksums                             # RF-REL-10
        shell: bash
        run: cd dist && sha256sum *.exe > SHA256SUMS.txt
      - name: Monta as notas da release             # RF-REL-11
        shell: bash
        run: npm run build-release-notes -- "${GITHUB_REF_NAME#v}" dist/SHA256SUMS.txt release-notes.md
      - uses: softprops/action-gh-release@v2
        with:
          draft: false                              # RF-REL-13
          prerelease: ${{ contains(github.ref_name, '-rc') || contains(github.ref_name, '-beta') }}
          body_path: release-notes.md                # RF-REL-11
          files: |
            dist/Metaria-Setup-*.exe
            dist/Metaria-*-portable.exe
            dist/SHA256SUMS.txt
```

---

## 4. Aviso de versão nova no app

Fecha `RF-PKG-10` (`DEC-8`: o app avisa, não atualiza sozinho).

- `RF-REL-15` O processo principal consulta `https://api.github.com/repos/pedrobianco/metaria/releases/latest` e compara `tag_name` com a versão local.
- `RF-REL-16` Consulta **no máximo uma vez por dia**, sem autenticação, e falha em silêncio: sem rede, o app não exibe nada e não registra erro visível.
- `RF-REL-17` Havendo versão nova, a interface mostra um aviso discreto com link para `html_url` da release, aberto no navegador do sistema (`RNF-IPC-5`). **Nada é baixado nem instalado.**
- `RF-REL-18` Pre-releases são ignoradas (o endpoint `/releases/latest` já as exclui).

### Atualização assistida (`DEC-8`)

Nada acontece sozinho: o botão só aparece quando há versão nova, e cada passo é do usuário.

- `RF-REL-19` O aviso traz um botão que **baixa o instalador** (`Metaria-Setup-<versão>.exe`) da release, no diretório de downloads do usuário. O renderer não escolhe URL nenhuma: ele chama `update:download` sem argumento e o processo principal usa a release que ele mesmo já verificou (`RF-REL-15`) — o renderer nunca consegue pedir o download de um endereço arbitrário.
- `RF-REL-20` Antes de abrir, o instalador é conferido: baixa o `SHA256SUMS.txt` da **mesma release** e compara o SHA-256 do arquivo. Divergiu, o arquivo é descartado e o usuário vê o erro.
  > Isso é **integridade, não autenticidade**: protege contra download corrompido ou truncado, não contra uma release comprometida. A autenticidade continua sendo o HTTPS ao GitHub enquanto não houver assinatura (`DEC-7`).
- `RF-REL-21` Verificado, o app abre o instalador e se fecha, para o NSIS poder substituir os arquivos. Quem confirma a instalação é o usuário, na interface do próprio instalador.
- `RF-REL-22` Falha em qualquer etapa (rede, hash, disco) é mostrada na interface e **não derruba o app** — o usuário continua com o informe na tela e pode usar o link para baixar à mão.
- `RNF-REL-3` O download roda no processo principal (`DEC-6`), com o mesmo `fetch` injetável do resto (`RNF-TST-1`): nenhum teste baixa nada de verdade.

---

## 5. Critérios de aceitação

- `CA-CI-1` Um PR com teste quebrado tem o check vermelho e não pode ser mesclado.
- `CA-CI-2` Um PR que baixe a cobertura abaixo do limiar tem o check vermelho.
- `CA-CI-3` Um `RF-*` novo na spec sem teste que nomeie o ID reprova o CI.
- `CA-REL-1` `git push origin v0.2.0` produz uma Release em rascunho com os dois `.exe` e o `SHA256SUMS.txt`.
- `CA-REL-2` Tag divergente de `package.json` falha o workflow antes de compilar.
- `CA-REL-3` Tag `v0.3.0-rc.1` é publicada como pre-release.
- `CA-REL-4` O corpo da Release contém a seção do changelog e o aviso do SmartScreen.
- `CA-REL-5` Com o app numa versão anterior à última release, o aviso aparece; sem rede, não aparece nada e nenhum erro é mostrado.
