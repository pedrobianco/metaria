# 01 — Estudo técnico do METAR

> Fonte normativa primária deste estudo: **ICA 105-16 "Códigos Meteorológicos"**, DECEA / Comando da Aeronáutica, reedição 2017 (Portaria DECEA nº 27/DGCEA de 20/02/2017, com modificação pela Portaria nº 107/DGCEA de 12/07/2018), seção **3.2 — FM 15-XIV Ext. METAR / FM 16-XIV Ext. SPECI** e **Tabela 4678**. A ICA 105-16 é a transcrição brasileira do código FM 15 da OMM (WMO-No. 306, Manual on Codes) referendado pelo Anexo 3 da OACI. Particularidades norte-americanas (FMH-1 cap. 12) estão marcadas como **[US]**.

---

## 1.1 Forma simbólica oficial

```
METAR|SPECI  [COR]  CCCC  YYGGggZ  [AUTO|NIL]
             dddffGfmfm KT|MPS   [dndndnVdxdxdx]
             VVVV  [VNVNVNVNDV]   [RDRDR/VRVRVRVRi]...
             w'w'...(máx 3)
             NsNsNshshshs... | VVhshshs | NSC | NCD
             ( CAVOK substitui visibilidade + RVR + w'w' + nuvens )
             T'T'/T'dT'd   QPHPHPHPH
             [REw'w'...] [WS RDRDR | WS ALL RWY] [WTsTs/SS' | WTsTs/HHsHsHs]
             [(RDRDR/ERCReReRBRBR)]
             [NOSIG | (BECMG|TEMPO) [FMhhmm] [TLhhmm] [AThhmm] <grupos previstos>]
             [RMK ...]
```

**Regra estrutural crítica** (ICA 105-16, 3.2 NOTA 4): *"Os grupos contêm um número não uniforme de caracteres. Quando um elemento ou fenômeno não ocorre, o grupo correspondente, ou a extensão de um grupo, é omitido do informe."*

→ Consequência de engenharia: **um parser posicional é inviável**. A implementação correta é uma **máquina de estados sobre uma sequência ordenada de leitores de grupo**, cada um opcional e alguns repetíveis.

---

## 1.2 Cabeçalho

| Campo | Regra | Observações |
|---|---|---|
| `METAR` / `SPECI` | Nome do código, no início do informe (3.2.1.1) | Pode estar **ausente** em feeds que já separam por tipo. O parser deve tolerar. |
| `COR` | Informe corrigido (3.2 NOTA 3) | Alguns provedores usam `CCA`/`CCB` no cabeçalho WMO, fora do informe. |
| `CCCC` | Indicador de localidade OACI (3.2.2) | 4 letras. Nem toda estação METAR é aeroporto com código IATA. |
| `YYGGggZ` | Dia do mês + hora UTC + `Z` (3.2.3.1) | **Só há dia, não há mês/ano.** A data completa precisa ser reconstruída (ver 1.14). |
| `AUTO` | Observação totalmente automatizada, sem intervenção humana (3.2.4) | Elementos não observáveis viram **barras**: 4 para visibilidade, 2 para tempo presente, 3 a 6 para nuvens. |
| `NIL` | Informe ausente | Encerra o informe. |

Em SPECI, o grupo de data/hora indica **o momento da mudança** que justificou a emissão (3.2.3.2). Os critérios de emissão de SPECI estão na ICA 105-15, não na 105-16.

---

## 1.3 Vento — `dddffGfmfm KT|MPS` e `dndndnVdxdxdx`

- `ddd` = direção média **verdadeira** (referida ao norte verdadeiro), arredondada para a dezena (3.2.5.1). Norte = `360`; `000` só ocorre em calmaria.
- `ff` = velocidade média dos **10 minutos** precedentes.
- Unidade: `KT` ou `MPS`. `KMH` existe no FM 15 (usado na China). **O Brasil adotou KT** (3.2.5.1 NOTA 2).
- **Calmaria:** `00000KT` (3.2.5.4).
- **`VRB`:** variação total ≥ 60° e < 180° com velocidade < 3 kt; **ou** variação ≥ 180° com qualquer velocidade; **ou** direção indeterminável (3.2.5.2).
- **Grupo de direção variável:** só entra se a variação for ≥ 60° e < 180° **e** a velocidade média ≥ 3 kt; extremos em **sentido horário** (3.2.5.3). Ex.: `220V280`.
- **Rajada `Gfmfm`:** só entra se o pico exceder a média em **≥ 10 kt** (3.2.5.5).
- **≥ 100 kt:** prefixo `P` → `P99KT` (3.2.5.6).
- **Descontinuidade significativa** (3.2.5.1 NOTA 3): mudança sustentada de ≥ 30° na direção com ≥ 10 kt, ou mudança de ≥ 10 kt na velocidade por ≥ 2 min — nesse caso o período de média é reduzido.
- Sensor inoperante: `/////KT`.

