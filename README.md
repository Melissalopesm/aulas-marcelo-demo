# Aulas de Inglês e Espanhol · Demonstração

**Ver ao vivo:** https://melissalopesm.github.io/aulas-marcelo-demo/

Site de agendamento e gestão para um professor particular de inglês e espanhol. O aluno escolhe idioma, tipo de aula, dia e horário e confirma em poucos cliques. O professor acompanha agenda, alunos e financeiro num painel próprio.

Esta é uma **versão de demonstração com dados fictícios**. Os dados ficam só no seu navegador e somem ao fechar a aba. Use a faixa no topo para ver o site como **visitante**, **aluno** ou **professor** e para trocar entre **português e inglês**.

**English version:** https://melissalopesm.github.io/aulas-marcelo-demo/?lang=en (a demo of a lesson-booking site for an English and Spanish teacher, with a student area and a teacher dashboard; fictional data).

**Estudo de caso / Case study:** [português](case-study/pt-BR.md) · [English](case-study/README.md)

![Página inicial](capa.png)

## O que dá para testar
- **Visitante:** apresentação, preços, horários livres e cadastro com aceite da Política de Privacidade.
- **Aluno:** agendar e cancelar aulas, ver histórico e pagamentos, editar dados, baixar os próprios dados e excluir a conta.
- **Professor:** agenda (confirmar, marcar aula dada ou falta, registrar pagamento), fichas dos alunos com anotações, financeiro do mês com backup em planilha, preços, horários semanais e folgas.

## Como funciona a versão real
- **Front-end:** HTML, CSS e JavaScript puros, numa página única e sem etapa de build (`app.js`, `styles.css`).
- **Back-end:** Supabase (PostgreSQL com Row Level Security e autenticação). As regras ficam no banco: nada de horário duplicado, preço alterado ou acesso a dados de outros alunos.
- **Hospedagem:** Cloudflare Pages, com cabeçalhos de segurança e um Worker diário para o banco gratuito não pausar.
- **LGPD:** política em linguagem simples, aceite registrado no cadastro, download e exclusão dos dados pelo próprio aluno.

Nesta demonstração, `demo.js` substitui o Supabase por um banco falso no navegador, com a mesma interface de consultas, e escolhe o idioma (`?lang=en` ou `?lang=pt` no endereço). O `app.js` é o da versão real, com os textos em português e inglês.

Projeto de [Melissa Lopes](https://melissalopesm.github.io/), desenvolvido com apoio de IA (Claude Code).
