/* 畫面層：三層權限（管理者／資料庫層／使用者）與各頁面 */
(function () {
  const K = window.Core, C = K.C;
  K.Store.load();
  const db = () => K.Store.db;
  const ONLINE = K.Store.online, sb = K.Store.sb, ON_ = window.KPI_ONLINE || {};   // 線上試行版（Supabase）；否則為單機示範

  /* ---------- 小工具 ---------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (v, d = 1) => v == null ? '—' : v.toFixed(d) + '%';
  const num = (v, d = 1) => v == null ? '—' : (Math.round(v * Math.pow(10, d)) / Math.pow(10, d)).toLocaleString('zh-TW');
  const sign = n => (n > 0 ? '+' : '') + n;
  const LIGHT = { g: '達標', y: '需留意', r: '未達標', none: '無資料' };
  const light = l => `<span class="light l-${l}"><i></i>${LIGHT[l]}</span>`;
  const FORMULA = { ratio: '比率', lower: '逆向', higher: '正向' };
  const FORMULA_TIP = { ratio: '（完成數 ÷ 應完成數）÷ 目標', lower: '目標 ÷ 實績', higher: '實績 ÷ 目標' };
  const actualText = row => row.actual == null ? '—' : (row.k.unit === '%' ? pct(row.actual, 1) : num(row.actual, 1) + ' ' + row.k.unit);
  const wt = row => +(row.weight != null ? row.weight : row.k.weight).toFixed(1);
  const targetText = row => row.k.unit === '%' ? row.target + '%' : num(row.target, 1) + ' ' + row.k.unit;
  function toast(msg, kind) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show'); t.classList.toggle('err', kind === 'err');
    t.setAttribute('role', kind === 'err' ? 'alert' : 'status');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), kind === 'err' ? 7000 : 2200);
  }
  // 寫入瀏覽器儲存；失敗時還原到上次成功保存的資料並明確告知，畫面上的輸入保留不動
  function saveOk(msg) {
    if (ONLINE) {
      // 線上：畫面先更新，雲端確認寫入後才顯示成功；被拒絕或斷線由 Store 的回呼處理
      K.Store.flush().then(ok => { if (ok && msg) toast(msg); });
      return true;
    }
    if (K.Store.save()) { if (msg) toast(msg); return true; }
    K.Store.rollback();
    toast('儲存失敗：瀏覽器儲存空間已滿或被封鎖，這次的修改「沒有」保存。請先到資料管理匯出備份，再重新整理。', 'err');
    return false;
  }
  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const csv = rows => '﻿' + rows.map(r => r.map(c => { const s = String(c == null ? '' : c); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n');

  /* ---------- 身分與權限 ---------- */
  const SESSION_KEY = 'acedelly-inside-session';
  function loadSession() { try { return localStorage.getItem(SESSION_KEY) || null; } catch (e) { return null; } }
  function saveSession(v) { try { if (v) localStorage.setItem(SESSION_KEY, v); else localStorage.removeItem(SESSION_KEY); } catch (e) { /* 忽略 */ } }
  const ui = {
    session: loadSession(),
    period: { type: 'month', val: K.weekMonth(Math.max(1, K.CUR_WEEK - 1)) },
    reviewEmp: null, weeklyWeek: K.CUR_WEEK, logWeek: K.CUR_WEEK, logEmp: 'all', approveOpen: null,
    homeWeek: null, loginTab: 'emp', quoteIdx: null,
    bpmTab: 'todo', bpmOpen: null, bpmNew: null, bpmEdit: null, bpmPrefill: null, bpmFilter: { type: 'all', status: 'running' },
    logEditId: null, logFixId: null, dashDept: 'all', dashSort: 'risk', impFilter: 'open'
  };
  const role = () => ui.session === 'admin' ? 'admin' : ui.session === 'data' ? 'data' : ui.session === 'gm' ? 'gm' : 'user';
  const me = () => K.emp(ui.session);
  const validSession = v => v === 'admin' || v === 'data' || v === 'gm' || !!(K.emp(v) && K.emp(v).active);
  if (ONLINE || (ui.session && !validSession(ui.session))) ui.session = null;
  const ROLE_NAME = { admin: '主管', data: '資料管理', gm: '總經理', user: '員工' };
  const MANAGERS = [['admin', '內勤主管', '管理者：審核週報、編輯規則'], ['data', '資料管理員', '資料庫層：存取資料、匯出備份'], ['gm', '總經理', '核准公司大章用印、合約與高額請購']];
  const NAV = {
    admin: [['dashboard', '主管總覽'], ['review', '績效檢核表'], ['approve', '週報審核'], ['bpm', '簽核中心'], ['logs', '日常紀錄'], ['rules', 'KPI 規則'], ['people', '人員管理'], ['data', '資料中心']],
    data: [['dashboard', '主管總覽'], ['review', '績效檢核表'], ['bpm', '簽核中心'], ['logs', '日常紀錄'], ['people', '人員管理'], ['data', '資料中心'], ['rules', 'KPI 規則']],
    gm: [['bpm', '簽核中心'], ['dashboard', '主管總覽'], ['review', '績效檢核表']],
    user: [['home', '我的首頁'], ['weekly', '我的週報'], ['logs', '日常紀錄'], ['bpm', '簽核中心'], ['review', '我的績效'], ['rules', 'KPI 規則']]
  };
  const QUICK = {
    admin: [['approve', '週報<br>審核'], ['bpm', '電子<br>簽核'], ['review', '績效<br>檢核']],
    gm: [['bpm', '電子<br>簽核'], ['dashboard', '主管<br>總覽'], ['review', '績效<br>檢核']],
    data: [['data', '匯出<br>資料'], ['review', '績效<br>檢核'], ['people', '人員<br>管理']],
    user: [['logs', '記一筆'], ['weekly', '填週報'], ['bpm', '簽核']]
  };

  /* ---------- 官方 logo：依序嘗試官網圖檔 → assets/logo.png → 暫代圖示 ---------- */
  const LOGO_SRC = ['assets/logo.png', C.logoUrl].filter(Boolean);
  const LOGO_FALLBACK = `<span class="logo-fb"><svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="10" fill="#287A3B"/><path d="M12 11h8v10h8V11h8v26h-8V27h-8v10h-8z" fill="#fff"/></svg><span><b>豪得利科技有限公司</b><small>ACEDELLY TECHNOLOGY CO.,LTD.</small></span></span>`;
  function fillLogos(root = document) {
    $$('[data-logo]', root).forEach(slot => {
      if (slot.dataset.done) return; slot.dataset.done = '1';
      let i = 0;
      const tryNext = () => {
        if (i >= LOGO_SRC.length) { slot.innerHTML = LOGO_FALLBACK; return; }
        const img = new Image(); img.alt = '豪得利科技有限公司 ACEDELLY TECHNOLOGY CO.,LTD.'; img.className = 'logo-img';
        img.onload = () => { slot.innerHTML = ''; slot.appendChild(img); };
        img.onerror = () => { i++; tryNext(); };
        img.src = LOGO_SRC[i];
      };
      slot.innerHTML = LOGO_FALLBACK; tryNext();
    });
  }

  /* ---------- 激勵話語 ---------- */
  const QUOTES = C.quotes || [];
  const dayIdx = () => { const d = new Date(); return (d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) % Math.max(1, QUOTES.length); };
  if (ui.quoteIdx == null) ui.quoteIdx = dayIdx();
  const quote = (o = 0) => QUOTES[(ui.quoteIdx + o) % QUOTES.length] || { t: '', a: '' };
  const ICON = {
    dashboard: '<path d="M4 13h6V4H4zm10 7h6V4h-6zM4 20h6v-4H4z"/>',
    review: '<path d="M7 3h10l3 3v15H4V3h3m1 6h8M8 13h8M8 17h5"/>',
    approve: '<path d="M4 12l5 5L20 6"/>',
    logs: '<path d="M12 5v14M5 12h14"/>',
    rules: '<path d="M4 6h16M4 12h10M4 18h6"/>',
    people: '<path d="M9 11a4 4 0 100-8 4 4 0 000 8zm-6 10a6 6 0 0112 0M17 11a3 3 0 100-6M21 21a5 5 0 00-4-5"/>',
    data: '<path d="M4 6c0-2 16-2 16 0v12c0 2-16 2-16 0zM4 6c0 2 16 2 16 0M4 12c0 2 16 2 16 0"/>',
    weekly: '<path d="M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 13h3M8 16h6"/>',
    home: '<path d="M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10"/>',
    bpm: '<path d="M4 4h6v6H4zM14 14h6v6h-6zM7 10v4a3 3 0 003 3h4M17 14v-4a3 3 0 00-3-3h-4"/>'
  };
  const navIcon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;

  function currentView() {
    const v = (location.hash || '').replace('#/', '');
    const allowed = NAV[role()].map(n => n[0]);
    return allowed.includes(v) ? v : allowed[0];
  }

  /* ---------- 登入頁 ---------- */
  function renderLogin() {
    const L = $('#login'), tab = ui.loginTab;
    const q = quote();
    const accounts = tab === 'emp'
      ? db().employees.filter(e => e.active).map(e => [e.id, `${e.name}（${e.role}）`])
      : MANAGERS.map(m => [m[0], `${m[1]}｜${m[2]}`]);
    L.innerHTML = `
      <div class="strip"><div class="strip-in"><p class="strip-quote"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4h3l5 4V6L6 10zm13.5 2a4.5 4.5 0 00-2.5-4v8a4.5 4.5 0 002.5-4z"/></svg><span>每週五 18:00 前送出週報，準時就有積分 ${sign(db().settings.points.onTime)}</span></p></div></div>
      <header class="topbar"><div class="topbar-in"><span class="brand"><span class="logo-slot" data-logo></span><span class="sys-name">內勤 KPI<br>管理系統</span></span></div></header>
      <div class="login-body">
        <section class="login-hero" aria-label="今日激勵">
          <p class="hero-eyebrow">TODAY'S MOTIVATION・今日激勵</p>
          <blockquote id="heroQuote"><p>${esc(q.t)}</p>${q.a ? `<footer>${esc(q.a)}</footer>` : ''}</blockquote>
          <button type="button" class="link-btn" id="nextQuote">換一句 →</button>
          <ul class="hero-points">
            <li><b>每天 10 秒</b><span>發生當下記一筆，週報自動帶入</span></li>
            <li><b>每週一份</b><span>週五 18:00 前送出，主管審核</span></li>
            <li><b>看得見進步</b><span>每週曲線、長條圖追蹤達成率</span></li>
          </ul>
        </section>
        ${ONLINE ? onlineCard() : `<section class="login-card">
          <div class="sec-title"><span class="zh">${tab === 'emp' ? '員工登入' : '主管登入'}</span><span class="en">LOGIN</span></div>
          <div class="login-tabs" role="tablist">
            <button type="button" role="tab" aria-selected="${tab === 'emp'}" data-ltab="emp" class="${tab === 'emp' ? 'on' : ''}">員工登入</button>
            <button type="button" role="tab" aria-selected="${tab === 'mgr'}" data-ltab="mgr" class="${tab === 'mgr' ? 'on' : ''}">主管登入</button>
          </div>
          <form id="loginForm" novalidate>
            <label class="lf"><span>帳號 <i>*</i></span><select id="lgAcc">${accounts.map(a => `<option value="${a[0]}">${esc(a[1])}</option>`).join('')}</select></label>
            <label class="lf"><span>密碼 <i>*</i></span><input type="password" id="lgPwd" autocomplete="off" placeholder="示範密碼：1234"></label>
            <p class="form-msg" id="lgMsg" role="alert"></p>
            <button type="submit" class="btn block">登入</button>
          </form>
          <p class="login-note">${tab === 'emp' ? '員工登入後看到：我的首頁、週報、日常紀錄、我的績效。' : '主管登入後看到：團隊總覽、週報審核、績效檢核表、規則與資料。'}<br>原型階段所有帳號的示範密碼都是 1234，正式版改用公司帳號登入。</p>
        </section>`}
      </div>
      <footer class="foot"><div class="foot-in"><span>© 豪得利科技有限公司・內勤 KPI 管理系統（${ONLINE ? '試行版' : '原型'}）</span><span>${ONLINE ? '試行版・資料存於雲端' : '示範資料・模擬今天 ' + K.TODAY.replace(/-/g, '/')}</span></div></footer>`;
    fillLogos(L);
    $('#nextQuote', L).onclick = () => {
      ui.quoteIdx = (ui.quoteIdx + 1) % QUOTES.length; const n = quote();
      $('#heroQuote', L).innerHTML = `<p>${esc(n.t)}</p>${n.a ? `<footer>${esc(n.a)}</footer>` : ''}`;
    };
    if (ONLINE) return bindOnlineLogin(L);
    $$('[data-ltab]', L).forEach(b => b.onclick = () => { ui.loginTab = b.dataset.ltab; renderLogin(); });
    $('#loginForm', L).onsubmit = ev => {
      ev.preventDefault();
      const acc = $('#lgAcc', L).value, pwd = $('#lgPwd', L).value;
      if (!pwd) { $('#lgMsg', L).textContent = '請輸入密碼'; $('#lgPwd', L).focus(); return; }
      if (pwd !== (C.demoPassword || '1234')) { $('#lgMsg', L).textContent = '密碼不正確（示範密碼：1234）'; $('#lgPwd', L).select(); return; }
      ui.session = acc; saveSession(acc);
      ui.reviewEmp = null; ui.weeklyWeek = K.CUR_WEEK; ui.logEmp = 'all'; ui.homeWeek = null;
      Object.assign(ui, { bpmTab: 'todo', bpmOpen: null, bpmNew: null, bpmEdit: null, bpmPrefill: null });
      location.hash = '#/' + NAV[role()][0][0];
      render();
    };
  }

  /* ---------- 線上登入（Email＋密碼；邀請信／重設密碼信回來時設定密碼） ---------- */
  const AUTH_MSG = m => /invalid login/i.test(m) ? 'Email 或密碼不正確' : /not confirmed/i.test(m) ? 'Email 尚未驗證，請先點開邀請信' : /rate limit|seconds/i.test(m) ? '操作太頻繁，請稍候再試' : /should be different/i.test(m) ? '新密碼不可與舊密碼相同' : /weak|at least/i.test(m) ? '密碼強度不足，請至少 8 碼並混合英數' : m;
  function onlineCard() {
    const mode = ui.authMode || 'login';
    if (mode === 'busy') return `<section class="login-card"><div class="sec-title"><span class="zh">連線中</span><span class="en">LOADING</span></div><p class="muted">正在讀取雲端資料…</p></section>`;
    if (mode === 'verify') return `<section class="login-card">
          <div class="sec-title"><span class="zh">${ON_.vtype === 'invite' ? '啟用帳號' : '重設密碼'}</span><span class="en">WELCOME</span></div>
          <p>${ON_.vtype === 'invite' ? '內勤主管已為你開通帳號。' : '這是重設密碼的連結。'}按下方按鈕後設定你的登入密碼。</p>
          <p class="form-msg" id="lgMsg" role="alert"></p>
          <button type="button" class="btn block" id="vtGo">開始設定密碼</button>
          <p class="login-note">連結只能使用一次。若顯示已失效，請向內勤主管索取新連結。</p></section>`;
    if (mode === 'setpw') return `<section class="login-card">
          <div class="sec-title"><span class="zh">${ui.authType === 'invite' ? '設定登入密碼' : '重設密碼'}</span><span class="en">PASSWORD</span></div>
          <form id="pwForm" novalidate>
            <p class="muted small">帳號：${esc(ui.authEmail || '')}</p>
            <label class="lf"><span>新密碼 <i>*</i></span><input type="password" id="pw1" autocomplete="new-password" minlength="8" placeholder="至少 8 碼"></label>
            <label class="lf"><span>再輸入一次 <i>*</i></span><input type="password" id="pw2" autocomplete="new-password"></label>
            <p class="form-msg" id="lgMsg" role="alert"></p>
            <button type="submit" class="btn block">儲存密碼並進入系統</button>
          </form></section>`;
    if (mode === 'forgot') return `<section class="login-card">
          <div class="sec-title"><span class="zh">忘記密碼</span><span class="en">RESET</span></div>
          <form id="fgForm" novalidate>
            <label class="lf"><span>Email <i>*</i></span><input type="email" id="lgEmail" autocomplete="username" value="${esc(ui.authEmail || '')}"></label>
            <p class="form-msg" id="lgMsg" role="alert"></p>
            <button type="submit" class="btn block">寄送重設密碼信</button>
          </form>
          <p class="login-note"><button type="button" class="link-btn" data-amode="login">← 回到登入</button></p></section>`;
    return `<section class="login-card">
          <div class="sec-title"><span class="zh">登入</span><span class="en">LOGIN</span></div>
          <form id="loginForm" novalidate>
            <label class="lf"><span>Email <i>*</i></span><input type="email" id="lgEmail" autocomplete="username" value="${esc(ui.authEmail || '')}"></label>
            <label class="lf"><span>密碼 <i>*</i></span><input type="password" id="lgPwd" autocomplete="current-password"></label>
            <p class="form-msg ${ui.authNote ? 'ok' : ''}" id="lgMsg" role="alert">${esc(ui.authNote || '')}</p>
            <button type="submit" class="btn block">登入</button>
          </form>
          <p class="login-note"><button type="button" class="link-btn" data-amode="forgot">忘記密碼？</button><br>帳號由內勤主管在「人員管理」寄送邀請信開通；第一次請從邀請信設定密碼。</p></section>`;
  }
  function bindOnlineLogin(L) {
    const msg = t => { const m = $('#lgMsg', L); if (m) { m.classList.remove('ok'); m.textContent = t; } };
    const vg = $('#vtGo', L);
    if (vg) vg.onclick = async () => {
      vg.disabled = true; msg('');
      await sb.auth.signOut({ scope: 'local' }).catch(() => {});   // 同一台電腦若已登入別的帳號，先登出
      const { data, error } = await sb.auth.verifyOtp({ token_hash: ON_.vt, type: ON_.vtype });
      if (error || !data.user) { vg.disabled = false; msg('連結已失效或已使用過，請向內勤主管索取新連結（人員管理 → 複製連結）'); return; }
      ui.authType = ON_.vtype; ui.authEmail = data.user.email; ON_.vt = null;
      ui.authMode = 'setpw'; renderLogin();
    };
    $$('[data-amode]', L).forEach(b => b.onclick = () => { const e = $('#lgEmail', L); if (e) ui.authEmail = e.value.trim(); ui.authMode = b.dataset.amode; ui.authNote = ''; renderLogin(); });
    const lf = $('#loginForm', L);
    if (lf) lf.onsubmit = async ev => {
      ev.preventDefault();
      const email = $('#lgEmail', L).value.trim(), password = $('#lgPwd', L).value;
      ui.authEmail = email;
      if (!email || !password) return msg('請輸入 Email 與密碼');
      const btn = $('button[type=submit]', lf); btn.disabled = true; msg('');
      const { error } = await sb.auth.signInWithPassword({ email, password });
      btn.disabled = false;
      if (error) { msg(AUTH_MSG(error.message)); $('#lgPwd', L).select(); return; }
      afterAuth();
    };
    const ff = $('#fgForm', L);
    if (ff) ff.onsubmit = async ev => {
      ev.preventDefault();
      const email = $('#lgEmail', L).value.trim(); ui.authEmail = email;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return msg('請輸入正確的 Email');
      const btn = $('button[type=submit]', ff); btn.disabled = true;
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
      btn.disabled = false;
      if (error) return msg(AUTH_MSG(error.message));
      ui.authMode = 'login'; ui.authNote = '若這個 Email 已開通帳號，重設密碼信已寄出，請到信箱點開連結'; renderLogin();
    };
    const pf = $('#pwForm', L);
    if (pf) pf.onsubmit = async ev => {
      ev.preventDefault();
      const a = $('#pw1', L).value, b = $('#pw2', L).value;
      if (a.length < 8) return msg('密碼至少 8 碼');
      if (a !== b) return msg('兩次輸入的密碼不一致');
      const btn = $('button[type=submit]', pf); btn.disabled = true;
      const { error } = await sb.auth.updateUser({ password: a });
      btn.disabled = false;
      if (error) return msg(AUTH_MSG(error.message));
      ui.authType = null; toast('密碼已設定'); afterAuth();
    };
  }
  // 登入成功後：讀取權限設定 → 載入雲端資料 → 進入系統
  async function afterAuth() {
    ui.authMode = 'busy'; renderLogin();
    const fail = note => { sb.auth.signOut(); ui.session = null; ui.authMode = 'login'; ui.authNote = ''; renderLogin(); const m = $('#lgMsg'); if (m) m.textContent = note; };
    try {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return fail('登入已逾時，請重新登入');
      ui.authEmail = user.email;
      const { data: prof, error } = await sb.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      if (!prof || !prof.active) return fail('這個帳號尚未開通或已停用，請洽內勤主管');
      K.Store.profile = prof;
      await K.Store.loadRemote();
      const acc = prof.role === 'user' ? prof.app_id : prof.role;
      if (prof.role === 'user' && !(K.emp(acc) && K.emp(acc).active)) return fail('人員主檔找不到這個帳號對應的人員，或已停用，請洽內勤主管');
      ui.session = acc; ui.authMode = 'login';
      ui.reviewEmp = null; ui.weeklyWeek = K.CUR_WEEK; ui.logEmp = 'all'; ui.homeWeek = null;
      Object.assign(ui, { bpmTab: 'todo', bpmOpen: null, bpmNew: null, bpmEdit: null, bpmPrefill: null });
      lastLoad = Date.now();
      if (!/^#\/\w+$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search + '#/' + NAV[role()][0][0]);
      render();
    } catch (e) {
      fail('無法連線到雲端資料庫：' + (e && e.message || e));
    }
  }
  let lastLoad = 0;
  async function refreshRemote(quiet) {
    if (!ONLINE || !ui.session || K.Store.hasPending() || (guard && guard.dirty())) return;
    try { const y = window.scrollY; await K.Store.loadRemote(); lastLoad = Date.now(); if (render()) window.scrollTo(0, y); }
    catch (e) { if (!quiet) toast('無法讀取雲端資料：' + (e.message || e), 'err'); }
  }
  if (ONLINE) {
    K.Store.onReject = err => {
      toast('雲端拒絕這次修改（' + (err.message || err.code) + '），已改回雲端上的最新資料', 'err');
      guard = null; K.Store.loadRemote().then(() => render()).catch(() => {});
    };
    K.Store.onOffline = () => toast('網路中斷：修改暫存在這個分頁，恢復連線後會自動上傳，請先不要關閉頁面', 'err');
    K.Store.onBackOnline = () => toast('已恢復連線，暫存的修改已上傳');
    window.addEventListener('focus', () => { if (Date.now() - lastLoad > 60000) refreshRemote(true); });
    sb.auth.onAuthStateChange(ev => {
      if (ev === 'PASSWORD_RECOVERY') { ui.authType = 'recovery'; ui.authMode = 'setpw'; ui.session = null; render(); }
      if (ev === 'SIGNED_OUT' && ui.session) { ui.session = null; K.Store.load(); guard = null; render(); }
    });
  }

  /* ---------- 版面 ---------- */
  let quoteTimer = null;
  function renderShell() {
    const v = currentView();
    $('#roleTag').textContent = ROLE_NAME[role()];
    $('#roleTag').className = 'role-tag r-' + role();
    $('#userName').textContent = role() === 'user' ? me().name : MANAGERS.find(m => m[0] === ui.session)[1];
    const pending = Object.values(db().reports).filter(r => r.status === 'submitted').length;
    const myTodo = BPM.pendingFor(ui.session).length;
    $('#nav').innerHTML = NAV[role()].map(([id, label]) =>
      `<a href="#/${id}" class="${id === v ? 'on' : ''}">${navIcon(id)}<span>${label}</span>${id === 'approve' && pending ? `<b class="count">${pending}</b>` : ''}${id === 'bpm' && myTodo ? `<b class="count">${myTodo}</b>` : ''}</a>`).join('');
    $('#quick').innerHTML = QUICK[role()].map(([id, label]) => `<a href="#/${id}" class="${id === v ? 'on' : ''}">${navIcon(id)}<span>${label}</span></a>`).join('');
    $('#demoInfo').textContent = ONLINE ? `試行版・資料存於雲端・${ui.authEmail || ''}・今天 ${K.TODAY.replace(/-/g, '/')}（${K.weekLabel(K.CUR_WEEK)}）` : `示範資料・模擬今天 ${K.TODAY.replace(/-/g, '/')}（${K.weekLabel(K.CUR_WEEK)}）`;
    const sq = $('#stripQuote');
    const show = () => { const q = quote(); sq.textContent = q.t + (q.a ? '　— ' + q.a : ''); };
    show(); clearInterval(quoteTimer);
    quoteTimer = setInterval(() => { ui.quoteIdx = (ui.quoteIdx + 1) % QUOTES.length; sq.classList.add('fade'); setTimeout(() => { show(); sq.classList.remove('fade'); }, 300); }, 9000);
    fillLogos($('#app'));
  }

  // 離頁保護：目前頁面有未儲存內容時，先自動存草稿；存不了（例如欄位有錯）才詢問是否放棄
  let guard = null;
  function canLeave() {
    if (!guard || !guard.dirty()) return true;
    if (guard.flush()) return true;
    return confirm(guard.msg || '有尚未儲存的內容，離開後會遺失。確定離開嗎？');
  }
  const clock = () => K.nowStamp().slice(11);
  function render() {
    if (!canLeave()) return false;
    guard = null;
    if (!ui.session) {
      clearInterval(quoteTimer);
      $('#app').hidden = true; $('#login').hidden = false;
      renderLogin(); window.scrollTo(0, 0); return true;
    }
    $('#login').hidden = true; $('#app').hidden = false;
    BPM.ensure();
    renderShell();
    const v = currentView();
    const views = { bpm: viewBpm, home: viewHome, dashboard: viewDashboard, review: viewReview, approve: viewApprove, logs: viewLogs, rules: viewRules, people: viewPeople, data: viewData, weekly: viewWeekly };
    const main = $('#main');
    main.innerHTML = views[v]();
    const mount = mounts[v];
    if (mount) mount(main);
    $$('[data-btodo],[data-bmine]', main).forEach(x => x.addEventListener('click', () => Object.assign(ui, { bpmTab: x.hasAttribute('data-bmine') ? 'mine' : 'todo', bpmOpen: null, bpmNew: null, bpmEdit: null })));
    bindPeriod(main);
    $$('[data-jump]', main).forEach(b => b.onclick = ev => { ev.preventDefault(); const t = document.getElementById(b.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    window.scrollTo(0, 0);
    return true;
  }

  /* ---------- 期間選擇 ---------- */
  function periodPicker() {
    const p = ui.period, cw = K.CUR_WEEK;
    let opts = [];
    if (p.type === 'week') for (let w = cw; w >= 1; w--) opts.push([w, K.weekLabel(w)]);
    if (p.type === 'month') for (let m = K.weekMonth(cw); m >= 1; m--) opts.push([m, `${C.year} 年 ${m} 月`]);
    if (p.type === 'quarter') for (let q = K.weekQuarter(cw); q >= 1; q--) opts.push([q, `${C.year} 年 Q${q}`]);
    if (p.type === 'year') opts.push([C.year, `${C.year} 年度`]);
    return `<div class="period">
      <div class="seg" role="group" aria-label="管理週期">${[['week', '週'], ['month', '月'], ['quarter', '季'], ['year', '年']].map(([t, l]) =>
        `<button type="button" data-ptype="${t}" class="${t === p.type ? 'on' : ''}">${l}</button>`).join('')}</div>
      <select data-pval aria-label="期間">${opts.map(o => `<option value="${o[0]}" ${o[0] === p.val ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
    </div>`;
  }
  function bindPeriod(root) {
    $$('[data-ptype]', root).forEach(b => b.onclick = () => {
      const t = b.dataset.ptype, w = Math.max(1, K.CUR_WEEK - 1);
      ui.period = { type: t, val: t === 'week' ? w : t === 'month' ? K.weekMonth(w) : t === 'quarter' ? K.weekQuarter(w) : C.year };
      render();
    });
    $$('[data-pval]', root).forEach(s => s.onchange = () => { ui.period.val = Number(s.value); render(); });
  }
  const pWeeks = () => K.periodWeeks(ui.period.type, ui.period.val);
  const pLabel = () => K.periodLabel(ui.period.type, ui.period.val);

  /* ---------- 圖表（純 SVG／CSS，不需外部套件） ---------- */
  const recentWeeks = (n = 12) => { const out = []; for (let w = Math.max(1, K.CUR_WEEK - n + 1); w <= K.CUR_WEEK; w++) out.push(w); return out; };
  const lastDataWeek = e => { for (let w = K.CUR_WEEK; w >= 1; w--) if (K.counted(K.getR(e.id, w))) return w; return null; };
  const avgOf = arr => { const v = arr.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  // 折線圖：labels 為 X 軸；series[0] 為主線（點依燈號上色），其餘為細線
  function lineChart({ labels, series, hl = -1, aria, caption }) {
    const all = series.flatMap(s => s.vals).filter(v => v != null);
    if (all.length < 2) return '<p class="empty">資料不足，至少需要兩週的週報。</p>';
    const t = db().settings.thresholds;
    const lo = Math.min(70, Math.floor((Math.min(...all) - 5) / 10) * 10), hi = Math.max(110, Math.ceil((Math.max(...all) + 3) / 10) * 10);
    const W = 640, H = 230, pl = 42, pr = 14, pt = 14, pb = 28;
    const x = i => pl + i / Math.max(1, labels.length - 1) * (W - pl - pr);
    const y = v => pt + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * (H - pt - pb);
    const grid = []; for (let v = lo; v <= hi; v += 10) grid.push(`<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`);
    const path = vals => { let d = '', pen = false; vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + ' '; pen = true; }); return d; };
    const main = series[0];
    const area = (() => { const idx = main.vals.map((v, i) => v == null ? null : i).filter(i => i != null); if (idx.length < 2) return '';
      return `<path class="area" d="M${x(idx[0])} ${y(lo)} ${idx.map(i => `L${x(i).toFixed(1)} ${y(main.vals[i]).toFixed(1)}`).join(' ')} L${x(idx[idx.length - 1])} ${y(lo)} Z"/>`; })();
    const step = Math.ceil(labels.length / 12);
    return `<figure class="chart">${caption ? `<figcaption>${caption}</figcaption>` : ''}
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(aria)}">${grid.join('')}
        ${hl >= 0 ? `<rect x="${x(hl) - 14}" y="${pt}" width="28" height="${H - pt - pb}" class="hl"/>` : ''}
        <line x1="${pl}" x2="${W - pr}" y1="${y(t.green)}" y2="${y(t.green)}" class="th th-g"/>
        <line x1="${pl}" x2="${W - pr}" y1="${y(t.yellow)}" y2="${y(t.yellow)}" class="th th-y"/>
        ${area}
        ${series.slice(1).map(s => `<path d="${path(s.vals)}" class="ln thin"><title>${esc(s.name)}</title></path>`).join('')}
        <path d="${path(main.vals)}" class="ln main"/>
        ${main.vals.map((v, i) => v == null ? '' : `<circle cx="${x(i)}" cy="${y(v)}" r="${i === hl ? 6 : 4}" class="dot d-${K.lightOf(v)}"><title>${labels[i]}：${v.toFixed(1)}%</title></circle>`).join('')}
        ${labels.map((l, i) => i % step === 0 || i === labels.length - 1 ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="${i === hl ? 'hl-t' : ''}">${l}</text>` : '').join('')}
      </svg></figure>`;
  }

  // 橫向長條圖：每列一個項目，虛線為 100% 達標線
  function hbars(items) {
    const max = Math.min(160, Math.max(120, Math.ceil(Math.max(0, ...items.map(i => i.v || 0)) / 10) * 10));
    return `<div class="hbars">${items.map(i => `<div class="hb">
      <div class="hb-l"><b>${esc(i.label)}</b>${i.sub ? `<span>${esc(i.sub)}</span>` : ''}</div>
      <div class="hb-track"><div class="hb-fill f-${i.v == null ? 'none' : K.lightOf(i.v)}" style="width:${i.v == null ? 0 : Math.min(100, i.v / max * 100).toFixed(1)}%"></div><i class="hb-100" style="left:${(100 / max * 100).toFixed(1)}%"></i></div>
      <div class="hb-v num">${pct(i.v)}</div></div>`).join('')}
      <p class="hb-legend"><i></i>虛線＝100% 達標</p></div>`;
  }

  // 迷你長條圖：近幾週達成率，最後一根（或指定週）加深
  function sparkBars(vals, labels, hl) {
    const W = 150, H = 44, n = vals.length, gap = 3, bw = (W - gap * (n - 1)) / n, top = 130;
    const y100 = H - 100 / top * H;
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="近 ${n} 週達成率">
      ${vals.map((v, i) => { const h = v == null ? 2 : Math.max(2, Math.min(top, v) / top * H);
        return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" class="sb f-${v == null ? 'none' : K.lightOf(v)} ${i === hl ? 'cur' : ''}"><title>${labels[i]}：${pct(v)}</title></rect>`; }).join('')}
      <line x1="0" x2="${W}" y1="${y100.toFixed(1)}" y2="${y100.toFixed(1)}" class="sb-100"/></svg>`;
  }

  // 當週每日日常紀錄（堆疊直條）：處理紀錄／缺失與延遲／客訴
  function dayChart(empIds, w) {
    const set = new Set(empIds);
    const logs = db().logs.filter(l => set.has(l.empId) && K.logWeek(l) === w);
    const days = ['一', '二', '三', '四', '五', '六', '日'];
    const mon = K.weekMon(w);
    const bins = days.map(() => ({ done: 0, miss: 0, comp: 0 }));
    for (const l of logs) {
      const [yy, mm, dd] = l.date.split('-').map(Number);
      const di = Math.round((Date.UTC(yy, mm - 1, dd) - mon) / 864e5);
      if (di < 0 || di > 6) continue;
      const kind = (K.CAT[l.cat] || {}).kind, q = Number(l.qty) || 1;
      if (kind === '處理紀錄') bins[di].done += q;
      else if (l.resp !== '本人') continue;
      else if (kind === '客訴') bins[di].comp += q;
      else bins[di].miss += q;
    }
    const nDays = bins.slice(5).some(b => b.done + b.miss + b.comp) ? 7 : 5;
    const use = bins.slice(0, nDays);
    const max = Math.max(4, ...use.map(b => b.done + b.miss + b.comp));
    const todayIdx = w === K.CUR_WEEK ? Math.round((Date.UTC(...K.TODAY.split('-').map((v, i) => i === 1 ? v - 1 : +v)) - mon) / 864e5) : -1;
    const total = use.reduce((a, b) => a + b.done + b.miss + b.comp, 0);
    const seg = (v, cls, name, day) => v ? `<i class="${cls}" style="height:${(v / max * 100).toFixed(1)}%" title="週${day} ${name} ${v} 筆"></i>` : '';
    return `<figure class="chart daychart" role="img" aria-label="第 ${w} 週每日日常紀錄筆數">
      <div class="dc">${use.map((b, i) => { const d = new Date(mon + i * 864e5), n = b.done + b.miss + b.comp;
        return `<div class="dc-col ${i === todayIdx ? 'today' : ''} ${todayIdx >= 0 && i > todayIdx ? 'future' : ''}">
          <div class="dc-bar"><span class="dc-n">${n || ''}</span>${seg(b.comp, 'c-comp', '本人客訴', days[i])}${seg(b.miss, 'c-miss', '本人缺失／延遲', days[i])}${seg(b.done, 'c-done', '處理紀錄', days[i])}</div>
          <div class="dc-l">週${days[i]}<small>${d.getUTCMonth() + 1}/${d.getUTCDate()}${i === todayIdx ? '・今天' : ''}</small></div></div>`; }).join('')}</div>
      <figcaption class="legend"><span><i class="c-done"></i>處理紀錄</span><span><i class="c-miss"></i>本人缺失／延遲</span><span><i class="c-comp"></i>本人客訴</span><span class="muted">本週共 ${total} 筆</span></figcaption>
    </figure>`;
  }

  /* ---------- 我的首頁（員工） ---------- */
  function viewHome() {
    const e = me();
    const dw = lastDataWeek(e);
    const dataWeeks = []; for (let x = K.CUR_WEEK; x >= 1; x--) if (K.counted(K.getR(e.id, x))) dataWeeks.push(x);
    if (!ui.homeWeek || !dataWeeks.includes(ui.homeWeek)) ui.homeWeek = dw;
    const w = ui.homeWeek;
    const cur = K.getR(e.id, K.CUR_WEEK);
    const STATUS = { draft: '草稿未送出', submitted: '已送出・待審核', approved: '已核准', returned: '被退回・請修改' };
    const h = new Date().getHours();
    const greet = h < 11 ? '早安' : h < 18 ? '午安' : '晚安';
    const q = quote();
    const ls = K.logStats(e.id, [K.CUR_WEEK]);
    const head = `
      <header class="page-head">
        <div><p class="eyebrow">MY DASHBOARD・我的首頁</p><h1>${greet}，${esc(e.name)}</h1><p class="head-quote">「${esc(q.t)}」</p></div>
      </header>
      <section class="status-bar">
        <div><span class="muted">本週 ${K.weekLabel(K.CUR_WEEK)}</span><b>週報：${cur ? STATUS[cur.status] : '尚未填寫'}</b><span class="muted">截止 ${K.deadline(K.CUR_WEEK).replace('T', ' ')}・本週已記錄缺失 ${ls.miss} 件、客訴 ${ls.complaint} 件</span></div>
        <div class="btn-row"><a class="btn ghost" href="#/logs">＋ 記一筆</a><a class="btn" href="#/weekly">填寫本週週報</a></div>
      </section>
      ${(() => { const td = window.BPM.pendingFor(e.id), rt = db().forms.filter(f => f.applicant === e.id && f.status === 'returned');
        return (td.length ? `<a class="alert" href="#/bpm" data-btodo>有 <b>${td.length}</b> 張電子表單等你簽核（${td.map(f => window.BPM.TPL[f.type].name).join('、')}）→</a>` : '') +
          (rt.length ? `<a class="alert bad" href="#/bpm" data-bmine>你有 ${rt.length} 張申請被退回，請修改後重新送出 →</a>` : ''); })()}
      ${myImprovements(e)}`;
    if (!w) return head + '<section class="card"><p class="empty">還沒有送出的週報，送出第一份週報後這裡會出現圖表。</p></section>';
    const s = K.kpiSummary(e, [w]);
    const wp = K.weekPoints(e, w);
    const ms = K.periodSummary(e, K.periodWeeks('month', K.weekMonth(w)));
    const wEnd = Math.min(K.CUR_WEEK, Math.max(w + 1, 12)), weeks = []; for (let x = Math.max(1, wEnd - 11); x <= wEnd; x++) weeks.push(x);
    const sw = weeks.map(x => K.kpiSummary(e, [x]));
    const comps = sw.map(x => x.comp);
    const hl = weeks.indexOf(w);
    const prevComp = w > 1 ? K.kpiSummary(e, [w - 1]).comp : null;
    const delta = s.comp != null && prevComp != null ? s.comp - prevComp : null;
    const sparkW = weeks.slice(Math.max(0, hl - 7), hl + 1), sparkS = sw.slice(Math.max(0, hl - 7), hl + 1);
    return head + `
      <div class="sec-row">
        <div class="sec-title"><span class="zh">第 ${w} 週成績</span><span class="en">WEEKLY KPI</span></div>
        <select id="homeWeek" aria-label="查看週次">${dataWeeks.map(x => `<option value="${x}" ${x === w ? 'selected' : ''}>${K.weekLabel(x)}</option>`).join('')}</select>
      </div>
      <section class="tiles">
        <div class="tile big"><span>當週綜合達成率</span><strong>${pct(s.comp)}</strong><div class="tile-foot">${light(s.light)}${delta == null ? '' : `<em class="${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(1)}% 較上週</em>`}</div></div>
        <div class="tile"><span>當週積分</span><strong>${sign(wp.total)}</strong><em>${wp.status}</em></div>
        <div class="tile"><span>${K.weekMonth(w)} 月累計積分</span><strong>${sign(ms.pts)}</strong><em>月綜合 ${pct(ms.comp)}</em></div>
        <div class="tile"><span>年度累計積分</span><strong>${sign(ms.yearPts)}</strong><em>${C.year} 年</em></div>
      </section>
      <div class="grid2">
        <section class="card">
          <div class="card-head"><h2>當週各項 KPI 達成率</h2><p>長條顏色＝燈號；超過 100% 代表超標</p></div>
          ${hbars(s.rows.map(r => ({ label: r.k.name, sub: `權重 ${wt(r)}%・實績 ${actualText(r)}／目標 ${targetText(r)}`, v: r.ach })))}
        </section>
        <section class="card">
          <div class="card-head"><h2>每週綜合達成率曲線</h2><p>12 週走勢；淡綠底為目前查看的週次</p></div>
          ${lineChart({ labels: weeks.map(x => 'W' + x), series: [{ name: '綜合達成率', vals: comps }], hl, aria: e.name + ' 近 12 週綜合達成率' })}
          <p class="chart-note"><span class="key k-g"></span>綠線 ${db().settings.thresholds.green}% 達標　<span class="key k-y"></span>黃線 ${db().settings.thresholds.yellow}% 需留意</p>
        </section>
      </div>
      <div class="sec-row"><div class="sec-title"><span class="zh">KPI 圖卡</span><span class="en">KPI CARDS</span></div><span class="muted small">小長條＝近 8 週達成率，深色為查看週</span></div>
      <section class="kpi-cards">${s.rows.map((r, i) => `
        <article class="kcard l-${r.light}">
          <header><b>${esc(r.k.name)}</b>${light(r.light)}</header>
          <div class="kc-num"><strong class="num">${pct(r.ach, 0)}</strong><span>達成率</span></div>
          <dl><div><dt>實績</dt><dd class="num">${actualText(r)}</dd></div><div><dt>目標</dt><dd class="num">${targetText(r)}</dd></div><div><dt>權重</dt><dd class="num">${wt(r)}%</dd></div></dl>
          ${sparkBars(sparkS.map(x => x.rows[i].ach), sparkW.map(x => 'W' + x), sparkW.indexOf(w))}
          ${r.light === 'r' || r.light === 'y' ? `<a href="#/bpm" class="kc-act" data-improve="${r.k.id}" data-week="${w}">開立異常改善單 →</a>` : ''}
        </article>`).join('')}
      </section>
      <section class="card">
        <div class="card-head row"><div><h2>本週每日日常紀錄</h2><p>${K.weekLabel(K.CUR_WEEK)}：每天記了幾筆，週報會自動帶入</p></div><a class="btn sm ghost" href="#/logs">查看紀錄</a></div>
        ${dayChart([e.id], K.CUR_WEEK)}
      </section>`;
  }

  /* ---------- 改善追蹤（跨期） ---------- */
  const impBadge = it => { const x = K.IMP_STATUS[it.status]; return `<span class="badge ${x[1]}">${x[0]}</span>`; };
  const impKpi = it => esc((K.kpiById(it.kpi) || {}).name || it.kpi);
  function myImprovements(e) {
    const list = K.improvements().filter(it => it.empId === e.id && it.status !== 'closed');
    if (!list.length) return '';
    return `<section class="card" id="myImp"><div class="card-head"><h2>我的改善事項（${list.length}）</h2><p>紅燈的改善對策要回報完成，主管驗收後才結案；燈號轉綠不會自動結案</p></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>指標</th><th>發生週</th><th>改善對策</th><th>預計完成</th><th>狀態</th><th>完成回報</th></tr></thead>
      <tbody>${list.map(it => `<tr><td>${impKpi(it)}</td><td>W${it.week}</td><td>${esc(it.action)}</td><td class="num ${it.status === 'late' ? 'bad' : ''}">${esc(it.due || '')}</td><td>${impBadge(it)}</td>
        <td>${it.status === 'open' || it.status === 'late'
          ? `${it.track.verResult === '退回重做' ? `<p class="small bad">主管退回：${esc(it.track.verNote || '')}</p>` : ''}<div class="row-form"><input type="text" data-dnote="${esc(it.key)}" placeholder="做了什麼、結果如何（必填）"><button type="button" class="btn sm" data-done="${esc(it.key)}">回報完成</button></div>`
          : it.status === 'review' ? `<span class="muted small">${esc(it.track.doneAt.replace('T', ' '))} 回報：${esc(it.track.doneNote)}</span>` : '<span class="muted small">對策核准後才能回報</span>'}</td></tr>`).join('')}</tbody></table></div></section>`;
  }
  function impTrackCard() {
    const all = K.improvements();
    const list = ui.impFilter === 'all' ? all : all.filter(it => it.status !== 'closed');
    const canVerify = role() === 'admin';
    return `<section class="card" id="impTrack"><div class="card-head row"><div><h2>改善追蹤（跨期）</h2><p>不受上方期間影響；指標轉綠但尚未驗收的仍會列出</p></div>
        <div class="head-tools"><select id="impFilter" aria-label="改善事項篩選"><option value="open" ${ui.impFilter === 'open' ? 'selected' : ''}>未結案（${all.filter(it => it.status !== 'closed').length}）</option><option value="all" ${ui.impFilter === 'all' ? 'selected' : ''}>全部（${all.length}）</option></select></div></div>
      ${list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>人員</th><th>指標</th><th>發生週</th><th>來源</th><th>改善對策</th><th>預計完成</th><th>狀態</th><th>完成回報／驗收</th></tr></thead>
      <tbody>${list.map(it => `<tr class="${it.status === 'late' ? 'od' : ''}"><td>${esc((K.emp(it.empId) || {}).name || it.empId)}</td><td>${impKpi(it)}</td><td>W${it.week}</td><td class="small muted">${esc(it.src)}</td>
        <td>${esc(it.action)}</td><td class="num">${esc(it.due || '')}</td><td>${impBadge(it)}</td>
        <td class="small">${it.track.doneAt ? `${esc(it.track.doneAt.replace('T', ' '))}：${esc(it.track.doneNote)}` : ''}
          ${it.track.verAt ? `<br><span class="muted">${esc(it.track.verResult)}・${esc(it.track.verNote || '')}</span>` : ''}
          ${it.status === 'review' && canVerify ? `<div class="row-form"><input type="text" data-vnote="${esc(it.key)}" placeholder="驗收意見（退回必填）"><button type="button" class="btn sm ghost" data-vback="${esc(it.key)}">退回重做</button><button type="button" class="btn sm" data-vok="${esc(it.key)}">驗收通過</button></div>` : ''}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="empty">沒有未結案的改善事項。</p>'}</section>`;
  }
  // 完成回報、驗收（員工首頁與主管總覽共用）
  function bindImprove(root) {
    const T = () => { const d = db(); d.track = d.track || {}; return d.track; };
    $$('[data-done]', root).forEach(b => b.onclick = () => {
      const k = b.dataset.done, inp = $(`[data-dnote="${CSS.escape(k)}"]`, root), note = inp.value.trim();
      if (!note) { inp.classList.add('err'); inp.focus(); toast('請簡單說明做了什麼、結果如何'); return; }
      T()[k] = Object.assign({}, T()[k], { doneAt: K.nowStamp(), doneBy: ui.session, doneNote: note, verAt: null, verResult: null, verNote: '' });
      if (saveOk('已回報完成，等待主管驗收')) render();
    });
    const verify = (k, ok) => {
      const inp = $(`[data-vnote="${CSS.escape(k)}"]`, root), note = inp.value.trim();
      if (!ok && !note) { inp.classList.add('err'); inp.focus(); toast('退回重做時請寫原因'); return; }
      const t = T()[k] || {};
      T()[k] = Object.assign({}, t, { verAt: K.nowStamp(), verBy: ui.session, verResult: ok ? '有效' : '退回重做', verNote: note }, ok ? {} : { doneAt: null });
      if (saveOk(ok ? '已驗收結案' : '已退回，員工需重新回報')) render();
    };
    $$('[data-vok]', root).forEach(b => b.onclick = () => verify(b.dataset.vok, true));
    $$('[data-vback]', root).forEach(b => b.onclick = () => verify(b.dataset.vback, false));
  }

  /* ---------- 總覽（管理者、資料庫層） ---------- */
  function viewDashboard() {
    const weeks = pWeeks();
    const emps = db().employees.filter(e => e.active);
    const sums = emps.map(e => ({ e, s: K.periodSummary(e, weeks) }));
    const comps = sums.filter(x => x.s.comp != null);
    const avg = comps.length ? comps.reduce((a, x) => a + x.s.comp, 0) / comps.length : null;
    const tMiss = sums.reduce((a, x) => a + x.s.miss, 0), tComp = sums.reduce((a, x) => a + x.s.complaint, 0);
    const tVol = sums.reduce((a, x) => a + x.s.vol, 0);
    const tPts = sums.reduce((a, x) => a + x.s.pts, 0);
    const exp = sums.reduce((a, x) => a + x.s.expected, 0), sub = sums.reduce((a, x) => a + x.s.submitted, 0);
    const pending = Object.values(db().reports).filter(r => r.status === 'submitted');
    const missing = [];
    for (const e of emps) for (const w of weeks) { const r = K.getR(e.id, w); if (w < K.CUR_WEEK && !K.counted(r) && !K.firstSubmit(r)) missing.push({ e, w }); }
    const imps = K.improvements();
    const impReview = imps.filter(it => it.status === 'review').length, impLate = imps.filter(it => it.status === 'late').length;
    const fixes = (db().logFixes || []).filter(x => x.status === 'open').length;
    const bTd = window.BPM.pendingFor(ui.session), bOd = bTd.filter(window.BPM.overdue).length;
    const todo = [
      role() === 'admin' ? { n: pending.length, label: '待審週報', sub: '送出等待審核', href: '#/approve' } : null,
      { n: missing.length, label: '未交週報', sub: pLabel() + '・已過截止', jump: 'missingList', bad: true },
      { n: impReview, label: '改善待驗收', sub: '員工已回報完成', jump: 'impTrack' },
      { n: impLate, label: '改善逾期', sub: '超過預計完成日', jump: 'impTrack', bad: true },
      { n: bTd.length, label: '待我簽核', sub: bOd ? `其中 ${bOd} 張逾時` : '電子表單', href: '#/bpm', btodo: true, bad: bOd > 0 },
      { n: fixes, label: '紀錄更正申請', sub: '員工申請修改', href: '#/logs' }
    ].filter(Boolean);
    const depts = Array.from(new Set(emps.map(e => e.dept)));
    if (ui.dashDept !== 'all' && !depts.includes(ui.dashDept)) ui.dashDept = 'all';
    const LR = { r: 0, y: 1, none: 2, g: 3 };
    const SORT = { risk: (a, b) => (LR[a.s.light] - LR[b.s.light]) || ((a.s.comp ?? 999) - (b.s.comp ?? 999)), comp: (a, b) => (b.s.comp ?? -1) - (a.s.comp ?? -1), pts: (a, b) => b.s.pts - a.s.pts, missing: (a, b) => (b.s.expected - b.s.submitted) - (a.s.expected - a.s.submitted) };
    const tableRows = sums.filter(x => ui.dashDept === 'all' || x.e.dept === ui.dashDept).slice().sort(SORT[ui.dashSort] || SORT.risk);
    const issues = [];
    for (const { e, s } of sums) for (const row of s.rows) if (row.light === 'r') {
      const notes = weeks.map(w => K.getR(e.id, w)).filter(Boolean).flatMap(r => (r.issues || []).filter(i => i.kpi === row.k.id));
      issues.push({ e, row, note: notes[notes.length - 1] });
    }
    return `
      <header class="page-head">
        <div><p class="eyebrow">MANAGER DASHBOARD・主管總覽</p><h1>${pLabel()}</h1><p class="head-quote">「${esc(quote().t)}」</p></div>
        ${periodPicker()}
      </header>
      <section class="todo" aria-label="待辦事項">${todo.map(t => `<a class="todo-item ${t.n ? (t.bad ? 'is-bad' : 'is-on') : 'is-zero'}" href="${t.href || '#'}" ${t.jump ? `data-jump="${t.jump}"` : ''} ${t.btodo ? 'data-btodo' : ''}><strong class="num">${t.n}</strong><b>${t.label}</b><span>${esc(t.sub)}</span></a>`).join('')}</section>
      <section class="tiles">
        <div class="tile"><span>團隊綜合達成率</span><strong>${pct(avg)}</strong>${light(K.lightOf(avg))}</div>
        <div class="tile"><span>缺失率</span><strong>${tVol ? pct(tMiss / tVol * 100, 2) : '—'}</strong><em>本人缺失 ${tMiss} 件／處理 ${tVol.toLocaleString()} 件</em></div>
        <div class="tile"><span>客訴率</span><strong>${tVol ? pct(tComp / tVol * 100, 2) : '—'}</strong><em>本人客訴 ${tComp} 件</em></div>
        <div class="tile"><span>本期積分合計</span><strong>${sign(tPts)}</strong><em>${emps.length} 位內勤人員</em></div>
        <div class="tile"><span>週報繳交率</span><strong>${exp ? pct(sub / exp * 100, 0) : '—'}</strong><em>${sub}／${exp} 份</em></div>
      </section>
      ${(() => {
        const rw = recentWeeks(12);
        const per = emps.map(e => rw.map(w => K.kpiSummary(e, [w]).comp));
        const team = rw.map((_, i) => avgOf(per.map(p => p[i])));
        const focus = weeks[weeks.length - 1];
        const hl = rw.includes(focus) ? rw.indexOf(focus) : rw.length - 1;
        const s8 = Math.max(0, hl - 7), sw8 = rw.slice(s8, hl + 1);
        return `
      <div class="grid2">
        <section class="card">
          <div class="card-head"><h2>團隊每週綜合達成率曲線</h2><p>粗線＝團隊平均；細線＝個人（滑鼠移上去看姓名）</p></div>
          ${lineChart({ labels: rw.map(w => 'W' + w), series: [{ name: '團隊平均', vals: team }].concat(emps.map((e, i) => ({ name: e.name, vals: per[i] }))), hl, aria: '團隊近 12 週綜合達成率' })}
          <p class="chart-note"><span class="key k-g"></span>綠線 ${db().settings.thresholds.green}% 達標　<span class="key k-y"></span>黃線 ${db().settings.thresholds.yellow}% 需留意</p>
        </section>
        <section class="card">
          <div class="card-head"><h2>人員綜合達成率</h2><p>${pLabel()}；長條顏色＝燈號</p></div>
          ${hbars(sums.map(({ e, s }) => ({ label: e.name, sub: e.role, v: s.comp })))}
        </section>
      </div>
      <div class="sec-row"><div class="sec-title"><span class="zh">人員圖卡</span><span class="en">TEAM CARDS</span></div><span class="muted small">數字＝${pLabel()}綜合達成率；小長條＝截至 W${focus} 的近 8 週，深色為 W${focus}</span></div>
      <section class="kpi-cards">${sums.map(({ e, s }) => { const i = emps.indexOf(e); const v8 = per[i].slice(s8, hl + 1);
        return `<article class="kcard l-${s.light} click" data-open-review="${e.id}" tabindex="0" role="button" aria-label="開啟 ${esc(e.name)} 的績效檢核表">
          <header><b>${esc(e.name)}</b>${light(s.light)}</header>
          <div class="kc-num"><strong class="num">${pct(s.comp, 1)}</strong><span>${esc(e.role)}</span></div>
          <dl><div><dt>缺失率</dt><dd class="num">${pct(s.missRate, 2)}</dd></div><div><dt>客訴</dt><dd class="num">${s.complaint} 件</dd></div><div><dt>積分</dt><dd class="num">${sign(s.pts)}</dd></div></dl>
          ${sparkBars(v8, sw8.map(w => 'W' + w), v8.length - 1)}
        </article>`; }).join('')}
      </section>
      <section class="card">
        <div class="card-head"><h2>本週團隊每日日常紀錄</h2><p>${K.weekLabel(K.CUR_WEEK)}：全體內勤每天登錄的筆數</p></div>
        ${dayChart(emps.map(e => e.id), K.CUR_WEEK)}
      </section>`; })()}
      <section class="card">
        <div class="card-head row"><div><h2>人員績效</h2><p>單項計分上限 100%；綜合達成率 = 各項計分 × 權重</p></div>
          <div class="head-tools"><select id="dashDept" aria-label="部門"><option value="all">全部部門</option>${depts.map(d => `<option ${d === ui.dashDept ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
          <select id="dashSort" aria-label="排序">${[['risk', '風險優先'], ['comp', '達成率高到低'], ['pts', '積分高到低'], ['missing', '缺交多到少']].map(o => `<option value="${o[0]}" ${ui.dashSort === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div></div>
        <div class="table-wrap"><table class="tbl">
          <thead><tr><th>人員</th><th>職位／部門</th><th class="r">綜合達成率</th><th>燈號</th><th class="r">缺失率</th><th class="r">客訴率</th><th class="r">本期積分</th><th class="r">年度累計</th><th class="r">週報</th><th></th></tr></thead>
          <tbody>${tableRows.map(({ e, s }) => `<tr>
            <td><b>${esc(e.name)}</b></td><td class="muted">${esc(e.role)}<br>${esc(e.dept)}</td>
            <td class="r num">${pct(s.comp)}</td><td>${light(s.light)}</td>
            <td class="r num">${pct(s.missRate, 2)}</td><td class="r num">${pct(s.compRate, 2)}</td>
            <td class="r num">${sign(s.pts)}</td><td class="r num">${sign(s.yearPts)}</td>
            <td class="r num">${s.submitted}／${s.expected}</td>
            <td><button class="btn sm ghost" data-open-review="${e.id}">檢核表</button></td></tr>`).join('')}</tbody>
        </table></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>異常追蹤</h2><p>本期未達標（紅燈）的指標，以及週報填寫的原因與對策</p></div>
        ${issues.length ? `<div class="table-wrap"><table class="tbl">
          <thead><tr><th>人員</th><th>指標</th><th class="r">達成率</th><th>異常原因</th><th>改善對策</th><th>預計完成</th></tr></thead>
          <tbody>${issues.map(x => `<tr><td>${esc(x.e.name)}</td><td>${esc(x.row.k.name)}</td><td class="r num bad">${pct(x.row.ach)}</td>
            <td>${esc(x.note ? x.note.cause : '（未填）')}</td><td>${esc(x.note ? x.note.action : '')}</td><td class="num">${esc(x.note ? x.note.due : '')}</td></tr>`).join('')}</tbody>
        </table></div>` : '<p class="empty">本期沒有未達標的指標。</p>'}
      </section>
      ${impTrackCard()}
      <section class="card" id="missingList"><div class="card-head"><h2>未交週報（${missing.length}）</h2><p>${pLabel()}已過截止仍未送出的週報</p></div>
        ${missing.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>人員</th><th>職位</th><th>週次</th><th>截止時間</th><th>目前狀態</th></tr></thead>
        <tbody>${missing.map(m => { const r = K.getR(m.e.id, m.w); return `<tr><td>${esc(m.e.name)}</td><td class="muted">${esc(m.e.role)}</td><td>${K.weekLabel(m.w)}</td><td class="num">${esc(K.deadline(m.w).replace('T', ' '))}</td><td>${r ? (r.status === 'draft' ? '草稿未送出' : esc(r.status)) : '未填寫'}</td></tr>`; }).join('')}</tbody></table></div>`
        : '<p class="empty">這段期間沒有未交的週報。</p>'}</section>`;
  }

  /* ---------- 績效檢核表 ---------- */
  function subPeriods() {
    const p = ui.period, cw = K.CUR_WEEK;
    if (p.type === 'year') { const out = []; for (let m = 1; m <= K.weekMonth(cw); m++) out.push({ label: m + '月', weeks: K.periodWeeks('month', m) }); return out; }
    if (p.type === 'quarter') { const out = []; for (let m = (p.val - 1) * 3 + 1; m <= p.val * 3; m++) { const ws = K.periodWeeks('month', m); if (ws.length) out.push({ label: m + '月', weeks: ws }); } return out; }
    if (p.type === 'month') return K.periodWeeks('month', p.val).map(w => ({ label: 'W' + w, weeks: [w] }));
    const out = []; for (let w = Math.max(1, p.val - 5); w <= p.val; w++) out.push({ label: 'W' + w, weeks: [w] }); return out;
  }
  function trendSvg(e) {
    const pts = [];
    for (let w = 1; w <= K.CUR_WEEK; w++) { const s = K.kpiSummary(e, [w]); if (s.comp != null) pts.push([w, s.comp]); }
    if (pts.length < 2) return '';
    const W = 720, H = 200, padL = 44, padR = 16, padT = 14, padB = 28, lo = 60, hi = 105;
    const x = w => padL + (w - 1) / Math.max(1, K.CUR_WEEK - 1) * (W - padL - padR);
    const y = v => padT + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * (H - padT - padB);
    const t = db().settings.thresholds;
    const line = pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(' ');
    const grid = [60, 70, 80, 90, 100].map(v => `<line x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${padL - 8}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('');
    const xl = []; for (let w = 1; w <= K.CUR_WEEK; w += Math.ceil(K.CUR_WEEK / 10)) xl.push(`<text x="${x(w)}" y="${H - 8}" text-anchor="middle">W${w}</text>`);
    return `<figure class="trend"><figcaption>每週綜合達成率（虛線：綠燈 ${t.green}%、黃燈 ${t.yellow}%）</figcaption>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(e.name)} 每週綜合達成率趨勢">${grid}
        <line x1="${padL}" x2="${W - padR}" y1="${y(t.green)}" y2="${y(t.green)}" class="th th-g"/>
        <line x1="${padL}" x2="${W - padR}" y1="${y(t.yellow)}" y2="${y(t.yellow)}" class="th th-y"/>
        <path d="${line}" class="ln"/>${pts.map(p => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="4" class="dot d-${K.lightOf(p[1])}"><title>W${p[0]}：${p[1].toFixed(1)}%</title></circle>`).join('')}${xl.join('')}
      </svg></figure>`;
  }
  function viewReview() {
    const isUser = role() === 'user';
    const emps = db().employees.filter(e => e.active);
    if (isUser) ui.reviewEmp = ui.session;
    if (!ui.reviewEmp || !K.emp(ui.reviewEmp)) ui.reviewEmp = emps[0].id;
    const e = K.emp(ui.reviewEmp);
    const weeks = pWeeks();
    const s = K.periodSummary(e, weeks);
    const subs = subPeriods();
    const subSums = subs.map(sp => K.kpiSummary(e, sp.weeks));
    const evKey = `${e.id}|${ui.period.type}|${ui.period.val}`;
    const ev = (db().evals || {})[evKey] || {};
    const issues = weeks.flatMap(w => { const r = K.getR(e.id, w); return r && K.counted(r) ? (r.issues || []).map(i => Object.assign({ week: w }, i)) : []; });
    const ownLogs = s.logs.filter(l => (K.CAT[l.cat] || {}).kind !== '處理紀錄').sort((a, b) => a.date < b.date ? -1 : 1);
    return `
      <header class="page-head">
        <div><p class="eyebrow">績效檢核表</p><h1>${esc(e.name)}・${pLabel()}</h1></div>
        <div class="head-tools">
          ${isUser ? '' : `<select id="revEmp" aria-label="人員">${emps.map(x => `<option value="${x.id}" ${x.id === e.id ? 'selected' : ''}>${esc(x.name)}（${esc(x.role)}）</option>`).join('')}</select>`}
          ${periodPicker()}
          <button class="btn ghost" onclick="window.print()">列印／存 PDF</button>
        </div>
      </header>
      <section class="card sheet">
        <div class="sheet-meta">
          <div><span>姓名</span><b>${esc(e.name)}</b></div><div><span>職位</span><b>${esc(e.role)}</b></div>
          <div><span>部門</span><b>${esc(e.dept)}</b></div><div><span>所屬公司</span><b>${esc(e.company)}</b></div>
          <div><span>考核期間</span><b>${pLabel()}</b></div><div><span>週報</span><b>${s.submitted}／${s.expected} 份</b></div>
        </div>
        <div class="tiles in-sheet">
          <div class="tile"><span>綜合達成率</span><strong>${pct(s.comp)}</strong>${light(s.light)}</div>
          <div class="tile"><span>缺失率</span><strong>${pct(s.missRate, 2)}</strong><em>本人 ${s.miss} 件／${esc(s.volLabel)} ${s.vol.toLocaleString()}</em></div>
          <div class="tile"><span>客訴率</span><strong>${pct(s.compRate, 2)}</strong><em>本人客訴 ${s.complaint} 件</em></div>
          <div class="tile"><span>本期積分</span><strong>${sign(s.pts)}</strong><em>年度累計 ${sign(s.yearPts)}</em></div>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><h2>一、KPI 達成率</h2><p>綠燈 ≥ ${db().settings.thresholds.green}%、黃燈 ≥ ${db().settings.thresholds.yellow}%；實際達成率保留超標數值，計分上限 100%</p></div>
        <div class="table-wrap"><table class="tbl">
          <thead><tr><th>指標</th><th>公式</th><th class="r">權重</th><th class="r">目標</th><th class="r">實績</th><th class="r">達成率</th><th class="r">計分</th><th>燈號</th><th>資料來源</th></tr></thead>
          <tbody>${s.rows.map(r => `<tr><td><b>${esc(r.k.name)}</b><br><span class="muted">${r.k.id}</span></td>
            <td title="${FORMULA_TIP[r.k.formula]}">${FORMULA[r.k.formula]}</td><td class="r num">${wt(r)}%</td>
            <td class="r num">${targetText(r)}</td><td class="r num">${actualText(r)}</td><td class="r num">${pct(r.ach)}</td>
            <td class="r num">${r.score == null ? '—' : r.score.toFixed(1)}</td><td>${light(r.light)}</td><td class="muted small">${esc(r.k.source)}</td></tr>`).join('')}
            <tr class="total"><td colspan="5">職位綜合達成率</td><td class="r num">${pct(s.comp)}</td><td></td><td>${light(s.light)}</td><td></td></tr></tbody>
        </table></div>
        ${trendSvg(e)}
      </section>
      <section class="card">
        <div class="card-head"><h2>二、KPI 推移</h2><p>各期間的達成率變化（參考述職月會 KPI/DPI 指標推移）</p></div>
        <div class="table-wrap"><table class="tbl trendtbl">
          <thead><tr><th>指標</th>${subs.map(sp => `<th class="r">${sp.label}</th>`).join('')}</tr></thead>
          <tbody>${s.rows.map((r, i) => `<tr><td>${esc(r.k.name)}</td>${subSums.map(ss => { const x = ss.rows[i]; return `<td class="r num c-${x.light}">${pct(x.ach, 0)}</td>`; }).join('')}</tr>`).join('')}
          <tr class="total"><td>綜合</td>${subSums.map(ss => `<td class="r num c-${ss.light}">${pct(ss.comp, 0)}</td>`).join('')}</tr></tbody>
        </table></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>三、積分明細</h2><p>週報準時 ${sign(db().settings.points.onTime)}、未交 ${db().settings.points.missing}；綠／黃／紅燈 ${sign(db().settings.points.green)}／${sign(db().settings.points.yellow)}／${db().settings.points.red}；缺失每件 ${db().settings.points.miss}、客訴每件 ${db().settings.points.complaint}；主管加分 0～${db().settings.points.bonusMax}</p></div>
        <div class="table-wrap"><table class="tbl">
          <thead><tr><th>週次</th><th>週報</th><th class="r">繳交</th><th>當週燈號</th><th class="r">燈號分</th><th class="r">缺失</th><th class="r">客訴</th><th class="r">主管加分</th><th class="r">小計</th></tr></thead>
          <tbody>${s.ptsWeeks.map(p => `<tr><td>${K.weekLabel(p.week)}</td><td>${p.status}</td><td class="r num">${sign(p.submit)}</td><td>${light(p.lightKey)}</td>
            <td class="r num">${sign(p.light)}</td><td class="r num">${sign(p.miss)}</td><td class="r num">${sign(p.complaint)}</td><td class="r num">${sign(p.bonus)}</td><td class="r num"><b>${sign(p.total)}</b></td></tr>`).join('')}
          <tr class="total"><td colspan="8">本期積分合計（年度累計 ${sign(s.yearPts)}）</td><td class="r num">${sign(s.pts)}</td></tr></tbody>
        </table></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>四、異常說明與改善對策</h2><p>週報中紅燈指標填寫的內容</p></div>
        ${issues.length ? (() => { const im = Object.fromEntries(K.improvements().map(it => [it.key, it]));
          return `<div class="table-wrap"><table class="tbl"><thead><tr><th>週次</th><th>指標</th><th>異常原因</th><th>改善對策</th><th>預計完成</th><th>改善狀態</th></tr></thead>
          <tbody>${issues.map(i => { const it = im[`R|${e.id}|${i.week}|${i.kpi}`]; return `<tr><td>W${i.week}</td><td>${esc((K.kpiById(i.kpi) || {}).name || i.kpi)}</td><td>${esc(i.cause)}</td><td>${esc(i.action)}</td><td class="num">${esc(i.due)}</td><td>${it ? impBadge(it) : '<span class="muted small">見改善單</span>'}</td></tr>`; }).join('')}</tbody></table></div>`; })()
          : '<p class="empty">本期沒有紅燈指標。</p>'}
        ${(() => { const fs = db().forms.filter(f => f.type === 'improve' && f.applicant === e.id && weeks.includes(Number(f.values.week)));
          return fs.length ? `<h3 class="sub">異常改善單（電子簽核）</h3><div class="table-wrap"><table class="tbl"><thead><tr><th>單號</th><th>指標</th><th>週次</th><th>改善對策</th><th>預計完成</th><th>狀態</th></tr></thead>
            <tbody>${fs.map(f => `<tr><td class="num">${f.no}</td><td>${esc((K.kpiById(f.values.kpi) || {}).name || '')}</td><td>W${f.values.week}</td><td>${esc(f.values.action)}</td><td class="num">${esc(f.values.due)}</td><td><span class="badge ${f.status === 'approved' ? 'ok' : f.status === 'returned' ? 'bad' : 'warn'}">${window.BPM.STATUS[f.status]}</span></td></tr>`).join('')}</tbody></table></div>` : ''; })()}
      </section>
      <section class="card">
        <div class="card-head"><h2>五、缺失與客訴紀錄</h2><p>責任不在本人的紀錄會保留，但不計入 KPI 與缺失率（本期 ${s.external} 件）</p></div>
        ${ownLogs.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>日期</th><th>類別</th><th class="r">件數</th><th>責任</th><th>說明</th></tr></thead>
          <tbody>${ownLogs.map(l => `<tr class="${l.resp === '本人' ? '' : 'dim'}"><td class="num">${l.date}</td><td>${esc(l.cat)}</td><td class="r num">${l.qty}</td><td>${esc(l.resp)}${l.resp === '本人' ? '' : '（不計入）'}</td><td>${esc(l.desc)}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="empty">本期沒有缺失或客訴紀錄。</p>'}
      </section>
      <section class="card">
        <div class="card-head"><h2>六、主管評語</h2>${ev.at ? `<p>最後更新 ${esc(ev.at.replace('T', ' '))}</p>` : ''}</div>
        ${role() === 'admin'
          ? `<textarea id="evText" rows="4" placeholder="本期表現、需要改善的地方、下期重點">${esc(ev.comment || '')}</textarea><div class="actions"><button class="btn" id="evSave">儲存評語</button></div>`
          : `<p class="${ev.comment ? '' : 'empty'}">${esc(ev.comment || '主管尚未填寫評語。')}</p>`}
      </section>`;
  }

  /* ---------- 週報審核（管理者） ---------- */
  function weekReportDetail(e, w, r) {
    const s = K.kpiSummary(e, [w]);
    const ls = K.logStats(e.id, [w]);
    return `
      <div class="table-wrap"><table class="tbl">
        <thead><tr><th>指標</th><th>填報數值</th><th class="r">目標</th><th class="r">實績</th><th class="r">達成率</th><th>燈號</th></tr></thead>
        <tbody>${s.rows.map(row => { const v = (r.values || {})[row.k.id] || {}; const c = row.k.collect;
          const filled = row.k.formula === 'ratio' ? `${c.num} ${v.num ?? '—'}／${c.den} ${v.den ?? '—'}` : row.k.formula === 'lower' ? `${c.count} ${v.count ?? '—'}，${c.sum} ${v.sum ?? '—'}` : `${c.value} ${v.value ?? '—'}`;
          return `<tr><td>${esc(row.k.name)}</td><td class="muted">${esc(filled)}</td><td class="r num">${targetText(row)}</td><td class="r num">${actualText(row)}</td><td class="r num">${pct(row.ach)}</td><td>${light(row.light)}</td></tr>`; }).join('')}
          <tr class="total"><td colspan="4">當週綜合</td><td class="r num">${pct(s.comp)}</td><td>${light(s.light)}</td></tr></tbody>
      </table></div>
      <div class="notes-grid">
        <div><h3>本週完成重點</h3><p>${esc(r.notes && r.notes.done) || '—'}</p></div>
        <div><h3>下週計畫</h3><p>${esc(r.notes && r.notes.next) || '—'}</p></div>
        <div><h3>需協助事項</h3><p>${esc(r.notes && r.notes.help) || '—'}</p></div>
        <div><h3>日常紀錄</h3><p>本人缺失 ${ls.miss} 件、客訴 ${ls.complaint} 件、非本人責任 ${ls.external} 件</p></div>
        ${r.adjust ? `<div class="wide"><h3>與日常紀錄不同的數字</h3><p class="bad">${r.adjust.items.map(esc).join('；')}</p><p>員工說明：${esc(r.adjust.reason)}</p></div>` : ''}
      </div>
      ${(r.issues || []).length ? `<h3 class="sub">異常說明與改善對策</h3><ul class="issues">${r.issues.map(i => `<li><b>${esc((K.kpiById(i.kpi) || {}).name)}</b>：${esc(i.cause)} → ${esc(i.action)}（${esc(i.due)}）</li>`).join('')}</ul>` : ''}`;
  }
  function viewApprove() {
    const list = Object.values(db().reports).filter(r => r.status === 'submitted').sort((a, b) => a.week - b.week);
    const recent = Object.values(db().reports).filter(r => r.status === 'approved' || r.status === 'returned').sort((a, b) => (b.approvedAt || b.returnedAt || '') < (a.approvedAt || a.returnedAt || '') ? -1 : 1).slice(0, 8);
    const P = db().settings.points;
    return `
      <header class="page-head"><div><p class="eyebrow">週報審核</p><h1>待審核 ${list.length} 份</h1></div></header>
      ${list.length ? list.map(r => { const e = K.emp(r.empId); const key = K.rKey(r.empId, r.week); const open = ui.approveOpen === key;
        const first = K.firstSubmit(r), late = first > K.deadline(r.week);
        return `<section class="card">
          <div class="card-head row"><div><h2>${esc(e.name)}・${K.weekLabel(r.week)}</h2><p>${esc(e.role)}｜首次送出 ${esc(first.replace('T', ' '))}${r.resubmittedAt ? `｜修正重送 ${esc(r.resubmittedAt.replace('T', ' '))}` : ''}${late ? '<span class="badge warn">逾期</span>' : '<span class="badge ok">準時</span>'}</p></div>
            <button class="btn ${open ? 'ghost' : ''}" data-toggle="${key}">${open ? '收合' : '開啟審核'}</button></div>
          ${open ? `${weekReportDetail(e, r.week, r)}
            <div class="approve-form">
              <label>主管加分（0～${P.bonusMax}）<select id="bonus">${Array.from({ length: P.bonusMax + 1 }, (_, i) => `<option value="${i}" ${Number(r.bonus) === i ? 'selected' : ''}>${i ? '+' + i : 0}</option>`).join('')}</select></label>
              <label class="grow">主管意見（退回時必填）<textarea id="cmt" rows="2" placeholder="例如：主動支援急單，加 1 分">${esc(r.comment || '')}</textarea></label>
            </div>
            <div class="actions"><button class="btn ghost" data-return="${key}">退回修改</button><button class="btn" data-approve="${key}">核准並鎖定</button></div>` : ''}
        </section>`; }).join('') : '<section class="card"><p class="empty">目前沒有待審核的週報。</p></section>'}
      <section class="card"><div class="card-head"><h2>最近處理</h2></div>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>人員</th><th>週次</th><th>結果</th><th class="r">加分</th><th>意見</th></tr></thead>
        <tbody>${recent.map(r => `<tr><td>${esc(K.emp(r.empId).name)}</td><td>${K.weekLabel(r.week)}</td><td>${r.status === 'approved' ? '<span class="badge ok">已核准</span>' : '<span class="badge warn">已退回</span>'}</td><td class="r num">${sign(Number(r.bonus) || 0)}</td><td class="muted">${esc(r.comment)}</td></tr>`).join('')}</tbody></table></div>
      </section>`;
  }

  /* ---------- 我的週報（使用者） ---------- */
  function readWeeklyForm(root, e) {
    const values = {};
    for (const k of K.kpisFor(e.role)) {
      const g = f => { const el = $(`[data-k="${k.id}"][data-f="${f}"]`, root); return el && el.value !== '' ? Number(el.value) : ''; };
      if (k.formula === 'ratio') values[k.id] = { den: g('den'), num: g('num') };
      else if (k.formula === 'lower') values[k.id] = { count: g('count'), sum: g('sum') };
      else values[k.id] = { value: g('value') };
    }
    const issues = $$('[data-issue]', root).map(el => ({ kpi: el.dataset.issue, cause: $('[data-i="cause"]', el).value.trim(), action: $('[data-i="action"]', el).value.trim(), due: $('[data-i="due"]', el).value }));
    return {
      values, issues,
      notes: { done: $('#nDone', root).value.trim(), next: $('#nNext', root).value.trim(), help: $('#nHelp', root).value.trim() }
    };
  }
  function viewWeekly() {
    const e = me();
    const w = ui.weeklyWeek;
    const r = K.getR(e.id, w);
    const editable = !r || r.status === 'draft' || r.status === 'returned';
    const pre = K.prefill(e, w);
    const vals = (r && r.values) || {};
    const STATUS = { draft: ['草稿', ''], submitted: ['已送出・待審核', 'warn'], approved: ['已核准・已鎖定', 'ok'], returned: ['已退回・請修改', 'bad'] };
    const st = r ? STATUS[r.status] : ['尚未填寫', ''];
    const weeksOpt = []; for (let x = K.CUR_WEEK; x >= 1; x--) { const rr = K.getR(e.id, x); weeksOpt.push(`<option value="${x}" ${x === w ? 'selected' : ''}>${K.weekLabel(x)}・${rr ? STATUS[rr.status][0] : (x < K.CUR_WEEK ? '未交' : '尚未填寫')}</option>`); }
    const dis = editable ? '' : 'disabled';
    const field = (k, f, label, val, extra = '') => `<label class="fld"><span>${esc(label)}</span><input type="number" min="0" step="${f === 'sum' ? '0.1' : '1'}" inputmode="decimal" data-k="${k.id}" data-f="${f}" value="${val === undefined || val === null ? '' : val}" ${dis} ${extra}></label>`;
    const rows = K.kpisFor(e.role).map(k => {
      const v = vals[k.id] || {}; const p = pre[k.id];
      let inputs = '', hint = '';
      if (k.formula === 'ratio') {
        const auto = p && (v.num === undefined || v.num === '') ? 'data-auto="1"' : '';
        inputs = field(k, 'den', k.collect.den, v.den) + field(k, 'num', k.collect.num, v.num, auto + (p ? ` data-miss="${p.miss}"` : ''));
        if (p) hint = `日常紀錄帶入：本人「${k.collect.logCat}」${p.miss} 筆 → ${k.collect.num}＝${k.collect.den} − ${p.miss}`;
        if (k.collect.denFrom) hint = (hint ? hint + '；' : '') + `${k.collect.den}自動帶入上方同名欄位`;
      } else if (k.formula === 'lower') {
        const c = v.count !== undefined && v.count !== '' ? v.count : (p ? p.count : '');
        const sm = v.sum !== undefined && v.sum !== '' ? v.sum : (p ? p.sum : '');
        inputs = field(k, 'count', k.collect.count, c) + field(k, 'sum', k.collect.sum, sm);
        if (p) hint = `日常紀錄帶入：「${k.collect.logCat}」${p.count} 筆，合計 ${p.sum} ${k.unit}`;
      } else inputs = field(k, 'value', k.collect.value, v.value);
      return `<div class="kpi-row" data-row="${k.id}">
        <div class="kpi-name"><b>${esc(k.name)}</b><span class="muted">${FORMULA[k.formula]}・權重 ${k.weight}%・目標 ${k.unit === '%' ? k.target + '%' : (k.formula === 'higher' ? '每月 ' : '') + k.target + ' ' + k.unit}</span>${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</div>
        <div class="kpi-inputs">${inputs}</div>
        <div class="kpi-live" data-live="${k.id}"></div>
      </div>`;
    }).join('');
    return `
      <header class="page-head">
        <div><p class="eyebrow">我的週報</p><h1>${esc(e.name)}・${K.weekLabel(w)}</h1></div>
        <div class="head-tools"><select id="wkSel" aria-label="週次">${weeksOpt.join('')}</select><span class="badge ${st[1]}">${st[0]}</span></div>
      </header>
      ${r && r.status === 'returned' ? `<div class="alert bad">主管退回：${esc(r.comment)}</div>` : ''}
      ${r && r.status === 'approved' && r.comment ? `<div class="alert">主管意見：${esc(r.comment)}${r.bonus ? `（加 ${r.bonus} 分）` : ''}</div>` : ''}
      <form id="wkForm" novalidate>
        <section class="card">
          <div class="card-head row"><div><h2>一、KPI 數據</h2><p>截止時間 ${K.deadline(w).replace('T', ' ')}。有帶入的欄位來自「日常紀錄」，可以修改。</p></div>
            <div class="live-total" id="liveTotal"></div></div>
          ${editable ? `<div class="sync-box" id="syncBox" hidden><b id="syncTitle"></b><ul id="syncList"></ul>
            <div class="btn-row"><button type="button" class="btn sm" id="syncApply">依最新日常紀錄更新</button><span class="muted small">更新後仍可再手動修改</span></div>
            <label>如果是刻意填不同的數字，請說明原因（送出時必填）<input type="text" id="adjReason" value="${esc(r && r.adjust ? r.adjust.reason : '')}" placeholder="例如：其中 1 筆錯誤已由業務確認不是本人責任"></label></div>` : ''}
          ${rows}
        </section>
        <section class="card" id="issueCard"><div class="card-head"><h2>二、異常說明與改善對策</h2><p>紅燈（未達標）指標必填</p></div><div id="issueBox"></div></section>
        <section class="card">
          <div class="card-head"><h2>三、本週工作</h2><p>參考 AIP 表：完成什麼、下週做什麼、需要誰協助</p></div>
          <div class="notes-form">
            <label>本週完成重點<textarea id="nDone" rows="3" ${dis}>${esc(r && r.notes ? r.notes.done : '')}</textarea></label>
            <label>下週計畫<textarea id="nNext" rows="3" ${dis}>${esc(r && r.notes ? r.notes.next : '')}</textarea></label>
            <label>需協助事項<textarea id="nHelp" rows="2" ${dis}>${esc(r && r.notes ? r.notes.help : '')}</textarea></label>
          </div>
        </section>
        <p class="form-msg" id="formMsg" role="alert"></p>
        ${editable ? `<div class="actions sticky"><span class="auto-state" id="autoState" aria-live="polite">${r && r.autoAt ? '上次自動儲存 ' + esc(r.autoAt.replace('T', ' ')) : '輸入後會自動存成草稿'}</span><button type="button" class="btn ghost" id="saveDraft">儲存草稿</button><button type="submit" class="btn">送出週報</button></div>` : ''}
      </form>`;
  }

  /* ---------- 日常紀錄 ---------- */
  function viewLogs() {
    const isUser = role() === 'user';
    const emps = db().employees.filter(e => e.active);
    const formEmp = isUser ? me() : K.emp(ui.logFormEmp) || emps[0];
    ui.logFormEmp = formEmp.id;
    const cats = K.catsFor(formEmp.role);
    const weekSet = ui.logWeek === 'all' ? null : Number(ui.logWeek);
    let list = db().logs.filter(l => (isUser ? l.empId === ui.session : (ui.logEmp === 'all' || l.empId === ui.logEmp)) && (!weekSet || K.logWeek(l) === weekSet));
    list = list.sort((a, b) => a.date === b.date ? (a.id < b.id ? 1 : -1) : (a.date < b.date ? 1 : -1));
    const locked = l => K.counted(K.getR(l.empId, K.logWeek(l)));
    const canDel = l => role() !== 'user' || (l.empId === ui.session && !locked(l));
    const editing = ui.logEditId ? db().logs.find(l => l.id === ui.logEditId && canDel(l)) : null;
    if (!editing) ui.logEditId = null;
    const fix = ui.logFixId ? (db().logFixes || []).find(x => x.id === ui.logFixId) : null;
    const fixes = (db().logFixes || []).filter(x => x.status === 'open' && (isUser ? x.empId === ui.session : true));
    const openFix = id => (db().logFixes || []).some(x => x.logId === id && x.status === 'open');
    const ed = editing || {};
    const needReason = !isUser && editing && locked(editing);
    const weekOpts = ['<option value="all">全部週次</option>'];
    for (let w = K.CUR_WEEK; w >= 1; w--) weekOpts.push(`<option value="${w}" ${String(w) === String(ui.logWeek) ? 'selected' : ''}>${K.weekLabel(w)}</option>`);
    return `
      <header class="page-head"><div><p class="eyebrow">日常紀錄</p><h1>發生當下，花 10 秒記一筆</h1></div></header>
      <section class="card">
        <div class="card-head row"><div><h2>${editing ? '修改紀錄' : '新增紀錄'}</h2><p>${editing ? `修改 ${esc(ed.date)} 的「${esc(ed.cat)}」${needReason ? '；這一週的週報已送出，修改需寫更正原因並會留下紀錄' : ''}` : '錯誤、延遲、客訴，或處理完一件異常／詢價時登錄。週報會自動帶入。'}</p></div>
          ${editing ? '<button type="button" class="btn ghost sm" id="logCancel">取消修改</button>' : ''}</div>
        <form id="logForm" class="log-form" novalidate>
          <label>日期<input type="date" id="lDate" value="${esc(ed.date || K.TODAY)}" min="${K.iso(K.weekMon(1))}" max="${K.TODAY}" required></label>
          ${isUser ? '' : `<label>人員<select id="lEmp" ${editing ? 'disabled' : ''}>${emps.map(e => `<option value="${e.id}" ${e.id === (ed.empId || formEmp.id) ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>`}
          <label>類別<select id="lCat">${cats.map(c => `<option value="${esc(c.id)}" ${c.id === ed.cat ? 'selected' : ''}>${esc(c.id)}（${c.kind}）</option>`).join('')}</select></label>
          <label>件數<input type="number" id="lQty" min="1" step="1" value="${esc(ed.qty || 1)}"></label>
          <label id="lValWrap">數值<input type="number" id="lVal" min="0" step="0.1" inputmode="decimal" value="${esc(ed.value == null ? '' : ed.value)}"></label>
          <label>責任歸屬<select id="lResp">${C.responsibility.map(x => `<option ${x === ed.resp ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label class="grow">說明<input type="text" id="lDesc" maxlength="120" value="${esc(ed.desc || '')}" placeholder="例如：料號尾碼輸入錯誤，已更正"></label>
          ${needReason ? `<label class="grow">更正原因<input type="text" id="lReason" maxlength="120" value="${esc(fix && fix.logId === ed.id ? fix.reason : '')}"></label>` : ''}
          <button class="btn" type="submit">${editing ? '儲存修改' : '新增'}</button>
        </form>
        <p class="form-msg" id="logMsg" role="alert"></p>
      </section>
      ${fixes.length ? `<section class="card"><div class="card-head"><h2>更正申請（${fixes.length}）</h2><p>${isUser ? '已送出週報的紀錄要更正，由主管或資料管理員處理' : '員工對已送出週報的紀錄提出更正，請修改或結案'}</p></div>
        <div class="table-wrap"><table class="tbl"><thead><tr><th>申請時間</th>${isUser ? '' : '<th>人員</th>'}<th>紀錄</th><th>更正內容</th><th></th></tr></thead>
        <tbody>${fixes.map(x => { const l = db().logs.find(y => y.id === x.logId) || {}; return `<tr><td class="num">${esc(x.at.replace('T', ' '))}</td>${isUser ? '' : `<td>${esc((K.emp(x.empId) || {}).name)}</td>`}<td>${esc(l.date || '（已刪除）')} ${esc(l.cat || '')} × ${esc(l.qty || '')}・${esc(l.resp || '')}</td><td>${esc(x.reason)}</td>
          <td>${isUser ? '<span class="muted small">處理中</span>' : `<div class="btn-row"><button class="btn sm" data-fix-edit="${x.id}">修改這筆</button><button class="btn sm ghost" data-fix-close="${x.id}">不需更正</button></div>`}</td></tr>`; }).join('')}</tbody></table></div></section>` : ''}
      <section class="card">
        <div class="card-head row"><h2>紀錄清單（${list.length} 筆）</h2>
          <div class="head-tools"><select id="lfWeek" aria-label="週次">${weekOpts.join('')}</select>
          ${isUser ? '' : `<select id="lfEmp" aria-label="人員"><option value="all">全部人員</option>${emps.map(e => `<option value="${e.id}" ${e.id === ui.logEmp ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select>`}</div></div>
        ${list.length ? `<div class="table-wrap"><table class="tbl">
          <thead><tr><th>日期</th>${isUser ? '' : '<th>人員</th>'}<th>類別</th><th>種類</th><th class="r">件數</th><th class="r">數值</th><th>責任</th><th>說明</th><th>計入 KPI</th><th></th></tr></thead>
          <tbody>${list.map(l => { const c = K.CAT[l.cat] || {}; const ct = K.logCounts(l);
            const hist = (l.edits || []).map(x => `${x.at.replace('T', ' ')} ${B.who(x.by)}${x.reason ? '：' + x.reason : ''}`).join('\n');
            return `<tr class="${l.id === ui.logEditId ? 'editing' : ''}"><td class="num">${l.date}</td>${isUser ? '' : `<td>${esc((K.emp(l.empId) || {}).name)}</td>`}<td>${esc(l.cat)}</td><td><span class="kind k-${esc(c.kind)}">${esc(c.kind)}</span></td>
            <td class="r num">${l.qty}</td><td class="r num">${l.value === '' || l.value == null ? '' : l.value}</td><td>${esc(l.resp)}</td><td>${esc(l.desc)}${(l.edits || []).length ? `<br><span class="muted small" title="${esc(hist)}">已修改 ${l.edits.length} 次</span>` : ''}</td>
            <td>${ct.yes ? '是' : '<span class="muted">否</span>'}<br><span class="muted small">${ct.why}</span></td>
            <td><div class="btn-row">${canDel(l) ? `<button class="btn sm ghost" data-edit-log="${l.id}">修改</button><button class="btn sm ghost" data-del-log="${l.id}">刪除</button>` : (isUser && l.empId === ui.session ? (openFix(l.id) ? '<span class="muted small">更正申請中</span>' : `<button class="btn sm ghost" data-fix-log="${l.id}">申請更正</button>`) : '')}</div></td></tr>`; }).join('')}</tbody>
        </table></div>` : '<p class="empty">這段期間沒有紀錄。</p>'}
      </section>`;
  }

  /* ---------- KPI 規則 ---------- */
  function viewRules() {
    const edit = role() === 'admin';
    const S = db().settings;
    const roles = role() === 'user' ? [me().role] : C.roles;
    const dis = edit ? '' : 'disabled';
    return `
      <header class="page-head"><div><p class="eyebrow">KPI 規則</p><h1>${edit ? '管理者可編輯' : '僅供檢視'}</h1></div></header>
      <section class="card">
        <div class="card-head"><h2>燈號門檻</h2><p>已核准的週報沿用核准當時的規則；待審與新週報依目前規則</p></div>
        <div class="inline-form">
          <label>綠燈起點（達成率 %）<input type="number" id="thG" value="${S.thresholds.green}" ${dis}></label>
          <label>黃燈起點（達成率 %）<input type="number" id="thY" value="${S.thresholds.yellow}" ${dis}></label>
        </div>
      </section>
      ${roles.map(rn => { const ks = K.kpisFor(rn); const sum = ks.reduce((a, k) => a + Number(k.weight), 0);
        return `<section class="card"><div class="card-head row"><h2>${esc(rn)}</h2><span class="badge ${sum === 100 ? 'ok' : 'bad'}">權重合計 ${sum}%</span></div>
        <div class="table-wrap"><table class="tbl rules">
          <thead><tr><th>編號</th><th>指標</th><th>部門</th><th>公式</th><th class="r">權重 %</th><th class="r">月目標</th><th>單位</th><th>週報蒐集欄位</th><th>資料來源</th></tr></thead>
          <tbody>${ks.map(k => `<tr><td class="muted">${k.id}</td><td><b>${esc(k.name)}</b></td><td>${esc(k.dept)}</td><td title="${FORMULA_TIP[k.formula]}">${FORMULA[k.formula]}<br><span class="muted small">${FORMULA_TIP[k.formula]}</span></td>
            <td class="r"><input class="narrow" type="number" data-kw="${k.id}" value="${k.weight}" ${dis}></td>
            <td class="r"><input class="narrow" type="number" step="0.1" data-kt="${k.id}" value="${k.target}" ${dis}></td><td>${esc(k.unit)}</td>
            <td class="small">${esc(Object.entries(k.collect).filter(([f]) => ['den', 'num', 'count', 'sum', 'value'].includes(f)).map(x => x[1]).join('、'))}${k.collect.logCat ? `<br><span class="muted">日常紀錄：${esc(k.collect.logCat)}</span>` : ''}</td>
            <td><input type="text" data-ks="${k.id}" value="${esc(k.source)}" ${dis}></td></tr>`).join('')}</tbody>
        </table></div></section>`; }).join('')}
      <section class="card">
        <div class="card-head"><h2>積分規則（每週）</h2><p>試行建議值，可隨制度調整</p></div>
        <div class="inline-form points">
          ${[['onTime', '週報準時送出'], ['late', '週報逾期送出'], ['missing', '週報未交'], ['green', '綠燈'], ['yellow', '黃燈'], ['red', '紅燈'], ['miss', '本人缺失每件'], ['complaint', '本人客訴每件'], ['bonusMax', '主管加分上限']].map(([f, l]) =>
            `<label>${l}<input type="number" data-pt="${f}" value="${S.points[f]}" ${dis}></label>`).join('')}
        </div>
      </section>
      ${(db().ruleLog || []).length ? `<section class="card"><div class="card-head"><h2>規則異動紀錄</h2><p>最近 5 次</p></div><ul class="plain">${db().ruleLog.slice(-5).reverse().map(x => `<li>${esc(x.at.replace('T', ' '))}・${esc(x.by)}・${x.retro ? `追溯重算 ${x.n} 份已核准週報` : '僅套用未核准週報'}</li>`).join('')}</ul></section>` : ''}
      ${edit ? '<div class="actions sticky"><p class="form-msg" id="rulesMsg" role="alert"></p><label class="chk"><input type="checkbox" id="rulesRetro"> 追溯重算已核准週報</label><button class="btn" id="rulesSave">儲存規則</button></div>' : ''}`;
  }

  /* ---------- 人員管理 ---------- */
  function viewPeople() {
    const emps = db().employees;
    const sel = (arr, v, attr) => `<select ${attr}>${arr.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
    return `
      <header class="page-head"><div><p class="eyebrow">人員管理</p><h1>內勤人員主檔</h1></div></header>
      <section class="card">
        <div class="card-head"><h2>人員清單</h2><p>停用的人員保留歷史資料，但不再出現在總覽與週報</p></div>
        <div class="table-wrap"><table class="tbl">
          <thead><tr><th>編號</th><th>姓名</th><th>職位</th><th>部門</th><th>所屬公司</th><th>狀態</th></tr></thead>
          <tbody>${emps.map(e => `<tr data-emp="${e.id}"><td class="muted">${e.id}</td>
            <td><input type="text" data-pf="name" value="${esc(e.name)}"></td>
            <td>${sel(C.roles, e.role, 'data-pf="role"')}</td><td>${sel(C.depts, e.dept, 'data-pf="dept"')}</td>
            <td>${sel(C.companies, e.company, 'data-pf="company"')}</td>
            <td><label class="chk"><input type="checkbox" data-pf="active" ${e.active ? 'checked' : ''}> 啟用</label></td></tr>`).join('')}</tbody>
        </table></div>
        <div class="actions"><button class="btn ghost" id="addEmp">新增人員</button><button class="btn" id="saveEmp">儲存</button></div>
      </section>${ONLINE && role() === 'admin' ? `
      <section class="card" id="acctCard">
        <div class="card-head"><h2>登入帳號</h2><p>寄送邀請信開通帳號；對方點信中連結設定密碼後即可登入。收不到信或忘記密碼時，按「複製登入連結」用 LINE 或公司信箱轉給對方。停用後無法登入，歷史資料保留。</p></div>
        <div id="linkBox" class="link-box" hidden></div>
        <div id="acctBox"><p class="muted">讀取中…</p></div>
      </section>` : ''}`;
  }
  const ACC_ROLE = { user: '員工', admin: '內勤主管', data: '資料管理員', gm: '總經理' };
  async function loadAccounts(root) {
    const box = $('#acctBox', root); if (!box) return;
    const { data: list, error } = await sb.from('profiles').select('*').order('created_at');
    if (error) { box.innerHTML = `<p class="form-msg">無法讀取帳號清單：${esc(error.message)}</p>`; return; }
    const has = new Set(list.filter(p => p.role === 'user').map(p => p.app_id));
    const free = db().employees.filter(e => e.active && !has.has(e.id));
    const mine = K.Store.profile && K.Store.profile.user_id;
    box.innerHTML = `<div class="table-wrap"><table class="tbl">
        <thead><tr><th>Email</th><th>身分</th><th>對應人員</th><th>狀態</th><th></th></tr></thead>
        <tbody>${list.map(p => `<tr><td>${esc(p.email)}</td><td>${ACC_ROLE[p.role] || p.role}</td><td>${p.role === 'user' ? esc((K.emp(p.app_id) || {}).name || p.app_id) : '—'}</td>
          <td>${p.active ? '<span class="badge ok">啟用</span>' : '<span class="badge">停用</span>'}</td>
          <td class="acct-ops">${p.user_id === mine ? '<span class="muted small">本人</span>' : `${p.active ? `<button class="btn ghost sm" data-alink="${p.user_id}" data-email="${esc(p.email)}">複製連結</button>` : ''}<button class="btn ghost sm" data-acct="${p.user_id}" data-on="${p.active ? 0 : 1}">${p.active ? '停用' : '啟用'}</button>`}</td></tr>`).join('')}</tbody>
      </table></div>
      <form id="invForm" class="inv-form" novalidate>
        <label class="lf"><span>Email <i>*</i></span><input type="email" id="invEmail" autocomplete="off"></label>
        <label class="lf"><span>身分 <i>*</i></span><select id="invRole">${Object.entries(ACC_ROLE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label class="lf" id="invEmpWrap"><span>對應人員 <i>*</i></span><select id="invEmp">${free.map(e => `<option value="${e.id}">${e.id} ${esc(e.name)}（${esc(e.role)}）</option>`).join('') || '<option value="">（所有啟用人員都已有帳號）</option>'}</select></label>
        <p class="form-msg" id="invMsg" role="alert"></p>
        <div class="actions"><button type="submit" class="btn">寄送邀請信</button></div>
      </form>`;
    const roleSel = $('#invRole', box);
    roleSel.onchange = () => { $('#invEmpWrap', box).hidden = roleSel.value !== 'user'; };
    const call = async body => {
      const { data, error } = await sb.functions.invoke('manage-accounts', { body });
      if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (_) { /* 用預設訊息 */ } throw new Error(m); }
      return data;
    };
    // 顯示連結：可複製；手機或瀏覽器不允許自動複製時，對方也能長按框內文字手動複製
    const showLink = (email, link, kind) => {
      const lb = $('#linkBox', root);
      lb.hidden = false;
      lb.innerHTML = `<p><b>${esc(email)}</b> 的${kind === 'invite' ? '開通' : '重設密碼'}連結（只能使用一次，24 小時內有效）：</p>
        <div class="link-row"><input type="text" readonly value="${esc(link)}" aria-label="登入連結"><button type="button" class="btn sm" data-copy>複製</button></div>
        <p class="muted small">請用 LINE 或公司信箱傳給本人。對方打開後設定密碼即可登入；連結等同登入權限，請勿轉給其他人。</p>`;
      const inp = $('input', lb);
      const copy = async () => {
        try { await navigator.clipboard.writeText(link); toast('已複製連結'); }
        catch (_) { inp.focus(); inp.select(); toast('請按 Ctrl＋C（手機長按）複製'); }
      };
      $('[data-copy]', lb).onclick = copy;
      inp.onfocus = () => inp.select();
      copy(); lb.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    $$('[data-alink]', box).forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { const r = await call({ action: 'link', userId: b.dataset.alink, redirectTo: location.origin + location.pathname }); showLink(b.dataset.email, r.link, r.kind); }
      catch (e) { toast('無法產生連結：' + e.message, 'err'); }
      b.disabled = false;
    });
    $$('[data-acct]', box).forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await call({ action: 'setActive', userId: b.dataset.acct, active: b.dataset.on === '1' }); toast(b.dataset.on === '1' ? '帳號已啟用' : '帳號已停用'); loadAccounts(root); }
      catch (e) { b.disabled = false; toast('操作失敗：' + e.message, 'err'); }
    });
    $('#invForm', box).onsubmit = async ev => {
      ev.preventDefault();
      const m = $('#invMsg', box), email = $('#invEmail', box).value.trim(), r = roleSel.value, appId = r === 'user' ? $('#invEmp', box).value : r;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { m.textContent = '請輸入正確的 Email'; return; }
      if (r === 'user' && !appId) { m.textContent = '請先在上方新增人員並儲存'; return; }
      const btn = $('button[type=submit]', ev.target); btn.disabled = true; m.textContent = '';
      try {
        await K.Store.flush();   // 先確定人員主檔已寫入雲端
        const res = await call({ action: 'invite', email, role: r, appId, redirectTo: location.origin + location.pathname });
        if (res.mailed) toast('邀請信已寄出：' + email);
        else { toast('帳號已開通（寄信額度已滿，改用連結）'); showLink(email, res.link, 'invite'); }
        loadAccounts(root);
      } catch (e) { btn.disabled = false; m.textContent = '邀請失敗：' + e.message; }
    };
  }

  /* ---------- 資料中心（管理者、資料庫層） ---------- */
  function viewData() {
    const d = db();
    const reps = Object.values(d.reports);
    return `
      <header class="page-head"><div><p class="eyebrow">資料中心</p><h1>存取、匯出與備份</h1></div>${periodPicker()}</header>
      <section class="tiles">
        <div class="tile"><span>週報</span><strong>${reps.length}</strong><em>已核准 ${reps.filter(r => r.status === 'approved').length}、待審 ${reps.filter(r => r.status === 'submitted').length}</em></div>
        <div class="tile"><span>日常紀錄</span><strong>${d.logs.length}</strong><em>缺失／延遲／客訴／處理紀錄</em></div>
        <div class="tile"><span>人員</span><strong>${d.employees.filter(e => e.active).length}</strong><em>啟用中</em></div>
        <div class="tile"><span>KPI</span><strong>${d.settings.kpis.length}</strong><em>4 個內勤職位</em></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>匯出 CSV</h2><p>可用 Excel 開啟</p></div>
        <div class="btn-row">
          <button class="btn ghost" data-exp="summary">${pLabel()} 績效彙總</button>
          <button class="btn ghost" data-exp="reports">週報明細（全部）</button>
          <button class="btn ghost" data-exp="logs">日常紀錄（全部）</button>
        </div>
      </section>
      <section class="card">
        <div class="card-head"><h2>${ONLINE ? '備份' : '備份與還原'}</h2><p>${ONLINE ? '試行版資料存在雲端資料庫，可隨時下載本年度的完整備份（不含附件檔案）' : '原型階段資料存在這台電腦的瀏覽器；正式版會改存雲端資料庫'}</p></div>
        <div class="btn-row">
          <button class="btn ghost" id="backup">下載完整備份（JSON）</button>
          ${ONLINE ? '' : `<label class="btn ghost file">還原備份<input type="file" id="restore" accept="application/json,.json"></label>
          <button class="btn danger" id="resetDemo">重設為示範資料</button>`}
        </div>
      </section>`;
  }

  /* ---------- 簽核中心（BPM） ---------- */
  const B = window.BPM;
  const BPM_BADGE = { running: 'warn', approved: 'ok', returned: 'bad', withdrawn: '' };
  const formById = id => db().forms.find(f => f.id === id);
  /* 附件：清單、開啟／下載連結（物件網址）、縮圖 */
  const extOf = n => (String(n).includes('.') ? String(n).split('.').pop() : 'FILE').slice(0, 4).toUpperCase();
  const fileFields = t => t.fields.filter(fd => fd.type === 'file');
  const formAtts = f => fileFields(B.TPL[f.type]).flatMap(fd => (f.values[fd.k] || []).map(B.fileMeta))
    .concat(f.steps.filter(s => s.files && s.files.length).flatMap(s => s.files.map(m => Object.assign({ step: s.name }, m))));
  const attUsed = id => db().forms.some(f => Object.values(f.values).some(x => Array.isArray(x) && x.some(m => m && m.id === id)) || f.steps.some(s => (s.files || []).some(m => m.id === id)));
  function attHtml(list, opt = {}) {
    if (!list.length) return opt.empty ? `<p class="muted small att-empty">${opt.empty}</p>` : '';
    return `<ul class="att-list">${list.map((m, i) => { const x = B.fileMeta(m); const img = x.id && x.type && x.type.startsWith('image/');
      const info = x.demo ? '示範檔名（無檔案內容）' : [x.size ? B.fmtSize(x.size) : '', x.isNew ? '送出時上傳' : '', x.step || '', x.by ? B.who(x.by) : '', x.at ? x.at.replace('T', ' ') : ''].filter(Boolean).join('・');
      return `<li class="${x.demo ? 'demo' : ''}${x.isNew ? ' new' : ''}">${img ? `<img class="att-thumb" data-att-img="${x.id}" alt="">` : `<span class="att-ico">${esc(extOf(x.name))}</span>`}
        <div class="att-meta"><b>${esc(x.name)}</b><small>${esc(info)}</small></div>
        <span class="att-act">${x.id ? `<a class="btn sm ghost" data-att-open="${x.id}" target="_blank" rel="noopener">開啟</a><a class="btn sm ghost" data-att-dl="${x.id}" download="${esc(x.name)}">下載</a>` : ''}${opt.remove ? `<button type="button" class="btn sm ghost" data-att-rm="${i}" aria-label="移除 ${esc(x.name)}">移除</button>` : ''}</span></li>`; }).join('')}</ul>`;
  }
  let attUrls = [];
  const revokeAtt = () => { attUrls.forEach(u => URL.revokeObjectURL(u)); attUrls = []; };
  function hydrate(scope) {
    const ids = new Set($$('[data-att-open],[data-att-dl],[data-att-img]', scope).map(el => el.dataset.attOpen || el.dataset.attDl || el.dataset.attImg));
    ids.forEach(id => B.Files.get(id).then(blob => {
      const els = $$(`[data-att-open="${id}"],[data-att-dl="${id}"],[data-att-img="${id}"]`, scope);
      if (!blob) { els.forEach(el => { if (el.tagName === 'IMG') el.remove(); else { el.removeAttribute('href'); el.classList.add('off'); el.title = ONLINE ? '無法讀取此附件（沒有權限或已刪除）' : '這個瀏覽器沒有此檔案內容（可能是在其他電腦上傳）'; } }); return; }
      const url = URL.createObjectURL(blob); attUrls.push(url);
      els.forEach(el => { if (el.tagName === 'IMG') el.src = url; else el.href = url; });
    }).catch(() => { $$(`[data-att-open="${id}"],[data-att-dl="${id}"]`, scope).forEach(el => { el.classList.add('off'); el.title = '無法讀取附件儲存區'; }); }));
  }
  function fieldText(fd, v) {
    const x = v[fd.k];
    if (x === '' || x == null || (Array.isArray(x) && !x.length)) return '—';
    if (Array.isArray(x)) return x.join('、');
    if (fd.type === 'emp') return B.who(x);
    if (fd.type === 'file') return x.map(m => B.fileMeta(m).name).join('、');
    if (fd.type === 'kpi') { const k = K.kpiById(x); return k ? `${k.name}（${k.id}）` : x; }
    if (fd.type === 'week') return K.weekLabel(Number(x));
    if (fd.k === 'amount') return Number(x).toLocaleString('zh-TW') + ' 元';
    return String(x) + (fd.unit && fd.unit !== '元' ? ' ' + fd.unit : '');
  }
  function curStepText(f) {
    if (f.status !== 'running') return f.status === 'approved' ? '已結案' : f.status === 'returned' ? '退回給申請人' : '—';
    const s = f.steps[f.cur]; return `${s.name}・${B.who(s.who)}`;
  }
  function flowHtml(f, preview) {
    const ST = { approved: ['done', '✓', '核准'], skipped: ['skip', '–', '略過'], pending: ['now', '…', '簽核中'], waiting: ['wait', '', '待簽'], returned: ['back', '✕', '退回'] };
    const steps = preview ? preview.map(s => Object.assign({ status: s.self ? 'skipped' : 'waiting' }, s)) : f.steps;
    const head = preview ? `<li class="st-done"><i>✓</i><b>申請人</b><span>${esc(B.who(ui.session))}</span><small>送出</small></li>`
      : `<li class="st-done"><i>✓</i><b>申請人</b><span>${esc(B.who(f.applicant))}</span><small>${esc((f.submittedAt || '').replace('T', ' '))}</small></li>`;
    return `<ol class="flow">${head}${steps.map(s => { const st = ST[s.status] || ST.waiting;
      return `<li class="st-${st[0]}"><i>${st[1]}</i><b>${esc(s.name)}</b><span>${esc(B.who(s.who))}</span><small>${s.at ? esc(s.at.replace('T', ' ')) : (!preview && s.status === 'waiting' && f && s.who === f.applicant ? '本人・將自動略過' : st[2])}${s.note ? `・${esc(s.note)}` : ''}${s.status === 'pending' && !preview ? `・已等 ${B.waitDays(f)} 天` : ''}</small></li>`; }).join('')}
      <li class="st-${!preview && f.status === 'approved' ? 'done' : 'wait'} end"><i>${!preview && f.status === 'approved' ? '✓' : ''}</i><b>結案</b><span>&nbsp;</span><small>${!preview && f.closedAt && f.status === 'approved' ? esc(f.closedAt.replace('T', ' ')) : ''}</small></li></ol>`;
  }
  function bpmList(list, opt = {}) {
    if (!list.length) return `<p class="empty">${opt.empty || '沒有表單。'}</p>`;
    return `<div class="table-wrap"><table class="tbl bpm-tbl">
      <thead><tr><th>單號</th><th>表單</th>${opt.noApplicant ? '' : '<th>申請人</th>'}<th>摘要</th><th>目前關卡</th><th>狀態</th><th class="r">停留</th><th></th></tr></thead>
      <tbody>${list.map(f => { const t = B.TPL[f.type]; const od = B.overdue(f);
        return `<tr class="${od ? 'od' : ''}"><td class="num muted">${f.no}</td><td><span class="ftype" style="--c:${t.color}">${esc(t.name)}</span></td>${opt.noApplicant ? '' : `<td>${esc(B.who(f.applicant))}</td>`}
          <td>${esc(B.summary(f))}${formAtts(f).length ? `<span class="muted small att-n">・附件 ${formAtts(f).length}</span>` : ''}</td><td class="small">${esc(curStepText(f))}</td><td><span class="badge ${BPM_BADGE[f.status]}">${B.STATUS[f.status]}</span></td>
          <td class="r num ${od ? 'bad' : 'muted'}">${f.status === 'running' ? B.waitDays(f) + ' 天' + (od ? '・逾時' : '') : ''}</td>
          <td><button class="btn sm ${opt.primary ? '' : 'ghost'}" data-fopen="${f.id}">${opt.primary ? '簽核' : '開啟'}</button></td></tr>`; }).join('')}</tbody></table></div>`;
  }
  function fieldInput(fd, v) {
    const val = v[fd.k] == null ? '' : v[fd.k];
    const req = fd.req ? ' <i class="req">*</i>' : '';
    const lab = `<span>${esc(fd.label)}${fd.unit ? `（${esc(fd.unit)}）` : ''}${req}</span>`;
    const a = `data-fk="${fd.k}"`;
    let input;
    if (fd.type === 'select') input = `<select ${a}><option value="">請選擇</option>${fd.options.map(o => `<option ${o === val ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (fd.type === 'emp') input = `<select ${a}><option value="">請選擇</option>${db().employees.filter(e => e.active && e.id !== ui.session).map(e => `<option value="${e.id}" ${e.id === val ? 'selected' : ''}>${esc(e.name)}（${esc(e.role)}）</option>`).join('')}</select>`;
    else if (fd.type === 'kpi') { const ks = role() === 'user' ? K.kpisFor(me().role) : K.kpis();
      input = `<select ${a}><option value="">請選擇</option>${ks.map(k => `<option value="${k.id}" ${k.id === val ? 'selected' : ''}>${esc(k.name)}（${k.id}）</option>`).join('')}</select>`; }
    else if (fd.type === 'week') { const o = []; for (let w = K.CUR_WEEK; w >= 1; w--) o.push(`<option value="${w}" ${String(w) === String(val) ? 'selected' : ''}>${K.weekLabel(w)}</option>`); input = `<select ${a}>${o.join('')}</select>`; }
    else if (fd.type === 'checks') { const arr = Array.isArray(val) ? val : [];
      return `<fieldset class="bf checks"><legend>${esc(fd.label)}${req}</legend><div>${fd.options.map(o => `<label class="chip"><input type="checkbox" data-fk="${fd.k}" value="${esc(o)}" ${arr.includes(o) ? 'checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div></fieldset>`; }
    else if (fd.type === 'file') return `<div class="bf wide upl">${lab}
      <label class="upl-drop" data-drop="${fd.k}"><input type="file" multiple data-upl="${fd.k}"><b>選擇檔案</b><span>或把檔案拖曳到這裡</span>
        <small>單檔 ${B.FILE_MAX / 1048576} MB 以內、最多 ${B.FILE_COUNT} 個；PDF、Word、Excel、圖片皆可</small></label>
      <div data-upl-list="${fd.k}"></div></div>`;
    else if (fd.type === 'textarea') input = `<textarea ${a} rows="3">${esc(val)}</textarea>`;
    else input = `<input type="${fd.type === 'number' ? 'number' : fd.type === 'date' ? 'date' : 'text'}" ${a} value="${esc(val)}" ${fd.min != null ? `min="${fd.min}"` : ''} ${fd.step ? `step="${fd.step}"` : ''} ${fd.type === 'number' ? 'inputmode="decimal"' : ''}>`;
    return `<label class="bf ${fd.type === 'textarea' ? 'wide' : ''}">${lab}${input}</label>`;
  }
  const bpmDraftKey = () => `${ui.session}|${ui.bpmEdit ? 'edit:' + ui.bpmEdit : ui.bpmNew}`;
  function bpmEditor() {
    const editing = ui.bpmEdit ? formById(ui.bpmEdit) : null;
    const type = editing ? editing.type : ui.bpmNew;
    const t = B.TPL[type];
    const v = editing ? Object.assign({}, editing.values) : Object.assign({}, ui.bpmPrefill || {});
    const dr = !ui.bpmPrefill && (db().bpmDrafts || {})[bpmDraftKey()];
    if (dr) for (const fd of t.fields) if (fd.type !== 'file' && dr.values[fd.k] !== undefined) v[fd.k] = dr.values[fd.k];
    for (const fd of t.fields) if (v[fd.k] == null) v[fd.k] = fd.type === 'date' && fd.req ? K.TODAY : fd.type === 'week' ? Math.max(1, K.CUR_WEEK - 1) : '';
    return `
      <section class="card bpm-editor" style="--c:${t.color}">
        <div class="card-head row"><div><h2>${editing ? '修改後重新送出：' : ''}${esc(t.name)}</h2><p>${esc(t.desc)}${editing ? `・單號 ${editing.no}` : ''}</p></div>
          <button type="button" class="btn ghost sm" id="bpmCancel">${editing ? '取消' : '← 換一種表單'}</button></div>
        ${dr ? `<div class="alert">已還原 ${esc(dr.at.replace('T', ' '))} 未送出的內容${fileFields(t).length ? '（附件需要重新選擇）' : ''}。<button type="button" class="inline-link" id="bpmDraftClear">清除，重新填寫</button></div>` : ''}
        ${editing ? `<div class="alert bad">退回原因：${esc((editing.log.filter(l => l.act.startsWith('退回')).pop() || {}).comment || '')}</div>` : ''}
        <form id="bpmForm" novalidate>
          <div class="bf-grid">
            <div class="bf"><span>申請人</span><b>${esc(B.who(ui.session))}${role() === 'user' ? `・${esc(me().role)}` : ''}</b></div>
            <div class="bf"><span>申請日期</span><b class="num">${K.TODAY}</b></div>
            ${t.fields.map(fd => fieldInput(fd, v)).join('')}
          </div>
          <h3 class="sub">送出後的簽核流程</h3>
          <div id="bpmPreview"></div>
          <p class="form-msg" id="bpmMsg" role="alert"></p>
          <div class="actions"><button type="submit" class="btn">${editing ? '重新送出' : '送出申請'}</button></div>
        </form>
      </section>`;
  }
  function bpmDetail(f) {
    const t = B.TPL[f.type];
    const mine = f.applicant === ui.session;
    const myTurn = f.status === 'running' && f.steps[f.cur].who === ui.session;
    const sealInfo = f.type === 'seal' ? (() => { const r = B.sealRegister().find(x => x.f.id === f.id);
      if (!r) return '';
      return `<div class="alert ${r.late ? 'bad' : ''}">已於 ${esc(r.at.replace('T', ' '))} 由 ${esc(B.who(r.by))} 用印。${r.out ? (r.returned ? `印章已於 ${esc(r.returned.replace('T', ' '))} 歸還。` : `印章攜出中，預計 ${esc(f.values.returnDate)} 歸還${r.late ? '（已逾期）' : ''}。`) : ''}</div>`; })() : '';
    const improve = f.type === 'improve' ? (() => { const e = K.emp(f.applicant); const k = K.kpiById(f.values.kpi); if (!e || !k) return '';
      const row = K.kpiSummary(e, [Number(f.values.week)]).rows.find(r => r.k.id === k.id);
      return row ? `<div class="alert ${row.light === 'r' ? 'bad' : ''}">關聯 KPI：${esc(k.name)}・${K.weekLabel(Number(f.values.week))} 達成率 ${pct(row.ach)}（${LIGHT[row.light]}）</div>` : ''; })() : '';
    return `
      <section class="card bpm-detail" style="--c:${t.color}">
        <div class="card-head row"><div><p class="eyebrow">${f.no}</p><h2>${esc(t.name)}・${esc(B.who(f.applicant))}</h2><p>${esc(B.summary(f))}</p></div>
          <div class="btn-row"><span class="badge ${BPM_BADGE[f.status]}">${B.STATUS[f.status]}</span><button type="button" class="btn ghost sm" id="bpmBack">← 返回清單</button></div></div>
        ${flowHtml(f)}
        ${improve}${sealInfo}
        <dl class="fdl">${t.fields.filter(fd => fd.type !== 'file').map(fd => `<div class="${fd.type === 'textarea' ? 'wide' : ''}"><dt>${esc(fd.label)}</dt><dd>${esc(fieldText(fd, f.values))}</dd></div>`).join('')}</dl>
        ${fileFields(t).length || formAtts(f).length ? `<h3 class="sub">附件（${formAtts(f).length}）</h3>${attHtml(formAtts(f), { empty: '沒有附件。' })}` : ''}
        ${myTurn ? (() => { const s = f.steps[f.cur]; return `<div class="sign-box"><h3>輪到你${s.exec ? '執行' : '簽核'}：${esc(s.name)}</h3>
            ${s.exec && s.note && s.note.includes('代理人') ? '<p class="muted small">申請人本身就是執行人，這一關改由你代理執行，完成後才會進入登記簿。</p>' : ''}
            <label>${s.exec ? '執行說明' : '簽核意見'}（退回時必填）<textarea id="signCmt" rows="2" placeholder="${s.seal ? '例如：已用印 2 份，正本交申請人' : '例如：同意；或說明退回原因'}"></textarea></label>
            <label class="upl-inline">${s.exec ? '執行紀錄附件（選填，例如用印後掃描檔、下單單據、匯款單）' : '簽核附件（選填）'}<input type="file" multiple id="signFiles"></label>
            <div class="actions"><button type="button" class="btn ghost danger-t" id="signBack">退回</button><button type="button" class="btn" id="signOk">${s.exec ? '完成' : '核准'}</button></div></div>`; })() : ''}
        ${mine && f.status === 'running' ? `<div class="actions"><button type="button" class="btn ghost" id="fWithdraw">撤回申請</button></div>` : ''}
        ${mine && f.status === 'returned' ? `<div class="actions"><button type="button" class="btn" id="fEdit">修改後重新送出</button></div>` : ''}
        ${f.type === 'contract' && f.status === 'approved' && mine ? `<div class="actions"><span class="muted small">合約審閱已核准，簽署前需要用印：</span><button type="button" class="btn" id="toSeal">轉開用印申請單 →</button></div>` : ''}
      </section>
      <section class="card"><div class="card-head"><h2>簽核歷程</h2></div>
        <ul class="tl">${f.log.slice().reverse().map(l => `<li><time class="num">${esc(l.at.replace('T', ' '))}</time><b>${l.by === 'system' ? '系統' : esc(B.who(l.by))}</b><span>${esc(l.act)}</span>${l.comment ? `<q>${esc(l.comment)}</q>` : ''}${l.files ? `<small class="muted">附件：${esc(l.files.join('、'))}</small>` : ''}</li>`).join('')}</ul>
      </section>`;
  }
  function viewBpm() {
    const forms = db().forms;
    const canAll = ['admin', 'data', 'gm'].includes(role());
    const canReg = canAll || (role() === 'user' && me().role === (C.sealKeeperRole || '財務助理'));
    if (ui.bpmTab === 'register' && !canReg) ui.bpmTab = 'todo';
    const reg = B.sealRegister();
    const outNow = reg.filter(r => r.out && !r.returned);
    const todo = B.pendingFor(ui.session);
    const mine = forms.filter(f => f.applicant === ui.session);
    if (ui.bpmTab === 'all' && !canAll) ui.bpmTab = 'todo';
    const runAll = forms.filter(f => f.status === 'running');
    const monthDone = forms.filter(f => f.status === 'approved' && f.closedAt && f.closedAt.slice(0, 7) === K.TODAY.slice(0, 7)).length;
    const tabs = [['todo', '待我簽核', todo.length], ['mine', '我的申請', mine.filter(f => f.status === 'running' || f.status === 'returned').length], ['new', '＋ 新增申請', 0]].concat(canAll ? [['all', '全部表單', 0]] : []).concat(canReg ? [['register', '用印登記簿', outNow.length]] : []);
    let body = '';
    const open = ui.bpmOpen && formById(ui.bpmOpen);
    if (open) body = bpmDetail(open);
    else if (ui.bpmTab === 'register') body = `<section class="card"><div class="card-head row"><div><h2>用印登記簿</h2><p>用印申請單完成「印鑑保管人用印」後自動登記；攜出的印章需確認歸還</p></div><button type="button" class="btn ghost sm" id="regExport">匯出 CSV</button></div>
        ${reg.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>用印時間</th><th>單號</th><th>公司</th><th>文件</th><th>對象</th><th>印章</th><th class="r">份數</th><th>申請人</th><th>用印人</th><th>攜出／歸還</th><th></th></tr></thead>
        <tbody>${reg.map(r => `<tr class="${r.late ? 'od' : ''}"><td class="num">${esc(r.at.replace('T', ' '))}</td><td class="num muted">${r.f.no}</td><td>${esc(r.f.values.company)}</td><td>${esc(r.f.values.docName)}</td><td>${esc(r.f.values.party)}</td>
          <td>${esc((r.f.values.seals || []).join('、'))}</td><td class="r num">${r.f.values.copies}</td><td>${esc(B.who(r.f.applicant))}</td><td>${esc(B.who(r.by))}</td>
          <td>${r.out ? (r.returned ? `<span class="badge ok">已歸還 ${esc(r.returned.slice(5, 10).replace('-', '/'))}</span>` : `<span class="badge ${r.late ? 'bad' : 'warn'}">攜出中・預計 ${esc((r.f.values.returnDate || '').slice(5).replace('-', '/'))}</span>`) : '<span class="muted">公司內用印</span>'}</td>
          <td><button class="btn sm ghost" data-fopen="${r.f.id}">開啟</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">還沒有用印紀錄。</p>'}</section>`;
    else if (ui.bpmTab === 'todo') body = `<section class="card"><div class="card-head"><h2>待我簽核</h2><p>停留超過 ${C.bpmSla || 2} 天標示逾時</p></div>${bpmList(todo, { primary: true, empty: '目前沒有需要你簽核的表單。' })}</section>`;
    else if (ui.bpmTab === 'mine') body = `<section class="card"><div class="card-head"><h2>我的申請</h2><p>被退回的表單可修改後重新送出；簽核中的表單可撤回</p></div>${bpmList(mine, { noApplicant: true, empty: '你還沒有送出任何申請。' })}</section>`;
    else if (ui.bpmTab === 'new') body = (ui.bpmNew || ui.bpmEdit) ? bpmEditor() : `
      <section class="ftypes">${Object.values(B.TPL).map(t => `<button type="button" class="ftype-card" data-fnew="${t.id}" style="--c:${t.color}">
        <b>${esc(t.name)}</b><span>${esc(t.desc)}</span>
        <small>${t.flow.map(s => esc(s.name) + (s.when ? '＊' : '')).join(' → ')}</small></button>`).join('')}</section>
      <p class="muted small">＊條件關卡：符合條件才會出現（例如用印含公司大章或合約才送總經理；印章攜出才需要歸還確認）。</p>`;
    else {
      const F = ui.bpmFilter;
      const list = forms.filter(f => (F.type === 'all' || f.type === F.type) && (F.status === 'all' || f.status === F.status || (F.status === 'overdue' && B.overdue(f))));
      body = `<section class="card"><div class="card-head row"><h2>全部表單（${list.length}）</h2>
        <div class="head-tools"><select id="bfType" aria-label="表單種類"><option value="all">全部種類</option>${Object.values(B.TPL).map(t => `<option value="${t.id}" ${F.type === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
        <select id="bfStatus" aria-label="狀態">${[['all', '全部狀態'], ['running', '簽核中'], ['overdue', '逾時未簽'], ['approved', '已核准結案'], ['returned', '已退回'], ['withdrawn', '已撤回']].map(o => `<option value="${o[0]}" ${F.status === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select>
        <button type="button" class="btn ghost sm" id="bfExport">匯出 CSV</button></div></div>
        ${bpmList(list)}</section>`;
    }
    return `
      <header class="page-head"><div class="sec-title"><span class="zh">簽核中心</span><span class="en">BPM・E-FORM</span></div></header>
      <section class="tiles">
        <div class="tile ${todo.length ? 'big' : ''}"><span>待我簽核</span><strong>${todo.length}</strong><em>${todo.filter(B.overdue).length ? `<b class="bad">${todo.filter(B.overdue).length} 件逾時</b>` : '沒有逾時'}</em></div>
        <div class="tile"><span>我的簽核中申請</span><strong>${mine.filter(f => f.status === 'running').length}</strong><em>被退回 ${mine.filter(f => f.status === 'returned').length} 件</em></div>
        ${canAll ? `<div class="tile"><span>全公司簽核中</span><strong>${runAll.length}</strong><em>逾時 ${runAll.filter(B.overdue).length} 件</em></div>` : ''}
        ${canReg ? `<div class="tile"><span>印章攜出中</span><strong>${outNow.length}</strong><em>${outNow.filter(r => r.late).length ? `<b class="bad">${outNow.filter(r => r.late).length} 件逾期未還</b>` : '用印登記簿'}</em></div>` : ''}
        <div class="tile"><span>本月結案</span><strong>${monthDone}</strong><em>${K.TODAY.slice(0, 7).replace('-', ' 年 ')} 月</em></div>
      </section>
      <nav class="tabs" aria-label="簽核中心">${tabs.map(([id, l, n]) => `<button type="button" data-btab="${id}" class="${!open && ui.bpmTab === id ? 'on' : ''}">${l}${n ? `<b class="count">${n}</b>` : ''}</button>`).join('')}</nav>
      ${body}`;
  }

  /* ---------- 互動綁定 ---------- */
  const mounts = {
    bpm(root) {
      revokeAtt(); hydrate(root);
      const go = patch => { Object.assign(ui, patch); render(); };
      $$('[data-btab]', root).forEach(b => b.onclick = () => go({ bpmTab: b.dataset.btab, bpmOpen: null, bpmNew: null, bpmEdit: null, bpmPrefill: null }));
      $$('[data-fopen]', root).forEach(b => b.onclick = () => go({ bpmOpen: b.dataset.fopen }));
      $$('[data-fnew]', root).forEach(b => b.onclick = () => go({ bpmNew: b.dataset.fnew, bpmPrefill: null }));
      const back = $('#bpmBack', root); if (back) back.onclick = () => go({ bpmOpen: null });
      const cancel = $('#bpmCancel', root); if (cancel) cancel.onclick = () => go(ui.bpmEdit ? { bpmOpen: ui.bpmEdit, bpmEdit: null } : { bpmNew: null, bpmPrefill: null });
      const now = () => K.nowStamp();
      const act = (fn, msg) => { try { fn(); if (saveOk(msg)) render(); } catch (e) { toast(e.message, 'err'); } };
      const f = ui.bpmOpen && formById(ui.bpmOpen);
      if (f) {
        const ok = $('#signOk', root), bk = $('#signBack', root), wd = $('#fWithdraw', root), ed = $('#fEdit', root);
        if (ok) ok.onclick = async () => {
          const inp = $('#signFiles', root), files = inp ? Array.from(inp.files) : [];
          const err = B.checkFiles(files, []); if (err) { toast(err, 'err'); return; }
          const exec = f.steps[f.cur].exec; ok.disabled = true; let stored = [];
          try {
            stored = await B.storeFiles(files, ui.session, now());
            B.approve(f, ui.session, $('#signCmt', root).value.trim(), now(), stored);
            if (saveOk(exec ? '已完成' : '已核准')) render(); else { await B.dropFiles(stored); ok.disabled = false; }
          } catch (e) { toast(e.message, 'err'); await B.dropFiles(stored); ok.disabled = false; }
        };
        if (bk) bk.onclick = () => { const c = $('#signCmt', root).value.trim(); if (!c) { toast('退回時請填寫原因'); $('#signCmt', root).focus(); return; } act(() => B.reject(f, ui.session, c, now()), '已退回給申請人'); };
        if (wd) wd.onclick = () => { if (confirm('確定撤回這張申請？')) act(() => B.withdraw(f, ui.session, now()), '已撤回'); };
        if (ed) ed.onclick = () => go({ bpmEdit: f.id, bpmOpen: null, bpmTab: 'new' });
        const ts = $('#toSeal', root);
        if (ts) ts.onclick = () => go({ bpmOpen: null, bpmTab: 'new', bpmNew: 'seal', bpmPrefill: { docName: f.values.title, docType: '合約／協議', company: f.values.company, party: f.values.party, seals: ['公司大章', '合約騎縫章'], copies: 2, takeOut: '否，於公司內用印', purpose: `合約審閱單 ${f.no} 已核准，簽署用印`, files: f.values.files || [] } });
      }
      const form = $('#bpmForm', root);
      if (form) {
        const editing = ui.bpmEdit ? formById(ui.bpmEdit) : null;
        const type = editing ? editing.type : ui.bpmNew, t = B.TPL[type];
        // 附件欄位：keep＝已附的檔案資訊（修改時沿用，可個別移除），add＝這次新選、送出時才上傳的檔案
        const upl = {};
        for (const fd of fileFields(t)) upl[fd.k] = { keep: ((editing ? editing.values[fd.k] : (ui.bpmPrefill || {})[fd.k]) || []).map(B.fileMeta), add: [] };
        const read = () => { const v = {}; for (const fd of t.fields) {
          if (fd.type === 'checks') { v[fd.k] = $$(`[data-fk="${fd.k}"]:checked`, form).map(c => c.value); continue; }
          if (fd.type === 'file') { v[fd.k] = upl[fd.k].keep.concat(upl[fd.k].add.map(x => ({ name: x.name }))); continue; }
          const el = $(`[data-fk="${fd.k}"]`, form); const x = el ? el.value.trim() : ''; v[fd.k] = x === '' ? '' : (fd.type === 'number' || fd.type === 'week') ? Number(x) : x; } return v; };
        const preview = () => { $('#bpmPreview', root).innerHTML = flowHtml(null, B.plan(type, read(), ui.session)); };
        const msg = $('#bpmMsg', root);
        const drawUpl = k => { const u = upl[k], box = $(`[data-upl-list="${k}"]`, form);
          box.innerHTML = attHtml(u.keep.concat(u.add.map(x => ({ name: x.name, size: x.size, type: x.type, isNew: true }))), { remove: true, empty: '尚未附加檔案。' });
          $$('[data-att-rm]', box).forEach(b => b.onclick = () => { const i = Number(b.dataset.attRm); if (i < u.keep.length) u.keep.splice(i, 1); else u.add.splice(i - u.keep.length, 1); drawUpl(k); });
          hydrate(box); };
        const addFiles = (k, list) => { const u = upl[k], files = Array.from(list || []); if (!files.length) return;
          const err = B.checkFiles(files, u.keep.concat(u.add)); if (err) { msg.textContent = err; return; }
          msg.textContent = ''; u.add.push(...files); drawUpl(k); };
        $$('[data-upl]', form).forEach(inp => { inp.onchange = () => { addFiles(inp.dataset.upl, inp.files); inp.value = ''; }; });
        $$('[data-drop]', form).forEach(z => {
          z.addEventListener('dragover', ev => { ev.preventDefault(); z.classList.add('over'); });
          z.addEventListener('dragleave', () => z.classList.remove('over'));
          z.addEventListener('drop', ev => { ev.preventDefault(); z.classList.remove('over'); addFiles(z.dataset.drop, ev.dataTransfer.files); });
        });
        Object.keys(upl).forEach(drawUpl);
        form.addEventListener('input', preview); form.addEventListener('change', preview); preview();
        // 自動存草稿（文字欄位）；附件檔案無法暫存，離開前提醒
        const dKey = bpmDraftKey();
        let dirty = false, done = false, dt = null;
        const newFiles = () => Object.values(upl).some(u => u.add.length);
        const saveDraft = () => {
          clearTimeout(dt); if (!dirty) return true;
          const v = read(); for (const fd of fileFields(t)) delete v[fd.k];
          const d = db(); d.bpmDrafts = d.bpmDrafts || {}; d.bpmDrafts[dKey] = { values: v, at: K.nowStamp() };
          if (!K.Store.save()) { K.Store.rollback(); msg.textContent = '草稿自動儲存失敗，請盡快送出或匯出備份'; return false; }
          dirty = false; return true;
        };
        const touch = () => { dirty = true; clearTimeout(dt); dt = setTimeout(saveDraft, 1200); };
        form.addEventListener('input', touch); form.addEventListener('change', touch);
        guard = { dirty: () => !done && (dirty || newFiles()), flush: () => saveDraft() && !newFiles(), msg: '已選擇的附件還沒送出，離開後需要重新選擇（文字內容已存成草稿）。確定離開嗎？' };
        const dc = $('#bpmDraftClear', root);
        if (dc) dc.onclick = () => { delete db().bpmDrafts[dKey]; done = true; if (saveOk('草稿已清除')) render(); };
        let busy = false;
        form.onsubmit = async ev => {
          ev.preventDefault(); if (busy) return;
          const v = read(), err = B.validate(type, v, ui.session);
          if (err) { msg.textContent = err; return; }
          const btn = $('button[type=submit]', form), label = btn.textContent;
          busy = true; btn.disabled = true;
          if (Object.values(upl).some(u => u.add.length)) btn.textContent = '上傳附件中…';
          const stored = [];
          try {
            const at = now();
            for (const k in upl) { const m = await B.storeFiles(upl[k].add, ui.session, at); stored.push(...m); v[k] = upl[k].keep.concat(m); }
            const before = editing ? JSON.parse(JSON.stringify(editing.values)) : null;
            let id;
            if (editing) { B.resubmit(editing, v, ui.session, at); id = editing.id; }
            else id = B.create(type, v, ui.session, at).id;
            clearTimeout(dt); if (db().bpmDrafts) delete db().bpmDrafts[dKey];
            if (!saveOk(editing ? '已重新送出' : '已送出申請')) { await B.dropFiles(stored); return; }
            done = true;
            // 修改時移除的舊附件：沒有其他表單（例如轉開的用印單）使用時才刪除檔案本體
            if (before) for (const k in upl) B.dropFiles((before[k] || []).map(B.fileMeta).filter(m => m.id && !attUsed(m.id)));
            busy = false;
            go({ bpmOpen: id, bpmNew: null, bpmEdit: null, bpmPrefill: null, bpmTab: 'mine' });
          } catch (e) { msg.textContent = e.message; await B.dropFiles(stored); }
          finally { busy = false; if (btn.isConnected) { btn.disabled = false; btn.textContent = label; } }
        };
      }
      const rx = $('#regExport', root);
      if (rx) rx.onclick = () => {
        const rows = [['用印時間', '單號', '公司', '文件名稱', '文件類別', '用印對象', '印章', '份數', '申請人', '用印人', '是否攜出', '預計歸還', '實際歸還', '用途']];
        for (const r of B.sealRegister()) { const v = r.f.values;
          rows.push([r.at.replace('T', ' '), r.f.no, v.company, v.docName, v.docType, v.party, (v.seals || []).join('、'), v.copies, B.who(r.f.applicant), B.who(r.by), r.out ? '是' : '否', v.returnDate || '', r.returned ? r.returned.replace('T', ' ') : '', v.purpose]); }
        download(`用印登記簿_${K.TODAY}.csv`, csv(rows), 'text/csv');
      };
      const ft = $('#bfType', root), fs = $('#bfStatus', root);
      if (ft) ft.onchange = () => { ui.bpmFilter.type = ft.value; render(); };
      if (fs) fs.onchange = () => { ui.bpmFilter.status = fs.value; render(); };
      const ex = $('#bfExport', root);
      if (ex) ex.onclick = () => {
        const rows = [['單號', '表單', '申請人', '申請時間', '摘要', '狀態', '目前關卡', '停留天數', '結案時間', '簽核紀錄']];
        for (const x of db().forms) rows.push([x.no, B.TPL[x.type].name, B.who(x.applicant), x.createdAt.replace('T', ' '), B.summary(x), B.STATUS[x.status], curStepText(x), x.status === 'running' ? B.waitDays(x) : '', (x.closedAt || '').replace('T', ' '),
          x.log.map(l => `${l.at.replace('T', ' ')} ${l.by === 'system' ? '系統' : B.who(l.by)} ${l.act}${l.comment ? '：' + l.comment : ''}`).join(' / ')]);
        download(`電子簽核表單_${K.TODAY}.csv`, csv(rows), 'text/csv');
      };
    },
    home(root) {
      $$('[data-improve]', root).forEach(a => a.onclick = ev => { ev.preventDefault(); Object.assign(ui, { bpmTab: 'new', bpmNew: 'improve', bpmOpen: null, bpmEdit: null, bpmPrefill: { kpi: a.dataset.improve, week: Number(a.dataset.week) } }); location.hash = '#/bpm'; if (currentView() === 'bpm') render(); });
      const s = $('#homeWeek', root); if (s) s.onchange = () => { ui.homeWeek = Number(s.value); render(); };
      bindImprove(root);
    },
    dashboard(root) {
      const dd = $('#dashDept', root); if (dd) dd.onchange = () => { ui.dashDept = dd.value; render(); };
      const ds = $('#dashSort', root); if (ds) ds.onchange = () => { ui.dashSort = ds.value; render(); };
      const imf = $('#impFilter', root); if (imf) imf.onchange = () => { ui.impFilter = imf.value; render(); document.getElementById('impTrack').scrollIntoView(); };
      bindImprove(root);
      $$('[data-open-review]', root).forEach(b => {
        b.onclick = () => { ui.reviewEmp = b.dataset.openReview; location.hash = '#/review'; };
        if (b.tagName !== 'BUTTON') b.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); b.click(); } };
      });
    },
    review(root) {
      const s = $('#revEmp', root); if (s) s.onchange = () => { ui.reviewEmp = s.value; render(); };
      const sv = $('#evSave', root);
      if (sv) sv.onclick = () => {
        const d = db(); d.evals = d.evals || {};
        d.evals[`${ui.reviewEmp}|${ui.period.type}|${ui.period.val}`] = { comment: $('#evText').value.trim(), at: K.nowStamp() };
        if (saveOk('評語已儲存')) render();
      };
    },
    approve(root) {
      $$('[data-toggle]', root).forEach(b => b.onclick = () => { ui.approveOpen = ui.approveOpen === b.dataset.toggle ? null : b.dataset.toggle; render(); });
      $$('[data-approve]', root).forEach(b => b.onclick = () => {
        const r = db().reports[b.dataset.approve];
        r.status = 'approved'; r.bonus = Number($('#bonus').value); r.comment = $('#cmt').value.trim(); r.approvedAt = K.nowStamp();
        r.rules = K.ruleSnapshot(null, K.emp(r.empId).role); // 鎖定核准當下的計分規則，日後改規則不影響這一週
        if (saveOk('已核准並鎖定')) { ui.approveOpen = null; render(); }
      });
      $$('[data-return]', root).forEach(b => b.onclick = () => {
        const c = $('#cmt').value.trim();
        if (!c) { toast('退回時請填寫主管意見'); $('#cmt').focus(); return; }
        const r = db().reports[b.dataset.return];
        r.status = 'returned'; r.comment = c; r.returnedAt = K.nowStamp();
        if (saveOk('已退回，準時與否仍以首次送出時間計算')) { ui.approveOpen = null; render(); }
      });
    },
    weekly(root) {
      const e = me();
      const week = ui.weeklyWeek;
      $('#wkSel', root).onchange = ev => { ui.weeklyWeek = Number(ev.target.value); if (!render()) { ui.weeklyWeek = week; ev.target.value = week; } };
      const form = $('#wkForm', root);
      const r = K.getR(e.id, week);
      let diffs = [];
      const editable = !r || r.status === 'draft' || r.status === 'returned';
      let savedIssues = (r && r.issues) || [];
      function sync(changed) {
        // 同名欄位自動帶入、缺失筆數自動扣除
        if (changed && changed.dataset.f === 'num') delete changed.dataset.auto;
        for (const k of K.kpisFor(e.role)) {
          if (k.formula !== 'ratio') continue;
          const den = $(`[data-k="${k.id}"][data-f="den"]`, form), numEl = $(`[data-k="${k.id}"][data-f="num"]`, form);
          if (k.collect.denFrom && editable) { const src = $(`[data-k="${k.collect.denFrom}"][data-f="den"]`, form); if (src && changed === src) den.value = src.value; }
          if (numEl.dataset.auto && den.value !== '') numEl.value = Math.max(0, Number(den.value) - Number(numEl.dataset.miss || 0));
        }
        const data = readWeeklyForm(root, e);
        const fake = { values: data.values };
        let ws = 0, sc = 0; const reds = [];
        for (const k of K.kpisFor(e.role)) {
          const row = K.evalKpi(k, [fake.values[k.id]].filter(v => Object.values(v).every(x => x !== '')), 1);
          const box = $(`[data-live="${k.id}"]`, form);
          box.innerHTML = row.ach == null ? '<span class="muted">待填</span>' : `<b class="num">${pct(row.ach)}</b>${light(row.light)}`;
          if (row.score != null) { ws += k.weight; sc += row.score * k.weight; }
          if (row.light === 'r') reds.push(row);
        }
        const comp = ws ? sc / ws : null;
        $('#liveTotal', root).innerHTML = `<span>當週綜合</span><b class="num">${pct(comp)}</b>${light(K.lightOf(comp))}`;
        // 和最新日常紀錄比對：先存草稿、後補紀錄時，提醒並可一鍵更新
        diffs = [];
        if (editable) {
          const pre = K.prefill(e, week);
          for (const k of K.kpisFor(e.role)) {
            const p = pre[k.id], v = data.values[k.id]; if (!p) continue;
            if (k.formula === 'ratio') {
              if (v.den === '' || v.num === '') continue;
              const miss = v.den - v.num;
              if (miss !== p.miss) diffs.push({ k, text: `${k.name}：週報 ${k.collect.den} ${v.den}、${k.collect.num} ${v.num}（差 ${miss} 筆），日常紀錄本人「${k.collect.logCat}」${p.miss} 筆`, apply: () => { const n = $(`[data-k="${k.id}"][data-f="num"]`, form); n.dataset.miss = p.miss; n.dataset.auto = '1'; } });
            } else if (k.formula === 'lower') {
              const sm = v.sum === '' ? null : v.sum;
              if (v.count !== p.count || sm == null || Math.abs(sm - p.sum) > 0.05) diffs.push({ k, text: `${k.name}：週報 ${v.count === '' ? '—' : v.count} 筆／${sm == null ? '—' : sm} ${k.unit}，日常紀錄 ${p.count} 筆／${p.sum} ${k.unit}`, apply: () => { $(`[data-k="${k.id}"][data-f="count"]`, form).value = p.count; $(`[data-k="${k.id}"][data-f="sum"]`, form).value = p.sum; } });
            }
          }
          const box = $('#syncBox', root);
          box.hidden = !diffs.length;
          if (diffs.length) { $('#syncTitle', root).textContent = `週報數字和日常紀錄不一致（${diffs.length} 項）`; $('#syncList', root).innerHTML = diffs.map(d => `<li>${esc(d.text)}</li>`).join(''); }
        }
        // 紅燈指標的異常說明欄位
        const cur = $$('[data-issue]', root).map(el => ({ kpi: el.dataset.issue, cause: $('[data-i="cause"]', el).value, action: $('[data-i="action"]', el).value, due: $('[data-i="due"]', el).value }));
        for (const c of cur) { const i = savedIssues.findIndex(x => x.kpi === c.kpi); if (i >= 0) savedIssues[i] = c; else savedIssues.push(c); }
        const dis = editable ? '' : 'disabled';
        $('#issueBox', root).innerHTML = reds.length ? reds.map(row => { const old = savedIssues.find(x => x.kpi === row.k.id) || {};
          return `<div class="issue" data-issue="${row.k.id}"><div class="issue-title"><b>${esc(row.k.name)}</b><span class="num bad">${pct(row.ach)}</span></div>
            <label>異常原因<input type="text" data-i="cause" value="${esc(old.cause || '')}" ${dis}></label>
            <label>改善對策<input type="text" data-i="action" value="${esc(old.action || '')}" ${dis}></label>
            <label>預計完成<input type="date" data-i="due" value="${esc(old.due || '')}" ${dis}></label></div>`; }).join('')
          : '<p class="empty">目前沒有紅燈指標，不需填寫。</p>';
      }
      form.addEventListener('input', ev => { ev.target.classList.remove('err'); if (ev.target.dataset.k) sync(ev.target); });
      sync(null);
      const fe = (k, f) => $(`[data-k="${k.id}"][data-f="${f}"]`, form);
      // 數值檢核：草稿與自動儲存也不接受負數、小數件數等不合理數字
      function numErrors(data) {
        const out = [];
        for (const k of K.kpisFor(e.role)) {
          const v = data.values[k.id];
          for (const f in v) {
            if (v[f] === '') continue;
            if (!Number.isFinite(v[f]) || v[f] < 0) out.push([k, f, '不可為負數']);
            else if (f !== 'sum' && !Number.isInteger(v[f])) out.push([k, f, '件數須為整數']);
          }
          if (k.formula === 'ratio' && v.num !== '' && v.den !== '' && v.den >= 0 && v.num > v.den) out.push([k, 'num', '完成數大於應完成數']);
          if (k.formula === 'lower' && v.count === 0 && v.sum > 0) out.push([k, 'count', '件數為 0 時，合計不可大於 0']);
        }
        return out;
      }
      const adjustOf = () => diffs.length ? { reason: ($('#adjReason', root) || {}).value ? $('#adjReason', root).value.trim() : '', items: diffs.map(d => d.text) } : null;
      // 自動存草稿（退回中的週報維持「退回」狀態）
      let dirty = false, timer = null;
      const auto = $('#autoState', root);
      function quietSave() {
        clearTimeout(timer);
        if (!dirty) return true;
        const data = readWeeklyForm(root, e);
        if (numErrors(data).length) { if (auto) { auto.textContent = '有欄位需修正，尚未自動儲存'; auto.className = 'auto-state bad'; } return false; }
        const key = K.rKey(e.id, week), old = db().reports[key] || {};
        if (old.status === 'submitted' || old.status === 'approved') { dirty = false; return true; }
        db().reports[key] = Object.assign({}, old, data, { empId: e.id, week, status: old.status === 'returned' ? 'returned' : 'draft', bonus: old.bonus || 0, autoAt: K.nowStamp(), adjust: adjustOf() });
        if (!K.Store.save()) {
          K.Store.rollback();
          if (auto) { auto.textContent = '自動儲存失敗：修改尚未保存，請匯出備份'; auto.className = 'auto-state bad'; }
          return false;
        }
        dirty = false;
        if (auto) { auto.textContent = '已自動儲存草稿 ' + clock(); auto.className = 'auto-state'; }
        return true;
      }
      if (editable) {
        form.addEventListener('input', () => { dirty = true; if (auto) { auto.textContent = '編輯中…'; auto.className = 'auto-state'; } clearTimeout(timer); timer = setTimeout(quietSave, 1500); });
        guard = { dirty: () => dirty, flush: quietSave, msg: '週報有欄位需要修正，還沒存成草稿。離開會遺失這次的修改，確定嗎？' };
        const sa = $('#syncApply', root);
        if (sa) sa.onclick = () => { diffs.forEach(d => d.apply()); sync(null); form.dispatchEvent(new Event('input')); toast('已依最新日常紀錄更新，請確認後送出'); };
      }
      function save(status) {
        const data = readWeeklyForm(root, e);
        const msg = $('#formMsg', root); msg.textContent = '';
        $$('.err', root).forEach(el => el.classList.remove('err'));
        const bad = numErrors(data).map(([k, f, why]) => { const el = fe(k, f); if (el) el.classList.add('err'); return k.name + '（' + why + '）'; });
        if (bad.length) { msg.textContent = '請修正：' + Array.from(new Set(bad)).join('、'); const el = $('.err', root); if (el) el.focus(); return; }
        if (status === 'submitted') {
          const missing = [];
          for (const k of K.kpisFor(e.role)) { const v = data.values[k.id]; if (Object.values(v).some(x => x === '')) { missing.push(k.name); Object.keys(v).filter(f => v[f] === '').forEach(f => { const el = fe(k, f); if (el) el.classList.add('err'); }); } }
          const badIssue = data.issues.filter(i => !i.cause || !i.action || !i.due);
          if (missing.length) { msg.textContent = '請補齊：' + missing.join('、'); return; }
          if (badIssue.length) {
            msg.textContent = '紅燈指標請填寫異常原因、改善對策與預計完成日：' + badIssue.map(i => K.kpiById(i.kpi).name).join('、');
            badIssue.forEach(i => $$(`[data-issue="${i.kpi}"] [data-i]`, root).forEach(el => { if (!el.value.trim()) el.classList.add('err'); }));
            return;
          }
          if (!data.notes.done) { msg.textContent = '請填寫本週完成重點'; $('#nDone', root).classList.add('err'); return; }
          const adj = adjustOf();
          if (adj && !adj.reason) { msg.textContent = '週報數字和日常紀錄不一致：請按「依最新日常紀錄更新」，或說明刻意不同的原因'; $('#adjReason', root).classList.add('err'); $('#syncBox', root).scrollIntoView({ block: 'center' }); return; }
        }
        data.adjust = adjustOf();
        const key = K.rKey(e.id, week);
        const old = db().reports[key] || {};
        const now = K.nowStamp(), sub = status === 'submitted';
        // 首次送出時間永遠保留：退回後修正重送，準時與否仍看第一次送出
        db().reports[key] = Object.assign({}, old, data, {
          empId: e.id, week, status,
          submittedAt: sub ? now : old.submittedAt,
          firstSubmittedAt: old.firstSubmittedAt || (sub ? now : undefined),
          resubmittedAt: sub && old.firstSubmittedAt ? now : old.resubmittedAt,
          bonus: old.bonus || 0
        });
        dirty = false; clearTimeout(timer);
        if (saveOk(sub ? (old.firstSubmittedAt ? '已修正重送，準時與否依首次送出時間' : '週報已送出，等待主管審核') : '草稿已儲存')) render();
      }
      if (editable) {
        $('#saveDraft', root).onclick = () => save('draft');
        form.onsubmit = ev => { ev.preventDefault(); save('submitted'); };
      }
    },
    logs(root) {
      const catSel = $('#lCat', root), valWrap = $('#lValWrap', root);
      const syncCat = () => { const c = K.CAT[catSel.value]; valWrap.style.display = c && c.valueLabel ? '' : 'none'; if (c && c.valueLabel) valWrap.firstChild.textContent = c.valueLabel; };
      catSel.onchange = syncCat; syncCat();
      const le = $('#lEmp', root); if (le) le.onchange = () => { ui.logFormEmp = le.value; render(); };
      $('#lfWeek', root).onchange = ev => { ui.logWeek = ev.target.value; render(); };
      const lf = $('#lfEmp', root); if (lf) lf.onchange = () => { ui.logEmp = lf.value; render(); };
      const lc = $('#logCancel', root); if (lc) lc.onclick = () => { ui.logEditId = null; ui.logFixId = null; render(); };
      $$('[data-edit-log]', root).forEach(b => b.onclick = () => { ui.logEditId = b.dataset.editLog; ui.logFixId = null; render(); });
      $$('[data-fix-log]', root).forEach(b => b.onclick = () => {
        const reason = (prompt('這一週的週報已送出，紀錄要怎麼更正？（例如：日期應為 3/24、責任應為業務）') || '').trim();
        if (!reason) return;
        const d = db(), l = d.logs.find(x => x.id === b.dataset.fixLog); d.logFixes = d.logFixes || [];
        d.logFixes.push({ id: 'X' + Date.now().toString(36), logId: l.id, empId: l.empId, reason, at: K.nowStamp(), status: 'open' });
        if (saveOk('已送出更正申請，主管或資料管理員處理後會更新')) render();
      });
      $$('[data-fix-edit]', root).forEach(b => b.onclick = () => { const x = db().logFixes.find(y => y.id === b.dataset.fixEdit); ui.logFixId = x.id; ui.logEditId = x.logId; ui.logWeek = 'all'; render(); });
      $$('[data-fix-close]', root).forEach(b => b.onclick = () => {
        const note = (prompt('結案說明（例如：確認原紀錄正確）') || '').trim(); if (!note) return;
        const x = db().logFixes.find(y => y.id === b.dataset.fixClose); Object.assign(x, { status: 'closed', doneAt: K.nowStamp(), doneBy: ui.session, note });
        if (saveOk('更正申請已結案')) render();
      });
      $('#logForm', root).onsubmit = ev => {
        ev.preventDefault();
        const msg = $('#logMsg', root); msg.textContent = '';
        const editing = ui.logEditId ? db().logs.find(l => l.id === ui.logEditId) : null;
        const empId = editing ? editing.empId : role() === 'user' ? ui.session : $('#lEmp', root).value;
        const date = $('#lDate', root).value, cat = catSel.value, c = K.CAT[cat];
        const val = $('#lVal', root).value, qty = Number($('#lQty', root).value);
        if (!date || date > K.TODAY || K.dateToWeek(date) < 1) { msg.textContent = '日期需在今年度、且不晚於今天'; return; }
        const rep = K.getR(empId, K.dateToWeek(date));
        if (role() === 'user' && K.counted(rep)) { msg.textContent = '這一週的週報已送出，新增或改到這一週請按清單上的「申請更正」'; return; }
        if (!Number.isInteger(qty) || qty < 1) { msg.textContent = '件數須為 1 以上的整數'; return; }
        if (c.valueLabel && (val === '' || Number(val) < 0)) { msg.textContent = '請填寫' + c.valueLabel + '（不可為負數）'; return; }
        if (editing) {
          const lockedNow = K.counted(K.getR(empId, K.logWeek(editing))) || K.counted(rep);
          const reason = $('#lReason', root) ? $('#lReason', root).value.trim() : '';
          if (lockedNow && role() !== 'user' && !reason) { msg.textContent = '週報已送出的紀錄，修改時請填寫更正原因'; $('#lReason', root) && $('#lReason', root).focus(); return; }
          const before = { date: editing.date, cat: editing.cat, qty: editing.qty, value: editing.value, resp: editing.resp, desc: editing.desc };
          Object.assign(editing, { date, cat, qty, value: c.valueLabel ? Number(val) : '', resp: $('#lResp', root).value, desc: $('#lDesc', root).value.trim() });
          editing.edits = (editing.edits || []).concat([{ at: K.nowStamp(), by: ui.session, reason, before }]);
          const fx = ui.logFixId && (db().logFixes || []).find(x => x.id === ui.logFixId);
          if (fx) Object.assign(fx, { status: 'done', doneAt: K.nowStamp(), doneBy: ui.session, note: reason });
          if (saveOk('紀錄已修改' + (lockedNow ? '，已留下更正紀錄' : ''))) { ui.logEditId = null; ui.logFixId = null; ui.logWeek = String(K.dateToWeek(date)); render(); }
          return;
        }
        const d = db();
        // 線上多人同時新增，編號改用時間＋亂數避免撞號
        const id = ONLINE ? 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) : 'L' + (d.logs.reduce((m, l) => Math.max(m, Number(l.id.slice(1)) || 0), 0) + 1);
        d.logs.push({ id, empId, date, cat, qty, value: c.valueLabel ? Number(val) : '', resp: $('#lResp', root).value, desc: $('#lDesc', root).value.trim(), createdBy: ui.session });
        if (saveOk('已新增一筆紀錄')) { ui.logWeek = String(K.dateToWeek(date)); render(); }
      };
      $$('[data-del-log]', root).forEach(b => b.onclick = () => {
        if (!confirm('確定刪除這筆紀錄？')) return;
        const d = db(); d.logs = d.logs.filter(l => l.id !== b.dataset.delLog); if (saveOk('已刪除')) render();
      });
    },
    rules(root) {
      const b = $('#rulesSave', root); if (!b) return;
      b.onclick = () => {
        const S = db().settings;
        const g = Number($('#thG', root).value), y = Number($('#thY', root).value);
        if (!(g > y && y > 0)) { $('#rulesMsg', root).textContent = '綠燈門檻必須大於黃燈門檻'; return; }
        const next = S.kpis.map(k => Object.assign({}, k));
        for (const k of next) {
          const w = $(`[data-kw="${k.id}"]`, root), t = $(`[data-kt="${k.id}"]`, root), s = $(`[data-ks="${k.id}"]`, root);
          if (w) k.weight = Number(w.value); if (t) k.target = Number(t.value); if (s) k.source = s.value.trim();
        }
        const bad = C.roles.filter(rn => next.filter(k => k.role === rn).reduce((a, k) => a + k.weight, 0) !== 100);
        if (bad.length) { $('#rulesMsg', root).textContent = '權重合計需為 100%：' + bad.join('、'); return; }
        const retro = !!($('#rulesRetro', root) && $('#rulesRetro', root).checked);
        if (retro && !confirm('追溯重算會讓已核准週報改用新規則，歷史分數與燈號可能改變。確定嗎？')) return;
        S.kpis = next; S.thresholds = { green: g, yellow: y };
        $$('[data-pt]', root).forEach(i => { S.points[i.dataset.pt] = Number(i.value); });
        const d = db(); let n = 0;
        if (retro) for (const r of Object.values(d.reports)) { const e = K.emp(r.empId); if (r.status === 'approved' && e) { r.rules = K.ruleSnapshot(S, e.role); n++; } }
        d.ruleLog = d.ruleLog || [];
        d.ruleLog.push({ at: K.nowStamp(), by: ui.session, retro, n });
        if (saveOk(retro ? `規則已儲存，並追溯重算 ${n} 份已核准週報` : '規則已儲存：已核准的週報維持核准當時的規則，待審與新週報依新規則計算')) render();
      };
    },
    people(root) {
      $('#addEmp', root).onclick = () => {
        const d = db(); const n = d.employees.reduce((m, e) => Math.max(m, Number(e.id.slice(1))), 0) + 1;
        d.employees.push({ id: 'E' + String(n).padStart(2, '0'), name: '新人員', role: C.roles[0], dept: C.depts[0], company: '待確認', active: true });
        if (saveOk()) render();
      };
      $('#saveEmp', root).onclick = () => {
        for (const tr of $$('[data-emp]', root)) {
          const e = K.emp(tr.dataset.emp);
          for (const el of $$('[data-pf]', tr)) e[el.dataset.pf] = el.type === 'checkbox' ? el.checked : el.value.trim();
        }
        if (saveOk('人員資料已儲存')) render();
      };
      if (ONLINE && role() === 'admin') loadAccounts(root);
    },
    data(root) {
      $$('[data-exp]', root).forEach(b => b.onclick = () => {
        const t = b.dataset.exp, d = db();
        if (t === 'summary') {
          const rows = [['期間', '人員', '職位', '部門', '綜合達成率%', '燈號', '缺失件數', '缺失率%', '客訴件數', '客訴率%', '本期積分', '年度累計積分', '週報繳交']];
          for (const e of d.employees.filter(x => x.active)) { const s = K.periodSummary(e, pWeeks());
            rows.push([pLabel(), e.name, e.role, e.dept, s.comp == null ? '' : s.comp.toFixed(1), LIGHT[s.light], s.miss, s.missRate == null ? '' : s.missRate.toFixed(2), s.complaint, s.compRate == null ? '' : s.compRate.toFixed(2), s.pts, s.yearPts, s.submitted + '/' + s.expected]); }
          download(`內勤績效彙總_${pLabel()}.csv`, csv(rows), 'text/csv');
        } else if (t === 'reports') {
          const rows = [['週次', '人員', '職位', '狀態', '送出時間', 'KPI', '欄位1', '值1', '欄位2', '值2', '主管加分', '主管意見']];
          for (const r of Object.values(d.reports).sort((a, b) => a.week - b.week)) { const e = K.emp(r.empId);
            for (const k of K.kpisFor(e.role)) { const v = (r.values || {})[k.id] || {}; const c = k.collect;
              const pair = k.formula === 'ratio' ? [c.den, v.den, c.num, v.num] : k.formula === 'lower' ? [c.count, v.count, c.sum, v.sum] : [c.value, v.value, '', ''];
              rows.push([r.week, e.name, e.role, r.status, r.submittedAt || '', k.name].concat(pair, [r.bonus || 0, r.comment || ''])); } }
          download('週報明細.csv', csv(rows), 'text/csv');
        } else {
          const rows = [['日期', '週次', '人員', '類別', '種類', '件數', '數值', '責任', '說明', '登錄者']];
          for (const l of d.logs) rows.push([l.date, K.logWeek(l), (K.emp(l.empId) || {}).name, l.cat, (K.CAT[l.cat] || {}).kind, l.qty, l.value, l.resp, l.desc, l.createdBy]);
          download('日常紀錄.csv', csv(rows), 'text/csv');
        }
      });
      $('#backup', root).onclick = () => download(`內勤KPI備份_${K.TODAY}.json`, JSON.stringify(db(), null, 1), 'application/json');
      if (ONLINE) return;
      $('#restore', root).onchange = ev => {
        const f = ev.target.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = () => {
          try { const data = JSON.parse(rd.result); if (data.version !== 1 || !data.employees || !data.reports) throw new Error('格式不符');
            if (!confirm('還原會覆蓋目前所有資料，確定嗎？')) return;
            if (K.Store.replace(data)) { toast('已還原備份（附件檔案不含在備份內）'); render(); }
            else toast('還原失敗：備份檔太大或瀏覽器儲存被封鎖，目前資料未變更', 'err');
          } catch (e) { toast('無法還原：' + e.message); }
        };
        rd.readAsText(f);
      };
      $('#resetDemo', root).onclick = () => { if (confirm('會清除所有修改，回到示範資料。確定嗎？')) { K.Store.reset(); if (K.Store.lastError) toast('重設後無法寫入瀏覽器儲存，資料只在這個分頁有效', 'err'); else toast('已重設示範資料'); render(); } };
    }
  };

  /* ---------- 啟動 ---------- */
  $('#logout').onclick = async () => {
    if (!canLeave()) return;
    if (ONLINE && K.Store.hasPending() && !(await K.Store.flush()) && !confirm('還有修改尚未上傳到雲端，登出後會遺失。確定登出嗎？')) return;
    guard = null;
    ui.session = null; saveSession(null);
    history.replaceState(null, '', location.pathname + location.search);
    if (ONLINE) { ui.authMode = 'login'; ui.authNote = ''; K.Store.profile = null; await sb.auth.signOut(); K.Store.load(); }
    render();
  };
  let lastHash = location.hash;
  window.addEventListener('hashchange', () => { if (render()) lastHash = location.hash; else history.replaceState(null, '', lastHash || location.pathname); });
  window.addEventListener('beforeunload', ev => {
    if ((guard && guard.dirty() && !guard.flush()) || (ONLINE && K.Store.hasPending())) { ev.preventDefault(); ev.returnValue = ''; }
  });
  if (ONLINE) {
    // 先看網址是否帶著邀請信／重設密碼信的登入資訊（online.js 在建立連線前已記下種類）
    ui.authMode = 'busy'; render();
    sb.auth.getSession().then(({ data: { session } }) => {
      const t = window.KPI_ONLINE.authType;
      if (ON_.vt) { ui.authMode = 'verify'; renderLogin(); return; }
      if (ON_.authErr && !session) {
        ui.authMode = 'login'; renderLogin();
        const m = $('#lgMsg'); if (m) m.textContent = /expired|denied|invalid/i.test(ON_.authErr) ? '這個連結已失效或已被使用過，請向內勤主管索取新連結' : '連結無法使用：' + ON_.authErr;
        return;
      }
      if (session && (t === 'invite' || t === 'recovery')) { ui.authType = t; ui.authEmail = session.user.email; ui.authMode = 'setpw'; renderLogin(); }
      else if (session) afterAuth();
      else { ui.authMode = 'login'; renderLogin(); }
    });
  } else render();
})();
