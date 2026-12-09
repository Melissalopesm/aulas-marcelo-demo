/* Aulas de Inglês e Espanhol — site de agendamento, alunos e financeiro.
   Página única: as rotas ficam no endereço depois do "#".
   Versão da demonstração: textos em português ou inglês (window.DEMO_LANG). */
(function () {
  'use strict';

  const EN = String(window.DEMO_LANG || 'pt').startsWith('en');
  const tr = (pt, en) => (EN ? en : pt);
  const LOC = EN ? 'en-US' : 'pt-BR';

  const sb = supabase.createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseKey);
  const TZ = 'America/Sao_Paulo';
  const OFFSET = '-03:00'; // Brasília não tem horário de verão desde 2019
  const LANGS = EN ? { en: 'English', es: 'Spanish' } : { en: 'Inglês', es: 'Espanhol' };
  const DOW = EN ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] : ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const DOW_S = EN ? ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] : ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const HOURS = Array.from({ length: 15 }, (_, i) => String(i + 7).padStart(2, '0') + ':00');
  const LEVELS = EN
    ? ['A1 · Beginner', 'A2 · Elementary', 'B1 · Intermediate', 'B2 · Upper intermediate', 'C1 · Advanced', 'C2 · Proficient', "I don't know my level"]
    : ['A1 · Iniciante', 'A2 · Básico', 'B1 · Intermediário', 'B2 · Intermediário avançado', 'C1 · Avançado', 'C2 · Fluente', 'Não sei meu nível'];
  const PRIVACY_VERSION = '2026-10-27'; // mude a data quando alterar a Política de Privacidade
  const STATUS = {
    pendente: [tr('Aguardando confirmação', 'Awaiting confirmation'), 'warn'],
    confirmada: [tr('Confirmada', 'Confirmed'), ''],
    concluida: [tr('Concluída', 'Completed'), 'good'],
    faltou: [tr('Faltou', 'No-show'), 'bad'],
    cancelada: [tr('Cancelada', 'Cancelled'), 'mute'],
  };
  const METHODS = EN
    ? { pix: 'Pix', dinheiro: 'Cash', transferencia: 'Bank transfer', cartao: 'Card', outro: 'Other' }
    : { pix: 'Pix', dinheiro: 'Dinheiro', transferencia: 'Transferência', cartao: 'Cartão', outro: 'Outro' };

  const S = { session: null, profile: null, settings: null, types: [], avail: [], blocked: [], busy: [] };
  const book = { lang: 'en', typeId: null, day: null, time: null, note: '' };
  try { Object.assign(book, JSON.parse(sessionStorage.getItem('book') || '{}')); } catch (e) { /* sem armazenamento */ }

  const view = document.getElementById('view');
  const nav = document.getElementById('nav');

  /* ---------- utilidades ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => 'R$ ' + Number(v || 0).toLocaleString(LOC, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const priceLabel = (v) => (Number(v) > 0 ? money(v) : tr('Grátis', 'Free'));
  const keyOf = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  const timeOf = (date) => new Intl.DateTimeFormat(LOC, { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  const noonOf = (key) => new Date(key + 'T12:00:00' + OFFSET);
  const at = (key, hhmm) => new Date(key + 'T' + hhmm + ':00' + OFFSET);
  const longDate = (date) => { const s = new Intl.DateTimeFormat(LOC, { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(date); return s.charAt(0).toUpperCase() + s.slice(1); };
  const shortDate = (date) => new Intl.DateTimeFormat(LOC, { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  const dateTime = (iso) => { const d = new Date(iso); return longDate(d) + ', ' + timeOf(d); };
  const isTeacher = () => S.profile && S.profile.role === 'teacher';
  const typeById = (id) => S.types.find((t) => t.id === id);
  const waNumber = (raw) => { let n = String(raw || '').replace(/\D/g, ''); if (n && n.length <= 11) n = '55' + n; return n; };
  const chip = (status) => { const s = STATUS[status] || [status, '']; return '<span class="chip ' + s[1] + '">' + esc(s[0]) + '</span>'; };
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  function saveBook() { try { sessionStorage.setItem('book', JSON.stringify(book)); } catch (e) { /* sem armazenamento */ } }

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
  }
  function friendly(error) {
    if (!error) return '';
    const m = error.message || String(error);
    if (error.code === '23P01') return tr('Esse horário acabou de ser ocupado. Escolha outro.', 'That slot was just taken. Please pick another one.');
    if (/Invalid login credentials/i.test(m)) return tr('E-mail ou senha incorretos.', 'Wrong email or password.');
    if (/Email not confirmed/i.test(m)) return tr('Confirme seu e-mail pelo link que enviamos antes de entrar.', 'Confirm your email using the link we sent before signing in.');
    if (/already registered/i.test(m)) return tr('Esse e-mail já tem cadastro. Use "Entrar".', 'This email already has an account. Use "Sign in".');
    if (/Password should be/i.test(m)) return tr('A senha precisa ter pelo menos 6 caracteres.', 'The password needs at least 6 characters.');
    if (/Email address .* is invalid/i.test(m)) return tr('Não conseguimos enviar e-mail para esse endereço. Confira se está certo.', "We couldn't send an email to that address. Check that it's correct.");
    if (/should be different from the old password/i.test(m)) return tr('A nova senha precisa ser diferente da atual.', 'The new password must be different from the current one.');
    if (/rate limit/i.test(m)) return tr('Muitas tentativas seguidas. Espere alguns minutos e tente de novo.', 'Too many attempts. Wait a few minutes and try again.');
    return m;
  }
  async function q(promise) {
    const { data, error } = await promise;
    if (error) throw error;
    return data;
  }

  /* ---------- dados ---------- */
  async function loadPublic() {
    const [settings, types, avail, blocked] = await Promise.all([
      q(sb.from('settings').select('teacher_name, tagline, bio, whatsapp, pix_key, notice_hours, days_ahead, auto_confirm').eq('id', 1).single()),
      q(sb.from('lesson_types').select('*').order('sort')),
      q(sb.from('availability').select('*')),
      q(sb.from('blocked_days').select('*').order('day')),
    ]);
    S.settings = settings; S.types = types; S.avail = avail; S.blocked = blocked.map((b) => b.day);
    const until = new Date(Date.now() + (settings.days_ahead + 1) * 864e5);
    S.busy = (await q(sb.rpc('busy_slots', { from_ts: new Date().toISOString(), to_ts: until.toISOString() })))
      .map((b) => [new Date(b.starts_at).getTime(), new Date(b.ends_at).getTime()]);
    document.getElementById('brand-name').textContent = settings.teacher_name;
    const active = S.types.filter((t) => t.active);
    if (!active.find((t) => t.id === book.typeId)) book.typeId = active[0] ? active[0].id : null;
  }
  async function loadProfile() {
    S.profile = null;
    if (!S.session) return;
    S.profile = await q(sb.from('profiles').select('*').eq('id', S.session.user.id).single());
  }

  /* ---------- agenda: dias e horários livres ---------- */
  function dayKeys() {
    const today = keyOf(new Date());
    const out = [];
    for (let i = 0; i < S.settings.days_ahead; i++) out.push(keyOf(new Date(noonOf(today).getTime() + i * 864e5)));
    return out;
  }
  function slotsFor(key, minutes) {
    const dow = noonOf(key).getUTCDay();
    const limit = Date.now() + S.settings.notice_hours * 36e5;
    const closed = S.blocked.includes(key);
    return S.avail.filter((a) => a.weekday === dow).map((a) => a.start_time.slice(0, 5)).sort().map((t) => {
      const start = at(key, t).getTime();
      const end = start + (minutes || 60) * 6e4;
      const taken = S.busy.some(([s, e]) => s < end && e > start);
      return { t, past: start < limit, taken, closed };
    });
  }
  const freeCount = (key, minutes) => slotsFor(key, minutes).filter((s) => !s.past && !s.taken && !s.closed).length;

  /* ---------- navegação ---------- */
  function renderNav(route) {
    const link = (href, label) => '<a href="#/' + href + '"' + (route.split('/')[0] === href.split('/')[0] ? ' aria-current="page"' : '') + '>' + label + '</a>';
    let html = link('', tr('Agendar', 'Book'));
    if (!S.session) html += link('entrar', tr('Entrar', 'Sign in'));
    else {
      html += isTeacher() ? link('professor/agenda', tr('Painel do professor', 'Teacher dashboard')) : link('minhas-aulas', tr('Minhas aulas', 'My lessons'));
      html += '<button data-act="logout">' + tr('Sair', 'Sign out') + '</button>';
    }
    nav.innerHTML = html;
  }
  function route() { return location.hash.replace(/^#\/?/, ''); }

  // Links de e-mail do Supabase voltam com "#access_token=...&type=recovery" ou "#error=..." no endereço.
  const initialHash = location.hash;
  let recovering = /type=recovery/.test(initialHash);
  let linkError = /error_code=|error=/.test(initialHash) && !/access_token=/.test(initialHash)
    ? tr('Esse link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".', 'This link has expired or was already used. Request a new one under "Forgot my password".') : '';

  async function render() {
    const r = route();
    renderNav(r);
    window.scrollTo(0, 0);
    try {
      if (r === '' ) return renderHome();
      if (r === 'entrar') return renderAuth();
      if (r === 'privacidade') return renderPrivacy();
      if (!S.session) { location.hash = '#/entrar'; return; }
      if (r === 'nova-senha') return renderNewPassword();
      if (r === 'minhas-aulas') return await renderStudent();
      if (r.startsWith('professor')) {
        if (!isTeacher()) { view.innerHTML = '<p class="note">' + tr('Esta área é só para o professor.', 'This area is for the teacher only.') + '</p>'; return; }
        const [, tab, id] = r.split('/');
        if (tab === 'alunos' && id) return await renderStudentDetail(id);
        if (tab === 'alunos') return await renderStudents();
        if (tab === 'financeiro') return await renderFinance();
        if (tab === 'config') return await renderConfig();
        return await renderAgenda();
      }
      view.innerHTML = '<p class="note">' + tr('Página não encontrada. <a href="#/">Voltar ao início</a>.', 'Page not found. <a href="#/">Back to home</a>.') + '</p>';
    } catch (e) {
      view.innerHTML = '<p class="err">' + tr('Não foi possível carregar: ', "Couldn't load: ") + esc(friendly(e)) + '</p>';
    }
  }

  /* ---------- página inicial: apresentação + agendamento ---------- */
  function renderHome() {
    const st = S.settings;
    const active = S.types.filter((t) => t.active);
    const type = typeById(book.typeId);
    const minutes = type ? type.minutes : 60;
    const keys = dayKeys();
    if (!book.day || !keys.includes(book.day)) book.day = keys.find((k) => freeCount(k, minutes)) || keys[0];
    const slots = slotsFor(book.day, minutes).filter((s) => !s.past);
    const closed = S.blocked.includes(book.day);
    if (book.time && !slots.find((s) => s.t === book.time && !s.taken)) book.time = null;

    view.innerHTML =
      '<div class="home">' +
      '<aside class="intro">' +
        '<p class="hello" aria-label="Hello, Hola, Olá"><span>Hello.</span><span class="es">Hola.</span><span class="pt">Olá.</span></p>' +
        '<div class="stack" style="gap:6px"><h1>' + esc(st.teacher_name) + '</h1><p class="note">' + esc(st.tagline) + '</p></div>' +
        (st.bio ? '<p style="margin:0;max-width:52ch">' + esc(st.bio) + '</p>' : '') +
        '<div class="stack" style="gap:8px"><span class="eyebrow">' + tr('Valores por aula', 'Prices per lesson') + '</span><ul class="prices">' +
          active.map((t) => '<li><span>' + esc(t.label) + ' · ' + t.minutes + ' min</span><b>' + priceLabel(t.price) + '</b></li>').join('') +
        '</ul></div>' +
        '<div class="stack" style="gap:10px"><span class="eyebrow">' + tr('Como funciona', 'How it works') + '</span><ol class="how">' +
          tr('<li>Escolha idioma, tipo de aula, dia e horário.</li><li>Entre ou crie sua conta e confirme o agendamento.</li><li>Acompanhe suas aulas e pagamentos em "Minhas aulas".</li>',
             '<li>Pick a language, lesson type, day and time.</li><li>Sign in or create an account and confirm the booking.</li><li>Follow your lessons and payments under "My lessons".</li>') +
        '</ol></div>' +
      '</aside>' +
      '<section class="card" aria-label="' + tr('Agendar aula', 'Book a lesson') + '">' +
        '<div class="step"><h2><small>1</small>' + tr('Idioma', 'Language') + '</h2><div class="pills">' +
          Object.entries(LANGS).map(([k, v]) => '<button class="pill" data-act="lang" data-v="' + k + '" aria-pressed="' + (book.lang === k) + '">' + v + '</button>').join('') +
        '</div></div>' +
        '<div class="step"><h2><small>2</small>' + tr('Tipo de aula', 'Lesson type') + '</h2><div class="opts">' +
          active.map((t) => '<button class="opt" data-act="type" data-v="' + t.id + '" aria-pressed="' + (book.typeId === t.id) + '"><b>' + esc(t.label) + '</b><span>' + t.minutes + ' min · ' + priceLabel(t.price) + '</span></button>').join('') +
        '</div></div>' +
        '<div class="step"><h2><small>3</small>' + tr('Dia e horário', 'Day and time') + '</h2><div class="days">' +
          keys.map((k) => {
            const n = freeCount(k, minutes), d = noonOf(k), c = S.blocked.includes(k);
            return '<button class="day" data-act="day" data-v="' + k + '" aria-pressed="' + (k === book.day) + '"' + (n ? '' : ' disabled') + '><small>' + DOW_S[d.getUTCDay()] + '</small><b>' + Number(k.slice(8)) + '</b><em>' + (c ? tr('folga', 'day off') : n ? n + ' ' + (EN ? 'free' : 'livre' + (n > 1 ? 's' : '')) : '—') + '</em></button>';
          }).join('') +
        '</div>' +
        '<p class="note">' + esc(longDate(noonOf(book.day))) + ' · ' + tr('horário de Brasília', 'Brasília time') + '</p>' +
        ((closed || !slots.length) ? '<p class="note">' + tr('Sem horários neste dia. Escolha outra data.', 'No times on this day. Pick another date.') + '</p>' :
          '<div class="times">' + slots.map((s) => '<button class="time" data-act="time" data-v="' + s.t + '" aria-pressed="' + (book.time === s.t) + '"' + (s.taken ? ' disabled aria-label="' + s.t + ' ' + tr('ocupado', 'taken') + '"' : '') + '>' + s.t + '</button>').join('') + '</div>') +
        '</div>' +
        '<div class="step"><h2><small>4</small>' + tr('Confirmar', 'Confirm') + '</h2>' +
          '<div class="field"><label for="b-note">' + tr('Recado para o professor (opcional)', 'Note for the teacher (optional)') + '</label><textarea id="b-note" data-book="note" placeholder="' + tr('Ex.: quero treinar para uma entrevista em inglês', 'E.g. I want to practice for a job interview in English') + '">' + esc(book.note) + '</textarea></div>' +
          '<div class="ticket"><dl class="facts">' +
            '<dt>' + tr('Idioma', 'Language') + '</dt><dd>' + LANGS[book.lang] + '</dd>' +
            '<dt>' + tr('Aula', 'Lesson') + '</dt><dd>' + (type ? esc(type.label) + ' · ' + type.minutes + ' min · ' + priceLabel(type.price) : '—') + '</dd>' +
            '<dt>' + tr('Quando', 'When') + '</dt><dd>' + (book.time ? esc(longDate(noonOf(book.day))) + tr(' às ', ' at ') + book.time : tr('Escolha um horário', 'Pick a time')) + '</dd>' +
          '</dl>' +
          (S.session
            ? '<div class="row"><button class="btn" data-act="book"' + (book.time && type ? '' : ' disabled') + '>' + (st.auto_confirm ? tr('Confirmar agendamento', 'Confirm booking') : tr('Enviar pedido de aula', 'Send lesson request')) + '</button></div>'
            : '<div class="row"><a class="btn" href="#/entrar">' + tr('Entrar para agendar', 'Sign in to book') + '</a><span class="note">' + tr('Sua escolha fica guardada.', 'Your choice is saved.') + '</span></div>') +
          '<p class="err" id="book-err" hidden></p></div>' +
        '</div>' +
      '</section></div>';
  }

  async function doBook(btn) {
    const err = document.getElementById('book-err');
    btn.disabled = true; err.hidden = true;
    try {
      await q(sb.from('bookings').insert({
        lesson_type_id: book.typeId,
        language: book.lang,
        starts_at: at(book.day, book.time).toISOString(),
        student_id: S.session.user.id,
        student_note: book.note.trim(),
      }));
      book.time = null; book.note = ''; saveBook();
      await loadPublic();
      toast(S.settings.auto_confirm ? tr('Aula agendada!', 'Lesson booked!') : tr('Pedido enviado. Você verá a confirmação em "Minhas aulas".', 'Request sent. You will see the confirmation under "My lessons".'));
      location.hash = '#/minhas-aulas';
    } catch (e) {
      err.textContent = friendly(e); err.hidden = false; btn.disabled = false;
      await loadPublic(); // atualiza horários ocupados
    }
  }

  /* ---------- entrar / criar conta ---------- */
  let authMode = 'login';
  function renderAuth() {
    if (S.session) { location.hash = '#/'; return; }
    const signup = authMode === 'signup';
    view.innerHTML =
      '<section class="card auth">' +
        '<div class="pills"><button class="pill" data-act="authmode" data-v="login" aria-pressed="' + !signup + '">' + tr('Entrar', 'Sign in') + '</button><button class="pill" data-act="authmode" data-v="signup" aria-pressed="' + signup + '">' + tr('Criar conta', 'Create account') + '</button></div>' +
        '<form id="auth-form" class="stack" novalidate>' +
          (signup ?
            '<div class="field"><label for="a-name">' + tr('Nome completo', 'Full name') + '</label><input id="a-name" name="full_name" required autocomplete="name"></div>' +
            '<div class="field"><label for="a-phone">' + tr('WhatsApp com DDD', 'WhatsApp number') + '</label><input id="a-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="(11) 91234-5678"></div>' : '') +
          '<div class="field"><label for="a-email">E-mail</label><input id="a-email" name="email" type="email" required autocomplete="email"></div>' +
          '<div class="field"><label for="a-pass">' + tr('Senha', 'Password') + (signup ? tr(' (mínimo de 8 caracteres)', ' (at least 8 characters)') : '') + '</label><input id="a-pass" name="password" type="password" required minlength="' + (signup ? 8 : 6) + '" autocomplete="' + (signup ? 'new-password' : 'current-password') + '"></div>' +
          (signup ? '<label class="check" for="a-consent"><input id="a-consent" name="consent" type="checkbox" required> <span>' + tr('Li e aceito a <a href="#/privacidade" target="_blank" rel="noopener">Política de Privacidade</a>.', 'I have read and accept the <a href="#/privacidade" target="_blank" rel="noopener">Privacy Policy</a>.') + '</span></label>' : '') +
          '<button class="btn" type="submit">' + (signup ? tr('Criar conta', 'Create account') : tr('Entrar', 'Sign in')) + '</button>' +
          '<p class="err" id="auth-err"' + (linkError ? '>' + esc(linkError) : ' hidden>') + '</p><p class="okmsg" id="auth-ok" hidden></p>' +
        '</form>' +
        (signup ? '' : '<button class="btn ghost sm" data-act="reset">' + tr('Esqueci minha senha', 'Forgot my password') + '</button>') +
      '</section>';
  }
  async function submitAuth(form) {
    const f = Object.fromEntries(new FormData(form));
    const err = document.getElementById('auth-err'), ok = document.getElementById('auth-ok');
    err.hidden = true; ok.hidden = true;
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      if (authMode === 'signup') {
        if (!f.full_name.trim()) throw new Error(tr('Informe seu nome.', 'Enter your name.'));
        if (f.password.length < 8) throw new Error(tr('A senha precisa ter pelo menos 8 caracteres.', 'The password needs at least 8 characters.'));
        if (!f.consent) throw new Error(tr('Para criar a conta, aceite a Política de Privacidade.', 'To create an account, accept the Privacy Policy.'));
        const data = await q(sb.auth.signUp({
          email: f.email.trim(), password: f.password,
          options: { data: { full_name: f.full_name.trim(), phone: (f.phone || '').trim(), consent_version: PRIVACY_VERSION }, emailRedirectTo: location.origin + location.pathname },
        }));
        if (!data.session) { ok.textContent = tr('Conta criada. Abra o link que enviamos para ', 'Account created. Open the link we sent to ') + f.email.trim() + tr(' e depois entre aqui.', ' and then sign in here.'); ok.hidden = false; authMode = 'login'; }
      } else {
        await q(sb.auth.signInWithPassword({ email: f.email.trim(), password: f.password }));
      }
    } catch (e) { err.textContent = friendly(e); err.hidden = false; }
    btn.disabled = false;
  }

  /* ---------- nova senha (link de "Esqueci minha senha") ---------- */
  function renderNewPassword() {
    view.innerHTML =
      '<section class="card auth"><div class="stack" style="gap:4px"><h1>' + tr('Criar nova senha', 'Create a new password') + '</h1><p class="note">' + tr('Para a conta ', 'For the account ') + esc(S.session.user.email) + '.</p></div>' +
        '<form id="newpass-form" class="stack" novalidate>' +
          '<div class="field"><label for="np-1">' + tr('Nova senha (mínimo de 8 caracteres)', 'New password (at least 8 characters)') + '</label><input id="np-1" name="p1" type="password" minlength="8" required autocomplete="new-password"></div>' +
          '<div class="field"><label for="np-2">' + tr('Repita a nova senha', 'Repeat the new password') + '</label><input id="np-2" name="p2" type="password" minlength="8" required autocomplete="new-password"></div>' +
          '<button class="btn" type="submit">' + tr('Salvar nova senha', 'Save new password') + '</button>' +
        '</form>' +
      '</section>';
  }

  /* ---------- área do aluno ---------- */
  function balanceOf(bookings, payments) {
    const now = Date.now();
    const due = bookings.filter((b) => b.status === 'concluida' || b.status === 'faltou' || (b.status === 'confirmada' && new Date(b.starts_at).getTime() < now))
      .reduce((s, b) => s + Number(b.price), 0);
    const paid = payments.reduce((s, p) => s + Number(p.amount), 0);
    return { due, paid, balance: paid - due };
  }
  function balanceText(bal) {
    if (Math.abs(bal) < 0.005) return '<span class="chip good">' + tr('Em dia', 'Up to date') + '</span>';
    return bal > 0 ? '<span class="chip good">' + tr('Crédito de ', 'Credit of ') + money(bal) + '</span>' : '<span class="chip bad">' + tr('Em aberto ', 'Owed ') + money(-bal) + '</span>';
  }

  async function renderStudent() {
    const uid = S.session.user.id;
    const [bookings, payments] = await Promise.all([
      q(sb.from('bookings').select('*').eq('student_id', uid).order('starts_at', { ascending: false })),
      q(sb.from('payments').select('*').eq('student_id', uid).order('paid_on', { ascending: false })),
    ]);
    const now = Date.now();
    const upcoming = bookings.filter((b) => new Date(b.ends_at).getTime() > now && ['pendente', 'confirmada'].includes(b.status)).reverse();
    const past = bookings.filter((b) => !upcoming.includes(b));
    const fin = balanceOf(bookings, payments);
    const p = S.profile, st = S.settings;
    const limit = now + st.notice_hours * 36e5;

    view.innerHTML = '<div class="stack-lg">' +
      '<div class="stack" style="gap:4px"><span class="eyebrow">' + tr('Minhas aulas', 'My lessons') + '</span><h1>' + tr('Olá, ', 'Hi, ') + esc((p.full_name || tr('aluno', 'student')).split(' ')[0]) + '</h1></div>' +
      '<section class="stack"><div class="row between"><h2>' + tr('Próximas aulas', 'Upcoming lessons') + '</h2><a class="btn sm" href="#/">' + tr('Agendar outra aula', 'Book another lesson') + '</a></div>' +
        (upcoming.length ? upcoming.map((b) =>
          '<div class="lesson"><div class="row between"><b>' + esc(b.lesson_label) + ' · ' + LANGS[b.language] + '</b>' + chip(b.status) + '</div>' +
          '<span class="when">' + esc(dateTime(b.starts_at)) + '</span>' +
          (new Date(b.starts_at).getTime() > limit ? '<div><button class="btn danger sm" data-act="cancel" data-v="' + b.id + '">' + tr('Cancelar aula', 'Cancel lesson') + '</button></div>' : '<p class="note">' + tr('Para cancelar com menos de ' + st.notice_hours + ' horas, fale com o professor.', 'To cancel with less than ' + st.notice_hours + ' hours notice, contact the teacher.') + '</p>') +
          '</div>').join('') : '<p class="note">' + tr('Você não tem aulas marcadas. <a href="#/">Escolha um horário</a>.', 'You have no lessons booked. <a href="#/">Pick a time</a>.') + '</p>') +
      '</section>' +
      '<section class="stack"><h2>' + tr('Pagamentos', 'Payments') + '</h2>' +
        '<div class="stats"><div class="stat"><span>' + tr('Situação', 'Status') + '</span><div>' + balanceText(fin.balance) + '</div></div><div class="stat"><span>' + tr('Total pago', 'Total paid') + '</span><b>' + money(fin.paid) + '</b></div><div class="stat"><span>' + tr('Aulas dadas', 'Lessons taught') + '</span><b>' + money(fin.due) + '</b></div></div>' +
        (st.pix_key ? '<div class="ticket"><span class="eyebrow">' + tr('Chave Pix do professor', "Teacher's Pix key") + '</span><div class="row"><b class="mono" style="user-select:all;overflow-wrap:anywhere">' + esc(st.pix_key) + '</b><button class="btn ghost sm" data-act="copy" data-v="' + esc(st.pix_key) + '">' + tr('Copiar', 'Copy') + '</button></div><p class="note">' + tr('Depois de pagar, mande o comprovante ao professor. Ele registra o pagamento aqui.', 'After paying, send the receipt to the teacher. They log the payment here.') + '</p></div>' : '') +
        (payments.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>' + tr('Data', 'Date') + '</th><th>' + tr('Forma', 'Method') + '</th><th class="num">' + tr('Valor', 'Amount') + '</th></tr></thead><tbody>' +
          payments.map((x) => '<tr><td>' + shortDate(noonOf(x.paid_on)) + '</td><td>' + METHODS[x.method] + '</td><td class="num">' + money(x.amount) + '</td></tr>').join('') + '</tbody></table></div>' : '') +
      '</section>' +
      (past.length ? '<section class="stack"><h2>' + tr('Histórico', 'History') + '</h2><div class="tablewrap"><table class="list"><thead><tr><th>' + tr('Data', 'Date') + '</th><th>' + tr('Aula', 'Lesson') + '</th><th>' + tr('Situação', 'Status') + '</th><th class="num">' + tr('Valor', 'Price') + '</th></tr></thead><tbody>' +
        past.map((b) => '<tr><td>' + shortDate(new Date(b.starts_at)) + ' ' + timeOf(new Date(b.starts_at)) + '</td><td>' + esc(b.lesson_label) + ' · ' + LANGS[b.language] + '</td><td>' + chip(b.status) + '</td><td class="num">' + priceLabel(b.price) + '</td></tr>').join('') +
        '</tbody></table></div></section>' : '') +
      '<section class="card"><h2>' + tr('Meus dados', 'My details') + '</h2><form id="profile-form" class="fields">' +
        '<div class="field"><label for="p-name">' + tr('Nome', 'Name') + '</label><input id="p-name" name="full_name" value="' + esc(p.full_name) + '" required></div>' +
        '<div class="field"><label for="p-phone">WhatsApp</label><input id="p-phone" name="phone" inputmode="tel" value="' + esc(p.phone) + '"></div>' +
        '<div class="field"><label for="p-level">' + tr('Meu nível', 'My level') + '</label><select id="p-level" name="level"><option value="">' + tr('Escolha…', 'Choose…') + '</option>' + LEVELS.map((l) => '<option' + (p.level === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
        '<div class="field"><label>E-mail</label><input value="' + esc(S.session.user.email) + '" disabled></div>' +
        '<div class="field full"><label for="p-goal">' + tr('Meu objetivo', 'My goal') + '</label><textarea id="p-goal" name="goal" placeholder="' + tr('Ex.: viagem, trabalho, prova', 'E.g. travel, work, an exam') + '">' + esc(p.goal) + '</textarea></div>' +
        '<div class="field full"><div class="row"><button class="btn" type="submit">' + tr('Salvar dados', 'Save details') + '</button></div></div>' +
      '</form></section>' +
      '<section class="card"><h2>' + tr('Privacidade', 'Privacy') + '</h2>' +
        (p.consent_at
          ? '<p class="note">' + tr('Você aceitou a <a href="#/privacidade">Política de Privacidade</a> em ', 'You accepted the <a href="#/privacidade">Privacy Policy</a> on ') + shortDate(new Date(p.consent_at)) + '.</p>'
          : '<div class="ticket"><p style="margin:0">' + tr('Leia a <a href="#/privacidade">Política de Privacidade</a>, que explica como seus dados são usados.', 'Read the <a href="#/privacidade">Privacy Policy</a>, which explains how your data is used.') + '</p><div><button class="btn sm" data-act="accept-privacy">' + tr('Li e aceito', 'I accept') + '</button></div></div>') +
        '<div class="row"><button class="btn ghost" data-act="export">' + tr('Baixar meus dados', 'Download my data') + '</button><button class="btn danger" data-act="delete-account">' + tr('Excluir minha conta', 'Delete my account') + '</button></div>' +
        '<div id="delete-box" class="ticket" hidden><p style="margin:0">' + tr('<b>Isso apaga de vez</b> sua conta, suas aulas marcadas, o histórico e os pagamentos registrados. Não dá para desfazer.', '<b>This permanently deletes</b> your account, booked lessons, history and recorded payments. It cannot be undone.') + '</p>' +
          '<div class="field"><label for="d-confirm">' + tr('Digite EXCLUIR para confirmar', 'Type DELETE to confirm') + '</label><input id="d-confirm" autocomplete="off"></div>' +
          '<div class="row"><button class="btn danger" data-act="delete-confirm">' + tr('Excluir minha conta agora', 'Delete my account now') + '</button><button class="btn ghost sm" data-act="delete-cancel">' + tr('Voltar', 'Back') + '</button></div></div>' +
      '</section>' +
    '</div>';
  }

  /* ---------- LGPD ---------- */
  function renderPrivacy() {
    const st = S.settings;
    const name = esc(st.teacher_name);
    const contact = '<b>' + esc(APP_CONFIG.contactEmail) + '</b>' + (st.whatsapp ? tr(' ou pelo WhatsApp <b>', ' or on WhatsApp <b>') + esc(st.whatsapp) + '</b>' : '');
    view.innerHTML = '<article class="card prose">' +
      '<div class="stack" style="gap:4px"><span class="eyebrow">' + tr('Versão de ', 'Version of ') + shortDate(noonOf(PRIVACY_VERSION)) + '</span><h1>' + tr('Política de Privacidade', 'Privacy Policy') + '</h1></div>' +
      (EN
        ? '<p>This site is used by <b>' + name + '</b> to book and organize English and Spanish lessons. Here we explain, in plain language, what personal data we keep, why, and your rights under Brazil\'s General Data Protection Law (LGPD, Law 13.709/2018).</p>' +
          '<h2>Who is responsible for your data</h2><p>The data controller is ' + name + '. Contact them by email at ' + contact + '.</p>' +
          '<h2>What data we keep</h2><ul>' +
            '<li><b>Account:</b> name, email, WhatsApp and password. The password is encrypted, and not even the teacher can see it.</li>' +
            '<li><b>Study profile:</b> level and goal, if you fill them in.</li>' +
            '<li><b>Lessons:</b> days, times, language, lesson type, status and any notes you send.</li>' +
            '<li><b>Payments:</b> amount, date and payment method recorded by the teacher. We do not store card or bank account details.</li>' +
            '<li><b>Teacher notes</b> about your learning.</li>' +
          '</ul>' +
          '<h2>What we use it for</h2><ul>' +
            '<li>Booking, confirming, rescheduling and teaching lessons (performance of a contract, art. 7, V).</li>' +
            '<li>Contacting you about lessons by WhatsApp or email.</li>' +
            '<li>Tracking payments and keeping financial records (performance of a contract and legal obligation, art. 7, II and V).</li>' +
          '</ul><p>We do not sell or share your data for advertising.</p>' +
          '<h2>Where the data is stored</h2><p>The site uses two services: <b>Supabase</b>, which stores the database on servers in São Paulo, and <b>Cloudflare</b>, which delivers the site\'s pages. Both follow security standards and only process data to make the site work. As they are companies based outside Brazil, there may be an international data transfer under art. 33 of the LGPD.</p>' +
          '<h2>Who sees what</h2><p>You only see your own data. Only the teacher sees all students\' data. Other students only see that a time slot is taken, never by whom.</p>' +
          '<h2>How long</h2><p>For as long as your account exists. When you delete your account, all your data is permanently erased.</p>' +
          '<h2>Your rights</h2><ul>' +
            '<li><b>View and correct</b> your data under "My lessons → My details".</li>' +
            '<li><b>Download a copy</b> of everything under "My lessons → Download my data".</li>' +
            '<li><b>Delete</b> your account and all data under "My lessons → Delete my account".</li>' +
            '<li>Ask for information, withdraw consent or make any other request using the contact above. You can also file a complaint with the ANPD (gov.br/anpd).</li>' +
          '</ul>' +
          '<h2>Cookies</h2><p>The site does not use advertising cookies or tracking tools. It only stores in your browser what is needed to keep you signed in and remember the lesson you were choosing.</p>' +
          '<h2>Changes</h2><p>If this policy changes, the date at the top is updated and we let you know on the site.</p>'
        : '<p>Este site é usado por <b>' + name + '</b> para agendar e organizar aulas de inglês e espanhol. Aqui explicamos, de forma simples, quais dados pessoais guardamos, para quê e quais são os seus direitos pela Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>' +
          '<h2>Quem cuida dos seus dados</h2><p>O responsável (controlador) é ' + name + '. Fale com ele pelo e-mail ' + contact + '.</p>' +
          '<h2>Quais dados guardamos</h2><ul>' +
            '<li><b>Cadastro:</b> nome, e-mail, WhatsApp e senha. A senha fica criptografada e nem o professor consegue vê-la.</li>' +
            '<li><b>Perfil de estudo:</b> nível e objetivo, se você preencher.</li>' +
            '<li><b>Aulas:</b> dias, horários, idioma, tipo de aula, situação e recados que você enviar.</li>' +
            '<li><b>Pagamentos:</b> valor, data e forma de pagamento que o professor registrar. Não guardamos dados de cartão nem de conta bancária.</li>' +
            '<li><b>Anotações do professor</b> sobre o seu aprendizado.</li>' +
          '</ul>' +
          '<h2>Para que usamos</h2><ul>' +
            '<li>Agendar, confirmar, remarcar e dar as aulas (execução do contrato, art. 7º, V).</li>' +
            '<li>Falar com você sobre as aulas pelo WhatsApp ou e-mail.</li>' +
            '<li>Controlar pagamentos e manter registros financeiros (execução do contrato e cumprimento de obrigação legal, art. 7º, II e V).</li>' +
          '</ul><p>Não vendemos nem compartilhamos seus dados para publicidade.</p>' +
          '<h2>Onde os dados ficam</h2><p>O site usa dois serviços: o <b>Supabase</b>, que guarda o banco de dados em servidores em São Paulo, e a <b>Cloudflare</b>, que entrega as páginas do site. Os dois seguem padrões de segurança e só tratam os dados para fazer o site funcionar. Como são empresas de fora do Brasil, pode haver transferência internacional de dados nos termos do art. 33 da LGPD.</p>' +
          '<h2>Quem vê o quê</h2><p>Você só vê os seus próprios dados. Só o professor vê os dados de todos os alunos. Outros alunos veem apenas que um horário está ocupado, nunca por quem.</p>' +
          '<h2>Por quanto tempo</h2><p>Enquanto sua conta existir. Quando você excluir a conta, todos os seus dados são apagados de forma definitiva.</p>' +
          '<h2>Seus direitos</h2><ul>' +
            '<li><b>Ver e corrigir</b> seus dados em "Minhas aulas → Meus dados".</li>' +
            '<li><b>Baixar uma cópia</b> de tudo em "Minhas aulas → Baixar meus dados".</li>' +
            '<li><b>Apagar</b> sua conta e todos os dados em "Minhas aulas → Excluir minha conta".</li>' +
            '<li>Pedir informações, revogar o consentimento ou fazer qualquer outra solicitação pelo contato acima. Você também pode reclamar à ANPD (gov.br/anpd).</li>' +
          '</ul>' +
          '<h2>Cookies</h2><p>O site não usa cookies de propaganda nem ferramentas de rastreamento. Ele só guarda no seu navegador o necessário para manter você conectado e lembrar a aula que você estava escolhendo.</p>' +
          '<h2>Mudanças</h2><p>Se esta política mudar, a data no topo é atualizada e avisamos no site.</p>') +
    '</article>';
  }

  async function exportMyData() {
    const uid = S.session.user.id;
    const [profile, bookings, payments] = await Promise.all([
      q(sb.from('profiles').select('full_name, phone, level, goal, created_at, consent_at, consent_version').eq('id', uid).single()),
      q(sb.from('bookings').select('lesson_label, language, starts_at, ends_at, status, price, student_note, created_at').eq('student_id', uid).order('starts_at')),
      q(sb.from('payments').select('amount, method, paid_on, note, created_at').eq('student_id', uid).order('paid_on')),
    ]);
    const data = EN
      ? { exported_at: new Date().toISOString(), email: S.session.user.email, profile, lessons: bookings, payments }
      : { exportado_em: new Date().toISOString(), email: S.session.user.email, perfil: profile, aulas: bookings, pagamentos: payments };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = tr('meus-dados-aulas.json', 'my-lesson-data.json');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- painel do professor ---------- */
  function tabs(active) {
    const t = [['agenda', tr('Agenda', 'Schedule')], ['alunos', tr('Alunos', 'Students')], ['financeiro', tr('Financeiro', 'Finances')], ['config', tr('Configurações', 'Settings')]];
    return '<nav class="tabs" aria-label="' + tr('Painel', 'Dashboard') + '">' + t.map(([k, v]) => '<a href="#/professor/' + k + '"' + (k === active ? ' aria-current="page"' : '') + '>' + v + '</a>').join('') + '</nav>';
  }
  function payForm(studentId, bookingId, amount) {
    return '<form class="inline-form" data-form="payment" data-student="' + studentId + '"' + (bookingId ? ' data-booking="' + bookingId + '"' : '') + '>' +
      '<div class="field"><label>' + tr('Valor (R$)', 'Amount (R$)') + '</label><input name="amount" type="number" min="0.01" step="0.01" value="' + (Number(amount) > 0 ? Number(amount).toFixed(2) : '') + '" required></div>' +
      '<div class="field"><label>' + tr('Forma', 'Method') + '</label><select name="method">' + Object.entries(METHODS).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>' + tr('Data', 'Date') + '</label><input name="paid_on" type="date" value="' + keyOf(new Date()) + '" required></div>' +
      '<button class="btn sm" type="submit">' + tr('Registrar pagamento', 'Log payment') + '</button></form>';
  }

  async function renderAgenda() {
    const from = new Date(Date.now() - 30 * 864e5).toISOString();
    const [bookings, payments] = await Promise.all([
      q(sb.from('bookings').select('*, profiles(full_name, phone)').gte('starts_at', from).in('status', ['pendente', 'confirmada']).order('starts_at')),
      q(sb.from('payments').select('booking_id').not('booking_id', 'is', null)),
    ]);
    const paidIds = new Set(payments.map((p) => p.booking_id));
    const now = Date.now();
    const toMark = bookings.filter((b) => new Date(b.ends_at).getTime() <= now);
    const next = bookings.filter((b) => new Date(b.ends_at).getTime() > now);
    const pending = next.filter((b) => b.status === 'pendente');
    const groups = {};
    next.forEach((b) => { const k = keyOf(new Date(b.starts_at)); (groups[k] = groups[k] || []).push(b); });

    const card = (b, past) => {
      const name = b.profiles ? b.profiles.full_name : tr('Aluno', 'Student');
      const wa = waNumber(b.profiles && b.profiles.phone);
      return '<div class="lesson"><div class="row between"><b><a href="#/professor/alunos/' + b.student_id + '">' + esc(name || tr('Aluno sem nome', 'Unnamed student')) + '</a></b>' + chip(b.status) + '</div>' +
        '<span class="when">' + timeOf(new Date(b.starts_at)) + '–' + timeOf(new Date(b.ends_at)) + ' · ' + esc(b.lesson_label) + ' · ' + LANGS[b.language] + ' · ' + priceLabel(b.price) + (paidIds.has(b.id) ? tr(' · pago', ' · paid') : '') + '</span>' +
        (b.student_note ? '<p class="note">“' + esc(b.student_note) + '”</p>' : '') +
        '<div class="row">' +
          (b.status === 'pendente' ? '<button class="btn sm" data-act="status" data-s="confirmada" data-v="' + b.id + '">' + tr('Confirmar', 'Confirm') + '</button>' : '') +
          (past ? '<button class="btn sm" data-act="status" data-s="concluida" data-v="' + b.id + '">' + tr('Aula dada', 'Lesson taught') + '</button><button class="btn ghost sm" data-act="status" data-s="faltou" data-v="' + b.id + '">' + tr('Faltou', 'No-show') + '</button>' : '') +
          '<button class="btn danger sm" data-act="status" data-s="cancelada" data-v="' + b.id + '">' + tr('Cancelar', 'Cancel') + '</button>' +
          (wa ? '<a class="btn ghost sm" target="_blank" rel="noopener" href="https://wa.me/' + wa + '">WhatsApp</a>' : '') +
        '</div>' +
        (past && Number(b.price) > 0 && !paidIds.has(b.id) ? payForm(b.student_id, b.id, b.price) : '') +
      '</div>';
    };

    view.innerHTML = '<div class="stack-lg">' + tabs('agenda') +
      '<div class="stats"><div class="stat"><span>' + tr('Próximas aulas', 'Upcoming lessons') + '</span><b>' + next.length + '</b></div><div class="stat"><span>' + tr('Aguardando confirmação', 'Awaiting confirmation') + '</span><b>' + pending.length + '</b></div><div class="stat"><span>' + tr('Para marcar presença', 'Attendance to mark') + '</span><b>' + toMark.length + '</b></div></div>' +
      (toMark.length ? '<section class="stack"><h2>' + tr('Aulas que já passaram', 'Past lessons') + '</h2><p class="note">' + tr('Marque se a aula foi dada ou se o aluno faltou. Isso alimenta o financeiro.', 'Mark whether the lesson was taught or the student missed it. This feeds the finances.') + '</p>' + toMark.map((b) => '<div class="stack" style="gap:4px"><span class="note">' + esc(longDate(new Date(b.starts_at))) + '</span>' + card(b, true) + '</div>').join('') + '</section>' : '') +
      '<section class="stack"><h2>' + tr('Próximas aulas', 'Upcoming lessons') + '</h2>' +
        (next.length ? Object.keys(groups).map((k) => '<div class="daygroup"><h3>' + esc(longDate(noonOf(k))) + '</h3>' + groups[k].map((b) => card(b, false)).join('') + '</div>').join('') : '<p class="note">' + tr('Nenhuma aula marcada. Quando um aluno agendar, ela aparece aqui.', 'No lessons booked. When a student books one, it shows up here.') + '</p>') +
      '</section></div>';
  }

  async function loadAllFinance() {
    const [students, bookings, payments] = await Promise.all([
      q(sb.from('profiles').select('*').eq('role', 'student').order('full_name')),
      q(sb.from('bookings').select('id, student_id, starts_at, ends_at, status, price, lesson_label, language')),
      q(sb.from('payments').select('*, profiles(full_name)').order('paid_on', { ascending: false })),
    ]);
    const per = {};
    students.forEach((s) => { per[s.id] = { s, bookings: [], payments: [] }; });
    bookings.forEach((b) => per[b.student_id] && per[b.student_id].bookings.push(b));
    payments.forEach((p) => per[p.student_id] && per[p.student_id].payments.push(p));
    Object.values(per).forEach((x) => { x.fin = balanceOf(x.bookings, x.payments); });
    return { students, bookings, payments, per };
  }

  async function renderStudents() {
    const { students, per } = await loadAllFinance();
    const now = Date.now();
    view.innerHTML = '<div class="stack-lg">' + tabs('alunos') +
      '<div class="row between"><h2>' + plural(students.length, tr('aluno', 'student'), tr('alunos', 'students')) + '</h2><input class="inp" id="student-search" placeholder="' + tr('Buscar por nome', 'Search by name') + '" style="max-width:280px"></div>' +
      (students.length ? '<div class="tablewrap"><table class="list" id="student-table"><thead><tr><th>' + tr('Nome', 'Name') + '</th><th>' + tr('Nível', 'Level') + '</th><th>' + tr('Próxima aula', 'Next lesson') + '</th><th class="num">' + tr('Aulas', 'Lessons') + '</th><th>' + tr('Financeiro', 'Finances') + '</th></tr></thead><tbody>' +
        students.map((s) => {
          const x = per[s.id];
          const nextB = x.bookings.filter((b) => ['pendente', 'confirmada'].includes(b.status) && new Date(b.starts_at).getTime() > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
          const done = x.bookings.filter((b) => b.status === 'concluida').length;
          return '<tr data-name="' + esc((s.full_name || '').toLowerCase()) + '"><td><a href="#/professor/alunos/' + s.id + '">' + esc(s.full_name || tr('Sem nome', 'No name')) + '</a></td><td>' + esc(s.level || '—') + '</td><td>' + (nextB ? shortDate(new Date(nextB.starts_at)) + ' ' + timeOf(new Date(nextB.starts_at)) : '—') + '</td><td class="num">' + done + '</td><td>' + balanceText(x.fin.balance) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="note">' + tr('Nenhum aluno cadastrado ainda. Quando alguém criar conta no site, aparece aqui.', 'No students yet. When someone creates an account on the site, they show up here.') + '</p>') +
    '</div>';
  }

  async function renderStudentDetail(id) {
    const [s, bookings, payments, notes] = await Promise.all([
      q(sb.from('profiles').select('*').eq('id', id).single()),
      q(sb.from('bookings').select('*').eq('student_id', id).order('starts_at', { ascending: false })),
      q(sb.from('payments').select('*').eq('student_id', id).order('paid_on', { ascending: false })),
      q(sb.from('student_notes').select('*').eq('student_id', id).maybeSingle()),
    ]);
    const fin = balanceOf(bookings, payments);
    const wa = waNumber(s.phone);
    view.innerHTML = '<div class="stack-lg">' + tabs('alunos') +
      '<div class="stack" style="gap:4px"><a href="#/professor/alunos">' + tr('← Todos os alunos', '← All students') + '</a><h1>' + esc(s.full_name || tr('Sem nome', 'No name')) + '</h1><p class="note">' + tr('Aluno desde ', 'Student since ') + shortDate(new Date(s.created_at)) + '</p></div>' +
      '<div class="stats"><div class="stat"><span>' + tr('Situação', 'Status') + '</span><div>' + balanceText(fin.balance) + '</div></div><div class="stat"><span>' + tr('Total pago', 'Total paid') + '</span><b>' + money(fin.paid) + '</b></div><div class="stat"><span>' + tr('Aulas cobradas', 'Lessons charged') + '</span><b>' + money(fin.due) + '</b></div><div class="stat"><span>' + tr('Aulas dadas', 'Lessons taught') + '</span><b>' + bookings.filter((b) => b.status === 'concluida').length + '</b></div></div>' +
      '<section class="card"><h2>' + tr('Ficha', 'Profile') + '</h2><dl class="facts">' +
        '<dt>WhatsApp</dt><dd>' + (s.phone ? esc(s.phone) + (wa ? ' · <a target="_blank" rel="noopener" href="https://wa.me/' + wa + '">' + tr('abrir conversa', 'open chat') + '</a>' : '') : '—') + '</dd>' +
        '<dt>' + tr('Nível', 'Level') + '</dt><dd>' + esc(s.level || '—') + '</dd><dt>' + tr('Objetivo', 'Goal') + '</dt><dd>' + esc(s.goal || '—') + '</dd></dl>' +
        '<form data-form="notes" data-student="' + id + '" class="stack"><div class="field"><label for="n-notes">' + tr('Minhas anotações (o aluno não vê)', "My notes (the student can't see them)") + '</label><textarea id="n-notes" name="notes" placeholder="' + tr('Material usado, pontos para revisar, próximos temas…', 'Materials used, points to review, next topics…') + '">' + esc(notes ? notes.notes : '') + '</textarea></div><div><button class="btn sm" type="submit">' + tr('Salvar anotações', 'Save notes') + '</button></div></form>' +
      '</section>' +
      '<section class="stack"><h2>' + tr('Registrar pagamento', 'Log payment') + '</h2>' + payForm(id, null, '') + '</section>' +
      '<p class="note">' + tr('Aceitou a Política de Privacidade: ', 'Accepted the Privacy Policy: ') + (s.consent_at ? shortDate(new Date(s.consent_at)) : tr('ainda não', 'not yet')) + '.</p>' +
      '<section class="stack"><h2>' + tr('Aulas', 'Lessons') + '</h2>' + (bookings.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>' + tr('Data', 'Date') + '</th><th>' + tr('Aula', 'Lesson') + '</th><th>' + tr('Situação', 'Status') + '</th><th class="num">' + tr('Valor', 'Price') + '</th></tr></thead><tbody>' +
        bookings.map((b) => '<tr><td>' + shortDate(new Date(b.starts_at)) + ' ' + timeOf(new Date(b.starts_at)) + '</td><td>' + esc(b.lesson_label) + ' · ' + LANGS[b.language] + '</td><td>' + chip(b.status) + '</td><td class="num">' + priceLabel(b.price) + '</td></tr>').join('') +
        '</tbody></table></div>' : '<p class="note">' + tr('Nenhuma aula ainda.', 'No lessons yet.') + '</p>') + '</section>' +
      '<section class="stack"><h2>' + tr('Pagamentos', 'Payments') + '</h2>' + (payments.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>' + tr('Data', 'Date') + '</th><th>' + tr('Forma', 'Method') + '</th><th>' + tr('Obs.', 'Note') + '</th><th class="num">' + tr('Valor', 'Amount') + '</th><th></th></tr></thead><tbody>' +
        payments.map((p) => '<tr><td>' + shortDate(noonOf(p.paid_on)) + '</td><td>' + METHODS[p.method] + '</td><td>' + esc(p.note) + '</td><td class="num">' + money(p.amount) + '</td><td><button class="btn ghost sm" data-act="delpay" data-v="' + p.id + '">' + tr('Excluir', 'Delete') + '</button></td></tr>').join('') +
        '</tbody></table></div>' : '<p class="note">' + tr('Nenhum pagamento registrado.', 'No payments recorded.') + '</p>') + '</section>' +
      '<section class="stack"><h2>' + tr('Excluir aluno', 'Delete student') + '</h2><p class="note">' + tr('Use quando o aluno pedir para apagar os dados dele (LGPD). Apaga a conta, as aulas, os pagamentos e as anotações. Não dá para desfazer.', 'Use this when a student asks for their data to be erased (LGPD). It deletes the account, lessons, payments and notes. It cannot be undone.') + '</p>' +
        '<div><button class="btn danger sm" data-act="delete-student" data-v="' + id + '">' + tr('Excluir aluno e todos os dados', 'Delete student and all data') + '</button></div></section>' +
    '</div>';
  }

  let financeMonth = keyOf(new Date()).slice(0, 7);
  async function renderFinance() {
    const { students, bookings, payments, per } = await loadAllFinance();
    const inMonth = (iso) => keyOf(new Date(iso)).slice(0, 7) === financeMonth;
    const monthPays = payments.filter((p) => p.paid_on.slice(0, 7) === financeMonth);
    const monthLessons = bookings.filter((b) => (b.status === 'concluida' || b.status === 'faltou') && inMonth(b.starts_at));
    const received = monthPays.reduce((s, p) => s + Number(p.amount), 0);
    const billed = monthLessons.reduce((s, b) => s + Number(b.price), 0);
    const debtors = Object.values(per).filter((x) => x.fin.balance < -0.005).sort((a, b) => a.fin.balance - b.fin.balance);
    const open = debtors.reduce((s, x) => s - x.fin.balance, 0);
    const label = new Intl.DateTimeFormat(LOC, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(financeMonth + '-15T12:00:00Z'));

    view.innerHTML = '<div class="stack-lg">' + tabs('financeiro') +
      '<div class="row between"><h2>' + esc(label.charAt(0).toUpperCase() + label.slice(1)) + '</h2><div class="field" style="max-width:200px"><label for="f-month">' + tr('Mês', 'Month') + '</label><input id="f-month" type="month" value="' + financeMonth + '"></div></div>' +
      '<div class="stats">' +
        '<div class="stat"><span>' + tr('Recebido no mês', 'Received this month') + '</span><b>' + money(received) + '</b></div>' +
        '<div class="stat"><span>' + tr('Aulas dadas no mês', 'Lessons taught this month') + '</span><b>' + money(billed) + '</b><span>' + plural(monthLessons.length, tr('aula', 'lesson'), tr('aulas', 'lessons')) + '</span></div>' +
        '<div class="stat"><span>' + tr('Em aberto (todos os meses)', 'Owed (all months)') + '</span><b>' + money(open) + '</b><span>' + plural(debtors.length, tr('aluno', 'student'), tr('alunos', 'students')) + '</span></div>' +
      '</div>' +
      '<section class="stack"><h2>' + tr('Registrar pagamento', 'Log payment') + '</h2>' +
        (students.length ? '<form class="inline-form" data-form="payment">' +
          '<div class="field" style="min-width:200px"><label>' + tr('Aluno', 'Student') + '</label><select name="student" required>' + students.map((s) => '<option value="' + s.id + '">' + esc(s.full_name || tr('Sem nome', 'No name')) + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>' + tr('Valor (R$)', 'Amount (R$)') + '</label><input name="amount" type="number" min="0.01" step="0.01" required></div>' +
          '<div class="field"><label>' + tr('Forma', 'Method') + '</label><select name="method">' + Object.entries(METHODS).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>' + tr('Data', 'Date') + '</label><input name="paid_on" type="date" value="' + keyOf(new Date()) + '" required></div>' +
          '<div class="field"><label>' + tr('Observação', 'Note') + '</label><input name="note" placeholder="' + tr('Ex.: pacote de 4 aulas', 'E.g. 4-lesson package') + '"></div>' +
          '<button class="btn sm" type="submit">' + tr('Registrar', 'Log') + '</button></form>' : '<p class="note">' + tr('Cadastre alunos primeiro.', 'Add students first.') + '</p>') +
      '</section>' +
      '<section class="stack"><h2>' + tr('Quem está devendo', 'Who owes money') + '</h2>' + (debtors.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>' + tr('Aluno', 'Student') + '</th><th class="num">' + tr('Em aberto', 'Owed') + '</th></tr></thead><tbody>' +
        debtors.map((x) => '<tr><td><a href="#/professor/alunos/' + x.s.id + '">' + esc(x.s.full_name || tr('Sem nome', 'No name')) + '</a></td><td class="num">' + money(-x.fin.balance) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="note">' + tr('Ninguém com pagamento em aberto.', 'Nobody owes anything.') + '</p>') + '</section>' +
      '<section class="stack"><h2>' + tr('Pagamentos do mês', "This month's payments") + '</h2>' + (monthPays.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>' + tr('Data', 'Date') + '</th><th>' + tr('Aluno', 'Student') + '</th><th>' + tr('Forma', 'Method') + '</th><th>' + tr('Obs.', 'Note') + '</th><th class="num">' + tr('Valor', 'Amount') + '</th><th></th></tr></thead><tbody>' +
        monthPays.map((p) => '<tr><td>' + shortDate(noonOf(p.paid_on)) + '</td><td>' + esc(p.profiles ? p.profiles.full_name : '') + '</td><td>' + METHODS[p.method] + '</td><td>' + esc(p.note) + '</td><td class="num">' + money(p.amount) + '</td><td><button class="btn ghost sm" data-act="delpay" data-v="' + p.id + '">' + tr('Excluir', 'Delete') + '</button></td></tr>').join('') +
        '</tbody></table></div>' : '<p class="note">' + tr('Nenhum pagamento registrado neste mês.', 'No payments recorded this month.') + '</p>') + '</section>' +
      '<section class="card"><h2>Backup</h2><p class="note">' + tr('O plano grátis não guarda cópias de segurança. Uma vez por mês, baixe as três planilhas e guarde numa pasta ou no Google Drive. Elas abrem no Excel e no Google Planilhas.', "The free plan doesn't keep backups. Once a month, download the three spreadsheets and keep them in a folder or on Google Drive. They open in Excel and Google Sheets.") + '</p>' +
        '<div class="row"><button class="btn ghost" data-act="backup" data-v="alunos">' + tr('Baixar alunos', 'Download students') + '</button><button class="btn ghost" data-act="backup" data-v="aulas">' + tr('Baixar aulas', 'Download lessons') + '</button><button class="btn ghost" data-act="backup" data-v="pagamentos">' + tr('Baixar pagamentos', 'Download payments') + '</button></div>' +
      '</section>' +
    '</div>';
  }

  // Planilha CSV que o Excel abre direto: em português, separador ";" e vírgula decimal; em inglês, "," e ponto.
  function downloadCsv(name, header, rows) {
    const sep = EN ? ',' : ';';
    const cell = (v) => { const s = v == null ? '' : String(v); return (s.includes(sep) || /["\n\r]/.test(s)) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const num = (v) => (EN ? Number(v || 0).toFixed(2) : Number(v || 0).toFixed(2).replace('.', ','));
    const text = '﻿' + [header, ...rows].map((r) => r.map((v) => (typeof v === 'number' ? num(v) : cell(v))).join(sep)).join('\r\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function backup(kind) {
    const stamp = keyOf(new Date());
    const { students, bookings, payments, per } = await loadAllFinance();
    const nameOf = Object.fromEntries(students.map((s) => [s.id, s.full_name]));
    const local = (iso) => shortDate(new Date(iso)) + ' ' + timeOf(new Date(iso));
    if (kind === 'alunos') {
      const notes = await q(sb.from('student_notes').select('student_id, notes'));
      const noteOf = Object.fromEntries(notes.map((n) => [n.student_id, n.notes]));
      downloadCsv(tr('alunos-', 'students-') + stamp + '.csv', EN ? ['Name', 'WhatsApp', 'Level', 'Goal', 'Signed up', 'Policy accepted', 'Total paid', 'Lessons charged', 'Balance', 'Notes'] : ['Nome', 'WhatsApp', 'Nível', 'Objetivo', 'Cadastro', 'Aceite da política', 'Total pago', 'Aulas cobradas', 'Saldo', 'Anotações'],
        students.map((s) => [s.full_name, s.phone, s.level, s.goal, local(s.created_at), s.consent_at ? local(s.consent_at) : '', per[s.id].fin.paid, per[s.id].fin.due, per[s.id].fin.balance, noteOf[s.id] || '']));
    } else if (kind === 'aulas') {
      downloadCsv(tr('aulas-', 'lessons-') + stamp + '.csv', EN ? ['Date and time', 'Student', 'Lesson', 'Language', 'Status', 'Price'] : ['Data e hora', 'Aluno', 'Aula', 'Idioma', 'Situação', 'Valor'],
        bookings.slice().sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((b) => [local(b.starts_at), nameOf[b.student_id] || '', b.lesson_label, LANGS[b.language], (STATUS[b.status] || [b.status])[0], Number(b.price)]));
    } else {
      downloadCsv(tr('pagamentos-', 'payments-') + stamp + '.csv', EN ? ['Date', 'Student', 'Method', 'Note', 'Amount'] : ['Data', 'Aluno', 'Forma', 'Observação', 'Valor'],
        payments.slice().sort((a, b) => a.paid_on.localeCompare(b.paid_on)).map((p) => [shortDate(noonOf(p.paid_on)), p.profiles ? p.profiles.full_name : '', METHODS[p.method], p.note, Number(p.amount)]));
    }
  }

  async function renderConfig() {
    await loadPublic();
    const st = S.settings;
    const order = [1, 2, 3, 4, 5, 6, 0];
    const has = (w, h) => S.avail.some((a) => a.weekday === w && a.start_time.slice(0, 5) === h);
    view.innerHTML = '<div class="stack-lg">' + tabs('config') +
      '<section class="card"><h2>' + tr('Apresentação e regras', 'Profile and rules') + '</h2><form id="settings-form" class="fields">' +
        '<div class="field"><label for="s-name">' + tr('Nome exibido', 'Display name') + '</label><input id="s-name" name="teacher_name" value="' + esc(st.teacher_name) + '" required></div>' +
        '<div class="field"><label for="s-wa">' + tr('Seu WhatsApp', 'Your WhatsApp') + '</label><input id="s-wa" name="whatsapp" inputmode="tel" value="' + esc(st.whatsapp) + '"></div>' +
        '<div class="field full"><label for="s-tag">' + tr('Frase de apresentação', 'Tagline') + '</label><input id="s-tag" name="tagline" value="' + esc(st.tagline) + '"></div>' +
        '<div class="field full"><label for="s-bio">' + tr('Sobre as aulas', 'About the lessons') + '</label><textarea id="s-bio" name="bio">' + esc(st.bio) + '</textarea></div>' +
        '<div class="field"><label for="s-pix">' + tr('Chave Pix (aparece para os alunos)', 'Pix key (shown to students)') + '</label><input id="s-pix" name="pix_key" value="' + esc(st.pix_key) + '"></div>' +
        '<div class="field"><label for="s-notice">' + tr('Antecedência mínima para marcar e cancelar (horas)', 'Minimum notice to book and cancel (hours)') + '</label><input id="s-notice" name="notice_hours" type="number" min="0" value="' + st.notice_hours + '"></div>' +
        '<div class="field"><label for="s-days">' + tr('Agenda aberta para os próximos (dias)', 'Calendar open for the next (days)') + '</label><input id="s-days" name="days_ahead" type="number" min="1" max="90" value="' + st.days_ahead + '"></div>' +
        '<div class="field"><label class="check"><input type="checkbox" name="auto_confirm"' + (st.auto_confirm ? ' checked' : '') + '> ' + tr('Confirmar agendamentos automaticamente', 'Confirm bookings automatically') + '</label><span class="note">' + tr('Desmarcado, cada pedido espera você confirmar na Agenda.', 'When unchecked, each request waits for you to confirm it in the Schedule.') + '</span></div>' +
        '<div class="field full"><div class="row"><button class="btn" type="submit">' + tr('Salvar', 'Save') + '</button></div></div>' +
      '</form></section>' +
      '<section class="card"><h2>' + tr('Tipos de aula e preços', 'Lesson types and prices') + '</h2><div class="tablewrap"><table class="list"><thead><tr><th>' + tr('Nome', 'Name') + '</th><th>' + tr('Duração', 'Length') + '</th><th>' + tr('Preço (R$)', 'Price (R$)') + '</th><th>' + tr('Ativa', 'Active') + '</th><th></th></tr></thead><tbody>' +
        S.types.map((t) => '<tr data-type="' + t.id + '"><td><input class="inp" name="label" value="' + esc(t.label) + '"></td><td><select class="inp" name="minutes">' + [30, 45, 60, 90].map((m) => '<option' + (m === t.minutes ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></td><td><input class="inp" name="price" type="number" min="0" step="5" value="' + Number(t.price) + '" style="max-width:110px"></td><td><input type="checkbox" name="active"' + (t.active ? ' checked' : '') + ' aria-label="' + tr('Ativa', 'Active') + '"></td><td><button class="btn sm" data-act="savetype" data-v="' + t.id + '">' + tr('Salvar', 'Save') + '</button></td></tr>').join('') +
      '</tbody></table></div><div><button class="btn ghost sm" data-act="addtype">' + tr('Adicionar tipo de aula', 'Add lesson type') + '</button></div></section>' +
      '<section class="card"><h2>' + tr('Horários de atendimento', 'Teaching hours') + '</h2><p class="note">' + tr('Clique para abrir ou fechar um horário. Vale para todas as semanas; muda na hora.', 'Click to open or close a slot. It applies to every week and takes effect right away.') + '</p><div class="weekwrap"><table class="week"><thead><tr><th></th>' + order.map((w) => '<th>' + DOW_S[w] + '</th>').join('') + '</tr></thead><tbody>' +
        HOURS.map((h) => '<tr><th class="h">' + h + '</th>' + order.map((w) => '<td><button data-act="wk" data-w="' + w + '" data-h="' + h + '" aria-pressed="' + has(w, h) + '" aria-label="' + DOW[w] + ' ' + h + '">' + (has(w, h) ? '✓' : '') + '</button></td>').join('') + '</tr>').join('') +
      '</tbody></table></div></section>' +
      '<section class="card"><h2>' + tr('Folgas e feriados', 'Days off and holidays') + '</h2><form class="inline-form" data-form="block"><div class="field"><label>' + tr('Dia sem aulas', 'Day without lessons') + '</label><input name="day" type="date" min="' + keyOf(new Date()) + '" required></div><button class="btn sm" type="submit">' + tr('Adicionar folga', 'Add day off') + '</button></form>' +
        (S.blocked.length ? '<div class="row">' + S.blocked.map((d) => '<span class="chip mute">' + shortDate(noonOf(d)) + ' <button class="btn ghost sm" style="padding:0 6px;border:0" data-act="unblock" data-v="' + d + '" aria-label="' + tr('Remover folga', 'Remove day off') + '">×</button></span>').join('') + '</div>' : '<p class="note">' + tr('Nenhuma folga marcada.', 'No days off set.') + '</p>') +
      '</section>' +
    '</div>';
  }

  /* ---------- eventos ---------- */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, v = b.dataset.v;
    try {
      if (a === 'lang') { book.lang = v; saveBook(); renderHome(); }
      else if (a === 'type') { book.typeId = v; saveBook(); renderHome(); }
      else if (a === 'day') { book.day = v; book.time = null; saveBook(); renderHome(); }
      else if (a === 'time') { book.time = v; saveBook(); renderHome(); }
      else if (a === 'book') await doBook(b);
      else if (a === 'authmode') { authMode = v; renderAuth(); }
      else if (a === 'logout') { await sb.auth.signOut(); location.hash = '#/'; }
      else if (a === 'reset') {
        const email = document.getElementById('a-email').value.trim();
        if (!email) { toast(tr('Digite seu e-mail no campo acima.', 'Type your email in the field above.')); return; }
        await q(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
        toast(tr('Enviamos um link para redefinir a senha.', 'We sent a link to reset your password.'));
      }
      else if (a === 'copy') {
        try { await navigator.clipboard.writeText(v); toast(tr('Copiado.', 'Copied.')); } catch (err) { toast(tr('Selecione o texto e copie.', 'Select the text and copy it.')); }
      }
      else if (a === 'cancel') {
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = tr('Clique de novo para cancelar', 'Click again to cancel'); return; }
        await q(sb.from('bookings').update({ status: 'cancelada' }).eq('id', v));
        await loadPublic(); toast(tr('Aula cancelada.', 'Lesson cancelled.')); await renderStudent();
      }
      else if (a === 'status') {
        if (b.dataset.s === 'cancelada' && b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = tr('Confirmar cancelamento', 'Confirm cancellation'); return; }
        await q(sb.from('bookings').update({ status: b.dataset.s }).eq('id', v));
        await loadPublic(); toast(STATUS[b.dataset.s][0] + '.'); await renderAgenda();
      }
      else if (a === 'delpay') {
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = tr('Confirmar', 'Confirm'); return; }
        await q(sb.from('payments').delete().eq('id', v));
        toast(tr('Pagamento excluído.', 'Payment deleted.')); await render();
      }
      else if (a === 'wk') {
        const w = Number(b.dataset.w), h = b.dataset.h + ':00';
        if (b.getAttribute('aria-pressed') === 'true') await q(sb.from('availability').delete().eq('weekday', w).eq('start_time', h));
        else await q(sb.from('availability').insert({ weekday: w, start_time: h }));
        const on = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', on); b.textContent = on ? '✓' : '';
        await loadPublic();
      }
      else if (a === 'savetype') {
        const row = b.closest('tr');
        await q(sb.from('lesson_types').update({
          label: row.querySelector('[name=label]').value.trim() || tr('Aula', 'Lesson'),
          minutes: Number(row.querySelector('[name=minutes]').value),
          price: Math.max(0, Number(row.querySelector('[name=price]').value) || 0),
          active: row.querySelector('[name=active]').checked,
        }).eq('id', v));
        toast(tr('Tipo de aula salvo.', 'Lesson type saved.')); await loadPublic();
      }
      else if (a === 'addtype') {
        await q(sb.from('lesson_types').insert({ label: tr('Nova aula', 'New lesson'), minutes: 60, price: 0, sort: S.types.length + 1, active: false }));
        await renderConfig(); toast(tr('Tipo criado como inativo. Ajuste e marque "Ativa".', 'Created as inactive. Adjust it and tick "Active".'));
      }
      else if (a === 'backup') { await backup(v); toast(tr('Planilha baixada.', 'Spreadsheet downloaded.')); }
      else if (a === 'accept-privacy') {
        await q(sb.rpc('accept_privacy', { version: PRIVACY_VERSION }));
        await loadProfile(); toast(tr('Obrigado!', 'Thank you!')); await renderStudent();
      }
      else if (a === 'export') { await exportMyData(); toast(tr('Arquivo com seus dados baixado.', 'Your data file was downloaded.')); }
      else if (a === 'delete-account') { document.getElementById('delete-box').hidden = false; document.getElementById('d-confirm').focus(); }
      else if (a === 'delete-cancel') { document.getElementById('delete-box').hidden = true; }
      else if (a === 'delete-confirm') {
        if (document.getElementById('d-confirm').value.trim().toUpperCase() !== tr('EXCLUIR', 'DELETE')) { toast(tr('Digite EXCLUIR para confirmar.', 'Type DELETE to confirm.')); return; }
        b.disabled = true;
        await q(sb.rpc('delete_my_account'));
        await sb.auth.signOut({ scope: 'local' });
        await loadPublic();
        toast(tr('Sua conta e seus dados foram apagados.', 'Your account and data were deleted.'));
        location.hash = '#/';
      }
      else if (a === 'delete-student') {
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = tr('Clique de novo para apagar tudo deste aluno', "Click again to erase all of this student's data"); return; }
        await q(sb.rpc('delete_student', { student: v }));
        await loadPublic(); toast(tr('Aluno e dados apagados.', 'Student and data deleted.')); location.hash = '#/professor/alunos';
      }
      else if (a === 'unblock') {
        await q(sb.from('blocked_days').delete().eq('day', v));
        await renderConfig();
      }
    } catch (err) { toast(friendly(err)); }
  });

  document.addEventListener('input', (e) => {
    if (e.target.dataset.book) { book[e.target.dataset.book] = e.target.value; saveBook(); }
    if (e.target.id === 'student-search') {
      const term = e.target.value.trim().toLowerCase();
      document.querySelectorAll('#student-table tbody tr').forEach((row) => { row.hidden = term && !row.dataset.name.includes(term); });
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'f-month' && e.target.value) { financeMonth = e.target.value; renderFinance(); }
  });

  document.addEventListener('submit', async (e) => {
    const f = e.target;
    e.preventDefault();
    const btn = f.querySelector('button[type=submit]');
    if (btn) btn.disabled = true;
    try {
      if (f.id === 'auth-form') { linkError = ''; await submitAuth(f); return; }
      const d = Object.fromEntries(new FormData(f));
      if (f.id === 'newpass-form') {
        if (d.p1.length < 8) throw new Error(tr('A senha precisa ter pelo menos 8 caracteres.', 'The password needs at least 8 characters.'));
        if (d.p1 !== d.p2) throw new Error(tr('As duas senhas não são iguais.', "The two passwords don't match."));
        await q(sb.auth.updateUser({ password: d.p1 }));
        recovering = false;
        toast(tr('Senha alterada. Você já está conectado.', "Password changed. You're signed in."));
        location.hash = isTeacher() ? '#/professor/agenda' : '#/minhas-aulas';
        return;
      }
      if (f.id === 'profile-form') {
        S.profile = await q(sb.from('profiles').update({ full_name: d.full_name.trim(), phone: d.phone.trim(), level: d.level, goal: d.goal.trim() }).eq('id', S.session.user.id).select().single());
        toast(tr('Dados salvos.', 'Details saved.'));
      } else if (f.id === 'settings-form') {
        await q(sb.from('settings').update({
          teacher_name: d.teacher_name.trim(), whatsapp: d.whatsapp.trim(), tagline: d.tagline.trim(), bio: d.bio.trim(), pix_key: d.pix_key.trim(),
          notice_hours: Math.max(0, Number(d.notice_hours) || 0), days_ahead: Math.min(90, Math.max(1, Number(d.days_ahead) || 21)), auto_confirm: !!d.auto_confirm,
        }).eq('id', 1));
        await loadPublic(); toast(tr('Configurações salvas.', 'Settings saved.'));
      } else if (f.dataset.form === 'payment') {
        await q(sb.from('payments').insert({
          student_id: f.dataset.student || d.student, booking_id: f.dataset.booking || null,
          amount: Number(d.amount), method: d.method, paid_on: d.paid_on, note: (d.note || '').trim(),
        }));
        toast(tr('Pagamento registrado.', 'Payment logged.')); await render();
      } else if (f.dataset.form === 'notes') {
        await q(sb.from('student_notes').upsert({ student_id: f.dataset.student, notes: d.notes, updated_at: new Date().toISOString() }));
        toast(tr('Anotações salvas.', 'Notes saved.'));
      } else if (f.dataset.form === 'block') {
        await q(sb.from('blocked_days').insert({ day: d.day }));
        await renderConfig(); toast(tr('Folga adicionada.', 'Day off added.'));
      }
    } catch (err) { toast(friendly(err)); }
    if (btn) btn.disabled = false;
  });

  window.addEventListener('hashchange', render);

  /* ---------- início ---------- */
  // Consultas ao Supabase dentro deste callback travam o cliente; por isso o setTimeout.
  sb.auth.onAuthStateChange((event, session) => {
    setTimeout(async () => {
      const changed = (session && session.user.id) !== (S.session && S.session.user.id);
      S.session = session;
      if (event === 'PASSWORD_RECOVERY') recovering = true;
      if (recovering && session && S.settings) {
        if (changed) { try { await loadProfile(); } catch (e) { S.profile = null; } }
        if (route() !== 'nova-senha') location.hash = '#/nova-senha'; else render();
        return;
      }
      if (!changed || !S.settings) return;
      try { await loadProfile(); } catch (e) { S.profile = null; }
      if (event === 'SIGNED_IN' && route() === 'entrar') location.hash = book.time ? '#/' : (isTeacher() ? '#/professor/agenda' : '#/minhas-aulas');
      else render();
    }, 0);
  });

  (async function start() {
    try {
      await loadPublic();
      const { data } = await sb.auth.getSession(); // também lê o token do link de e-mail, se houver
      S.session = data.session;
      await loadProfile();
    } catch (e) {
      view.innerHTML = '<p class="err">' + tr('Não foi possível carregar o site agora. Atualize a página em instantes.', "Couldn't load the site right now. Refresh the page in a moment.") + '</p>';
      return;
    }
    if (recovering && S.session) history.replaceState(null, '', location.pathname + location.search + '#/nova-senha');
    else if (recovering || linkError) {
      recovering = false;
      linkError = linkError || tr('Não foi possível usar esse link. Peça um novo em "Esqueci minha senha".', "Couldn't use that link. Request a new one under \"Forgot my password\".");
      history.replaceState(null, '', location.pathname + location.search + '#/entrar');
    }
    render();
  })();
})();
