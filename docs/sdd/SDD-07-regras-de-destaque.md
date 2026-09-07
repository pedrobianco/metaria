# SDD-07 — Motor de regras de destaque

Arquivo: `core/src/highlights/`. Regras **declarativas** em tabela de dados, nunca `if` espalhado.

```ts
export interface HighlightRule {
  id: string;
  severity: 'INFO' | 'ATENCAO' | 'DESTAQUE';
  category: 'VENTO'|'VISIBILIDADE'|'TETO'|'CONVECCAO'|'PRECIPITACAO'|'PISTA'|'INFORME';
  applies(o: EnrichedObservation): boolean;
  message(o: EnrichedObservation): string;   // chave i18n + parâmetros
  basis: string;                              // item da norma ou "convenção do produto"
}
```

- `RNF-HL-1` Toda regra declara `basis`. Limiar sem base normativa é rotulado como convenção do produto e fica em arquivo de configuração.
- `RNF-HL-2` **Linguagem descritiva apenas.** Proibido qualquer texto que afirme ou negue aptidão operacional, **em todos os idiomas** — o teste de catálogo (`CA-HL-1`) varre os quatro. `RNF-GEN-6`
- `RNF-HL-3` A regra decide *se* aplica e com quais números; o texto vem da tabela do idioma (`highlights/strings.ts`), nunca embutido na regra. `RNF-GEN-7`

## Conjunto v1

| ID | Regra | Gatilho | Severidade | Base |
|---|---|---|---|---|
| `RF-HL-1` | Visibilidade reduzida | `visibilityMeters < 5000` | ATENCAO | ICA 3.2.8.12/13 |
| `RF-HL-2` | Visibilidade muito baixa | `< 1000` ou RVR presente | DESTAQUE | ICA 3.2.8.14 / 3.2.7.1 |
| `RF-HL-3` | Teto baixo | `ceiling.baseFt < 1500` | ATENCAO | convenção (comparável a CAT I) |
| `RF-HL-4` | Nuvem de significado operacional | base < 5000 ft ou CB/TCU | INFO | ICA 3.2.9.1.1.2 NOTA 1 |
| `RF-HL-5` | Trovoada | `TS` ou `VCTS` | DESTAQUE | ICA 3.2.8.8 |
| `RF-HL-6` | Convecção | `hasConvectiveCloud` | ATENCAO | ICA 3.2.9.1.3.1 |
| `RF-HL-7` | Precipitação forte | intensidade `HEAVY` em precipitação | ATENCAO | ICA 3.2.8.4 |
| `RF-HL-8` | Congelante | descritor `FZ` | DESTAQUE | ICA 3.2.8.9 |
| `RF-HL-9` | Rajada | `wind.gust` presente | ATENCAO | ICA 3.2.5.5 |
| `RF-HL-10` | Vento cruzado significativo | `abs(crosswind) ≥ 15 kt` | ATENCAO | convenção, configurável |
| `RF-HL-11` | Vento de cauda | `headwind < 0` | ATENCAO | derivado |
| `RF-HL-12` | Cortante | grupo `WS` | DESTAQUE | ICA 3.2.13.3 |
| `RF-HL-13` | Visibilidade vertical | `verticalVisibilityFt` presente | ATENCAO | ICA 3.2.9.2 |
| `RF-HL-14` | Condições combinadas | ≥ 2 regras ATENCAO ativas | DESTAQUE | composição |
| `RF-HL-15` | Informe antigo | `stale` | INFO | METAR é horário |
| `RF-HL-16` | Informe automático | `automated` | INFO | ICA 3.2.4 |
| `RF-HL-17` | Informe corrigido | `corrected` | INFO | ICA 3.2 NOTA 3 |
| `RF-HL-18` | Dados incompletos | algum campo `UNKNOWN` | INFO | ICA 3.2.4 |

## Ordenação e apresentação

- `RF-HL-19` Ordenar por severidade (DESTAQUE → ATENCAO → INFO), depois pela ordem da tabela.
- `RF-HL-20` Cada destaque carrega ícone **e** texto — nunca só cor.
- `RF-HL-21` Limiares configuráveis ficam em `highlights.config.ts`, versionado, com o valor padrão e a justificativa.

## Critérios de aceitação

- `CA-HL-1` Um teste garante que **nenhuma** mensagem do catálogo contém os termos "seguro", "inseguro", "pode pousar", "não pouse", "permitido", "proibido".
- `CA-HL-2` `+TSRA` com teto de 800 ft dispara `RF-HL-2`? não — dispara `RF-HL-3`, `RF-HL-5`, `RF-HL-7` e, por composição, `RF-HL-14`.
- `CA-HL-3` Cada `RF-HL-n` tem teste positivo e negativo.
