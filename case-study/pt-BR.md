# Aulas de Inglês e Espanhol: agenda, alunos e financeiro

*[English version](README.md)*

![Página inicial com o agendamento preenchido](prints/01-inicio-agendamento.png)

**Site de agendamento e gestão para um professor particular de idiomas.**
O aluno escolhe idioma, tipo de aula, dia e horário e confirma em poucos cliques. O professor acompanha a agenda, a ficha de cada aluno e quanto recebeu no mês, num painel só dele.

**Demonstração ao vivo:** https://melissalopesm.github.io/aulas-marcelo-demo/
(dados fictícios; use a faixa no topo para ver como visitante, aluno ou professor)

---

## Resumo curto (para card ou capa)

> Site completo para um professor de inglês e espanhol: agendamento online, área do aluno, painel do professor com agenda, alunos e financeiro, adequado à LGPD e mantido 100% em serviços gratuitos.

## Resumo médio (para a descrição do projeto)

> Projeto feito para o meu irmão, professor de inglês e espanhol, que organizava as aulas pelo WhatsApp e por anotações soltas. Criei um site em que o aluno agenda sozinho, vê suas aulas e pagamentos, e o professor controla agenda, alunos e financeiro num painel próprio. O banco de dados aplica as regras sozinho: impede horário duplicado, preço alterado e acesso a dados de outros alunos. Incluí política de privacidade, aceite obrigatório no cadastro e exclusão de conta pelo próprio aluno, conforme a LGPD. Tudo roda em planos gratuitos (Supabase e Cloudflare).

---

## O problema
- Agendamentos combinados por mensagem, um a um, com risco de marcar duas pessoas no mesmo horário.
- Nenhum lugar único com o histórico de cada aluno: nível, objetivo, aulas dadas, faltas.
- Controle de pagamentos de cabeça ou em planilha separada, sem saber quem está devendo.
- Orçamento zero: a solução precisava ser gratuita.

## A solução

**Para o aluno**
- Agendamento em 4 passos: idioma → tipo de aula → dia e horário → confirmar.
- Horários ocupados aparecem riscados e quem marcou nunca aparece.
- Área "Minhas aulas": próximas aulas, cancelamento com antecedência mínima, histórico, situação dos pagamentos e chave Pix.
- Cadastro com aceite da Política de Privacidade, download dos próprios dados e exclusão da conta.

**Para o professor**
- **Agenda:** aulas por dia, confirmação de pedidos, "aula dada" ou "faltou" com registro de pagamento no mesmo lugar e atalho para o WhatsApp do aluno.
- **Alunos:** lista com busca, ficha individual com nível, objetivo, histórico e anotações privadas.
- **Financeiro:** recebido no mês, valor das aulas dadas, quem está devendo e backup em planilhas que abrem no Excel.
- **Configurações:** preços, tipos de aula, grade semanal de horários e folgas, sem mexer em código.

## Decisões que fizeram diferença
- **Regras no banco, não só na tela.** Horário duplicado, preço e permissões são validados no banco (PostgreSQL com Row Level Security). Mesmo alguém mexendo no navegador não consegue burlar.
- **Privacidade desde o início.** Cada aluno só vê os próprios dados. A agenda pública mostra apenas que um horário está ocupado.
- **LGPD aplicada:** política em linguagem simples, aceite registrado com data, download e exclusão dos dados pelo próprio titular.
- **Custo zero:** hospedagem na Cloudflare Pages, banco e login no Supabase, e-mail via Gmail. Uma tarefa diária impede o banco gratuito de "dormir".
- **Segurança extra:** cabeçalhos de segurança (CSP), verificação de integridade do código carregado de fora e senha mínima de 8 caracteres.
- **Pensado para quem usa:** textos em português simples, funciona no celular e se adapta ao tema claro ou escuro do aparelho.

## Como foi construído
- **Front-end:** HTML, CSS e JavaScript puros, numa página única e sem etapa de build.
- **Back-end:** Supabase (PostgreSQL, autenticação e regras de acesso por linha).
- **Hospedagem:** Cloudflare Pages, mais um Cloudflare Worker para a tarefa diária.
- **Processo:** desenvolvido com apoio de IA (Claude Code). Eu defini as necessidades, tomei as decisões de produto, testei os fluxos de aluno e professor e cuidei da publicação e das configurações.

