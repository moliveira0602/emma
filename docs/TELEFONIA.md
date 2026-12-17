# Ligar o telefone (Twilio)

Ainda não foi testado com uma conta real. Seguir por esta ordem.

1. Criar conta Twilio e obter um número com voz. Para Portugal, a página de preços só lista número
   **móvel** (135 USD/mês, dezembro de 2026) e exige documentação (certidão comercial e morada em Portugal).
   Para a prova de conceito basta um número de outro país.
2. Expor o serviço de voz por HTTPS: `cloudflared tunnel --url http://localhost:3472`.
3. No `.env`: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `PUBLIC_VOICE_URL=https://…`, `EMMA_OPENAI_API_KEY`.
4. Na Twilio, no número: *A call comes in* → Webhook `POST https://…/twilio/incoming`.
5. Associar o número à organização (o segundo é o contacto humano de reserva):
   `pnpm exec tsx --env-file=.env packages/core/src/add-number.ts dono@escritorio.pt +351XXXXXXXXX +351YYYYYYYYY`
6. Publicar a assistente e ligar.

## Manter o número atual do escritório
No operador, ativar o reencaminhamento (sempre, sem resposta ou ocupado) para o número da Twilio.
Assim obtêm-se os modos "ninguém atende" e "linha ocupada". O número de reserva **não pode** ser o
número reencaminhado, senão a chamada entra em ciclo.

## Sem assistente disponível
Sem chave, sem versão publicada ou fora do modo escolhido, o webhook encaminha para o número de
reserva. Se o fornecedor de voz falhar a meio, há uma nova tentativa e depois o mesmo encaminhamento.

## Verificar na primeira chamada
- [ ] saudação audível e sem cortes
- [ ] interromper a meio faz a assistente calar-se
- [ ] latência (ficha da chamada) e sotaque aceitáveis
- [ ] transferência assistida: o profissional ouve o resumo
- [ ] o cartão aparece no Pipeline com o tema certo

## Outros fornecedores
Telnyx ou um tronco SIP implicam um novo adaptador da interface `Transport`
(`apps/voice/src/bridge.ts`). Os preços da Telnyx não foram confirmados.
