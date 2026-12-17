# Emma — próximos passos

Proposta de 17/12/2026. Feitos: 1, 5, 6, 7 e 8. Os pontos 2, 3 e 4 ficam para depois de haver domínio.

## Ponto de partida

- 44 testes automáticos a passar e sem erros de tipos.
- Testes com a Gemini real feitos só com voz sintética, poucas repetições por cenário.
- Última chamada real (01:23, anterior às afinações do e-mail): latência mediana 2,3 s, máxima 8,9 s. Com voz sintética tinham sido 1,25 s de mediana.
- Sem SMTP, sem número de telefone, assistente nunca publicada.

## Antes de um cliente real

1. ~~Guardar o projeto~~ — feito a 18/12/2026: enviado para o repositório privado no GitHub.
2. **Confirmar o telefone como o e-mail:** o sistema obriga a repetir o número antes de o guardar. Numa chamada telefónica, basta perguntar «posso ligar para este número?».
3. **Não prometer o que não aconteceu:** num teste disse «a equipa já foi notificada» sem nenhum e-mail enviado. O fecho deve basear-se no que o sistema fez.
4. **Ligar o envio de e-mails** *(depende do utilizador: preencher `EMMA_SMTP_HOST`, `EMMA_SMTP_USER`, `EMMA_SMTP_PASS`, `EMMA_MAIL_FROM` no `.env`)*.

## Qualidade da conversa

5. ~~Bateria de 15 conversas~~ — feita: ver [TESTES-CONVERSA.md](TESTES-CONVERSA.md).
6. ~~Medir a latência por partes~~ — feito. **A latência quase não desceu** (2,3 s): falta decidir, com voz humana, se a espera no ditado passa de 2,2 s para 1,7 s.
7. ~~Nome «por confirmar» no cartão e nos contactos~~ — feito.
8. ~~Repetir o resumo quando o serviço falha~~ — feito: 5 tentativas em cerca de 4 minutos, depois regras simples.

## Para atender o telefone

9. **Número português com Twilio e publicação da assistente** *(a conta Twilio é criada pelo utilizador)*.
10. **Alojamento na União Europeia, com cópias de segurança.**
11. **RGPD:** aviso no início da chamada, prazo de conservação e contrato de tratamento de dados com a Google.

Limpar também os registos de teste do pipeline («Contacto sem nome», «Rádio fora do ar») antes de começar a sério, com confirmação prévia.

## Recomendação

Depois do domínio, começar pelos pontos **2 e 3**.

## Limitações conhecidas

- Uma hesitação de mais de 1 s na primeira frase ainda pode ser cortada.
- Apelidos invulgares podem ser mal ouvidos.
- A assistente ainda diz «vou registar», apesar de proibido nas instruções.
- Por testar: pessoas reais, sotaques, ruído, telefone, francês e o motor OpenAI (chave inválida).
