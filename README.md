# Emma

**Secretariado telefónico inteligente.** A Emma atende a chamada, conversa com naturalidade,
regista o que foi pedido e organiza cada contacto num pipeline por tema, para a equipa
pegar no assunto já com os detalhes.

Um projeto [Studio 4:41](https://441.studio). Serve qualquer prestador de serviços; a plataforma é
multi-organização e tem um modo próprio para a advocacia.

> Em desenvolvimento. Ainda não atende chamadas telefónicas reais.

## O que faz

**Na chamada**
- Apresenta-se como assistente virtual e fala português europeu; acompanha quem muda para inglês, espanhol ou francês.
- Respeita pausas e ditados: a deteção de fim de turno é própria e adapta-se ao contexto.
- Cala-se quando é interrompida e recupera sozinha de silêncios e falhas de ligação.
- Só guarda um e-mail depois de o soletrar e receber confirmação.
- Fora do horário, toma nota e combina o retorno.

**Depois da chamada**
- Cria o cartão no pipeline, por tema, com contacto, resumo, factos ditos e informação em falta.
- Prepara o e-mail de confirmação ao cliente e o resumo para a equipa (requer SMTP).

**Painel**
- Pipeline, chamadas, contactos, agenda, equipa, conhecimento aprovado, definições.
- Simulador no navegador, separado da produção, para comparar motores de voz.

## Regras que o código impõe

- Cada organização só vê os seus dados (Row Level Security no PostgreSQL).
- Todas as ações são validadas no servidor, registadas e sem duplicados; uma ação falhada nunca é dada como feita.
- Um dado inválido pede apenas a correção desse campo. Os algarismos ditados nunca são completados.
- Sem marcações sobrepostas. Gravação de áudio desligada.
- Na advocacia, a assistente não dá aconselhamento jurídico.

## Estado

| Área | Estado |
|---|---|
| Pipeline, contactos, agenda interna, conhecimento, definições | Funciona, com testes |
| Ponte de voz: turnos, interrupções, ferramentas, religação | Testada com fornecedor simulado (39 testes no total) |
| Conversa com Gemini Live (`gemini-4-live`) | Testada com o motor real e voz sintética |
| Conversa com pessoas reais, sotaques e ruído | Por avaliar |
| OpenAI Realtime | Por testar |
| Telefonia (Twilio) e transferência | Código escrito, por ligar e testar |
| Envio de e-mails | Por configurar |
| Docker | Por executar |

Próximos passos: [docs/PROXIMOS-PASSOS.md](docs/PROXIMOS-PASSOS.md).

## Começar

Requisitos: Node 22, pnpm e PostgreSQL 14+ (com `initdb` e `pg_ctl`).

```bash
pnpm install
pnpm dev        # cria o .env, arranca o Postgres em :54330, migra e inicia os 4 serviços
```

1. Abrir <http://localhost:3470> e criar a organização.
2. Preencher `EMMA_GEMINI_API_KEY` (ou `EMMA_OPENAI_API_KEY`) no `.env` e reiniciar.
3. Em **A minha secretária**, indicar serviços, equipa e horário; em **Conhecimento**, escrever e aprovar.
4. Conversar no **Simulador** (consome créditos da sua conta) e publicar.

As chamadas reais usam apenas a versão publicada. As opções de escuta (tempos de silêncio,
interrupção) estão comentadas em [.env.example](.env.example).

```bash
pnpm test        # recria a base emma_test
pnpm typecheck
pnpm build
```

Há também um teste manual contra o motor real, com ficheiros de áudio:
`tsx --env-file=.env apps/voice/test/smoke.ts gemini open fala.wav` (gasta créditos).

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `apps/web` | Painel (Next.js, Tailwind) |
| `apps/api` | API REST (Fastify) |
| `apps/voice` | Telefonia e áudio em tempo real (WebSockets) |
| `apps/worker` | Resumos, e-mails e retenção de dados |
| `packages/core` | Domínio, base de dados, ações, pipeline, agenda, conhecimento |
| `infra` | Scripts locais e configuração por cliente |

Documentação: [arquitetura](docs/ARQUITETURA.md) · [telefonia](docs/TELEFONIA.md).

## Publicação

`POSTGRES_PASSWORD=… docker compose up -d --build`, atrás de um proxy HTTPS que aceite WebSockets.
Definir `WEB_ORIGIN`, `PUBLIC_VOICE_URL`, `PUBLIC_VOICE_WS` (wss), um `APP_SECRET` novo e
`ALLOW_REGISTRATION=false` depois de criadas as contas.

## Aviso

A plataforma não está certificada nem foi avaliada juridicamente. Código privado, todos os direitos reservados.
