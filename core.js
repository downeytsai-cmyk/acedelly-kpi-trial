/* 資料層＋計算層
 * 目前存在瀏覽器 localStorage；正式版把 Store 換成雲端資料庫即可，計算與畫面不必改。
 */
(function () {
  const C = window.KPI_CONFIG;
  const STORE_KEY = 'acedelly-inside-kpi-v1';
  const DAY = 864e5;
  // ISO 第 1 週的週一（含 1/4 的那一週）；2027 年剛好是 1/4
  const J4 = Date.UTC(C.year, 0, 4);
  const W1 = J4 - ((new Date(J4).getUTCDay() + 6) % 7) * DAY;

  /* ---------- 日期與週期 ---------- */
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  const md = ms => { const d = new Date(ms); return (d.getUTCMonth() + 1) + '/' + d.getUTCDate(); };
  const weekMon = n => W1 + (n - 1) * 7 * DAY;
  const weekMonth = n => new Date(weekMon(n) + 3 * DAY).getUTCMonth() + 1; // 以週四歸屬月份
  const weekQuarter = n => Math.ceil(weekMonth(n) / 3);
  function dateToWeek(s) {
    const [y, m, d] = s.split('-').map(Number);
    return Math.floor((Date.UTC(y, m - 1, d) - W1) / (7 * DAY)) + 1;
  }
  function localISO(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const TODAY = C.demoToday || localISO(new Date());
  const WEEKS = dateToWeek(new Date(Date.UTC(C.year, 11, 28)).toISOString().slice(0, 10)); // 52 或 53 週
  const CUR_WEEK = Math.min(WEEKS, Math.max(1, dateToWeek(TODAY)));
  const weekLabel = n => `第 ${n} 週（${md(weekMon(n))}–${md(weekMon(n) + 6 * DAY)}）`;
  const deadline = n => iso(weekMon(n) + 4 * DAY) + 'T18:00';
  function nowStamp() {
    const d = new Date();
    return TODAY + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function periodWeeks(type, val) {
    const out = [];
    for (let w = 1; w <= WEEKS; w++) {
      if (w > CUR_WEEK) break;
      if (type === 'week' && w === val) out.push(w);
      else if (type === 'month' && weekMonth(w) === val) out.push(w);
      else if (type === 'quarter' && weekQuarter(w) === val) out.push(w);
      else if (type === 'year') out.push(w);
    }
    return out;
  }
  function periodLabel(type, val) {
    if (type === 'week') return C.year + ' ' + weekLabel(val);
    if (type === 'month') return `${C.year} 年 ${val} 月`;
    if (type === 'quarter') return `${C.year} 年 Q${val}`;
    return `${C.year} 年度`;
  }

  /* ---------- 資料存取 ---------- */
  let db = null;
  const ON = window.KPI_ONLINE && window.KPI_ONLINE.url && window.supabase ? window.KPI_ONLINE : null;
  const sb = ON ? window.supabase.createClient(ON.url, ON.key) : null;
  const Y = C.year;
  const emptyDb = () => ({
    version: 1, employees: [], reports: {}, logs: [], evals: {}, forms: [], track: {}, logFixes: [], bpmDrafts: {}, ruleLog: [],
    settings: { thresholds: Object.assign({}, C.thresholds), points: Object.assign({}, C.points), kpis: C.kpis.map(k => Object.assign({}, k, { collect: Object.assign({}, k.collect) })) }
  });
  // 前端資料結構 ↔ 雲端資料表的對應；key 是前端的鍵，row 是寫入資料表的列
  const COLS = {
    employees: { table: 'employees', pk: 'id', list: d => d.employees.map(e => [e.id, e]), row: (k, v) => ({ id: k, data: v }) },
    settings: { table: 'settings', pk: 'id', list: d => [['1', { settings: d.settings, ruleLog: d.ruleLog || [] }]], row: (k, v) => ({ id: 1, data: v }) },
    reports: { table: 'reports', pk: 'key', list: d => Object.entries(d.reports), row: (k, v) => ({ key: Y + '|' + k, year: Y, emp_id: v.empId, week: v.week, data: v }) },
    logs: { table: 'logs', pk: 'id', del: true, list: d => d.logs.map(l => [l.id, l]), row: (k, v) => ({ id: k, emp_id: v.empId, date: v.date, data: v }) },
    forms: { table: 'forms', pk: 'id', list: d => d.forms.map(f => [f.id, f]), row: (k, v) => ({ id: k, applicant: v.applicant, data: v }) },
    track: { table: 'track', pk: 'key', list: d => Object.entries(d.track || {}), row: (k, v) => ({ key: Y + '|' + k, year: Y, emp_id: trackEmp(k), data: v }) },
    logFixes: { table: 'log_fixes', pk: 'id', list: d => (d.logFixes || []).map(x => [x.id, x]), row: (k, v) => ({ id: k, emp_id: v.empId, data: v }) },
    evals: { table: 'evals', pk: 'key', list: d => Object.entries(d.evals || {}), row: (k, v) => ({ key: Y + '|' + k, year: Y, emp_id: k.split('|')[0], data: v }) },
    bpmDrafts: { table: 'drafts', pk: 'key', del: true, list: d => Object.entries(d.bpmDrafts || {}), row: (k, v) => ({ key: k, data: v }) }
  };
  function trackEmp(k) {
    if (k.startsWith('R|')) return k.split('|')[1];
    const f = (db.forms || []).find(x => 'F|' + x.id === k); return f ? f.applicant : '';
  }
  let snap = {};                 // 上次與雲端一致時的內容（JSON），用來找出這次改了哪些列
  const takeSnap = () => { snap = {}; for (const c in COLS) { snap[c] = new Map(COLS[c].list(db).map(([k, v]) => [k, JSON.stringify(v)])); } };
  async function fetchAll(table, q) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await q(sb.from(table).select('*')).range(from, from + 999);
      if (error) throw error;
      out.push(...data); if (data.length < 1000) return out;
    }
  }
  async function loadRemote() {
    const yStart = iso(weekMon(1)), yEnd = iso(weekMon(WEEKS) + 6 * DAY);
    const all = q => q, yr = q => q.eq('year', Y);
    const [emps, sets, reps, logs, forms, track, fixes, evals, drafts] = await Promise.all([
      fetchAll('employees', all), fetchAll('settings', all), fetchAll('reports', yr), fetchAll('logs', q => q.gte('date', yStart).lte('date', yEnd)),
      fetchAll('forms', all), fetchAll('track', yr), fetchAll('log_fixes', all), fetchAll('evals', yr), fetchAll('drafts', all)
    ]);
    const d = emptyDb();
    d.employees = emps.map(r => r.data).sort((a, b) => a.id < b.id ? -1 : 1);
    if (sets[0]) { d.settings = sets[0].data.settings; d.ruleLog = sets[0].data.ruleLog || []; }
    const strip = r => r.key.slice(String(Y).length + 1);
    for (const r of reps) d.reports[strip(r)] = r.data;
    d.logs = logs.map(r => r.data);
    d.forms = forms.map(r => r.data).sort((a, b) => a.createdAt < b.createdAt ? 1 : -1);
    for (const r of track) d.track[strip(r)] = r.data;
    d.logFixes = fixes.map(r => r.data);
    for (const r of evals) d.evals[strip(r)] = r.data;
    for (const r of drafts) d.bpmDrafts[r.key] = r.data;
    migrate(d);
    db = d; takeSnap();
    return db;
  }
  // 把和上次同步不同的列寫回雲端；伺服器補上的欄位（送出時間、表單單號等）回填到畫面上的物件
  async function push() {
    for (const c in COLS) {
      const col = COLS[c], cur = col.list(db), seen = new Set(), rows = [], objs = [];
      for (const [k, v] of cur) { seen.add(k); const j = JSON.stringify(v); if (snap[c].get(k) !== j) { rows.push(col.row(k, v)); objs.push([k, v]); } }
      if (rows.length) {
        const { data, error } = await sb.from(col.table).upsert(rows, { onConflict: col.pk }).select('data');
        if (error) throw error;
        data.forEach((r, i) => { const [k, v] = objs[i]; if (r && r.data && typeof v === 'object' && c !== 'settings') Object.assign(v, r.data); snap[c].set(k, JSON.stringify(v)); });
        if (c === 'settings') snap[c].set('1', JSON.stringify(cur[0][1]));
      }
      const gone = Array.from(snap[c].keys()).filter(k => !seen.has(k));
      if (gone.length && col.del) {
        const { error } = await sb.from(col.table).delete().in(col.pk, gone.map(k => col.pk === 'key' && c !== 'bpmDrafts' ? Y + '|' + k : k));
        if (error) throw error;
      }
      gone.forEach(k => snap[c].delete(k));
    }
  }
  let chain = Promise.resolve(true), pending = 0, offline = false;
  function queuePush() {
    pending++;
    const p = chain.then(() => push()).then(() => { offline = false; Store.lastError = null; return true; }, err => {
      Store.lastError = err;
      // 網路中斷：保留在這台裝置，稍後重送；被伺服器拒絕（權限、檢核）：回到雲端的資料
      const network = !err || !err.code;
      if (network) { offline = true; Store.onOffline && Store.onOffline(err); }
      else { Store.onReject && Store.onReject(err); }
      return false;
    }).finally(() => { pending--; });
    chain = p.then(() => true, () => true);
    return p;
  }
  if (ON) {
    window.addEventListener('online', () => { if (offline) queuePush().then(ok => ok && Store.onBackOnline && Store.onBackOnline()); });
    setInterval(() => { if (offline && navigator.onLine !== false) queuePush().then(ok => ok && Store.onBackOnline && Store.onBackOnline()); }, 20000);
  }

  const Store = {
    online: !!ON, sb, profile: null,
    hasPending: () => pending > 0 || offline,
    loadRemote,
    flush: () => queuePush(),
    load() {
      if (ON) { db = emptyDb(); takeSnap(); return db; }
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) { db = JSON.parse(raw); if (db && db.version === 1) { if (migrate(db)) Store.save(); return db; } }
      } catch (e) { /* 無法讀取時改用示範資料 */ }
      db = seed();
      migrate(db);
      Store.save();
      return db;
    },
    // 回傳是否真的寫入成功；失敗時保留錯誤訊息，讓畫面告知使用者（不再假裝成功）
    lastError: null,
    save() {
      if (ON) { queuePush(); return true; }   // 線上：先更新畫面，背景寫入；結果由 flush() 或 onReject／onOffline 回報
      try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); Store.lastError = null; return true; }
      catch (e) { Store.lastError = e; return false; }
    },
    // 儲存失敗時把記憶體內的資料還原成上一次成功保存的版本
    rollback() {
      if (ON) { return db; }               // 線上由 app 重新向雲端載入
      try { const raw = localStorage.getItem(STORE_KEY); if (raw) { const d = JSON.parse(raw); if (d && d.version === 1) { migrate(d); db = d; } } } catch (e) { /* 維持現狀 */ }
      return db;
    },
    reset() { db = seed(); migrate(db); return Store.save() ? db : db; },
    replace(data) { const prev = db; db = data; migrate(db); if (!Store.save()) { db = prev; return false; } return true; },
    get db() { return db; }
  };

  // 舊資料補欄位：首次送出時間、核准週的規則快照
  function migrate(d) {
    let changed = false;
    d.ruleLog = d.ruleLog || [];
    for (const key in d.reports) {
      const r = d.reports[key];
      if (r.submittedAt && !r.firstSubmittedAt) { r.firstSubmittedAt = r.submittedAt; changed = true; }
      if (r.status === 'approved' && !r.rules) {
        const e = d.employees.find(x => x.id === r.empId);
        if (e) { r.rules = ruleSnapshot(d.settings, e.role); changed = true; }
      }
    }
    // 改善追蹤的示範狀態：較早的已驗收結案，近期的部分已回報待驗收，其餘照實顯示進行中／逾期
    if (!d.track && !ON) {
      d.track = {}; changed = true;
      for (const key in d.reports) {
        const r = d.reports[key];
        if (r.status !== 'approved') continue;
        (r.issues || []).forEach((i, n) => {
          if (!i.due) return;
          const k = `R|${r.empId}|${r.week}|${i.kpi}`;
          if (i.due <= '2027-03-12') d.track[k] = { doneAt: i.due + 'T16:00', doneBy: r.empId, doneNote: '已依對策執行，近兩週未再發生', verAt: i.due + 'T17:30', verBy: 'admin', verResult: '有效', verNote: '' };
          else if (i.due < TODAY && (r.week + n) % 2 === 0) d.track[k] = { doneAt: i.due + 'T15:00', doneBy: r.empId, doneNote: '核對清單已上線使用', verAt: null, verResult: null, verNote: '' };
        });
      }
    }
    return changed;
  }
  // 核准當下的計分規則（權重、目標、燈號門檻、積分）
  function ruleSnapshot(settings, role) {
    const S = settings || db.settings;
    return {
      kpi: Object.fromEntries(S.kpis.filter(k => !role || k.role === role).map(k => [k.id, { weight: Number(k.weight), target: Number(k.target) }])),
      thresholds: Object.assign({}, S.thresholds),
      points: Object.assign({}, S.points)
    };
  }
  const liveRules = () => ({ kpi: {}, thresholds: db.settings.thresholds, points: db.settings.points });
  // 已核准的週用當時的規則，其餘用目前規則
  const rulesOf = r => (r && r.status === 'approved' && r.rules) ? r.rules : liveRules();
  const firstSubmit = r => r ? (r.firstSubmittedAt || r.submittedAt) : null;

  const CAT = Object.fromEntries(C.logCats.map(c => [c.id, c]));
  const kpis = () => db.settings.kpis;
  const kpisFor = role => kpis().filter(k => k.role === role);
  const kpiById = id => kpis().find(k => k.id === id);
  const emp = id => db.employees.find(e => e.id === id);
  const rKey = (empId, w) => empId + '|' + w;
  const getR = (empId, w) => db.reports[rKey(empId, w)];
  const counted = r => !!r && (r.status === 'submitted' || r.status === 'approved');
  const logWeek = l => dateToWeek(l.date);
  const catsFor = role => C.logCats.filter(c => c.roles === 'all' || c.roles.includes(role));

  /* ---------- 計算 ---------- */
  function lightOf(ach, th) {
    if (ach == null) return 'none';
    const t = th || db.settings.thresholds;
    return ach >= t.green ? 'g' : ach >= t.yellow ? 'y' : 'r';
  }
  function achOf(k, actual, target) {
    if (actual == null || target == null) return null;
    if (k.formula === 'lower') return actual <= 0 ? 100 : target / actual * 100;
    return target ? actual / target * 100 : null;
  }
  function weeklyTarget(k) { return k.target * 12 / 52; }

  // 由一組週數值算出某 KPI 的實績與達成率
  // target / th 可省略；省略時用目前規則
  function evalKpi(k, valuesList, nWeeks, target, th) {
    const agg = { num: 0, den: 0, count: 0, sum: 0, value: 0 };
    let has = false;
    for (const v of valuesList) {
      if (!v) continue;
      has = true;
      for (const f in agg) if (v[f] !== undefined && v[f] !== '' && v[f] !== null) agg[f] += Math.max(0, Number(v[f]) || 0);
    }
    let actual = null;
    if (target == null) target = k.formula === 'higher' ? Math.round(weeklyTarget(k) * Math.max(1, nWeeks) * 10) / 10 : k.target;
    if (has) {
      if (k.formula === 'ratio') actual = agg.den ? Math.min(agg.num, agg.den) / agg.den * 100 : null;
      else if (k.formula === 'lower') actual = agg.count ? agg.sum / agg.count : null;
      else actual = agg.value;
    }
    const ach = achOf(k, actual, target);
    return { k, actual, target, ach, score: ach == null ? null : Math.min(ach, 100), light: lightOf(ach, th), agg };
  }

  // 多週彙總時，每週依該週適用的規則（已核准＝核准當時的快照）合併目標與權重
  function kpiSummary(e, weeks) {
    const rs = weeks.map(w => getR(e.id, w)).filter(counted);
    const rules = rs.map(rulesOf);
    const th = rules.length ? rules[rules.length - 1].thresholds : db.settings.thresholds;
    let ws = 0, sc = 0;
    const rows = kpisFor(e.role).map(k => {
      const vals = rs.map(r => r.values && r.values[k.id]);
      const ks = rules.map(ru => ru.kpi[k.id] || k);
      let target, weight = Number(k.weight);
      if (rs.length) {
        weight = ks.reduce((s, x) => s + Number(x.weight), 0) / ks.length;
        if (k.formula === 'higher') target = Math.round(ks.reduce((s, x) => s + x.target * 12 / 52, 0) * 10) / 10;
        else {
          const f = k.formula === 'ratio' ? 'den' : 'count';
          const wts = vals.map(v => Math.max(0, Number(v && v[f]) || 0));
          const tw = wts.reduce((a, b) => a + b, 0);
          target = tw ? ks.reduce((s, x, i) => s + x.target * wts[i], 0) / tw : ks.reduce((s, x) => s + Number(x.target), 0) / ks.length;
        }
      }
      const row = evalKpi(k, vals, rs.length, target, th);
      row.weight = weight;
      if (row.score != null) { ws += weight; sc += row.score * weight; }
      return row;
    });
    const comp = ws ? sc / ws : null;
    return { rows, comp, light: lightOf(comp, th), weeksWithData: rs.length };
  }

  function logStats(empId, weeks) {
    const set = new Set(weeks);
    const list = db.logs.filter(l => l.empId === empId && set.has(logWeek(l)));
    let miss = 0, complaint = 0, external = 0;
    for (const l of list) {
      const kind = (CAT[l.cat] || {}).kind;
      const q = Number(l.qty) || 1;
      if (kind === '處理紀錄') continue;
      if (l.resp !== '本人') { external += q; continue; }
      if (kind === '缺失' || kind === '延遲') miss += q;
      else if (kind === '客訴') complaint += q;
    }
    return { list, miss, complaint, external };
  }

  function weekPoints(e, w) {
    const r = getR(e.id, w);
    const P = rulesOf(r).points;
    const out = { week: w, submit: 0, light: 0, lightKey: 'none', miss: 0, complaint: 0, bonus: 0, total: 0, status: '' };
    const first = firstSubmit(r);
    // 準時與否看「第一次送出」：主管退回後修正重送，不會因此變成逾期或未交
    const onTime = !!first && first <= deadline(w);
    if (first && !counted(r)) {            // 曾送出、被退回後修正中（含存成草稿）
      out.submit = onTime ? P.onTime : P.late;
      out.status = '退回修正中' + (onTime ? '' : '（逾期）');
    } else if (!counted(r)) {
      if (w < CUR_WEEK) { out.submit = P.missing; out.status = '未交'; }
      else out.status = r ? (r.status === 'returned' ? '退回' : '草稿') : '填寫中';
    } else {
      out.submit = onTime ? P.onTime : P.late;
      out.status = (r.status === 'approved' ? '已核准' : '待審核') + (r.resubmittedAt ? '（修正重送）' : '') + (onTime ? '' : '（逾期）');
      const s = kpiSummary(e, [w]);
      out.lightKey = s.light;
      out.light = s.light === 'g' ? P.green : s.light === 'y' ? P.yellow : s.light === 'r' ? P.red : 0;
      out.bonus = r.status === 'approved' ? Number(r.bonus) || 0 : 0;
    }
    const ls = logStats(e.id, [w]);
    out.miss = P.miss * ls.miss;
    out.complaint = P.complaint * ls.complaint;
    out.total = out.submit + out.light + out.miss + out.complaint + out.bonus;
    return out;
  }

  function periodSummary(e, weeks) {
    const ks = kpiSummary(e, weeks);
    const ls = logStats(e.id, weeks);
    const volK = kpisFor(e.role).find(k => k.volume);
    let vol = 0;
    if (volK) for (const w of weeks) { const r = getR(e.id, w); if (counted(r) && r.values && r.values[volK.id]) vol += Number(r.values[volK.id].den) || 0; }
    const pts = weeks.map(w => weekPoints(e, w));
    const yearPts = periodWeeks('year').reduce((s, w) => s + weekPoints(e, w).total, 0);
    const expected = weeks.filter(w => w < CUR_WEEK || counted(getR(e.id, w))).length;
    const submitted = weeks.filter(w => counted(getR(e.id, w))).length;
    return Object.assign({}, ks, {
      logs: ls.list, miss: ls.miss, complaint: ls.complaint, external: ls.external,
      vol, volLabel: volK ? volK.collect.den : '處理件數',
      missRate: vol ? ls.miss / vol * 100 : null,
      compRate: vol ? ls.complaint / vol * 100 : null,
      ptsWeeks: pts, pts: pts.reduce((s, p) => s + p.total, 0), yearPts, expected, submitted
    });
  }

  // 依日常紀錄預先帶入週報數值
  function prefill(e, w) {
    const out = {};
    const wk = db.logs.filter(l => l.empId === e.id && logWeek(l) === w);
    for (const k of kpisFor(e.role)) {
      const cat = k.collect.logCat;
      if (!cat) continue;
      // 缺失類只算本人責任；處理紀錄（回覆時數、天數）是本人做的工作，不論問題責任在誰都計入
      const ls = wk.filter(l => l.cat === cat && (k.formula === 'lower' || l.resp === '本人'));
      if (k.formula === 'ratio') out[k.id] = { miss: ls.reduce((s, l) => s + (Number(l.qty) || 1), 0) };
      else if (k.formula === 'lower') {
        const withV = ls.filter(l => l.value !== '' && l.value != null);
        out[k.id] = { count: withV.length, sum: Math.round(withV.reduce((s, l) => s + Number(l.value), 0) * 10) / 10 };
      }
    }
    return out;
  }

  // 日常紀錄是否計入、計入哪裡（清單顯示用，和 prefill／logStats 同一套規則）
  function logCounts(l) {
    const c = CAT[l.cat] || {};
    if (c.kind === '處理紀錄') return { yes: true, why: '處理工時／天數' };
    if (l.resp !== '本人') return { yes: false, why: '非本人責任' };
    return { yes: true, why: c.kind === '客訴' ? '本人客訴' : '本人缺失' };
  }

  /* ---------- 改善追蹤：跨期，不隨燈號轉綠而消失 ---------- */
  // 來源：週報紅燈的異常說明、已核准的異常改善單（同人同指標同週有改善單時以改善單為準）
  function improvements() {
    const items = [];
    const forms = (db.forms || []).filter(f => f.type === 'improve' && f.status !== 'withdrawn');
    const formKey = f => f.applicant + '|' + f.values.kpi + '|' + f.values.week;
    const hasForm = new Set(forms.map(formKey));
    for (const key in db.reports) {
      const r = db.reports[key];
      if (!counted(r) && !firstSubmit(r)) continue;
      for (const i of r.issues || []) {
        if (!i.kpi || hasForm.has(r.empId + '|' + i.kpi + '|' + r.week)) continue;
        items.push({ key: `R|${r.empId}|${r.week}|${i.kpi}`, empId: r.empId, week: r.week, kpi: i.kpi, cause: i.cause, action: i.action, due: i.due, src: '週報', ready: true });
      }
    }
    for (const f of forms) items.push({ key: 'F|' + f.id, empId: f.applicant, week: Number(f.values.week), kpi: f.values.kpi, cause: f.values.cause, action: f.values.action, due: f.values.due, src: '改善單 ' + f.no, formId: f.id, ready: f.status === 'approved', formStatus: f.status });
    const T = db.track || {};
    for (const it of items) {
      const t = it.track = T[it.key] || {};
      it.status = t.verAt && t.verResult === '有效' ? 'closed' : t.doneAt ? 'review' : !it.ready ? 'plan' : it.due && it.due < TODAY ? 'late' : 'open';
    }
    return items.sort((a, b) => (a.due || '') < (b.due || '') ? -1 : 1);
  }
  const IMP_STATUS = { open: ['進行中', 'warn'], late: ['已逾期', 'bad'], review: ['已完成・待驗收', ''], closed: ['已驗收結案', 'ok'], plan: ['對策簽核中', ''] };

  /* ---------- 示範資料 ---------- */
  function seed() {
    let s = 20270101;
    const R = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const rand = (a, b) => a + R() * (b - a);
    const randi = (a, b) => Math.floor(rand(a, b + 1));
    const pick = a => a[Math.floor(R() * a.length)];
    const pois = l => { const L = Math.exp(-l); let k = 0, p = 1; do { k++; p *= R(); } while (p > L); return k - 1; };
    const r1 = x => Math.round(x * 10) / 10;

    const data = {
      version: 1,
      employees: C.employees.map(e => Object.assign({}, e)),
      reports: {}, logs: [], evals: {},
      settings: {
        thresholds: Object.assign({}, C.thresholds),
        points: Object.assign({}, C.points),
        kpis: C.kpis.map(k => Object.assign({}, k, { collect: Object.assign({}, k.collect) }))
      }
    };
    let lid = 1;
    const addLog = o => data.logs.push(Object.assign({ id: 'L' + (lid++), qty: 1, value: '', resp: '本人', desc: '', createdBy: o.empId }, o));
    const RESP = ['本人', '本人', '本人', '本人', '本人', '業務', '原廠', '客戶'];
    const DESC = {
      '訂單錯誤': ['料號尾碼輸入錯誤', '數量多打一位', '交期填錯', '客戶 PO 對應錯誤'],
      '訂單逾時': ['原廠回覆延遲，訂單晚一天建檔', '急單排程衝突'],
      '異常回覆': ['客戶詢問出貨延遲', '料號替代確認', '包裝規格異常'],
      '資料缺漏': ['客戶主檔缺統編', '出貨地址未更新'],
      '延遲下單': ['日方報價晚到', '漏看請購單'],
      '進料資料錯誤': ['批號輸入錯誤', '進料數量與單據不符'],
      '詢價回覆': ['JST 端子詢價', 'HRS 連接器交期詢問', 'MOLEX 替代料詢價'],
      '開票錯誤': ['發票抬頭錯誤', '金額尾數錯誤'],
      '銷單逾時': ['等待業務確認折讓'],
      '帳務異常': ['進料帳與發票不符', '重複付款待沖銷'],
      '出貨文件錯誤': ['Invoice 品名錯誤', 'Packing List 箱數不符'],
      '跨部門回覆': ['回覆業務交期', '回覆倉庫出貨文件問題'],
      '客訴': ['客戶反映出貨品項錯誤', '客戶反映回覆太慢']
    };
    const DONE = ['完成本週訂單建檔與出貨追蹤', '處理客戶交期詢問並更新進度表', '整理月底對帳資料', '更新供應商報價資料'];
    const NEXT = ['追蹤延遲訂單並回報業務', '完成月結資料核對', '整理客訴改善紀錄', '協助新人熟悉系統流程'];
    const CAUSE = ['本週訂單量增加，人工核對不及', '原廠資料延遲，連帶影響處理時間', '新料號資料不熟悉'];
    const ACTION = ['建立出單前二次核對清單', '與業務約定每日 15:00 前交單', '整理常用料號對照表'];

    for (const e of data.employees) {
      const ks = data.settings.kpis.filter(k => k.role === e.role);
      const errRate = Object.fromEntries(ks.map(k => [k.id, rand(0.003, 0.022)]));
      for (let w = 1; w <= CUR_WEEK; w++) {
        const mon = weekMon(w);
        const maxDay = w === CUR_WEEK ? Math.min(4, Math.floor((Date.UTC(...TODAY.split('-').map((x, i) => i === 1 ? x - 1 : +x)) - mon) / DAY)) : 4;
        const dayIn = () => iso(mon + randi(0, Math.max(0, maxDay)) * DAY);
        const scale = w === CUR_WEEK ? 0.7 : 1;
        const values = {};
        for (const k of ks) {
          const b = k.seed || {};
          if (k.formula === 'ratio') {
            let den = Math.max(1, Math.round(b.den * rand(0.8, 1.2) * scale));
            if (k.collect.denFrom && values[k.collect.denFrom]) den = values[k.collect.denFrom].den;
            if (k.id === 'K032') den = randi(1, 2);
            const n = pois(den * errRate[k.id]);
            if (k.collect.logCat) {
              let own = 0;
              for (let i = 0; i < n; i++) {
                const resp = pick(RESP);
                addLog({ empId: e.id, date: dayIn(), cat: k.collect.logCat, resp, desc: pick(DESC[k.collect.logCat] || ['—']) });
                if (resp === '本人') own++;
              }
              values[k.id] = { den, num: Math.max(0, den - own) };
            } else values[k.id] = { den, num: Math.max(0, den - n) };
          } else if (k.formula === 'lower') {
            const n = Math.max(1, Math.round(randi(b.cnt[0], b.cnt[1]) * scale));
            let sum = 0;
            for (let i = 0; i < n; i++) {
              const v = r1(rand(b.v[0], b.v[1]));
              sum += v;
              addLog({ empId: e.id, date: dayIn(), cat: k.collect.logCat, value: v, desc: pick(DESC[k.collect.logCat] || ['—']) });
            }
            values[k.id] = { count: n, sum: r1(sum) };
          } else values[k.id] = { value: pois(b.val) };
        }
        if (R() < 0.07) addLog({ empId: e.id, date: dayIn(), cat: '客訴', resp: R() < 0.6 ? '本人' : '業務', desc: pick(DESC['客訴']), createdBy: 'admin' });

        if (w >= CUR_WEEK) continue;                 // 本週週報尚未填寫
        if (e.id === 'E05' && w === 6) continue;     // 示範：一週未交
        const late = R() < 0.1;
        const pending = e.id === 'E02' && w === CUR_WEEK - 1;
        const rep = {
          empId: e.id, week: w,
          status: pending ? 'submitted' : 'approved',
          submittedAt: late ? iso(mon + 7 * DAY) + 'T10:20' : iso(mon + 4 * DAY) + 'T' + pick(['11:30', '16:40', '17:15']),
          values,
          notes: { done: pick(DONE), next: pick(NEXT), help: R() < 0.2 ? '希望業務提早確認急單交期' : '' },
          issues: [], bonus: 0, comment: ''
        };
        data.reports[rKey(e.id, w)] = rep;
      }
    }
    // 紅燈指標補上異常說明、主管加分與評語（需要用到計算函式，所以暫時切換 db）
    const prev = db; db = data;
    for (const key in data.reports) {
      const r = data.reports[key];
      const e = data.employees.find(x => x.id === r.empId);
      const s = kpiSummary(e, [r.week]);
      r.issues = s.rows.filter(x => x.light === 'r').map(x => ({ kpi: x.k.id, cause: pick(CAUSE), action: pick(ACTION), due: iso(weekMon(r.week + 2)) }));
      if (r.status === 'approved') {
        r.approvedAt = iso(weekMon(r.week) + 7 * DAY) + 'T09:30';
        if (R() < 0.15) { r.bonus = 1; r.comment = '主動支援同事處理急單，加 1 分'; }
        else r.comment = s.light === 'r' ? '請依對策追蹤，下週回報改善結果' : '';
      }
    }
    db = prev;
    return data;
  }

  window.Core = {
    C, Store, CAT, TODAY, CUR_WEEK, WEEKS, iso, md, weekMon, weekMonth, weekQuarter, dateToWeek, weekLabel, deadline, nowStamp,
    periodWeeks, periodLabel, kpis, kpisFor, kpiById, emp, rKey, getR, counted, logWeek, catsFor,
    lightOf, achOf, evalKpi, kpiSummary, logStats, weekPoints, periodSummary, prefill,
    ruleSnapshot, rulesOf, firstSubmit, logCounts, improvements, IMP_STATUS
  };
})();