## Aprendizados
- Começar por um protótipo simples (uma página que só montava a mensagem de WhatsApp) ajudou a validar a ideia antes de construir o sistema completo.
- Contas e serviços precisam estar em nome de quem é dono do projeto. Perdi a primeira versão publicada ao trocar de conta e recuperei tudo porque o código estava documentado. Hoje ele fica versionado no GitHub.
- Segurança e privacidade são mais fáceis de fazer desde o começo do que de encaixar depois.

## Próximos passos
- Sala de aula ao vivo dentro do site, com gravação disponível ao aluno por 24 horas.
- Domínio próprio e e-mails saindo do domínio do professor.

---

## Prints

Os prints usam **dados fictícios** (alunos, aulas e valores inventados), num modo de demonstração do próprio site.

| Arquivo | O que mostra |
|---|---|
| [01-inicio-agendamento.png](prints/01-inicio-agendamento.png) | Página inicial com o agendamento preenchido |
| [02-cadastro-com-lgpd.png](prints/02-cadastro-com-lgpd.png) | Criação de conta com aceite da Política de Privacidade |
| [03-area-do-aluno.png](prints/03-area-do-aluno.png) | Minhas aulas: próximas aulas, pagamentos, dados e privacidade |
| [04-professor-agenda.png](prints/04-professor-agenda.png) | Painel do professor: agenda, pendências e registro de pagamento |
| [05-professor-alunos.png](prints/05-professor-alunos.png) | Lista de alunos com nível, próxima aula e situação financeira |
| [06-professor-ficha-do-aluno.png](prints/06-professor-ficha-do-aluno.png) | Ficha individual com anotações privadas e histórico |
| [07-professor-financeiro.png](prints/07-professor-financeiro.png) | Financeiro do mês, quem está devendo e backup |
| [08-professor-configuracoes.png](prints/08-professor-configuracoes.png) | Preços, grade semanal de horários e folgas |
| [09-politica-de-privacidade.png](prints/09-politica-de-privacidade.png) | Política de Privacidade (LGPD) |
| [10-inicio-tema-escuro.png](prints/10-inicio-tema-escuro.png) | Página inicial no tema escuro |
| [11-celular-inicio.png](prints/11-celular-inicio.png) | Página inicial no celular |
| [12-celular-agendamento.png](prints/12-celular-agendamento.png) | Agendamento no celular |
| [13-celular-agenda-professor.png](prints/13-celular-agenda-professor.png) | Agenda do professor no celular |

**Sugestão de ordem no portfólio:** 01 (capa) → 12 (celular) → 03 → 04 → 07 → 08 → 02 → 10.

## Prints em inglês

Os mesmos 13 prints, com a demonstração em inglês (`?lang=en`). Use estes na versão em inglês do portfólio.

| Arquivo | O que mostra |
|---|---|
| [01-home-booking.png](prints-en/01-home-booking.png) | Home page with a booking filled in |
| [02-sign-up-with-privacy-consent.png](prints-en/02-sign-up-with-privacy-consent.png) | Sign-up with Privacy Policy consent |
| [03-student-area.png](prints-en/03-student-area.png) | My lessons: upcoming lessons, payments, details and privacy |
| [04-teacher-schedule.png](prints-en/04-teacher-schedule.png) | Teacher dashboard: schedule, pending items and payment logging |
| [05-teacher-students.png](prints-en/05-teacher-students.png) | Student list with level, next lesson and payment status |
| [06-teacher-student-profile.png](prints-en/06-teacher-student-profile.png) | Student profile with private notes and history |
| [07-teacher-finances.png](prints-en/07-teacher-finances.png) | Monthly finances, who owes money and backup |
| [08-teacher-settings.png](prints-en/08-teacher-settings.png) | Prices, weekly teaching hours and days off |
| [09-privacy-policy.png](prints-en/09-privacy-policy.png) | Privacy Policy (LGPD) |
| [10-home-dark-mode.png](prints-en/10-home-dark-mode.png) | Home page in dark mode |
| [11-phone-home.png](prints-en/11-phone-home.png) | Home page on a phone |
| [12-phone-booking.png](prints-en/12-phone-booking.png) | Booking on a phone |
| [13-phone-teacher-schedule.png](prints-en/13-phone-teacher-schedule.png) | Teacher schedule on a phone |

## Tags
`UX` · `Produto` · `Front-end` · `Supabase` · `PostgreSQL` · `Cloudflare` · `LGPD` · `Responsivo` · `Desenvolvimento com IA`
