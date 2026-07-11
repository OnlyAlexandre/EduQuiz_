# EduQuiz REST API — Design

## Contexto e objetivo

O EduQuiz hoje é um app Flutter que fala diretamente com Firebase (Auth, Firestore, Storage) a partir do client. Este spec define uma API REST (Node.js + Express + TypeScript, pasta `server/` na raiz do repo) que passa a mediar toda a comunicação entre o client e o Firebase, tornando o sistema distribuído (client ⇄ API ⇄ Firebase) e isolando o client do banco de dados — o que também facilita a futura migração para Supabase/Postgres (Sprint B do roadmap do projeto) sem exigir mudanças no client outra vez.

Escopo: cobrir **todas** as telas hoje existentes em `lib/screens/`, incluindo as que atualmente só têm UI com dados mockados (ranking, conquistas, missões diárias, mapa de aprendizado, revisão de erros, notificações, rodadas rápidas, banco de questões, quiz/resultado, preferências, acessibilidade, segurança da conta, assinatura, settings).

Duas lacunas do código atual são corrigidas como parte deste trabalho:
- `nova_senha_screen.dart` tem o botão "Confirmar" com `onPressed: () {}` — a troca de senha nunca é efetivada.
- `confirmacao_email_screen.dart` (tela dos 6 dígitos) não tem `TextEditingController`s — o código gerado por `PasswordResetService.sendResetCode` nunca é de fato verificado no fluxo atual.
- `questao_state.dart` tem uma chamada a `UserService.atualizarEstatisticas` comentada — as estatísticas de questões respondidas/acertos nunca são persistidas ao finalizar um quiz.

## Arquitetura geral

- **Firebase Auth continua no client** (`firebase_auth`, `google_sign_in`, `flutter_facebook_auth`) para login, cadastro e provedores OAuth — reimplementar esses fluxos no servidor seria pior, não uma melhoria.
- **Toda leitura/escrita de dados de negócio** (perfil, social, questões, quiz, progresso, ranking, conquistas, missões, notificações, preferências, assinatura) passa pela API REST.
- A API usa o **Firebase Admin SDK** para validar o ID Token do Firebase Auth (`Authorization: Bearer <token>`) e para acessar Firestore/Storage/Auth com privilégios de servidor.
- O Admin SDK também permite implementar corretamente a troca de senha via reset (hoje quebrada) usando `admin.auth().updateUser(uid, { password })`.

## Autenticação e autorização

- Middleware Express valida o header `Authorization: Bearer <idToken>` via `admin.auth().verifyIdToken()` e anexa `req.uid` à requisição.
- Toda rota exige esse header, **exceto** `POST /auth/password-reset/*` (usuário ainda não está autenticado nesse fluxo).
- Rate limiting simples em `POST /auth/password-reset/request` para evitar abuso de envio de e-mail.

## Modelo de dados (Firestore)

**Coleções existentes (mantidas):**
- `usuarios/{uid}` — perfil, xp, streak, totais, curso/vestibular, `plano` (novo campo para assinatura)
- `usuarios/{uid}/seguindo/{uid}`, `usuarios/{uid}/seguidores/{uid}`
- `questoes/{id}` — enunciado, alternativas, gabarito, materia, assunto, vestibular, ano, dificuldade
- `password_reset/{email}` — código, expiração, `used`

**Coleções novas:**
- `respostas/{id}` — `{ uid, questaoId, alternativaSelecionada, correta, materia, assunto, vestibular, respondidoEm }` — fonte de verdade para revisão de erros, missões diárias e mapa de aprendizado
- `usuarios/{uid}/conquistas/{conquistaId}` — `{ desbloqueadaEm }` (catálogo de conquistas fica hardcoded no server, não no Firestore)
- `usuarios/{uid}/preferencias/app`, `.../acessibilidade`, `.../notificacoes` — documentos únicos com os toggles de cada tela
- `usuarios/{uid}/notificacoes/{id}` — `{ tipo, mensagem, lida, criadaEm }`

## Contrato de endpoints

Todos os corpos e respostas em JSON. Rotas autenticadas exigem `Authorization: Bearer <idToken>`.

