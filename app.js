/* Aulas de Inglês e Espanhol — site de agendamento, alunos e financeiro.
   Página única: as rotas ficam no endereço depois do "#". */
(function () {
  'use strict';

  const sb = supabase.createClient(APP_CONFIG.supabaseUrl, APP_CONFIG.supabaseKey);
  const TZ = 'America/Sao_Paulo';
  const OFFSET = '-03:00'; // Brasília não tem horário de verão desde 2019
  const LANGS = { en: 'Inglês', es: 'Espanhol' };
  const DOW = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const DOW_S = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const HOURS = Array.from({ length: 15 }, (_, i) => String(i + 7).padStart(2, '0') + ':00');
  const LEVELS = ['A1 · Iniciante', 'A2 · Básico', 'B1 · Intermediário', 'B2 · Intermediário avançado', 'C1 · Avançado', 'C2 · Fluente', 'Não sei meu nível'];
  const PRIVACY_VERSION = '2026-10-27'; // mude a data quando alterar a Política de Privacidade
  const STATUS = {
    pendente: ['Aguardando confirmação', 'warn'],
    confirmada: ['Confirmada', ''],
    concluida: ['Concluída', 'good'],
    faltou: ['Faltou', 'bad'],
    cancelada: ['Cancelada', 'mute'],
  };
  const METHODS = { pix: 'Pix', dinheiro: 'Dinheiro', transferencia: 'Transferência', cartao: 'Cartão', outro: 'Outro' };

  const S = { session: null, profile: null, settings: null, types: [], avail: [], blocked: [], busy: [] };
  const book = { lang: 'en', typeId: null, day: null, time: null, note: '' };
  try { Object.assign(book, JSON.parse(sessionStorage.getItem('book') || '{}')); } catch (e) { /* sem armazenamento */ }

  const view = document.getElementById('view');
  const nav = document.getElementById('nav');

  /* ---------- utilidades ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const priceLabel = (v) => (Number(v) > 0 ? money(v) : 'Grátis');
  const keyOf = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  const timeOf = (date) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(date);
  const noonOf = (key) => new Date(key + 'T12:00:00' + OFFSET);
  const at = (key, hhmm) => new Date(key + 'T' + hhmm + ':00' + OFFSET);
  const longDate = (date) => { const s = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(date); return s.charAt(0).toUpperCase() + s.slice(1); };
  const shortDate = (date) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).format(date);
  const dateTime = (iso) => { const d = new Date(iso); return longDate(d) + ', ' + timeOf(d); };
  const isTeacher = () => S.profile && S.profile.role === 'teacher';
  const typeById = (id) => S.types.find((t) => t.id === id);
  const waNumber = (raw) => { let n = String(raw || '').replace(/\D/g, ''); if (n && n.length <= 11) n = '55' + n; return n; };
  const chip = (status) => { const s = STATUS[status] || [status, '']; return '<span class="chip ' + s[1] + '">' + esc(s[0]) + '</span>'; };
  function saveBook() { try { sessionStorage.setItem('book', JSON.stringify(book)); } catch (e) { /* sem armazenamento */ } }

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
  }
  function friendly(error) {
    if (!error) return '';
    const m = error.message || String(error);
    if (error.code === '23P01') return 'Esse horário acabou de ser ocupado. Escolha outro.';
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
    if (/already registered/i.test(m)) return 'Esse e-mail já tem cadastro. Use "Entrar".';
    if (/Password should be/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/Email address .* is invalid/i.test(m)) return 'Não conseguimos enviar e-mail para esse endereço. Confira se está certo.';
    if (/should be different from the old password/i.test(m)) return 'A nova senha precisa ser diferente da atual.';
    if (/rate limit/i.test(m)) return 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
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
    let html = link('', 'Agendar');
    if (!S.session) html += link('entrar', 'Entrar');
    else {
      html += isTeacher() ? link('professor/agenda', 'Painel do professor') : link('minhas-aulas', 'Minhas aulas');
      html += '<button data-act="logout">Sair</button>';
    }
    nav.innerHTML = html;
  }
  function route() { return location.hash.replace(/^#\/?/, ''); }

  // Links de e-mail do Supabase voltam com "#access_token=...&type=recovery" ou "#error=..." no endereço.
  const initialHash = location.hash;
  let recovering = /type=recovery/.test(initialHash);
  let linkError = /error_code=|error=/.test(initialHash) && !/access_token=/.test(initialHash)
    ? 'Esse link expirou ou já foi usado. Peça um novo em "Esqueci minha senha".' : '';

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
        if (!isTeacher()) { view.innerHTML = '<p class="note">Esta área é só para o professor.</p>'; return; }
        const [, tab, id] = r.split('/');
        if (tab === 'alunos' && id) return await renderStudentDetail(id);
        if (tab === 'alunos') return await renderStudents();
        if (tab === 'financeiro') return await renderFinance();
        if (tab === 'config') return await renderConfig();
        return await renderAgenda();
      }
      view.innerHTML = '<p class="note">Página não encontrada. <a href="#/">Voltar ao início</a>.</p>';
    } catch (e) {
      view.innerHTML = '<p class="err">Não foi possível carregar: ' + esc(friendly(e)) + '</p>';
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
        '<div class="stack" style="gap:8px"><span class="eyebrow">Valores por aula</span><ul class="prices">' +
          active.map((t) => '<li><span>' + esc(t.label) + ' · ' + t.minutes + ' min</span><b>' + priceLabel(t.price) + '</b></li>').join('') +
        '</ul></div>' +
        '<div class="stack" style="gap:10px"><span class="eyebrow">Como funciona</span><ol class="how">' +
          '<li>Escolha idioma, tipo de aula, dia e horário.</li>' +
          '<li>Entre ou crie sua conta e confirme o agendamento.</li>' +
          '<li>Acompanhe suas aulas e pagamentos em "Minhas aulas".</li>' +
        '</ol></div>' +
      '</aside>' +
      '<section class="card" aria-label="Agendar aula">' +
        '<div class="step"><h2><small>1</small>Idioma</h2><div class="pills">' +
          Object.entries(LANGS).map(([k, v]) => '<button class="pill" data-act="lang" data-v="' + k + '" aria-pressed="' + (book.lang === k) + '">' + v + '</button>').join('') +
        '</div></div>' +
        '<div class="step"><h2><small>2</small>Tipo de aula</h2><div class="opts">' +
          active.map((t) => '<button class="opt" data-act="type" data-v="' + t.id + '" aria-pressed="' + (book.typeId === t.id) + '"><b>' + esc(t.label) + '</b><span>' + t.minutes + ' min · ' + priceLabel(t.price) + '</span></button>').join('') +
        '</div></div>' +
        '<div class="step"><h2><small>3</small>Dia e horário</h2><div class="days">' +
          keys.map((k) => {
            const n = freeCount(k, minutes), d = noonOf(k), c = S.blocked.includes(k);
            return '<button class="day" data-act="day" data-v="' + k + '" aria-pressed="' + (k === book.day) + '"' + (n ? '' : ' disabled') + '><small>' + DOW_S[d.getUTCDay()] + '</small><b>' + Number(k.slice(8)) + '</b><em>' + (c ? 'folga' : n ? n + ' livre' + (n > 1 ? 's' : '') : '—') + '</em></button>';
          }).join('') +
        '</div>' +
        '<p class="note">' + esc(longDate(noonOf(book.day))) + ' · horário de Brasília</p>' +
        ((closed || !slots.length) ? '<p class="note">Sem horários neste dia. Escolha outra data.</p>' :
          '<div class="times">' + slots.map((s) => '<button class="time" data-act="time" data-v="' + s.t + '" aria-pressed="' + (book.time === s.t) + '"' + (s.taken ? ' disabled aria-label="' + s.t + ' ocupado"' : '') + '>' + s.t + '</button>').join('') + '</div>') +
        '</div>' +
        '<div class="step"><h2><small>4</small>Confirmar</h2>' +
          '<div class="field"><label for="b-note">Recado para o professor (opcional)</label><textarea id="b-note" data-book="note" placeholder="Ex.: quero treinar para uma entrevista em inglês">' + esc(book.note) + '</textarea></div>' +
          '<div class="ticket"><dl class="facts">' +
            '<dt>Idioma</dt><dd>' + LANGS[book.lang] + '</dd>' +
            '<dt>Aula</dt><dd>' + (type ? esc(type.label) + ' · ' + type.minutes + ' min · ' + priceLabel(type.price) : '—') + '</dd>' +
            '<dt>Quando</dt><dd>' + (book.time ? esc(longDate(noonOf(book.day))) + ' às ' + book.time : 'Escolha um horário') + '</dd>' +
          '</dl>' +
          (S.session
            ? '<div class="row"><button class="btn" data-act="book"' + (book.time && type ? '' : ' disabled') + '>' + (st.auto_confirm ? 'Confirmar agendamento' : 'Enviar pedido de aula') + '</button></div>'
            : '<div class="row"><a class="btn" href="#/entrar">Entrar para agendar</a><span class="note">Sua escolha fica guardada.</span></div>') +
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
      toast(S.settings.auto_confirm ? 'Aula agendada!' : 'Pedido enviado. Você verá a confirmação em "Minhas aulas".');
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
        '<div class="pills"><button class="pill" data-act="authmode" data-v="login" aria-pressed="' + !signup + '">Entrar</button><button class="pill" data-act="authmode" data-v="signup" aria-pressed="' + signup + '">Criar conta</button></div>' +
        '<form id="auth-form" class="stack" novalidate>' +
          (signup ?
            '<div class="field"><label for="a-name">Nome completo</label><input id="a-name" name="full_name" required autocomplete="name"></div>' +
            '<div class="field"><label for="a-phone">WhatsApp com DDD</label><input id="a-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="(11) 91234-5678"></div>' : '') +
          '<div class="field"><label for="a-email">E-mail</label><input id="a-email" name="email" type="email" required autocomplete="email"></div>' +
          '<div class="field"><label for="a-pass">Senha' + (signup ? ' (mínimo de 8 caracteres)' : '') + '</label><input id="a-pass" name="password" type="password" required minlength="' + (signup ? 8 : 6) + '" autocomplete="' + (signup ? 'new-password' : 'current-password') + '"></div>' +
          (signup ? '<label class="check" for="a-consent"><input id="a-consent" name="consent" type="checkbox" required> <span>Li e aceito a <a href="#/privacidade" target="_blank" rel="noopener">Política de Privacidade</a>.</span></label>' : '') +
          '<button class="btn" type="submit">' + (signup ? 'Criar conta' : 'Entrar') + '</button>' +
          '<p class="err" id="auth-err"' + (linkError ? '>' + esc(linkError) : ' hidden>') + '</p><p class="okmsg" id="auth-ok" hidden></p>' +
        '</form>' +
        (signup ? '' : '<button class="btn ghost sm" data-act="reset">Esqueci minha senha</button>') +
      '</section>';
  }
  async function submitAuth(form) {
    const f = Object.fromEntries(new FormData(form));
    const err = document.getElementById('auth-err'), ok = document.getElementById('auth-ok');
    err.hidden = true; ok.hidden = true;
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      if (authMode === 'signup') {
        if (!f.full_name.trim()) throw new Error('Informe seu nome.');
        if (f.password.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
        if (!f.consent) throw new Error('Para criar a conta, aceite a Política de Privacidade.');
        const data = await q(sb.auth.signUp({
          email: f.email.trim(), password: f.password,
          options: { data: { full_name: f.full_name.trim(), phone: (f.phone || '').trim(), consent_version: PRIVACY_VERSION }, emailRedirectTo: location.origin + location.pathname },
        }));
        if (!data.session) { ok.textContent = 'Conta criada. Abra o link que enviamos para ' + f.email.trim() + ' e depois entre aqui.'; ok.hidden = false; authMode = 'login'; }
      } else {
        await q(sb.auth.signInWithPassword({ email: f.email.trim(), password: f.password }));
      }
    } catch (e) { err.textContent = friendly(e); err.hidden = false; }
    btn.disabled = false;
  }

  /* ---------- nova senha (link de "Esqueci minha senha") ---------- */
  function renderNewPassword() {
    view.innerHTML =
      '<section class="card auth"><div class="stack" style="gap:4px"><h1>Criar nova senha</h1><p class="note">Para a conta ' + esc(S.session.user.email) + '.</p></div>' +
        '<form id="newpass-form" class="stack" novalidate>' +
          '<div class="field"><label for="np-1">Nova senha (mínimo de 8 caracteres)</label><input id="np-1" name="p1" type="password" minlength="8" required autocomplete="new-password"></div>' +
          '<div class="field"><label for="np-2">Repita a nova senha</label><input id="np-2" name="p2" type="password" minlength="8" required autocomplete="new-password"></div>' +
          '<button class="btn" type="submit">Salvar nova senha</button>' +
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
    if (Math.abs(bal) < 0.005) return '<span class="chip good">Em dia</span>';
    return bal > 0 ? '<span class="chip good">Crédito de ' + money(bal) + '</span>' : '<span class="chip bad">Em aberto ' + money(-bal) + '</span>';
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
      '<div class="stack" style="gap:4px"><span class="eyebrow">Minhas aulas</span><h1>Olá, ' + esc((p.full_name || 'aluno').split(' ')[0]) + '</h1></div>' +
      '<section class="stack"><div class="row between"><h2>Próximas aulas</h2><a class="btn sm" href="#/">Agendar outra aula</a></div>' +
        (upcoming.length ? upcoming.map((b) =>
          '<div class="lesson"><div class="row between"><b>' + esc(b.lesson_label) + ' · ' + LANGS[b.language] + '</b>' + chip(b.status) + '</div>' +
          '<span class="when">' + esc(dateTime(b.starts_at)) + '</span>' +
          (new Date(b.starts_at).getTime() > limit ? '<div><button class="btn danger sm" data-act="cancel" data-v="' + b.id + '">Cancelar aula</button></div>' : '<p class="note">Para cancelar com menos de ' + st.notice_hours + ' horas, fale com o professor.</p>') +
          '</div>').join('') : '<p class="note">Você não tem aulas marcadas. <a href="#/">Escolha um horário</a>.</p>') +
      '</section>' +
      '<section class="stack"><h2>Pagamentos</h2>' +
        '<div class="stats"><div class="stat"><span>Situação</span><div>' + balanceText(fin.balance) + '</div></div><div class="stat"><span>Total pago</span><b>' + money(fin.paid) + '</b></div><div class="stat"><span>Aulas dadas</span><b>' + money(fin.due) + '</b></div></div>' +
        (st.pix_key ? '<div class="ticket"><span class="eyebrow">Chave Pix do professor</span><div class="row"><b class="mono" style="user-select:all;overflow-wrap:anywhere">' + esc(st.pix_key) + '</b><button class="btn ghost sm" data-act="copy" data-v="' + esc(st.pix_key) + '">Copiar</button></div><p class="note">Depois de pagar, mande o comprovante ao professor. Ele registra o pagamento aqui.</p></div>' : '') +
        (payments.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>Data</th><th>Forma</th><th class="num">Valor</th></tr></thead><tbody>' +
          payments.map((x) => '<tr><td>' + shortDate(noonOf(x.paid_on)) + '</td><td>' + METHODS[x.method] + '</td><td class="num">' + money(x.amount) + '</td></tr>').join('') + '</tbody></table></div>' : '') +
      '</section>' +
      (past.length ? '<section class="stack"><h2>Histórico</h2><div class="tablewrap"><table class="list"><thead><tr><th>Data</th><th>Aula</th><th>Situação</th><th class="num">Valor</th></tr></thead><tbody>' +
        past.map((b) => '<tr><td>' + shortDate(new Date(b.starts_at)) + ' ' + timeOf(new Date(b.starts_at)) + '</td><td>' + esc(b.lesson_label) + ' · ' + LANGS[b.language] + '</td><td>' + chip(b.status) + '</td><td class="num">' + priceLabel(b.price) + '</td></tr>').join('') +
        '</tbody></table></div></section>' : '') +
      '<section class="card"><h2>Meus dados</h2><form id="profile-form" class="fields">' +
        '<div class="field"><label for="p-name">Nome</label><input id="p-name" name="full_name" value="' + esc(p.full_name) + '" required></div>' +
        '<div class="field"><label for="p-phone">WhatsApp</label><input id="p-phone" name="phone" inputmode="tel" value="' + esc(p.phone) + '"></div>' +
        '<div class="field"><label for="p-level">Meu nível</label><select id="p-level" name="level"><option value="">Escolha…</option>' + LEVELS.map((l) => '<option' + (p.level === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></div>' +
        '<div class="field"><label>E-mail</label><input value="' + esc(S.session.user.email) + '" disabled></div>' +
        '<div class="field full"><label for="p-goal">Meu objetivo</label><textarea id="p-goal" name="goal" placeholder="Ex.: viagem, trabalho, prova">' + esc(p.goal) + '</textarea></div>' +
        '<div class="field full"><div class="row"><button class="btn" type="submit">Salvar dados</button></div></div>' +
      '</form></section>' +
      '<section class="card"><h2>Privacidade</h2>' +
        (p.consent_at
          ? '<p class="note">Você aceitou a <a href="#/privacidade">Política de Privacidade</a> em ' + shortDate(new Date(p.consent_at)) + '.</p>'
          : '<div class="ticket"><p style="margin:0">Leia a <a href="#/privacidade">Política de Privacidade</a>, que explica como seus dados são usados.</p><div><button class="btn sm" data-act="accept-privacy">Li e aceito</button></div></div>') +
        '<div class="row"><button class="btn ghost" data-act="export">Baixar meus dados</button><button class="btn danger" data-act="delete-account">Excluir minha conta</button></div>' +
        '<div id="delete-box" class="ticket" hidden><p style="margin:0"><b>Isso apaga de vez</b> sua conta, suas aulas marcadas, o histórico e os pagamentos registrados. Não dá para desfazer.</p>' +
          '<div class="field"><label for="d-confirm">Digite EXCLUIR para confirmar</label><input id="d-confirm" autocomplete="off"></div>' +
          '<div class="row"><button class="btn danger" data-act="delete-confirm">Excluir minha conta agora</button><button class="btn ghost sm" data-act="delete-cancel">Voltar</button></div></div>' +
      '</section>' +
    '</div>';
  }

  /* ---------- LGPD ---------- */
  function renderPrivacy() {
    const st = S.settings;
    const contact = '<b>' + esc(APP_CONFIG.contactEmail) + '</b>' + (st.whatsapp ? ' ou pelo WhatsApp <b>' + esc(st.whatsapp) + '</b>' : '');
    view.innerHTML = '<article class="card prose">' +
      '<div class="stack" style="gap:4px"><span class="eyebrow">Versão de ' + shortDate(noonOf(PRIVACY_VERSION)) + '</span><h1>Política de Privacidade</h1></div>' +
      '<p>Este site é usado por <b>' + esc(st.teacher_name) + '</b> para agendar e organizar aulas de inglês e espanhol. Aqui explicamos, de forma simples, quais dados pessoais guardamos, para quê e quais são os seus direitos pela Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>' +
      '<h2>Quem cuida dos seus dados</h2><p>O responsável (controlador) é ' + esc(st.teacher_name) + '. Fale com ele pelo e-mail ' + contact + '.</p>' +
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
      '<h2>Mudanças</h2><p>Se esta política mudar, a data no topo é atualizada e avisamos no site.</p>' +
    '</article>';
  }

  async function exportMyData() {
    const uid = S.session.user.id;
    const [profile, bookings, payments] = await Promise.all([
      q(sb.from('profiles').select('full_name, phone, level, goal, created_at, consent_at, consent_version').eq('id', uid).single()),
      q(sb.from('bookings').select('lesson_label, language, starts_at, ends_at, status, price, student_note, created_at').eq('student_id', uid).order('starts_at')),
      q(sb.from('payments').select('amount, method, paid_on, note, created_at').eq('student_id', uid).order('paid_on')),
    ]);
    const data = { exportado_em: new Date().toISOString(), email: S.session.user.email, perfil: profile, aulas: bookings, pagamentos: payments };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'meus-dados-aulas.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- painel do professor ---------- */
  function tabs(active) {
    const t = [['agenda', 'Agenda'], ['alunos', 'Alunos'], ['financeiro', 'Financeiro'], ['config', 'Configurações']];
    return '<nav class="tabs" aria-label="Painel">' + t.map(([k, v]) => '<a href="#/professor/' + k + '"' + (k === active ? ' aria-current="page"' : '') + '>' + v + '</a>').join('') + '</nav>';
  }
  function payForm(studentId, bookingId, amount) {
    return '<form class="inline-form" data-form="payment" data-student="' + studentId + '"' + (bookingId ? ' data-booking="' + bookingId + '"' : '') + '>' +
      '<div class="field"><label>Valor (R$)</label><input name="amount" type="number" min="0.01" step="0.01" value="' + (Number(amount) > 0 ? Number(amount).toFixed(2) : '') + '" required></div>' +
      '<div class="field"><label>Forma</label><select name="method">' + Object.entries(METHODS).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Data</label><input name="paid_on" type="date" value="' + keyOf(new Date()) + '" required></div>' +
      '<button class="btn sm" type="submit">Registrar pagamento</button></form>';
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
      const name = b.profiles ? b.profiles.full_name : 'Aluno';
      const wa = waNumber(b.profiles && b.profiles.phone);
      return '<div class="lesson"><div class="row between"><b><a href="#/professor/alunos/' + b.student_id + '">' + esc(name || 'Aluno sem nome') + '</a></b>' + chip(b.status) + '</div>' +
        '<span class="when">' + timeOf(new Date(b.starts_at)) + '–' + timeOf(new Date(b.ends_at)) + ' · ' + esc(b.lesson_label) + ' · ' + LANGS[b.language] + ' · ' + priceLabel(b.price) + (paidIds.has(b.id) ? ' · pago' : '') + '</span>' +
        (b.student_note ? '<p class="note">“' + esc(b.student_note) + '”</p>' : '') +
        '<div class="row">' +
          (b.status === 'pendente' ? '<button class="btn sm" data-act="status" data-s="confirmada" data-v="' + b.id + '">Confirmar</button>' : '') +
          (past ? '<button class="btn sm" data-act="status" data-s="concluida" data-v="' + b.id + '">Aula dada</button><button class="btn ghost sm" data-act="status" data-s="faltou" data-v="' + b.id + '">Faltou</button>' : '') +
          '<button class="btn danger sm" data-act="status" data-s="cancelada" data-v="' + b.id + '">Cancelar</button>' +
          (wa ? '<a class="btn ghost sm" target="_blank" rel="noopener" href="https://wa.me/' + wa + '">WhatsApp</a>' : '') +
        '</div>' +
        (past && Number(b.price) > 0 && !paidIds.has(b.id) ? payForm(b.student_id, b.id, b.price) : '') +
      '</div>';
    };

    view.innerHTML = '<div class="stack-lg">' + tabs('agenda') +
      '<div class="stats"><div class="stat"><span>Próximas aulas</span><b>' + next.length + '</b></div><div class="stat"><span>Aguardando confirmação</span><b>' + pending.length + '</b></div><div class="stat"><span>Para marcar presença</span><b>' + toMark.length + '</b></div></div>' +
      (toMark.length ? '<section class="stack"><h2>Aulas que já passaram</h2><p class="note">Marque se a aula foi dada ou se o aluno faltou. Isso alimenta o financeiro.</p>' + toMark.map((b) => '<div class="stack" style="gap:4px"><span class="note">' + esc(longDate(new Date(b.starts_at))) + '</span>' + card(b, true) + '</div>').join('') + '</section>' : '') +
      '<section class="stack"><h2>Próximas aulas</h2>' +
        (next.length ? Object.keys(groups).map((k) => '<div class="daygroup"><h3>' + esc(longDate(noonOf(k))) + '</h3>' + groups[k].map((b) => card(b, false)).join('') + '</div>').join('') : '<p class="note">Nenhuma aula marcada. Quando um aluno agendar, ela aparece aqui.</p>') +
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
      '<div class="row between"><h2>' + students.length + ' aluno' + (students.length === 1 ? '' : 's') + '</h2><input class="inp" id="student-search" placeholder="Buscar por nome" style="max-width:280px"></div>' +
      (students.length ? '<div class="tablewrap"><table class="list" id="student-table"><thead><tr><th>Nome</th><th>Nível</th><th>Próxima aula</th><th class="num">Aulas</th><th>Financeiro</th></tr></thead><tbody>' +
        students.map((s) => {
          const x = per[s.id];
          const nextB = x.bookings.filter((b) => ['pendente', 'confirmada'].includes(b.status) && new Date(b.starts_at).getTime() > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
          const done = x.bookings.filter((b) => b.status === 'concluida').length;
          return '<tr data-name="' + esc((s.full_name || '').toLowerCase()) + '"><td><a href="#/professor/alunos/' + s.id + '">' + esc(s.full_name || 'Sem nome') + '</a></td><td>' + esc(s.level || '—') + '</td><td>' + (nextB ? shortDate(new Date(nextB.starts_at)) + ' ' + timeOf(new Date(nextB.starts_at)) : '—') + '</td><td class="num">' + done + '</td><td>' + balanceText(x.fin.balance) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="note">Nenhum aluno cadastrado ainda. Quando alguém criar conta no site, aparece aqui.</p>') +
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
      '<div class="stack" style="gap:4px"><a href="#/professor/alunos">← Todos os alunos</a><h1>' + esc(s.full_name || 'Sem nome') + '</h1><p class="note">Aluno desde ' + shortDate(new Date(s.created_at)) + '</p></div>' +
      '<div class="stats"><div class="stat"><span>Situação</span><div>' + balanceText(fin.balance) + '</div></div><div class="stat"><span>Total pago</span><b>' + money(fin.paid) + '</b></div><div class="stat"><span>Aulas cobradas</span><b>' + money(fin.due) + '</b></div><div class="stat"><span>Aulas dadas</span><b>' + bookings.filter((b) => b.status === 'concluida').length + '</b></div></div>' +
      '<section class="card"><h2>Ficha</h2><dl class="facts">' +
        '<dt>WhatsApp</dt><dd>' + (s.phone ? esc(s.phone) + (wa ? ' · <a target="_blank" rel="noopener" href="https://wa.me/' + wa + '">abrir conversa</a>' : '') : '—') + '</dd>' +
        '<dt>Nível</dt><dd>' + esc(s.level || '—') + '</dd><dt>Objetivo</dt><dd>' + esc(s.goal || '—') + '</dd></dl>' +
        '<form data-form="notes" data-student="' + id + '" class="stack"><div class="field"><label for="n-notes">Minhas anotações (o aluno não vê)</label><textarea id="n-notes" name="notes" placeholder="Material usado, pontos para revisar, próximos temas…">' + esc(notes ? notes.notes : '') + '</textarea></div><div><button class="btn sm" type="submit">Salvar anotações</button></div></form>' +
      '</section>' +
      '<section class="stack"><h2>Registrar pagamento</h2>' + payForm(id, null, '') + '</section>' +
      '<p class="note">Aceitou a Política de Privacidade: ' + (s.consent_at ? shortDate(new Date(s.consent_at)) : 'ainda não') + '.</p>' +
      '<section class="stack"><h2>Aulas</h2>' + (bookings.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>Data</th><th>Aula</th><th>Situação</th><th class="num">Valor</th></tr></thead><tbody>' +
        bookings.map((b) => '<tr><td>' + shortDate(new Date(b.starts_at)) + ' ' + timeOf(new Date(b.starts_at)) + '</td><td>' + esc(b.lesson_label) + ' · ' + LANGS[b.language] + '</td><td>' + chip(b.status) + '</td><td class="num">' + priceLabel(b.price) + '</td></tr>').join('') +
        '</tbody></table></div>' : '<p class="note">Nenhuma aula ainda.</p>') + '</section>' +
      '<section class="stack"><h2>Pagamentos</h2>' + (payments.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>Data</th><th>Forma</th><th>Obs.</th><th class="num">Valor</th><th></th></tr></thead><tbody>' +
        payments.map((p) => '<tr><td>' + shortDate(noonOf(p.paid_on)) + '</td><td>' + METHODS[p.method] + '</td><td>' + esc(p.note) + '</td><td class="num">' + money(p.amount) + '</td><td><button class="btn ghost sm" data-act="delpay" data-v="' + p.id + '">Excluir</button></td></tr>').join('') +
        '</tbody></table></div>' : '<p class="note">Nenhum pagamento registrado.</p>') + '</section>' +
      '<section class="stack"><h2>Excluir aluno</h2><p class="note">Use quando o aluno pedir para apagar os dados dele (LGPD). Apaga a conta, as aulas, os pagamentos e as anotações. Não dá para desfazer.</p>' +
        '<div><button class="btn danger sm" data-act="delete-student" data-v="' + id + '">Excluir aluno e todos os dados</button></div></section>' +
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
    const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(financeMonth + '-15T12:00:00Z'));

    view.innerHTML = '<div class="stack-lg">' + tabs('financeiro') +
      '<div class="row between"><h2>' + esc(label.charAt(0).toUpperCase() + label.slice(1)) + '</h2><div class="field" style="max-width:200px"><label for="f-month">Mês</label><input id="f-month" type="month" value="' + financeMonth + '"></div></div>' +
      '<div class="stats">' +
        '<div class="stat"><span>Recebido no mês</span><b>' + money(received) + '</b></div>' +
        '<div class="stat"><span>Aulas dadas no mês</span><b>' + money(billed) + '</b><span>' + monthLessons.length + ' aula' + (monthLessons.length === 1 ? '' : 's') + '</span></div>' +
        '<div class="stat"><span>Em aberto (todos os meses)</span><b>' + money(open) + '</b><span>' + debtors.length + ' aluno' + (debtors.length === 1 ? '' : 's') + '</span></div>' +
      '</div>' +
      '<section class="stack"><h2>Registrar pagamento</h2>' +
        (students.length ? '<form class="inline-form" data-form="payment">' +
          '<div class="field" style="min-width:200px"><label>Aluno</label><select name="student" required>' + students.map((s) => '<option value="' + s.id + '">' + esc(s.full_name || 'Sem nome') + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>Valor (R$)</label><input name="amount" type="number" min="0.01" step="0.01" required></div>' +
          '<div class="field"><label>Forma</label><select name="method">' + Object.entries(METHODS).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></div>' +
          '<div class="field"><label>Data</label><input name="paid_on" type="date" value="' + keyOf(new Date()) + '" required></div>' +
          '<div class="field"><label>Observação</label><input name="note" placeholder="Ex.: pacote de 4 aulas"></div>' +
          '<button class="btn sm" type="submit">Registrar</button></form>' : '<p class="note">Cadastre alunos primeiro.</p>') +
      '</section>' +
      '<section class="stack"><h2>Quem está devendo</h2>' + (debtors.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>Aluno</th><th class="num">Em aberto</th></tr></thead><tbody>' +
        debtors.map((x) => '<tr><td><a href="#/professor/alunos/' + x.s.id + '">' + esc(x.s.full_name || 'Sem nome') + '</a></td><td class="num">' + money(-x.fin.balance) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="note">Ninguém com pagamento em aberto.</p>') + '</section>' +
      '<section class="stack"><h2>Pagamentos do mês</h2>' + (monthPays.length ? '<div class="tablewrap"><table class="list"><thead><tr><th>Data</th><th>Aluno</th><th>Forma</th><th>Obs.</th><th class="num">Valor</th><th></th></tr></thead><tbody>' +
        monthPays.map((p) => '<tr><td>' + shortDate(noonOf(p.paid_on)) + '</td><td>' + esc(p.profiles ? p.profiles.full_name : '') + '</td><td>' + METHODS[p.method] + '</td><td>' + esc(p.note) + '</td><td class="num">' + money(p.amount) + '</td><td><button class="btn ghost sm" data-act="delpay" data-v="' + p.id + '">Excluir</button></td></tr>').join('') +
        '</tbody></table></div>' : '<p class="note">Nenhum pagamento registrado neste mês.</p>') + '</section>' +
      '<section class="card"><h2>Backup</h2><p class="note">O plano grátis não guarda cópias de segurança. Uma vez por mês, baixe as três planilhas e guarde numa pasta ou no Google Drive. Elas abrem no Excel e no Google Planilhas.</p>' +
        '<div class="row"><button class="btn ghost" data-act="backup" data-v="alunos">Baixar alunos</button><button class="btn ghost" data-act="backup" data-v="aulas">Baixar aulas</button><button class="btn ghost" data-act="backup" data-v="pagamentos">Baixar pagamentos</button></div>' +
      '</section>' +
    '</div>';
  }

  // Planilha CSV no formato que o Excel em português abre direto (separador ";" e acentos preservados).
  function downloadCsv(name, header, rows) {
    const cell = (v) => { const s = v == null ? '' : String(v); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const num = (v) => Number(v || 0).toFixed(2).replace('.', ',');
    const text = '﻿' + [header, ...rows].map((r) => r.map((v) => (typeof v === 'number' ? num(v) : cell(v))).join(';')).join('\r\n');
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
      downloadCsv('alunos-' + stamp + '.csv', ['Nome', 'WhatsApp', 'Nível', 'Objetivo', 'Cadastro', 'Aceite da política', 'Total pago', 'Aulas cobradas', 'Saldo', 'Anotações'],
        students.map((s) => [s.full_name, s.phone, s.level, s.goal, local(s.created_at), s.consent_at ? local(s.consent_at) : '', per[s.id].fin.paid, per[s.id].fin.due, per[s.id].fin.balance, noteOf[s.id] || '']));
    } else if (kind === 'aulas') {
      downloadCsv('aulas-' + stamp + '.csv', ['Data e hora', 'Aluno', 'Aula', 'Idioma', 'Situação', 'Valor'],
        bookings.slice().sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((b) => [local(b.starts_at), nameOf[b.student_id] || '', b.lesson_label, LANGS[b.language], (STATUS[b.status] || [b.status])[0], Number(b.price)]));
    } else {
      downloadCsv('pagamentos-' + stamp + '.csv', ['Data', 'Aluno', 'Forma', 'Observação', 'Valor'],
        payments.slice().sort((a, b) => a.paid_on.localeCompare(b.paid_on)).map((p) => [shortDate(noonOf(p.paid_on)), p.profiles ? p.profiles.full_name : '', METHODS[p.method], p.note, Number(p.amount)]));
    }
  }

  async function renderConfig() {
    await loadPublic();
    const st = S.settings;
    const order = [1, 2, 3, 4, 5, 6, 0];
    const has = (w, h) => S.avail.some((a) => a.weekday === w && a.start_time.slice(0, 5) === h);
    view.innerHTML = '<div class="stack-lg">' + tabs('config') +
      '<section class="card"><h2>Apresentação e regras</h2><form id="settings-form" class="fields">' +
        '<div class="field"><label for="s-name">Nome exibido</label><input id="s-name" name="teacher_name" value="' + esc(st.teacher_name) + '" required></div>' +
        '<div class="field"><label for="s-wa">Seu WhatsApp</label><input id="s-wa" name="whatsapp" inputmode="tel" value="' + esc(st.whatsapp) + '"></div>' +
        '<div class="field full"><label for="s-tag">Frase de apresentação</label><input id="s-tag" name="tagline" value="' + esc(st.tagline) + '"></div>' +
        '<div class="field full"><label for="s-bio">Sobre as aulas</label><textarea id="s-bio" name="bio">' + esc(st.bio) + '</textarea></div>' +
        '<div class="field"><label for="s-pix">Chave Pix (aparece para os alunos)</label><input id="s-pix" name="pix_key" value="' + esc(st.pix_key) + '"></div>' +
        '<div class="field"><label for="s-notice">Antecedência mínima para marcar e cancelar (horas)</label><input id="s-notice" name="notice_hours" type="number" min="0" value="' + st.notice_hours + '"></div>' +
        '<div class="field"><label for="s-days">Agenda aberta para os próximos (dias)</label><input id="s-days" name="days_ahead" type="number" min="1" max="90" value="' + st.days_ahead + '"></div>' +
        '<div class="field"><label class="check"><input type="checkbox" name="auto_confirm"' + (st.auto_confirm ? ' checked' : '') + '> Confirmar agendamentos automaticamente</label><span class="note">Desmarcado, cada pedido espera você confirmar na Agenda.</span></div>' +
        '<div class="field full"><div class="row"><button class="btn" type="submit">Salvar</button></div></div>' +
      '</form></section>' +
      '<section class="card"><h2>Tipos de aula e preços</h2><div class="tablewrap"><table class="list"><thead><tr><th>Nome</th><th>Duração</th><th>Preço (R$)</th><th>Ativa</th><th></th></tr></thead><tbody>' +
        S.types.map((t) => '<tr data-type="' + t.id + '"><td><input class="inp" name="label" value="' + esc(t.label) + '"></td><td><select class="inp" name="minutes">' + [30, 45, 60, 90].map((m) => '<option' + (m === t.minutes ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></td><td><input class="inp" name="price" type="number" min="0" step="5" value="' + Number(t.price) + '" style="max-width:110px"></td><td><input type="checkbox" name="active"' + (t.active ? ' checked' : '') + ' aria-label="Ativa"></td><td><button class="btn sm" data-act="savetype" data-v="' + t.id + '">Salvar</button></td></tr>').join('') +
      '</tbody></table></div><div><button class="btn ghost sm" data-act="addtype">Adicionar tipo de aula</button></div></section>' +
      '<section class="card"><h2>Horários de atendimento</h2><p class="note">Clique para abrir ou fechar um horário. Vale para todas as semanas; muda na hora.</p><div class="weekwrap"><table class="week"><thead><tr><th></th>' + order.map((w) => '<th>' + DOW_S[w] + '</th>').join('') + '</tr></thead><tbody>' +
        HOURS.map((h) => '<tr><th class="h">' + h + '</th>' + order.map((w) => '<td><button data-act="wk" data-w="' + w + '" data-h="' + h + '" aria-pressed="' + has(w, h) + '" aria-label="' + DOW[w] + ' ' + h + '">' + (has(w, h) ? '✓' : '') + '</button></td>').join('') + '</tr>').join('') +
      '</tbody></table></div></section>' +
      '<section class="card"><h2>Folgas e feriados</h2><form class="inline-form" data-form="block"><div class="field"><label>Dia sem aulas</label><input name="day" type="date" min="' + keyOf(new Date()) + '" required></div><button class="btn sm" type="submit">Adicionar folga</button></form>' +
        (S.blocked.length ? '<div class="row">' + S.blocked.map((d) => '<span class="chip mute">' + shortDate(noonOf(d)) + ' <button class="btn ghost sm" style="padding:0 6px;border:0" data-act="unblock" data-v="' + d + '" aria-label="Remover folga">×</button></span>').join('') + '</div>' : '<p class="note">Nenhuma folga marcada.</p>') +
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
        if (!email) { toast('Digite seu e-mail no campo acima.'); return; }
        await q(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
        toast('Enviamos um link para redefinir a senha.');
      }
      else if (a === 'copy') {
        try { await navigator.clipboard.writeText(v); toast('Copiado.'); } catch (err) { toast('Selecione o texto e copie.'); }
      }
      else if (a === 'cancel') {
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Clique de novo para cancelar'; return; }
        await q(sb.from('bookings').update({ status: 'cancelada' }).eq('id', v));
        await loadPublic(); toast('Aula cancelada.'); await renderStudent();
      }
      else if (a === 'status') {
        if (b.dataset.s === 'cancelada' && b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Confirmar cancelamento'; return; }
        await q(sb.from('bookings').update({ status: b.dataset.s }).eq('id', v));
        await loadPublic(); toast(STATUS[b.dataset.s][0] + '.'); await renderAgenda();
      }
      else if (a === 'delpay') {
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Confirmar'; return; }
        await q(sb.from('payments').delete().eq('id', v));
        toast('Pagamento excluído.'); await render();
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
          label: row.querySelector('[name=label]').value.trim() || 'Aula',
          minutes: Number(row.querySelector('[name=minutes]').value),
          price: Math.max(0, Number(row.querySelector('[name=price]').value) || 0),
          active: row.querySelector('[name=active]').checked,
        }).eq('id', v));
        toast('Tipo de aula salvo.'); await loadPublic();
      }
      else if (a === 'addtype') {
        await q(sb.from('lesson_types').insert({ label: 'Nova aula', minutes: 60, price: 0, sort: S.types.length + 1, active: false }));
        await renderConfig(); toast('Tipo criado como inativo. Ajuste e marque "Ativa".');
      }
      else if (a === 'backup') { await backup(v); toast('Planilha baixada.'); }
      else if (a === 'accept-privacy') {
        await q(sb.rpc('accept_privacy', { version: PRIVACY_VERSION }));
        await loadProfile(); toast('Obrigado!'); await renderStudent();
      }
      else if (a === 'export') { await exportMyData(); toast('Arquivo com seus dados baixado.'); }
      else if (a === 'delete-account') { document.getElementById('delete-box').hidden = false; document.getElementById('d-confirm').focus(); }
      else if (a === 'delete-cancel') { document.getElementById('delete-box').hidden = true; }
      else if (a === 'delete-confirm') {
        if (document.getElementById('d-confirm').value.trim().toUpperCase() !== 'EXCLUIR') { toast('Digite EXCLUIR para confirmar.'); return; }
        b.disabled = true;
        await q(sb.rpc('delete_my_account'));
        await sb.auth.signOut({ scope: 'local' });
        await loadPublic();
        toast('Sua conta e seus dados foram apagados.');
        location.hash = '#/';
      }
      else if (a === 'delete-student') {
        if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'Clique de novo para apagar tudo deste aluno'; return; }
        await q(sb.rpc('delete_student', { student: v }));
        await loadPublic(); toast('Aluno e dados apagados.'); location.hash = '#/professor/alunos';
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
      document.querySelectorAll('#student-table tbody tr').forEach((tr) => { tr.hidden = term && !tr.dataset.name.includes(term); });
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
        if (d.p1.length < 8) throw new Error('A senha precisa ter pelo menos 8 caracteres.');
        if (d.p1 !== d.p2) throw new Error('As duas senhas não são iguais.');
        await q(sb.auth.updateUser({ password: d.p1 }));
        recovering = false;
        toast('Senha alterada. Você já está conectado.');
        location.hash = isTeacher() ? '#/professor/agenda' : '#/minhas-aulas';
        return;
      }
      if (f.id === 'profile-form') {
        S.profile = await q(sb.from('profiles').update({ full_name: d.full_name.trim(), phone: d.phone.trim(), level: d.level, goal: d.goal.trim() }).eq('id', S.session.user.id).select().single());
        toast('Dados salvos.');
      } else if (f.id === 'settings-form') {
        await q(sb.from('settings').update({
          teacher_name: d.teacher_name.trim(), whatsapp: d.whatsapp.trim(), tagline: d.tagline.trim(), bio: d.bio.trim(), pix_key: d.pix_key.trim(),
          notice_hours: Math.max(0, Number(d.notice_hours) || 0), days_ahead: Math.min(90, Math.max(1, Number(d.days_ahead) || 21)), auto_confirm: !!d.auto_confirm,
        }).eq('id', 1));
        await loadPublic(); toast('Configurações salvas.');
      } else if (f.dataset.form === 'payment') {
        await q(sb.from('payments').insert({
          student_id: f.dataset.student || d.student, booking_id: f.dataset.booking || null,
          amount: Number(d.amount), method: d.method, paid_on: d.paid_on, note: (d.note || '').trim(),
        }));
        toast('Pagamento registrado.'); await render();
      } else if (f.dataset.form === 'notes') {
        await q(sb.from('student_notes').upsert({ student_id: f.dataset.student, notes: d.notes, updated_at: new Date().toISOString() }));
        toast('Anotações salvas.');
      } else if (f.dataset.form === 'block') {
        await q(sb.from('blocked_days').insert({ day: d.day }));
        await renderConfig(); toast('Folga adicionada.');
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
      view.innerHTML = '<p class="err">Não foi possível carregar o site agora. Atualize a página em instantes.</p>';
      return;
    }
    if (recovering && S.session) history.replaceState(null, '', location.pathname + '#/nova-senha');
    else if (recovering || linkError) {
      recovering = false;
      linkError = linkError || 'Não foi possível usar esse link. Peça um novo em "Esqueci minha senha".';
      history.replaceState(null, '', location.pathname + '#/entrar');
    }
    render();
  })();
})();
