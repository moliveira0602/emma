# Arquitetura

## Componentes e fluxo
```mermaid
flowchart LR
  T[Telefone] --> TW[Twilio] <-->|WebSocket G.711| V[Serviço de voz]
  S[Simulador no browser] <-->|WebSocket PCM16| V
  V <-->|WebSocket| AI[OpenAI Realtime]
  V --> C[Core: motor de ações]
  C --> DB[(PostgreSQL + RLS)]
  W[Dashboard Next.js] --> API[API Fastify] --> DB
  DB -->|fila de tarefas| WK[Worker] --> DB
  DB -->|LISTEN/NOTIFY + SSE| W
```

## Uma chamada
1. Webhook assinado → organização pelo número → bilhete assinado de curta duração.
2. O serviço de voz abre a sessão com instruções e ferramentas permitidas.
3. Áudio nos dois sentidos. Se o interlocutor falar, a reprodução é limpa e a resposta truncada ao que foi ouvido.
4. O modelo pede ferramentas; o servidor valida, autoriza, executa e audita. O modelo só recebe o resultado real.
5. Fim → tarefa `analyze_call` → resumo, cartão, resultado.

## Pipeline por tema
- Um cartão aberto por **contacto + tema + ambiente**. Outro assunto abre outro cartão.
- Novo → Qualificado (nome, número, tema, descrição) → Aguarda retorno (tarefa pendente) → Consulta agendada (marcação).
- A automação só avança. Uma mudança manual de etapa trava o cartão até "Voltar ao automático".
- Se o modelo não usar ferramentas, o processamento pós-chamada cria o cartão a partir da transcrição.
- O tema vem da área indicada pelo modelo ou, na falta dela, de palavras-chave (limitado: rever "Geral").

## Modelo de dados
`packages/core/migrations/001_init.sql`. Todas as tabelas com `organization_id` têm row level security;
a aplicação usa o papel `emma_app` em cada transação. Marcações sobrepostas são impedidas por uma
restrição de exclusão. Várias tabelas existem só como reserva e ainda não são usadas
(`call_recordings`, `integrations`, `automation_rules`, `voice_profiles`, `assistant_tools`,
`quality_evaluations`, `privacy_preferences`).

## Decisões
| Decisão | Razão |
|---|---|
| Ponte própria por WebSocket, igual no simulador e no telefone | Um só caminho de código para testar; ferramentas nunca correm no browser |
| Fila em PostgreSQL, sem Redis | Menos uma peça enquanto o volume é baixo |
| Embeddings em `real[]`, semelhança calculada na aplicação | Suficiente para centenas de excertos; migrar para pgvector quando crescer |
| Interface web própria, sem shadcn/ui | Poucos componentes necessários |
| `Transport` abstrai a telefonia | Telnyx/SIP entram como novo adaptador. `Provider` abstrai a IA de voz (OpenAI e Gemini) |

## Segurança e privacidade
Existe: isolamento na base de dados, palavras-passe com scrypt, sessões em cookie HttpOnly, verificação de
origem, limite de pedidos, assinatura dos webhooks, proteção SSRF na importação, auditoria, retenção,
exportação e eliminação, gravação de áudio inexistente.

Falta antes de produção: MFA, convites e gestão de utilizadores, encriptação em repouso (depende do
alojamento), DPA com os fornecedores, escolha de região de processamento, política de privacidade,
avaliação de impacto (AIPD) e revisão por especialista (RGPD e sigilo profissional).

## Riscos
| Risco | Mitigação |
|---|---|
| Qualidade do português europeu e de nomes próprios desconhecida | Testar no simulador com vários sotaques antes de vender |
| Áudio de clientes de advogados tratado fora da UE | Confirmar residência de dados e contratos; pode obrigar a outro fornecedor |
| Número móvel português caro na Twilio | Reencaminhamento a partir do número atual; comparar Telnyx e operadores SIP |
| Assistente dá algo parecido com aconselhamento | Limites no prompt **não são garantia**: rever transcrições, criar avaliações |
| Manipulação pelo interlocutor | Permissões, confirmação e identidade validadas no servidor |
| Identificador de chamada falsificável | Nunca revela dados; cancelamentos anteriores vão para um humano |
| Custo descontrolado | Duração máxima por chamada; falta limite mensal por organização |
| Várias instâncias de voz | O estado da chamada vive na ligação; um reinício corta as chamadas em curso |