### Auth / Senha
| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| POST | `/api/auth/sync` | `{ nome }` | `{ uid }` — cria doc do usuário após signup |
| POST | `/api/auth/password-reset/request` | `{ email }` | `{ ok: true }` — gera código de 6 dígitos, expira em 15min, envia por e-mail |
| POST | `/api/auth/password-reset/verify` | `{ email, code }` | `{ resetToken }` — token de confirmação de vida curta |
| POST | `/api/auth/password-reset/confirm` | `{ email, resetToken, newPassword }` | `{ ok: true }` — troca a senha via Admin SDK |

### Perfil & Social
| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| GET | `/api/users/me` | — | Perfil completo do usuário autenticado |
| GET | `/api/users/:uid` | — | Perfil público |
| PATCH | `/api/users/me` | `{ nome, email, telefone? }` | Perfil atualizado |
| PATCH | `/api/users/me/curso` | `{ course, vestibular }` | `{ ok: true }` |
| PATCH | `/api/users/me/password` | `{ novaSenha }` | `{ ok: true }` |
| PATCH | `/api/users/me/seguranca` | `{ doisFatores?, biometria? }` | `{ ok: true }` — só armazena a preferência |
| POST | `/api/users/me/photo` | multipart `file` | `{ url }` |
| POST | `/api/users/:uid/follow` | — | `{ ok: true }` |
| DELETE | `/api/users/:uid/follow` | — | `{ ok: true }` |
| GET | `/api/users/:uid/follow-status` | — | `{ seguindo: bool }` |
| GET | `/api/users/:uid/followers` | — | Lista de usuários |
| GET | `/api/users/:uid/username` | — | `{ username }` |

### Preferências
| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| GET/PATCH | `/api/preferencias/app` | `{ modoEscuro, efeitosSonoros, animacoes }` | idem |
| GET/PATCH | `/api/preferencias/acessibilidade` | todos os toggles + `tamanhoTexto`, `tamanhoTela` | idem |
| GET/PATCH | `/api/preferencias/notificacoes` | `{ push, email, seguidores, curtidas }` | idem |

### Quiz & Questões
| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| GET | `/api/questoes?materia=&vestibular=&ano=` | — | Lista de questões |
| POST | `/api/quiz/responder` | `{ questaoId, alternativaSelecionada }` | `{ correta, gabarito }` — grava em `respostas` |
| POST | `/api/quiz/finalizar` | `{ sessaoId, origem }` (`origem`: `banco-questoes`\|`rodada-rapida`\|`mapa-aprendizado`\|`revisao-erros`) | `{ streak, xpGanho, missoesConcluidas, conquistasDesbloqueadas }` — recalcula streak/xp/estatísticas a partir do log do dia e reavalia missões/conquistas |
| GET | `/api/quiz/rodadas-rapidas/estatisticas` | — | `{ hoje, semana }` |
| GET | `/api/quiz/erros` | — | Questões respondidas incorretamente |

### Progresso
| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| GET | `/api/progresso/mapa?materia=` | — | Tópicos/sub-tópicos com % de progresso |

### Missões, Conquistas, Ranking, Notificações, Assinatura
| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| GET | `/api/missoes/diarias` | — | 3 missões do dia + progresso |
| GET | `/api/conquistas` | — | Catálogo + status por usuário |
| GET | `/api/ranking?vestibular=` | — | Top 50 por XP + posição do usuário |

**Definição das missões diárias** (avaliadas contra `respostas` do dia corrente, UTC-3):
1. "Responda sua primeira questão do dia" — concluída se existe ≥1 doc em `respostas` hoje. Recompensa: 125 XP.
2. "Complete 10 questões" — progresso = contagem de `respostas` hoje (máx. 10). Recompensa: 250 XP.
3. "Participe de uma rodada rápida" — concluída se existe ≥1 chamada a `POST /quiz/finalizar` hoje com origem `rodada-rapida` (campo `origem` no corpo de `finalizar`, ver ajuste abaixo). Recompensa: 500 XP.

XP das missões é somado ao `xp` do usuário em `POST /quiz/finalizar` (mesma chamada que fecha a sessão recalcula quais missões viraram completas nesse momento).

