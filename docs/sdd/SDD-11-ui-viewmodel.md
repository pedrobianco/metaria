# SDD-11 — ViewModel e interface

Pacotes `@metar/viewmodel` (puro, roda no **processo principal**) e `@metar/web` (React, roda no **renderer**).

> `DEC-1` **Sem perfis de aeronave.** Um único ViewModel, um único layout. Nenhum seletor de aeronave.
> `DEC-5` **Aplicação de desktop.** O renderer consome `window.metar` (SDD-10), nunca `fetch`.

## ViewModel

```ts
export interface WeatherViewModel {
  header: { icao: string; name: string; city?: string; country: string;
            observedLabel: string; ageLabel: string; stale: boolean;
            badges: ('AUTO'|'COR'|'SPECI'|'NIL')[]; raw: string };
  highlights: { id: string; severity: Severity; icon: string; text: string }[];
  blocks: Block[];
  runway: RunwayPanel | null;
  decoded: { token: string; explanation: string }[];
  attribution: string[];
  disclaimer: string;
}

export type Block =
  | { id:'WIND';        title:string; primary:string; secondary?:string; note?:string }
  | { id:'VISIBILITY';  title:string; primary:string; secondary?:string; note?:string }
  | { id:'CEILING';     title:string; primary:string; layers:string[] }
  | { id:'TEMPERATURE'; title:string; primary:string; secondary?:string }
  | { id:'HUMIDITY';    title:string; primary:string; note:string }
  | { id:'PRESSURE';    title:string; primary:string; secondary:string }
  | { id:'WEATHER';     title:string; items:string[] }
  | { id:'SUPPLEMENTARY'; title:string; items:string[] }
  | { id:'TREND';       title:string; items:string[] };
```

- `RF-VM-1` Ordem fixa dos blocos: `WIND · VISIBILITY · CEILING · WEATHER · TEMPERATURE · HUMIDITY · PRESSURE · SUPPLEMENTARY · TREND`.
- `RF-VM-2` Bloco sem dado **não é renderizado** — nunca um card vazio.
- `RF-VM-3` Campo `UNKNOWN` vira texto explícito: `BKN///` ⇒ *"nublado, altura da base não determinada"*. Nunca em branco. `RNF-GEN-3`
- `RF-VM-4` Todo valor derivado leva marcação: *"29.99 inHg (convertido)"*, *"~68 % (aproximado)"*. `RNF-GEN-4`
- `RF-VM-5` `decoded` traz uma linha por token do informe, incluindo os não reconhecidos, rotulados como tal.
- `RF-VM-6` `disclaimer` é constante e sempre presente. `RNF-GEN-6`
- `RNF-VM-1` O ViewModel é serializável e **não** contém funções nem referências ao `NormalizedObservation`. A UI nunca importa o modelo de domínio.

## Interface

| ID | Requisito |
|---|---|
| `RF-UI-1` | Busca única aceitando ICAO, IATA, nome ou cidade; com `ambiguous`, mostra lista de desambiguação (ICAO · nome · cidade · país). |
| `RF-UI-2` | Seletor de pista, com sugestão do melhor componente de proa **rotulada como sugestão**. |
| `RF-UI-3` | Estado da sessão (último aeroporto e pista) persistido em `settings.json` e restaurado na abertura — substitui o estado em URL do desenho web. |
| `RF-UI-4` | METAR bruto sempre a um clique, com botão "copiar". |
| `RF-UI-5` | Idade do informe sempre visível; destaque acima de 75 min. |
| `RF-UI-6` | Painel de pista com diagrama, proa/cauda e cruzado com lado, linha separada para rajada e faixa para vento variável. |
| `RF-UI-7` | Indicador permanente de conectividade e de origem do dado (provedor ou cache), nunca em popup. `RF-IPC-11` |
| `RF-UI-8` | Tela de **Configurações**: idioma, tema, chave da REDEMET, limiar de vento cruzado, aeroporto inicial. Escreve via `settings:set`. |
| `RF-UI-9` | Tela **Sobre**: versão, data do build, data do índice de aeroportos, atribuições e aviso de escopo. `RF-PKG-13` |
| `RF-UI-10` | Botão de atualizar o informe manualmente, respeitando o cache de 60 s. |
| `RNF-UI-1` | pt-BR padrão, en/es/pt-PT disponíveis; nenhuma string embutida no componente **nem no ViewModel** — `buildViewModel` recebe `locale` e monta todo o texto a partir de `viewmodel/strings.ts` (`RNF-GEN-7`). Trocar o idioma recarrega o informe, porque o conteúdo é montado no processo principal. |
| `RNF-UI-2` | Destaques com ícone **e** texto; contraste AA; navegação por teclado; foco visível. |
| `RNF-UI-3` | Quatro estados distintos na tela: aeroporto não encontrado · sem METAR · provedores indisponíveis (dado antigo) · **offline**. |
| `RNF-UI-4` | Tema claro e escuro, com opção "seguir o sistema" via `nativeTheme`. |
| `RNF-UI-5` | Todos os assets (fontes, ícones) são **locais**. Nenhuma referência a CDN — a CSP do renderer bloqueia. `RNF-IPC-4` |
| `RNF-UI-6` | Atalhos de teclado: `Ctrl+L` foca a busca, `F5` atualiza o informe, `Ctrl+,` abre Configurações. |

## Critérios de aceitação

- `CA-VM-1` `METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016` produz blocos `WIND`, `VISIBILITY`, `CEILING`, `TEMPERATURE`, `HUMIDITY`, `PRESSURE` — e **nenhum** bloco `WEATHER`.
- `CA-VM-2` Teste de catálogo: nenhuma string de interface contém termos de aptidão operacional. `CA-HL-1`
- `CA-VM-3` `decoded.length === tokens.length` para qualquer informe.
- `CA-UI-1` E2E no app empacotado: buscar "Campinas" → escolher SBKP → trocar de pista → os componentes de vento mudam.
- `CA-UI-2` Fechar e reabrir o app restaura o último aeroporto e pista.
- `CA-UI-3` Com a máquina offline, a tela mostra o estado offline e o dado em cache com a idade — sem tela de erro em branco.
