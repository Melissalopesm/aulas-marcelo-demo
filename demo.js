// Modo demonstração: substitui o Supabase por um banco falso guardado no navegador
// (sessionStorage), com alunos, aulas e pagamentos fictícios. Nada sai do navegador.
(function () {
  const TZ = 'America/Sao_Paulo';
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } },
  };

  /* ---------- idioma: ?lang=en|pt no endereço, depois a escolha guardada, depois o navegador ---------- */
  const asked = new URLSearchParams(location.search).get('lang');
  const saved = store.get('demo-lang');
  const lang = String(asked || saved || ((navigator.language || 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en')).startsWith('en') ? 'en' : 'pt';
  if (saved && saved !== lang) { store.del('demo-db'); store.del('book'); } // dados de exemplo são escritos no idioma escolhido
  store.set('demo-lang', lang);
  const EN = lang === 'en';
  const tr = (pt, en) => (EN ? en : pt);
  window.DEMO_LANG = lang;
  document.documentElement.lang = EN ? 'en' : 'pt-BR';

  /* ---------- dados iniciais (relativos a hoje) ---------- */
  function seed() {
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const day = (off) => new Date(new Date(todayKey + 'T12:00:00-03:00').getTime() + off * 864e5).toISOString().slice(0, 10);
    const at = (off, hhmm, min) => { const s = new Date(day(off) + 'T' + hhmm + ':00-03:00'); return [s.toISOString(), new Date(s.getTime() + min * 6e4).toISOString()]; };
    const dow = (off) => new Date(day(off) + 'T12:00:00-03:00').getUTCDay();
    const weekday = (off) => { while (![1, 2, 3, 4].includes(dow(off))) off++; return off; };
    const created = (off) => new Date(Date.now() + off * 864e5).toISOString();

    const lesson_types = [
      { id: 't-exp', label: tr('Aula experimental', 'Trial lesson'), minutes: 30, price: 0, active: true, sort: 1 },
      { id: 't-ind', label: tr('Aula individual', 'Private lesson'), minutes: 60, price: 90, active: true, sort: 2 },
      { id: 't-conv', label: tr('Conversação', 'Conversation'), minutes: 30, price: 50, active: true, sort: 3 },
    ];
    const availability = [];
    [1, 2, 3, 4].forEach((w) => ['08:00', '09:00', '10:00', '18:00', '19:00', '20:00'].forEach((t) => availability.push({ weekday: w, start_time: t + ':00' })));
    ['08:00', '09:00', '10:00', '14:00', '15:00'].forEach((t) => availability.push({ weekday: 5, start_time: t + ':00' }));
    ['09:00', '10:00', '11:00'].forEach((t) => availability.push({ weekday: 6, start_time: t + ':00' }));

    const profiles = [
      { id: 'u-prof', full_name: 'Prof. Marcelo', phone: '', role: 'teacher', level: '', goal: '', created_at: created(-60), consent_at: created(-60), consent_version: '2026-10-27' },
      { id: 'u-ana', full_name: 'Ana Beatriz Souza', phone: '(11) 90000-1001', role: 'student', level: tr('B1 · Intermediário', 'B1 · Intermediate'), goal: tr('Entrevista de emprego em inglês', 'Job interview in English'), created_at: created(-45), consent_at: created(-45), consent_version: '2026-10-27' },
      { id: 'u-lucas', full_name: 'Lucas Ferreira', phone: '(21) 90000-2002', role: 'student', level: tr('A2 · Básico', 'A2 · Elementary'), goal: tr('Viagem para a Espanha', 'Trip to Spain'), created_at: created(-40), consent_at: created(-40), consent_version: '2026-10-27' },
      { id: 'u-carla', full_name: 'Carla Mendes', phone: '(11) 90000-3003', role: 'student', level: tr('C1 · Avançado', 'C1 · Advanced'), goal: tr('Manter a fluência e treinar conversação', 'Keep fluency up and practice conversation'), created_at: created(-33), consent_at: created(-33), consent_version: '2026-10-27' },
      { id: 'u-joao', full_name: 'João Pedro Lima', phone: '(31) 90000-4004', role: 'student', level: tr('A1 · Iniciante', 'A1 · Beginner'), goal: tr('Começar do zero', 'Start from scratch'), created_at: created(-20), consent_at: created(-20), consent_version: '2026-10-27' },
      { id: 'u-mari', full_name: 'Mariana Costa', phone: '(11) 90000-5005', role: 'student', level: tr('B2 · Intermediário avançado', 'B2 · Upper intermediate'), goal: tr('Prova de proficiência (DELE B2)', 'Proficiency exam (DELE B2)'), created_at: created(-12), consent_at: created(-12), consent_version: '2026-10-27' },
      { id: 'u-rafa', full_name: 'Rafael Oliveira', phone: '(41) 90000-6006', role: 'student', level: tr('Não sei meu nível', "I don't know my level"), goal: '', created_at: created(-3), consent_at: created(-3), consent_version: '2026-10-27' },
    ];
    let n = 0;
    const bk = (student, type, lang, off, hhmm, status, note) => {
      const t = lesson_types.find((x) => x.id === type);
      const [s, e] = at(off, hhmm, t.minutes);
      return { id: 'b' + (++n), student_id: student, lesson_type_id: type, lesson_label: t.label, language: lang, starts_at: s, ends_at: e, status, price: t.price, student_note: note || '', created_at: created(off - 5) };
    };
    const d1 = weekday(1), d2 = weekday(d1 + 1), d3 = weekday(d2 + 1), d4 = weekday(d3 + 1);
    const bookings = [
      bk('u-ana', 't-ind', 'en', -21, '19:00', 'concluida'), bk('u-ana', 't-ind', 'en', -14, '19:00', 'concluida'), bk('u-ana', 't-ind', 'en', -7, '19:00', 'concluida'),
      bk('u-lucas', 't-exp', 'es', -18, '09:00', 'concluida'), bk('u-lucas', 't-ind', 'es', -11, '09:00', 'concluida'), bk('u-lucas', 't-ind', 'es', -4, '09:00', 'faltou'),
      bk('u-carla', 't-conv', 'en', -16, '08:00', 'concluida'), bk('u-carla', 't-conv', 'en', -9, '08:00', 'concluida'), bk('u-carla', 't-conv', 'en', -2, '08:00', 'concluida'),
      bk('u-joao', 't-exp', 'en', -10, '18:00', 'concluida'), bk('u-joao', 't-ind', 'en', -6, '18:00', 'cancelada'),
      bk('u-mari', 't-exp', 'es', -8, '10:00', 'concluida'), bk('u-mari', 't-ind', 'es', -1, '20:00', 'confirmada', tr('Quero focar na parte oral da prova.', 'I want to focus on the speaking part of the exam.')),
      bk('u-ana', 't-ind', 'en', d1, '19:00', 'confirmada', tr('Podemos simular a entrevista?', 'Can we do a mock interview?')),
      bk('u-carla', 't-conv', 'en', d1, '08:00', 'confirmada'),
      bk('u-mari', 't-ind', 'es', d2, '20:00', 'confirmada'),
      bk('u-lucas', 't-ind', 'es', d2, '09:00', 'confirmada'),
      bk('u-rafa', 't-exp', 'en', d3, '18:00', 'pendente', tr('Nunca fiz aula online, tudo bem?', "I've never had an online lesson, is that OK?")),
      bk('u-joao', 't-ind', 'en', d3, '10:00', 'confirmada'),
      bk('u-ana', 't-ind', 'en', d4, '19:00', 'confirmada'),
    ];
    const payments = [
      { id: 'p1', student_id: 'u-ana', booking_id: null, amount: 360, method: 'pix', paid_on: day(-22), note: tr('Pacote de 4 aulas', '4-lesson package'), created_at: created(-22) },
      { id: 'p2', student_id: 'u-lucas', booking_id: 'b5', amount: 90, method: 'pix', paid_on: day(-11), note: '', created_at: created(-11) },
      { id: 'p3', student_id: 'u-carla', booking_id: null, amount: 150, method: 'transferencia', paid_on: day(-16), note: tr('3 aulas de conversação', '3 conversation lessons'), created_at: created(-16) },
      { id: 'p4', student_id: 'u-joao', booking_id: null, amount: 90, method: 'dinheiro', paid_on: day(-6), note: '', created_at: created(-6) },
    ];
    const student_notes = [{ student_id: 'u-ana', notes: tr('Bom vocabulário técnico. Revisar present perfect e pronúncia do "th". Próxima aula: simulação de entrevista.', 'Good technical vocabulary. Review the present perfect and the "th" sound. Next lesson: mock interview.'), updated_at: created(-7) }];
    const settings = [{ id: 1, teacher_name: 'Prof. Marcelo', tagline: tr('Aulas online de inglês e espanhol, para todas as idades e níveis.', 'Online English and Spanish lessons for all ages and levels.'), bio: tr('Aulas ao vivo por videochamada, com material próprio e foco em conversação. Antes de começar, faço uma aula experimental para entender seu nível e seu objetivo.', 'Live lessons over video call, with my own materials and a focus on conversation. Before we start, I run a trial lesson to understand your level and your goals.'), whatsapp: '+55 11 90000-0000', pix_key: tr('pix-de-exemplo@exemplo.com', 'pix-example@example.com'), notice_hours: 12, days_ahead: 21, auto_confirm: true }];
    return { settings, lesson_types, availability, blocked_days: [{ day: day(weekday(12)) }], profiles, bookings, payments, student_notes };
  }

  let db;
  try { db = JSON.parse(store.get('demo-db')); } catch (e) { db = null; }
  if (!db) db = seed();
  const save = () => store.set('demo-db', JSON.stringify(db));
  save();

  /* ---------- quem está "logado" ---------- */
  const ROLES = { visitante: null, aluno: 'u-ana', professor: 'u-prof' };
  let uid = store.get('demo-uid') || null;
  if (uid && !db.profiles.some((p) => p.id === uid)) uid = null;
  const me = () => db.profiles.find((p) => p.id === uid);
  const isTeacher = () => !!(me() && me().role === 'teacher');
  const session = uid ? { user: { id: uid, email: uid === 'u-prof' ? 'professor@exemplo.com' : (me().email || 'aluno@exemplo.com') } } : null;

  function go(newUid, hash) {
    if (newUid) store.set('demo-uid', newUid); else store.del('demo-uid');
    location.hash = hash;
    location.reload();
  }
  const fail = (message, code) => { const e = new Error(message); e.code = code; throw e; };
  const newId = (p) => p + Math.random().toString(36).slice(2, 10);

  /* ---------- consultas no estilo do Supabase ---------- */
  function query(table) {
    let op = 'select', payload = null, ord = null, one = null, join = false, returning = false;
    const filters = [];
    const rowsOf = () => db[table] || (db[table] = []);
    const match = (r) => filters.every((fn) => fn(r));
    const api = {
      select(cols) { if (op === 'select') join = /profiles\(/.test(cols || ''); else returning = true; return api; },
      insert(rows) { op = 'insert'; payload = [].concat(rows); return api; },
      update(patch) { op = 'update'; payload = patch; return api; },
      upsert(row) { op = 'upsert'; payload = row; return api; },
      delete() { op = 'delete'; return api; },
      eq(c, v) { filters.push((r) => String(r[c]) === String(v)); return api; },
      in(c, vs) { filters.push((r) => vs.includes(r[c])); return api; },
      gte(c, v) { filters.push((r) => r[c] >= v); return api; },
      not(c) { filters.push((r) => r[c] != null); return api; },
      order(c, o) { ord = [c, !(o && o.ascending === false)]; return api; },
      single() { one = 'single'; return api; },
      maybeSingle() { one = 'maybe'; return api; },
      then(res, rej) {
        let out;
        try { out = { data: exec(), error: null }; } catch (e) { out = { data: null, error: { message: e.message, code: e.code } }; }
        return Promise.resolve(out).then(res, rej);
      },
    };
    const shape = (rows) => (one ? rows[0] || null : rows);
    function exec() {
      if (op === 'select') {
        let rows = rowsOf().filter(match).map((r) => Object.assign({}, r));
        if (join) rows.forEach((r) => { const p = db.profiles.find((x) => x.id === r.student_id); r.profiles = p ? { full_name: p.full_name, phone: p.phone } : null; });
        if (ord) rows.sort((a, b) => (a[ord[0]] > b[ord[0]] ? 1 : a[ord[0]] < b[ord[0]] ? -1 : 0) * (ord[1] ? 1 : -1));
        return shape(rows);
      }
      if (op === 'insert') {
        const added = payload.map((r) => prepareInsert(Object.assign({}, r)));
        added.forEach((r) => rowsOf().push(r));
        save();
        return returning ? shape(added) : null;
      }
      if (op === 'update') {
        const hit = rowsOf().filter(match);
        hit.forEach((r) => Object.assign(r, payload));
        save();
        return returning ? shape(hit.map((r) => Object.assign({}, r))) : null;
      }
      if (op === 'upsert') {
        const key = table === 'student_notes' ? 'student_id' : 'id';
        const cur = rowsOf().find((r) => r[key] === payload[key]);
        if (cur) Object.assign(cur, payload); else rowsOf().push(Object.assign({}, payload));
        save();
        return null;
      }
      if (op === 'delete') {
        db[table] = rowsOf().filter((r) => !match(r));
        save();
        return null;
      }
      return null;
    }
    function prepareInsert(r) {
      if (table === 'bookings') {
        const t = db.lesson_types.find((x) => x.id === r.lesson_type_id);
        if (!t) fail('Tipo de aula inválido.');
        if (!isTeacher()) r.student_id = uid;
        r.id = newId('b');
        r.lesson_label = t.label; r.price = t.price;
        r.ends_at = new Date(new Date(r.starts_at).getTime() + t.minutes * 6e4).toISOString();
        r.status = db.settings[0].auto_confirm ? 'confirmada' : 'pendente';
        r.created_at = new Date().toISOString();
        const clash = db.bookings.some((b) => ['pendente', 'confirmada'].includes(b.status) && b.starts_at < r.ends_at && b.ends_at > r.starts_at);
        if (clash) fail('conflito de horário', '23P01');
      } else if (table === 'payments') {
        r.id = newId('p'); r.created_at = new Date().toISOString(); r.note = r.note || '';
      } else if (table === 'lesson_types') {
        r.id = newId('t');
      }
      return r;
    }
    return api;
  }

  function removeStudent(id) {
    db.profiles = db.profiles.filter((p) => p.id !== id);
    db.bookings = db.bookings.filter((b) => b.student_id !== id);
    db.payments = db.payments.filter((p) => p.student_id !== id);
    db.student_notes = db.student_notes.filter((n) => n.student_id !== id);
    save();
  }

  window.supabase = {
    createClient() {
      return {
        from: query,
        rpc(name, args) {
          let data = null;
          if (name === 'busy_slots') data = db.bookings.filter((b) => ['pendente', 'confirmada'].includes(b.status) && b.ends_at > args.from_ts).map((b) => ({ starts_at: b.starts_at, ends_at: b.ends_at }));
          if (name === 'accept_privacy' && me()) { me().consent_at = new Date().toISOString(); me().consent_version = args.version; save(); }
          if (name === 'delete_my_account' && uid) { removeStudent(uid); store.del('demo-uid'); }
          if (name === 'delete_student') removeStudent(args.student);
          return Promise.resolve({ data, error: null });
        },
        auth: {
          getSession: () => Promise.resolve({ data: { session }, error: null }),
          onAuthStateChange() { return { data: { subscription: { unsubscribe() {} } } }; },
          signOut() { go(null, '#/'); return new Promise(() => {}); },
          signInWithPassword({ email }) {
            if (/prof/i.test(email || '')) go('u-prof', '#/professor/agenda');
            else go('u-ana', '#/minhas-aulas');
            return new Promise(() => {});
          },
          signUp({ email, options }) {
            const d = (options && options.data) || {};
            const id = newId('u-');
            db.profiles.push({ id, email, full_name: d.full_name || tr('Novo aluno', 'New student'), phone: d.phone || '', role: 'student', level: '', goal: '', created_at: new Date().toISOString(), consent_at: d.consent_version ? new Date().toISOString() : null, consent_version: d.consent_version || '' });
            save();
            go(id, (JSON.parse(store.get('book') || '{}').time ? '#/' : '#/minhas-aulas'));
            return new Promise(() => {});
          },
          resetPasswordForEmail: () => Promise.resolve({ data: {}, error: null }),
          updateUser: () => Promise.resolve({ data: {}, error: null }),
        },
      };
    },
  };

  /* ---------- faixa de demonstração ---------- */
  function banner() {
    const bar = document.getElementById('demo-bar');
    if (!bar) return;
    const current = !uid ? 'visitante' : isTeacher() ? 'professor' : 'aluno';
    bar.querySelectorAll('[data-demo-role]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.demoRole === current)));
    bar.querySelectorAll('[data-demo-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.demoLang === lang)));
    // textos fixos da página: o inglês fica em data-en
    if (EN) {
      document.querySelectorAll('[data-en]').forEach((el) => { el.innerHTML = el.dataset.en; });
      document.querySelectorAll('[data-en-label]').forEach((el) => el.setAttribute('aria-label', el.dataset.enLabel));
      document.title = 'English and Spanish Lessons · Demo';
    }
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.demoLang) {
        if (b.dataset.demoLang === lang) return;
        location.href = location.pathname + '?lang=' + b.dataset.demoLang + (location.hash || '#/');
      } else if (b.dataset.demoRole) {
        const r = b.dataset.demoRole;
        go(ROLES[r], r === 'professor' ? '#/professor/agenda' : r === 'aluno' ? '#/minhas-aulas' : '#/');
      } else if (b.dataset.demoReset !== undefined) {
        store.del('demo-db'); store.del('book');
        go(uid && db.profiles.some((p) => p.id === uid) && ['u-ana', 'u-prof'].includes(uid) ? uid : null, location.hash || '#/');
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', banner); else banner();
})();