**METAR × ATIS — diferença que o produto deve explicitar:** o METAR usa média de **10 min** e pico de **10 min**; ATIS/torre usam média de **2 min**, e a direção falada é **magnética**. (Flight Safety Foundation, *ALAR Briefing Note 8.6 — Wind Information*: *"the wind direction, referenced to true north. ATIS and tower-reported winds are referenced to magnetic north."*)

---

## 1.4 Visibilidade — `VVVV` e `VNVNVNVNDV`

Escala oficial (3.2.6.3), sempre **arredondando para baixo**:

| Faixa | Incremento |
|---|---|
| até 800 m | 50 m |
| 800–5.000 m | 100 m |
| 5.000–9.000 m | 1.000 m |
| ≥ 10 km | codificado `9999` |

- `VVVV` = visibilidade **predominante** — maior valor que cobre ao menos metade do círculo do horizonte ou da superfície do aeródromo. Se não puder ser determinada, `VVVV` traz a **mínima**, sem direção (3.2.6.1).
- `VNVNVNVNDV` = visibilidade **mínima + direção** (N, NE, E, SE, S, SW, W, NW), incluída quando a mínima difere da predominante e é **< 1.500 m**, ou é **< 50 % da predominante e < 5.000 m** (3.2.6.2). Exemplo real: `9999 0400NW` (UUEE).
- **`NDV`** (No Directional Variation), em estações automáticas: `9999NDV`.
- **[US]** Visibilidade em milhas terrestres com sufixo `SM`, incluindo frações e prefixos: `10SM`, `1 1/2SM` (**dois tokens**), `M1/4SM` (*menos de* 1/4).

---

## 1.5 RVR — `RDRDR/VRVRVRVRi`

- Incluído quando visibilidade **ou** RVR < 2.000 m (3.2.7.1).
- Até **4 grupos**, ordenados do **menor (mais restritivo) para o maior** (3.2.7.2).
- Sufixos `L`/`C`/`R` para pistas paralelas (3.2.7.3).
- Tendência `i`: `U` subindo, `D` descendo, `N` sem tendência; **omitida** se indeterminável (3.2.7.4.3). Critério: variação ≥ 100 m entre as médias dos dois blocos de 5 min.
- Fora de faixa: `P` acima do máximo (`P2000`), `M` abaixo do mínimo (`M0050`) (3.2.7.5).
- Escala: 25 m até 400 m; 50 m de 400–800 m; 100 m acima de 800 m (3.2.7.6).
- Variante **variável**: `R24/0600V1000U`.
- **[US]** RVR em pés: `R04R/2000FT`, `R06L/M0600FT`, `R09/P6000FT`.
- Caso especial: `R/SNOCLO`.

---

## 1.6 Tempo presente — `w'w'` (Tabela 4678)

Construção estrita: **[intensidade | proximidade] + [descritor] + [fenômeno(s)]**, nesta ordem (3.2.8.3). Máximo **3 grupos**.

| Col. 1 — Intensidade / Proximidade | Col. 2 — Descritor | Col. 3 — Precipitação | Col. 4 — Obscurecedor | Col. 5 — Outros |
|---|---|---|---|---|
| `-` leve<br>*(sem sinal)* moderada<br>`+` forte<br>`VC` na vizinhança | `MI` baixo<br>`BC` bancos<br>`PR` parcial<br>`DR` flutuante baixo<br>`BL` soprada<br>`SH` pancada(s)<br>`TS` trovoada<br>`FZ` congelante | `DZ` chuvisco<br>`RA` chuva<br>`SN` neve<br>`SG` grãos de neve<br>`PL` pelotas de gelo<br>`GR` granizo (≥ 5 mm)<br>`GS` granizo pequeno / pelotas de neve | `BR` névoa úmida<br>`FG` nevoeiro<br>`FU` fumaça<br>`VA` cinzas vulcânicas<br>`DU` poeira extensa<br>`SA` areia<br>`HZ` névoa seca | `PO` poeira/areia em redemoinhos<br>`SQ` tempestades (squall)<br>`FC` nuvem funil<br>`SS` tempestade de areia<br>`DS` tempestade de poeira |

**Regras de combinação (NOTAS 1–12 da Tabela 4678) — devem virar validações no parser:**

