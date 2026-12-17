# Emma — próximos passos

Proposta de 17/12/2026. Nada disto está feito. Aguarda decisão.

## Ponto de partida

- 39 testes automáticos a passar e sem erros de tipos.
- Testes com a Gemini real feitos só com voz sintética, poucas repetições por cenário.
- Última chamada real (01:23, anterior às afinações do e-mail): latência mediana 2,3 s, máxima 8,9 s. Com voz sintética tinham sido 1,25 s de mediana.
- Sem commits no Git, sem SMTP, sem número de telefone, assistente nunca publicada.

## Antes de um cliente real

1. **Guardar o projeto:** primeiro commit local, sem enviar para lado nenhum. Sem linhas de coautoria; confirmar que `.env` e `.data` ficam de fora.
2. **Confirmar o telefone como o e-mail:** o sistema obriga a repetir o número antes de o guardar. Numa chamada telefónica, basta perguntar «posso ligar para este número?».
3. **Não prometer o que não aconteceu:** num teste disse «a equipa já foi notificada» sem nenhum e-mail enviado. O fecho deve basear-se no que o sistema fez.
4. **Ligar o envio de e-mails** *(depende do utilizador: preencher `EMMA_SMTP_HOST`, `EMMA_SMTP_USER`, `EMMA_SMTP_PASS`, `EMMA_MAIL_FROM` no `.env`)*.

## Qualidade da conversa

5. **Bateria de cerca de 15 conversas de teste** contra a Gemini real, a contar cortes, frases proibidas, dados errados e latência (base: `apps/voice/test/smoke.ts`).
6. **Reduzir a latência:** registar em cada resposta quanto foi espera, ação ou modelo, e afinar onde pesa mais.
7. **Marcar no cartão o que está «por confirmar»** (nome ou apelido mal ouvido).
8. **Repetir o resumo pós-chamada quando o serviço falha** (hoje um 503 deixa o resumo por regras simples).

## Para atender o telefone

9. **Número português com Twilio e publicação da assistente** *(a conta Twilio é criada pelo utilizador)*.
10. **Alojamento na União Europeia, com cópias de segurança.**
11. **RGPD:** aviso no início da chamada, prazo de conservação e contrato de tratamento de dados com a Google.

Limpar também os registos de teste do pipeline («Contacto sem nome», «Rádio fora do ar») antes de começar a sério, com confirmação prévia.

## Recomendação

Começar pelos pontos **1, 2, 3 e 5**.

## Limitações conhecidas

- Uma hesitação de mais de 1 s na primeira frase ainda pode ser cortada.
- Apelidos invulgares podem ser mal ouvidos.
- A assistente ainda diz «vou registar», apesar de proibido nas instruções.
- Por testar: pessoas reais, sotaques, ruído, telefone, francês e o motor OpenAI (chave inválida).