## Custos operacionais estimados
Preços publicados em dezembro de 2026 (confirmar antes de decidir). A conversão em tokens é uma
**hipótese** (≈600 tokens/min de fala do interlocutor, ≈1200 da assistente, metade do tempo cada);
o consumo real fica guardado em `calls.metrics.providerUsage` e deve substituir esta estimativa.

| Por minuto de chamada (USD) | gpt-realtime-2.1 | gpt-realtime-2.1-mini |
|---|---|---|
| Áudio (32/64 ou 10/20 por milhão de tokens) | ≈0,048 | ≈0,015 |
| Contexto reenviado, instruções | +0,01 a 0,05 | +0,005 a 0,02 |
| Transcrição (gpt-4o-mini-transcribe) | 0,003 | 0,003 |
| Twilio entrada móvel PT + Media Streams | 0,015 | 0,015 |
| **Total aproximado** | **0,08 – 0,12** | **0,04 – 0,05** |

Fixos: número (135 USD/mês se móvel PT) e alojamento (servidor e Postgres geridos, ordem de 30–80 EUR/mês,
não orçamentado). Exemplo: 600 min/mês com o modelo completo ≈ 50–70 USD mais fixos.

### OpenRouter
Ligado para **texto** (resumos e embeddings), com `data_collection: deny` e retenção zero. O custo do texto
é uma fração de cêntimo por chamada, por isso quase não altera o total. Taxa da plataforma: 5,5% na compra de créditos.

A **voz** não passa pelo OpenRouter. A API Realtime deles está em alfa (dezembro de 2026) e, nos modelos
OpenAI e Gemini, recusa a transcrição do interlocutor, de que o pipeline depende. O `gpt-realtime-2.1-mini`
não está disponível lá e o `gpt-realtime-2.1` custa o mesmo que na OpenAI.

Para baixar o custo da voz, por ordem de esforço:
1. `REALTIME_MODEL=gpt-realtime-2.1-mini` (só configuração; avaliar a qualidade em pt-PT).
2. Gemini Live (`gemini-4-live`): áudio a 0,005 USD/min de entrada e 0,018 de saída, com pt-PT listado.
   O adaptador existe (`apps/voice/src/providers.ts`), testado só com um fornecedor falso. Por confirmar com
   uma chave real: o campo `parametersJsonSchema` das ferramentas, os nomes das vozes, se o histórico é
   cobrado a cada turno e a qualidade em pt-PT. A API está em preview. Usar o plano pago.

## Roadmap e critérios de aceitação
**Fase 1 — voz (por fechar).** Aceite quando: chamada real bidirecional, interrupções naturais, resposta
a uma pergunta da base de conhecimento, resumo e cartão no fim; latência mediana medida em 20 chamadas.

**Fase 2 — MVP (em grande parte feito).** Falta: onboarding guiado e por voz, convites de utilizadores,
MFA, agendas Google/Outlook, SMS/e-mail de confirmação e lembretes, intervenção em chamada em direto,
pré-visualização de voz, lista de espera, horários por profissional na interface.

**Fase 3.** Stripe e limites de consumo, Super Admin, custos e margens, webhooks, aprendizagem
supervisionada, modo Shadow, avaliações automáticas de conversa, OpenTelemetry.

**Fase 4.** Templates de outros setores, API pública, white-label.

## Testes
Cobertos: isolamento, temas, permissões, idempotência, marcações concorrentes, aprovação de conhecimento,
interrupção e truncamento, bilhetes e assinatura de webhooks, fecho sem conversa.
Por cobrir, porque exigem voz real: ruído, sotaques, silêncios longos, mudança de idioma, latência.
Também por cobrir: falha do fornecedor e da telefonia, encerramento abrupto.