1. Intensidade **apenas** para precipitação, precipitação com pancada/trovoada, tempestade de poeira/areia e nuvem funil (3.2.8.4).
2. **No máximo 1 descritor por grupo** (NOTA 5).
3. `MI`, `BC`, `PR` **só** com `FG` (NOTA 6).
4. `DR` e `BL` **só** com `DU`, `SA`, `SN` (NOTA 7). `DR` = levantado a menos de 2 m do solo; `BL` = 2 m ou mais.
5. `SH` **só** com `RA`, `SN`, `GS`, `GR` (NOTA 9). Com `VC`, não se especifica tipo nem intensidade (3.2.8.7).
6. `TS` isolado (trovoada sem precipitação) **ou** com `RA`, `SN`, `GS`, `GR` (NOTA 10).
7. `FZ` **só** com `FG`, `DZ`, `RA` (NOTA 11).
8. `VC` **só** com `TS`, `DS`, `SS`, `FG`, `FC`, `SH`, `PO`, `BLDU`, `BLSA`, `BLSN`, `VA` (NOTA 12). `VC` = entre **8 km e 16 km** do ponto de referência do aeródromo (3.2.8.10 NOTA 1). `VCTS` é informado mesmo com o CB a mais de 16 km (NOTA 3).
9. Múltiplas precipitações **combinam num único grupo**, predominante primeiro: `+SNRA` (NOTA 2). Fenômenos de colunas diferentes vão em **grupos separados**: `-DZ FG` (NOTA 3).
10. `UP` (Unknown Precipitation) só em estação automática; combina com `FZ`, `SH`, `TS` (3.2.8.6 NOTA).
11. `//` = tempo presente não observável em estação automática.

**Limiares de visibilidade acoplados ao fenômeno** (úteis para validação cruzada e para a interface):

- `FU`, `HZ`, `DU`, `SA` (exceto `DRSA`): apenas quando a visibilidade caiu a **≤ 5.000 m** por causa do fenômeno (3.2.8.12).
- `BR`: visibilidade de **1.000 m a 5.000 m** (3.2.8.13).
- `FG` sem `MI`/`BC`/`PR`/`VC`: visibilidade **< 1.000 m** (3.2.8.14).
- `MIFG`: visibilidade a 2 m do solo ≥ 1.000 m, mas aparente através da camada < 1.000 m (3.2.8.15).
- `BCFG` / `PRFG`: informados independentemente da visibilidade predominante (3.2.8.17 NOTA 1).
- `SQ`: aumento brusco de ≥ 16 kt atingindo ≥ 22 kt por ≥ 1 min (3.2.8.18).
- `GR` só se granizo ≥ 5 mm; abaixo disso, `GS` (3.2.8.11).
- `FZFG`: todo nevoeiro predominantemente de gotas a < 0 °C, com ou sem deposição de escarcha (3.2.8.9 NOTA 1).

---

## 1.7 Nuvens — `NsNsNshshshs`, `VVhshshs`, `NSC`, `NCD`

| Abreviatura | Cobertura | Oitavos |
|---|---|---|
| `FEW` | poucas | 1–2 |
| `SCT` | esparsas | 3–4 |
| `BKN` | nublado | 5–7 |
| `OVC` | encoberto | 8 |

- Altura da base em **centenas de pés**, incrementos de 100 ft, **até 10.000 ft** (3.2.9.1.5). Acima disso, não se informa.
- **Máximo 3 grupos**, exceto grupos adicionais para convectivas significativas (3.2.9.1.3).
- **Regra de seleção das camadas (3.2.9.1.4)** — essencial para não interpretar mal o informe:
  1. 1º grupo: camada mais baixa, **qualquer** quantidade (FEW/SCT/BKN/OVC);
  2. 2º grupo: próxima camada que cubra **≥ 3/8** (SCT/BKN/OVC);
  3. 3º grupo: próxima camada que cubra **≥ 5/8** (BKN/OVC);
  4. grupos adicionais: `CB` e/ou `TCU` ainda não informados.
  Sempre do nível mais baixo para o mais alto. A quantidade de cada camada é determinada **como se as outras não existissem** (3.2.9.1.2).
- **Tipos informados apenas para convectivas significativas:** `CB` e `TCU` (3.2.9.1.3.1). Nenhum outro tipo de nuvem entra no METAR.
- Camada com CB e TCU de base comum → informa-se **só `CB`**, somando as quantidades (3.2.9.1.7 NOTA).
- **`NSC`** (Nil Significant Cloud): sem nuvem de significado operacional, sem restrição de visibilidade vertical e CAVOK inaplicável (3.2.9.1.1.2).
  - *Nuvem de significado operacional* = base abaixo de **1.500 m (5.000 ft)**; **ou** CB/TCU em qualquer altura; **ou** base abaixo da altitude mínima de setor mais elevada — o maior destes valores.