**Catálogo de conquistas** (fixo no server, progresso calculado a partir dos campos já existentes em `usuarios/{uid}` e da coleção `respostas`):
| id | Título | Critério |
|---|---|---|
| primeiro-passo | Primeiro Passo | `totalQuestoesRespondidas >= 1` |
| maratonista | Maratonista | `totalQuestoesRespondidas >= 100` |
| mestre-numeros | Mestre dos Números | acertos em `respostas` com `materia == 'Matemática'` `>= 50` |
| sequencia-perfeita | Sequência Perfeita | 10 respostas consecutivas corretas (checado nas últimas N `respostas` ordenadas por `respondidoEm`) |
| top-10 | Top 10 | posição do usuário no ranking do seu `vestibular` `<= 10` |
| estudante-dedicado | Estudante Dedicado | `streak >= 7` |
| perfeccionista | Perfeccionista | alguma sessão de `finalizar` com 100% de acerto |
| explorador | Explorador | todos os `assunto` distintos de alguma `materia` (via `questoes`) têm ao menos 1 resposta correta do usuário |

Conquista é gravada em `usuarios/{uid}/conquistas/{id}` com `desbloqueadaEm` na primeira vez que o critério passa a ser verdadeiro (checado ao final de `POST /quiz/finalizar`); `GET /conquistas` combina o catálogo fixo com o que já está desbloqueado e calcula progresso das ainda bloqueadas sob demanda.

**Cálculo de posição no ranking**: `GET /ranking` ordena `usuarios` por `xp` desc filtrando por `vestibular`, retorna os 50 primeiros; a posição exata do usuário autenticado é obtida por uma query de contagem (`where xp > meuXp`) + 1. Aceitável para o volume atual — se a base crescer muito isso vira um índice/cache dedicado, mas não é necessário agora (YAGNI).
| GET | `/api/notificacoes?periodo=` | — | Lista de notificações |
| PATCH | `/api/notificacoes/:id/lida` | — | `{ ok: true }` |
| GET | `/api/planos` | — | Catálogo estático de planos |
| POST | `/api/assinatura/selecionar` | `{ planoId }` | `{ ok: true }` — sem gateway de pagamento real |

## Tratamento de erros e validação

- Validação de payload com `zod` em cada rota; erro → `400` com lista de campos.
- Sem header de auth (fora das rotas de reset) → `401`.
- Erros de negócio (e-mail em uso, código expirado, usuário não encontrado) → `404`/`409` com `{ code, message }`.
- Erros inesperados → middleware global → `500` genérico, log server-side, sem vazar stack trace.

## Mudanças no client Flutter

- Novo `lib/services/api_client.dart`: wrapper HTTP (`http` package) que injeta o ID Token e centraliza erro.
- `user_service.dart`, `questao_service.dart`, `password_reset_service.dart` passam a chamar a API em vez de `cloud_firestore`/`firebase_storage`, mantendo assinatura pública onde possível.
- `login_screen.dart`/`signup_screen.dart` continuam com `firebase_auth` direto; signup passa a chamar `POST /auth/sync`.
- `nova_senha_screen.dart`: implementa o `onPressed` (hoje vazio) chamando `password-reset/confirm`.
- `confirmacao_email_screen.dart`: adiciona `TextEditingController`s aos 6 dígitos e chama `password-reset/verify`.
- Telas hoje mockadas trocam os dados hardcoded pelas chamadas reais à API, mantendo o layout atual.
- `pubspec.yaml`: adiciona `http`; remove `cloud_firestore`/`firebase_storage` do client quando nada mais os usar diretamente.

## Estrutura de pastas do `server/`

```
server/
  src/
    index.ts
    firebase-admin.ts
    middleware/
      auth.ts
      error-handler.ts
    routes/
      auth.routes.ts
      users.routes.ts
      preferencias.routes.ts
      quiz.routes.ts
      progresso.routes.ts
      missoes.routes.ts
      conquistas.routes.ts
      ranking.routes.ts
      notificacoes.routes.ts
      assinatura.routes.ts
    services/         # lógica de negócio por domínio, chamada pelas routes
    schemas/           # validação zod por endpoint
  package.json
  tsconfig.json
```

## Testes

- Testes de integração por domínio de rota (supertest + emulador do Firebase: Auth + Firestore).
- Sem testes end-to-end do client nesta etapa (fora de escopo).

## Fora de escopo

- Gateway de pagamento real para assinatura.
- Autenticação de dois fatores / biometria de fato (só a preferência é persistida).
- Migração para Supabase/Postgres (Sprint B do roadmap — este spec mantém Firestore por trás da API).
