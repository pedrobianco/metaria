# 03 — Airbus A350: sistemas e apresentação meteorológica

> Mesma escala de confiança do documento 02: **[A]** oficial, **[B]** imprensa técnica / fabricante de aviônicos, **[C]** derivado, **[?]** não confirmado publicamente.

---

## 3.1 O que é comprovadamente diferente do A320

| Item | A350 | Confiança |
|---|---|---|
| **Arquitetura de telas** | **Seis** displays grandes; **três** com capacidade *touch* (os externos de cada lado e o inferior central). | **[B]** |
| **Reconfiguração** | Praticamente toda a informação pode ser movida entre telas em caso de falha ou para briefing conjunto. | **[B]** |
| **Interface de entrada** | **KCCU** (Keyboard and Cursor Control Unit) no lugar do **MCDU**. O KCCU controla **todas** as telas, inclusive o OIS — o MCDU controlava apenas a própria tela. | **[B]** |
| **FMS** | Acessado pelo **MFD** (Multi Function Display, tela inferior central), que também concentra COM, SURV (TCAS/XPDR), *checklists* e o painel de controle EFIS. | **[B]** |
| **OIS** | *Onboard Information System* integrado, com função "OIS on centre" para coordenação da tripulação durante briefings. | **[B]** |
| **VD (Vertical Display)** | Representação vertical do plano de voo com perfil de terreno **e representação de meteorologia**. | **[B]** |
| **OANS** | *Onboard Airport Navigation System* — mapa móvel de aeroporto, orientação em solo em tempo real, particularmente útil em baixa visibilidade. | **[B]** |
| **ROPS (ROW/ROP)** | **Parte da configuração básica** do A350. Com autobrake engajado, o ROP aplica frenagem máxima automaticamente em risco de excursão. | **[B]** |
| **BTV (Brake to Vacate)** | Disponível em **todos** os A350 e A380. Regula a desaceleração conforme a condição de pista encontrada (*wet* / *dry*) para atingir a saída escolhida. | **[A]** Airbus Flight Safety |
| **Seletor RWY COND / BRAKING ACTION** | No painel de freios; o valor selecionado é mostrado na matriz RWY CONDITION / BRAKING ACTION no SD. Na entrada em serviço do A350, os estados disponíveis para seleção eram **DRY** e **WET**. | **[B]** |

**Commonality:** a qualificação cruzada (*Cross Crew Qualification*) para o A350 está disponível para tripulações de A320, A330/A340 e A380, com redução de até 78 % na duração do treinamento. **[B]** — evidência direta de que a **filosofia operacional e a leitura da meteorologia são comuns**, e de que as diferenças estão na *interação*, não no *conteúdo*.

---

## 3.2 O que **não** é diferente

Não há evidência pública de que o A350:

- interprete o METAR de forma diferente;
- exija campos meteorológicos diferentes dos do A320 (QNH, TEMP, vento continuam sendo os dados de entrada da preparação da aproximação);
- use unidades diferentes por padrão (hPa/inHg e kt seguem sendo selecionáveis conforme o operador);
- apresente vento no ND com semântica diferente (seta magnética + digital, alimentados por IRS/FMS).

→ **Conclusão explícita para o requisito nº 3 do projeto:** as diferenças reais A320 → A350 são **de sistemas adjacentes** (ROPS/BTV/OANS/RWY COND) e **de interação** (KCCU/MFD/VD), **não** de conteúdo meteorológico. Qualquer diferença que o software apresentar entre os perfis precisa se apoiar em um destes itens comprovados.

---

## 3.3 O que muda concretamente no perfil de software

O `A350Profile` difere do `A320FamilyProfile` em exatamente três pontos justificáveis:

1. **Condição de pista ganha destaque próprio.** O A350 tem um seletor dedicado de RWY COND / BRAKING ACTION cujo valor alimenta ROW/ROP e BTV. Logo, os elementos do METAR que informam a condição de pista — `RA`, `+RA`, `SN`, `FZRA`, `RE*`, grupo de estado de pista quando presente — merecem um bloco próprio "condição de pista provável", com a ressalva de que o METAR **não** informa a condição de pista oficial (isso vem do RCR/SNOWTAM ou do ATIS).
2. **Nomenclatura de interface.** Referências a "MFD / FMS" em vez de "MCDU".
3. **Bloco de saída de pista (BTV).** Informativo: comprimento de pista e condição provável, sem qualquer cálculo de desempenho.

Tudo o mais — vento, visibilidade, teto, nuvens, QNH, temperatura, alertas — é **compartilhado por herança** com o perfil comum.

---

## 3.4 Incertezas declaradas **[?]**

- Não foi possível confirmar publicamente o layout exato da página PERF/APPR do FMS do A350 nem se os rótulos dos campos são idênticos aos do A320 (`QNH`, `TEMP`, `MAG WIND`).
- Não foi possível confirmar publicamente os limites de vento para autoland do A350 em fonte primária; os valores que circulam em material de estudo são **conflitantes entre si** (proa 30 vs 40 kt, cauda 10 vs 15 kt). **Estes números não devem ser embutidos no software.**
- Não foi possível confirmar se estados de pista além de DRY/WET foram adicionados ao seletor em padrões posteriores à entrada em serviço.