- **`NCD`** (No Cloud Detected): estação automática que não detectou nuvens (3.2.9.1.1.3).
- **`SKC`** (Sky Clear), usado em alguns Estados; **[US]** `CLR` = sem nuvens abaixo de 12.000 ft em estação automática.
- **Barras:** `///` quando o sistema automático não determina quantidade, altura ou tipo (3.2.9.1.6 e 3.2.9.1.7). Casos reais: `BKN///` (RJTT); `//////CB` quando há trovão mas a base do CB é indeterminável (3.2.9.1.6.1).
- **Visibilidade vertical `VVhshshs`:** céu obscurecido, em centenas de pés, até 2.000 ft. `VV///` quando o sensor falha (3.2.9.2.3).

---

## 1.8 CAVOK (3.2.10)

Substitui **simultaneamente** visibilidade, RVR, tempo presente e nuvens/visibilidade vertical quando ocorrem ao mesmo tempo:

- **a)** visibilidade ≥ **10 km**, sem critério para inclusão de visibilidade mínima;
- **b)** nenhuma nuvem de significado operacional;
- **c)** nenhum fenômeno meteorológico significativo (Tabela 4678).

→ No modelo de dados, CAVOK **não deve ser um booleano isolado**. Deve produzir `visibility = { value: 10000, qualifier: "GREATER_OR_EQUAL", source: "CAVOK" }`, `clouds = []` com `cloudInterpretation: "NO_SIGNIFICANT_CLOUD"` e `weather = []`, preservando a proveniência em cada campo.

---

## 1.9 Temperatura e ponto de orvalho — `T'T'/T'dT'd`

- Arredondados ao grau Celsius inteiro; **0,5 °C arredonda para cima** (3.2.11.2).
- Valores de −9 a +9 recebem zero à esquerda: `09` (3.2.11.3).
- Negativos com prefixo `M`; **`M00` significa −0,5 °C** (3.2.11.4) — armadilha clássica: `M00` ≠ `00`.
- `/////` ou `///` quando indisponível.

---

## 1.10 Pressão — `QPHPHPHPH` e **[US]** `APHPHPHPH`

- QNH **arredondado para o hectopascal inteiro imediatamente inferior**, com prefixo `Q` (3.2.12.1). Ex.: 995,6 hPa → `Q0995`.
- O primeiro dígito após `Q` sendo 0 ou 1 confirma a unidade hPa (3.2.12.3).
- **[US]** `A` + polegadas de mercúrio × 100, truncado: `A2991` = 29,91 inHg.
- Conversão: **1 inHg = 33,8639 hPa**. Como ambas as formas são **truncadas** na codificação, a conversão ida-e-volta **não é reversível**. O modelo deve guardar o valor **como codificado** mais a unidade original e derivar a outra unidade explicitamente marcada como *convertida*.
- `Q////` quando indisponível.

---

## 1.11 Informações suplementares (3.2.13)

| Grupo | Significado | Notas |
|---|---|---|
| `REw'w'` | Tempo **recente** de significado operacional, até 3 grupos, **sem indicador de intensidade** (3.2.13.2) | Apenas para: precipitação congelante; precipitação moderada/forte (inclusive pancadas); neve soprada; tempestade de poeira/areia; trovoada; nuvem funil; cinzas vulcânicas. Automático: `REUP`. |
| `WS RDRDR` / `WS ALL RWY` | Cortante do vento entre a pista e **500 m (1.600 ft)** (3.2.13.3) | `WS ALL RWY` são **três tokens**. |
| `WTsTs/SS'` ou `WTsTs/HHsHsHs` | Temperatura da superfície do mar + estado do mar (Tabela 3700) ou altura de ondas em decímetros (3.2.13.4) | Ex.: `W15/S2`, `W15/H12`. |
| `RDRDR/ERCReReRBRBR` | Estado da pista (3.2.13.5) | Ex. real: `R24L/CLRD62`. `SNOCLO` = aeródromo fechado por neve; `CLRD//` quando os detritos cessaram. **A ICA 105-16 registra: "O Brasil não adota o uso deste grupo".** Desde o Global Reporting Format (2021) vários Estados migraram esta informação para SNOWTAM/RCR — verificar por Estado. |

---

## 1.12 Tendência (3.2.14)

