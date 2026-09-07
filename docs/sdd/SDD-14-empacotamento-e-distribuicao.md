# SDD-14 — Empacotamento e distribuição (.exe)

Alvo: **Windows 10/11 x64**. Ferramenta: `electron-builder`.

## Artefatos

| ID | Artefato | Formato | Uso |
|---|---|---|---|
| `RF-PKG-1` | `Metaria-Setup-{version}.exe` | NSIS | Instalador com atalhos e desinstalador |
| `RF-PKG-2` | `Metaria-{version}-portable.exe` | portable | Executável único, sem instalação, roda de pendrive |

- `RF-PKG-3` O portable grava estado em `%APPDATA%` como o instalado — mesmo `userData`, sem diferença de comportamento.
- `RF-PKG-4` Saída em `dist/`, ignorada pelo git.

## Configuração

```jsonc
// electron-builder.yml
appId: "com.pedrobianco.metaria"
productName: "Metaria"
directories: { output: "dist", buildResources: "build" }
files: ["packages/desktop/out/**", "packages/web/dist/**", "package.json"]
extraResources: [{ from: "data/airports.index.json", to: "data/airports.index.json" }]
win:
  target: [{ target: "nsis", arch: ["x64"] }, { target: "portable", arch: ["x64"] }]
  icon: "build/icon.ico"
nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true
  perMachine: false          # instala por usuário, não pede UAC
  createDesktopShortcut: true
```

| ID | Requisito |
|---|---|
| `RF-PKG-5` | O índice de aeroportos vai como `extraResources` — o app funciona offline na primeira abertura, sem baixar nada. |
| `RF-PKG-6` | Instalação **por usuário** (`perMachine: false`), sem prompt de UAC. |
| `RF-PKG-7` | Ícone próprio em `.ico` com todos os tamanhos (16 a 256). |
| `RNF-PKG-1` | O build de produção não inclui `devDependencies`, mapas de fonte nem fixtures. |
| `RNF-PKG-2` | Instalador ≤ 150 MB; app instalado ≤ 400 MB. Medido no CI; regressão de 20 % falha o build. |
| `RNF-PKG-3` | Build reprodutível: `npm ci` + `npm run build:win` numa máquina limpa produz os dois artefatos. |

## Assinatura de código — decisão registrada

- `DEC-7` **A v1 sai sem assinatura digital.** Consequência real e conhecida: o SmartScreen do Windows exibirá o aviso *"O Windows protegeu o computador"* na primeira execução, e o usuário precisará clicar em "Mais informações → Executar assim mesmo".
- `RF-PKG-8` Esse comportamento é documentado no README e na tela "Sobre" do app — não se esconde do usuário.
- `RF-PKG-9` Se um certificado EV/OV for adquirido, a assinatura entra via `win.certificateFile`/`certificatePassword` a partir de variáveis de ambiente, **nunca** commitados.

## Atualização

- `DEC-8` **Sem auto-update silencioso.** Nada acontece em segundo plano: sem servidor de distribuição próprio, sem atualização automática, sem substituir binário sozinho. O que existe é atualização **assistida** — o usuário clica, vê o download e o instalador abrir.
  > Revisado em 06/09/2026. Antes era "apenas aviso, não baixa nada". A troca foi decidida depois que o `release.yml` passou a publicar `SHA256SUMS.txt`: dá para conferir a integridade do que se baixa, e o passo manual ("abrir navegador, achar a release, baixar, achar o arquivo, executar") só adicionava atrito sem adicionar segurança. **Não substitui assinatura de código** (`DEC-7`): a autenticidade continua vindo do HTTPS ao GitHub, não do binário.
- `RF-PKG-10` O app compara a própria versão com a última publicada e avisa que há versão nova. O download e a abertura do instalador só acontecem **por ação explícita do usuário** — ver `RF-REL-19..22` (SDD-15 §4).

## Versionamento e release

- `RF-PKG-11` SemVer. A versão do `package.json` é a fonte única; a tela "Sobre" mostra versão, data do build e data de geração do índice de aeroportos.
- `RF-PKG-12` Release por tag `v*`, com artefatos anexados a uma GitHub Release. **O processo completo está em [SDD-15](SDD-15-ci-e-releases.md)**, que também define o CI, o versionamento e o aviso de versão nova.
- `RF-PKG-13` A tela "Sobre" exibe as atribuições obrigatórias: NOAA/AWC, DECEA/REDEMET e OurAirports (domínio público, sem garantia de exatidão), além do aviso de que o software é para consulta e simulação. `RNF-GEN-6`

## Scripts

| Script | Efeito |
|---|---|
| `npm run dev` | Vite no renderer + Electron em watch |
| `npm run build` | Compila `core`, `airports`, `gateway`, `viewmodel`, `desktop`, `web` |
| `npm run build:win` | `build` + `electron-builder --win` → os dois `.exe` |
| `npm run test` | Suíte completa |
| `npm run test:e2e` | Playwright contra o app empacotado |

## Critérios de aceitação

- `CA-PKG-1` `npm run build:win` numa máquina limpa produz `Metaria-Setup-{v}.exe` e `Metaria-{v}-portable.exe`.
- `CA-PKG-2` O instalador conclui sem UAC e cria atalho na área de trabalho.
- `CA-PKG-3` O portable abre e busca "Campinas" **com a máquina desconectada da internet**.
- `CA-PKG-4` Desinstalar remove os arquivos do programa; os dados em `%APPDATA%` só são removidos se o usuário confirmar.
- `CA-PKG-5` Tamanhos dentro de `RNF-PKG-2`, verificados no CI.
- `CA-PKG-6` A tela "Sobre" mostra versão, data do build, data do índice, atribuições e o aviso de escopo.
