# Bateria de conversas (17/12/2026)

15 conversas contra a Gemini real, com voz sintética do macOS (Joana, pt-PT). Repetir: `bash infra/bateria.sh` (gasta créditos).

| | Antes do ajuste | Depois (valor atual) |
|---|---|---|
| Respostas a meio da fala | 0 | 0 |
| Conversas com expressões proibidas | 8 de 15 | 7 de 15 |
| Conversas com dados errados ou em falta | 3 | 1 |
| Mediana das medianas de latência | 2,33 s | 2,29 s |

Uma corrida por cenário: as diferenças entre colunas podem ser acaso. O ajuste quase não mexeu na latência.

## Onde pesa a latência
Na maioria das respostas, quase tudo é espera pelo fim da fala. Sobretudo depois de perguntas sobre telefone ou e-mail (2,2 s), porque a Gemini não dá texto parcial enquanto a pessoa fala.

Ensaio com 1,7 s (`TURN_SILENCE_DICTATION_MS=1700`, 7 conversas): a espera baixa para cerca de 1,8 s, mas duas conversas perderam dados que antes ficavam certos. Inconclusivo; decidir com voz humana.

## O que falhou
- **Número acrescentado:** em «correção de número», nas três corridas ficou gravado um telefone errado; numa delas a assistente repetiu um algarismo que não tinha ouvido. Reforça o ponto 2 dos próximos passos.
- **«Com certeza», «registei», «vou registar»:** continuam a aparecer, apesar de proibidos.
- **Ação dita em voz alta:** numa conversa (ensaio a 1,7 s) o modelo disse `create_contact{…}` em vez de chamar a ferramenta, e nada ficou gravado.
- **Algarismos repetidos:** «sete sete sete» foi ouvido incompleto em algumas corridas. Pode ser da voz sintética.

Não se testou: voz humana, sotaques, ruído, telefone, outras línguas.