- Indicadores: `BECMG` (mudança que atinge ou ultrapassa os critérios) e `TEMPO` (flutuações de menos de 1 h cada e, no conjunto, menos da metade do período).
- Qualificadores temporais: `FMhhmm` (a partir de), `TLhhmm` (até), `AThhmm` (hora exata). Meia-noite = `0000` com FM/AT e `2400` com TL.
- `NOSIG` = nenhuma mudança significativa esperada.
- `NSW` (Nil Significant Weather) marca o **fim** de fenômeno significativo (3.2.14.13).
- Após o indicador, entram **só** os grupos que vão mudar — exceto nebulosidade, em que **todas** as camadas significativas são repetidas, inclusive as que não mudam (3.2.14.10).
- **A ICA 105-16 registra: "O Brasil não adota o uso deste grupo" (3.2.14.1 NOTA)** — confirmado empiricamente: METARs de SBKP e SBGR não trazem `NOSIG`, enquanto LFPG e RJTT trazem.

---

## 1.13 `RMK` (3.2.15)

`RMK` marca o início de um grupo **incluído por decisão nacional**. Tudo após `RMK` está fora do padrão internacional.

**[US]** Conteúdo rico e padronizado (FMH-1 cap. 12): `AO1`/`AO2` (tipo de estação automática), `SLPppp` (pressão ao nível do mar em décimos de hPa), `Tsnnnsnnn` (temperatura e orvalho em décimos de °C — **mais preciso** que o grupo principal), `PK WND`, `WSHFT`, `Pnnnn` (precipitação horária), `6`/`7` (acumulados), `1`/`2` (máx/mín de 6 h), `4/nnn` (neve no solo), `$` (estação necessita manutenção). Exemplo real: `RMK AO2 SLP128 T02560222 $` (KJFK).

Exemplo russo real: `RMK QBB050` (altura da base de nuvens em metros).

→ Decisão de arquitetura: `remarks.raw` sempre preservado; o parsing de RMK é um **módulo opcional plugável por região**, jamais no caminho crítico.

---

## 1.14 Armadilhas de parsing catalogadas

Casos reais coletados da API do NOAA/AWC em 04/09/2026:

| METAR real | Armadilha |
|---|---|
| `METAR SBKP 040200Z 10006KT CAVOK 20/14 Q1016` | CAVOK sem tendência (padrão brasileiro) |
| `METAR EGLL 040220Z AUTO 23018G29KT 9999 BKN019 20/17 Q1012` | `AUTO` + rajada |
| `METAR KDEN 040153Z 10014KT 10SM FEW100 26/03 A2994 RMK AO2 SLP0523 T02610033` | `SM`, `A2994`, RMK dos EUA |
| `METAR KJFK 040151Z 21006KT 10SM FEW045 SCT150 BKN250 26/22 A2991 RMK AO2 SLP128 T02560222 $` | Três camadas de nuvens, `$` final |
| `METAR LFPG 040230Z 22007KT 200V260 CAVOK 21/17 Q1018 NOSIG` | Vento variável + CAVOK + NOSIG |
| `METAR RJTT 040230Z 08004KT 9999 FEW030 BKN/// 26/22 Q1010 NOSIG` | **`BKN///`** — altura desconhecida |
| `METAR UUEE 040230Z 24002MPS 220V280 9999 0400NW PRFG FEW001 11/10 Q1013 R24L/CLRD62 R24C/CLRD62 NOSIG RMK QBB050` | **`MPS`**, visibilidade mínima direcional `0400NW`, `PRFG`, dois grupos de estado de pista, RMK nacional |

Outras armadilhas a cobrir obrigatoriamente:

- `1 1/2SM` chega como **dois tokens** (`1` e `1/2SM`) — exige *lookahead*.
- `9999` (visibilidade) versus um RVR de 4 dígitos — só se resolve por posição/contexto.
- `M1/4SM` (*menos de* 1/4 SM) versus `M00` (temperatura de −0,5 °C): mesmo prefixo, semânticas distintas.
- `VV002` (visibilidade vertical) versus `VRB02KT`: prefixos parecidos.
- `NIL` substituindo o corpo inteiro do informe.
- Grupo de data só com o dia: reconstruir mês/ano a partir da hora de recepção, tratando a virada de mês (dia 31 recebido no dia 01).
- Informes terminados em `=` (terminador de boletim WMO).
- Espaços múltiplos, quebras de linha e cabeçalho WMO (`SAxx xxxx ddhhmm`) antes do informe.
- Grupos totalmente desconhecidos (extensões nacionais) que **não podem derrubar o parser**.
