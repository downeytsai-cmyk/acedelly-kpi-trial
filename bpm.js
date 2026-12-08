/* BPM 電子簽核引擎：表單、流程關卡、核准／退回／撤回、逾時計算
 * 資料存在 db.forms（與 KPI 資料同一個 Store）；正式版換成雲端資料庫即可。
 */
(function () {
  const K = window.Core, C = K.C;
  const db = () => K.Store.db;
  const DAY = 864e5;
  const TPL = Object.fromEntries((C.bpmForms || []).map(t => [t.id, t]));
  const STATUS = { running: '簽核中', approved: '已核准結案', returned: '已退回', withdrawn: '已撤回' };

  const toMs = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const daysBetween = (a, b) => Math.max(0, Math.round((toMs(b) - toMs(a)) / DAY));

  function who(id) {
    if (id === 'admin') return '內勤主管';
    if (id === 'gm') return '總經理';
    if (id === 'data') return '資料管理員';
    const e = K.emp(id); return e ? e.name : id;
  }

  // 依表單內容算出這次要走的關卡（含條件關卡、略過本人）
  function derived(type, v) {
    const out = Object.assign({}, v);
    if (type === 'improve' && v.kpi && v.week) {
      const k = K.kpiById(v.kpi);
      const e = k && db().employees.find(x => x.role === k.role && x.id === out._applicant);
      if (e) { const s = K.kpiSummary(e, [Number(v.week)]); const row = s.rows.find(r => r.k.id === v.kpi); out.kpiLight = row ? row.light : 'none'; }
    }
    return out;
  }
  function condOk(c, v) {
    if (!c) return true;
    if (c.any) return c.any.some(x => condOk(x, v));
    const x = v[c.field];
    if (c.has !== undefined) return Array.isArray(x) && x.includes(c.has);
    if (c.eq !== undefined) return x === c.eq;
    if (x === '' || x == null) return false;
    const n = Number(x);
    if (c.gt !== undefined) return n > c.gt;
    if (c.gte !== undefined) return n >= c.gte;
    return true;
  }
  function resolve(spec, v) {
    if (spec.startsWith('field:')) return v[spec.slice(6)] || null;
    if (spec.startsWith('role:')) { const e = db().employees.find(x => x.active && x.role === spec.slice(5)); return e ? e.id : 'admin'; }
    return spec;
  }
  function plan(type, values, applicant) {
    const t = TPL[type];
    const v = derived(type, Object.assign({ _applicant: applicant }, values));
    return t.flow.filter(f => condOk(f.when, v)).map(f => {
      let id = resolve(f.who, v), note = f.note || '';
      // 執行關卡（用印、提供文件、下單、撥款）不能因為「申請人就是執行人」而略過：改由代理人執行，避免漏蓋章、漏登記
      if (f.exec && id === applicant) { id = C.execProxy || 'admin'; note = (note ? note + '；' : '') + '申請人為執行人，改由代理人'; }
      return { name: f.name, who: id, note, self: id === applicant, exec: !!f.exec, seal: !!f.seal, sealReturn: !!f.sealReturn };
    });
  }

  function summary(f) {
    const t = TPL[f.type];
    return (t.summary || '').replace(/\{(\w+)\}/g, (_, k) => {
      let x = f.values[k];
      if (Array.isArray(x)) x = x.join('、');
      if (k === 'kpi') { const kk = K.kpiById(x); x = kk ? kk.name : x; }
      if (k === 'amount' && x !== '' && x != null) x = Number(x).toLocaleString('zh-TW');
      if (k === 'desc' || k === 'problem') x = String(x || '').slice(0, 24);
      return x == null || x === '' ? '—' : x;
    });
  }

  function nextNo() {
    const n = (db().forms || []).reduce((m, f) => Math.max(m, Number(f.no.split('-')[1]) || 0), 0) + 1;
    return C.year + '-' + String(n).padStart(4, '0');
  }

  // 啟動流程：把關卡展開，略過本人，停在第一個需要處理的人
  function start(f, at) {
    f.steps = plan(f.type, f.values, f.applicant).map(s => ({ name: s.name, who: s.who, note: s.note, exec: s.exec, seal: s.seal, sealReturn: s.sealReturn, status: 'waiting', at: '', comment: '' }));
    f.status = 'running'; f.submittedAt = at; f.round = (f.round || 0) + 1;
    advance(f, at);
  }
  function advance(f, at) {
    let i = f.steps.findIndex(s => s.status === 'waiting' || s.status === 'pending');
    while (i >= 0 && f.steps[i].who === f.applicant && !f.steps[i].exec) {
      f.steps[i].status = 'skipped'; f.steps[i].at = at; f.steps[i].comment = '申請人本人，自動略過';
      i = f.steps.findIndex(s => s.status === 'waiting');
    }
    if (i < 0) { f.status = 'approved'; f.closedAt = at; f.cur = -1; return; }
    f.steps[i].status = 'pending'; f.steps[i].since = at; f.cur = i;
  }

  function create(type, values, applicant, at) {
    const f = { id: 'F' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), no: nextNo(), type, applicant, values, createdAt: at, log: [] };
    start(f, at);
    f.log.push({ at, by: applicant, act: '送出申請' });
    autoLog(f, at);
    db().forms.unshift(f);
    return f;
  }
  function autoLog(f, at) {
    for (const s of f.steps) if (s.status === 'skipped' && !s.logged) { s.logged = true; f.log.push({ at, by: s.who, act: `略過「${s.name}」（申請人本人）` }); }
    if (f.status === 'approved') f.log.push({ at, by: 'system', act: '流程完成，已結案' });
  }
  function approve(f, by, comment, at, files) {
    const s = f.steps[f.cur];
    if (!s || s.who !== by) throw new Error('目前不是你簽核的關卡');
    s.status = 'approved'; s.at = at; s.comment = comment || '';
    if (files && files.length) s.files = files;
    f.log.push({ at, by, act: `${s.exec ? '完成' : '核准'}「${s.name}」`, comment, files: files && files.length ? files.map(x => x.name) : undefined });
    advance(f, at); autoLog(f, at);
  }
  function reject(f, by, comment, at) {
    const s = f.steps[f.cur];
    if (!s || s.who !== by) throw new Error('目前不是你簽核的關卡');
    if (!comment) throw new Error('退回時請填寫原因');
    s.status = 'returned'; s.at = at; s.comment = comment;
    f.status = 'returned'; f.cur = -1;
    f.log.push({ at, by, act: `退回「${s.name}」`, comment });
  }
  function withdraw(f, by, at) {
    if (f.applicant !== by || f.status !== 'running') throw new Error('只有申請人可以撤回簽核中的表單');
    f.status = 'withdrawn'; f.cur = -1; f.closedAt = at;
    f.log.push({ at, by, act: '撤回申請' });
  }
  function resubmit(f, values, by, at) {
    if (f.applicant !== by || f.status !== 'returned') throw new Error('只有被退回的表單可以重新送出');
    f.values = values;
    start(f, at);
    f.log.push({ at, by, act: `修改後重新送出（第 ${f.round} 次）` });
    autoLog(f, at);
  }

  const pendingFor = id => (db().forms || []).filter(f => f.status === 'running' && f.steps[f.cur] && f.steps[f.cur].who === id);
  const waitDays = f => f.status === 'running' && f.steps[f.cur] ? daysBetween(f.steps[f.cur].since, K.TODAY) : 0;
  const overdue = f => waitDays(f) >= (C.bpmSla || 2);

  // 驗證表單欄位
  function validate(type, v, applicant) {
    const t = TPL[type], miss = [];
    const empty = x => x === '' || x == null || (Array.isArray(x) && !x.length);
    for (const fd of t.fields) if (fd.req && empty(v[fd.k])) miss.push(fd.label);
    if (miss.length) return '請填寫：' + miss.join('、');
    for (const fd of t.fields) if (fd.type === 'number' && v[fd.k] !== '' && Number(v[fd.k]) < (fd.min || 0)) return `${fd.label}不能小於 ${fd.min}`;
    if (type === 'seal' && String(v.takeOut).startsWith('是') && !v.returnDate) return '印章攜出時請填寫預計歸還日';
    if (v.returnDate && v.returnDate < K.TODAY) return '預計歸還日不能早於今天';
    if (v.agent && v.agent === applicant) return '指定的人不能是自己';
    return '';
  }

  /* ---------- 示範資料 ---------- */
  function seed() {
    const d = db(); d.forms = [];
    const mk = (type, applicant, values, at, acts) => {
      const f = create(type, values, applicant, at);
      for (const [a, by, c, t] of acts || []) {
        if (a === 'ok') approve(f, by, c, t);
        else if (a === 'back') reject(f, by, c, t);
        else if (a === 'wd') withdraw(f, by, t);
      }
      return f;
    };
    const T = (dd, hm) => `2027-${dd}T${hm}`;
    // 客戶、廠商名稱皆為虛構
    mk('seal', 'E01', { docName: '宏鈺電子 2027 Q2 連接器報價單', docType: '報價單', company: '豪得利科技', party: '宏鈺電子', seals: ['公司大章'], copies: 2, takeOut: '否，於公司內用印', returnDate: '', purpose: '客戶採購要求報價單需蓋公司大章', files: ['宏鈺_Q2報價單.pdf'] }, T('03-15', '10:20'),
      [['ok', 'admin', '', T('03-15', '11:00')], ['ok', 'gm', '', T('03-15', '14:10')], ['ok', 'E04', '已用印 2 份，正本交林雅婷', T('03-15', '15:30')]]);
    mk('seal', 'E03', { docName: '日本原廠台灣區經銷合約（續約）', docType: '合約／協議', company: '英得科技', party: '日本原廠台灣分公司', seals: ['公司大章', '合約騎縫章'], copies: 2, takeOut: '是，需攜出（外借）', returnDate: '2027-04-02', purpose: '原廠要求至其辦公室當面簽署用印', files: ['經銷合約_2027續約.pdf'] }, T('03-27', '09:30'),
      [['ok', 'admin', '合約已審閱', T('03-29', '10:00')], ['ok', 'gm', '同意續約', T('03-29', '16:20')], ['ok', 'E04', '印章交黃詩涵攜出，請於 4/2 前歸還', T('03-30', '09:10')]]);
    mk('seal', 'E05', { docName: '出口貨物品質切結書', docType: '切結書／保證書', company: '豪得利科技', party: '越南客戶 Minh An Co.', seals: ['負責人小章'], copies: 1, takeOut: '否，於公司內用印', returnDate: '', purpose: '越南客戶清關需要', files: ['切結書_MinhAn.docx'] }, T('03-31', '10:40'));
    mk('seal', 'E02', { docName: '客戶指定代理授權書', docType: '授權書／委託書', company: '豪得利科技', party: '群創精密', seals: ['公司大章', '負責人小章'], copies: 1, takeOut: '否，於公司內用印', returnDate: '', purpose: '客戶新供應商建檔', files: [] }, T('03-29', '14:00'),
      [['back', 'admin', '請附上客戶要求的授權書格式範本後重新送出', T('03-30', '09:00')]]);
    mk('contract', 'E01', { title: '保密協議（新案開發）', ctype: '保密協議 NDA', company: '豪得利科技', party: '鼎峰科技', amount: '', period: '簽署日起 3 年', points: '對方要求單向保密，建議改為雙向；違約金條款需確認', files: ['NDA_鼎峰.docx'] }, T('03-30', '11:30'));
    mk('contract', 'E03', { title: '線材加工委外合約', ctype: '採購合約', company: '英得科技', party: '永暉線材', amount: 680000, period: '2027/4/1–2028/3/31', points: '交期延誤罰則 0.5%／日；付款條件月結 60 天', files: ['委外合約草稿v2.pdf'] }, T('03-29', '15:00'),
      [['ok', 'admin', '條款已確認，可送總經理', T('03-31', '09:20')]]);
    mk('cert', 'E04', { certType: '原廠代理證明', company: '英得科技', party: '宏鈺電子', copies: 1, original: '影本即可（加蓋與正本相符）', needBy: '2027-04-06', purpose: '客戶年度供應商稽核' }, T('03-30', '13:40'),
      [['ok', 'admin', '', T('03-31', '10:00')]]);
    mk('cert', 'E05', { certType: 'ISO／品質證書', company: '豪得利科技', party: 'Minh An Co.', copies: 1, original: '影本即可（加蓋與正本相符）', needBy: '2027-03-24', purpose: '新客戶建檔' }, T('03-22', '09:00'),
      [['ok', 'admin', '', T('03-22', '10:30')], ['ok', 'data', '已寄送電子檔與紙本影本', T('03-22', '15:00')]]);
    mk('cert', 'E02', { certType: '公司登記／變更登記表', company: '豪得利科技', party: '群創精密', copies: 1, original: '需要正本', needBy: '2027-03-26', purpose: '客戶建檔' }, T('03-24', '10:00'),
      [['wd', 'E02', '', T('03-24', '16:00')]]);
    mk('purchase', 'E03', { item: '倉庫條碼掃描器', qty: 3, amount: 36000, vendor: '待詢價', purpose: '進料入庫改用掃描，減少進料資料錯誤（K014）' }, T('03-29', '10:30'),
      [['ok', 'admin', '同意，可降低進料錯誤', T('03-30', '09:40')]]);
    mk('purchase', 'E01', { item: '雙螢幕支架', qty: 2, amount: 4200, vendor: '', purpose: '訂單建檔與報價同時對照，減少輸入錯誤' }, T('03-22', '13:00'),
      [['ok', 'admin', '', T('03-22', '15:30')], ['ok', 'E03', '已下單，預計 3/26 到貨', T('03-23', '10:00')]]);
    mk('expense', 'E05', { category: '郵資快遞', date: '2027-03-26', amount: 650, desc: '寄送用印合約正本（快遞單 #A1283）' }, T('03-26', '17:45'),
      [['ok', 'admin', '', T('03-29', '09:15')]]);
    mk('improve', 'E01', { kpi: 'K009', week: 12, problem: '本週訂單錯誤 3 筆，正確率未達 99%', cause: '急單集中，料號尾碼人工輸入未覆核', action: '建立出單前二次核對清單，急單由第二人覆核', due: '2027-04-09' }, T('03-31', '11:20'));
    d.forms.sort((a, b) => a.createdAt < b.createdAt ? -1 : 1).forEach((f, i) => { f.no = C.year + '-' + String(i + 1).padStart(4, '0'); });
    d.forms.reverse();
  }
  // 表單版本 2：文件用印為主（不含假勤）。舊版資料或含已停用的表單種類時重新產生示範資料。
  const FORMS_VER = 2;
  function ensure() {
    const d = db();
    if (K.Store.online) { if (!Array.isArray(d.forms)) d.forms = []; return; } // 線上試行版不產生示範表單
    if (!Array.isArray(d.forms) || d.formsVer !== FORMS_VER || d.forms.some(f => !TPL[f.type])) { seed(); d.formsVer = FORMS_VER; K.Store.save(); return; }
    // 舊表單的關卡補上執行旗標（依範本的關卡名稱對應）
    let changed = false;
    for (const f of d.forms) for (const s of f.steps || []) {
      if (s.exec !== undefined) continue;
      const def = TPL[f.type].flow.find(x => x.name === s.name) || {};
      s.exec = !!def.exec; s.seal = !!def.seal; s.sealReturn = !!def.sealReturn; changed = true;
    }
    if (changed) K.Store.save();
  }

  // 用印登記簿：已完成用印的用印申請單
  function sealRegister() {
    return (db().forms || []).filter(f => f.type === 'seal').map(f => {
      // 依關卡旗標找（舊資料沒有旗標時才用名稱），代理人執行的用印也會進登記簿
      const st = f.steps.find(s => s.seal) || f.steps.find(s => s.name === '印鑑保管人用印');
      const rt = f.steps.find(s => s.sealReturn) || f.steps.find(s => s.name === '印鑑歸還確認');
      if (!st || st.status !== 'approved') return null;
      const out = String(f.values.takeOut).startsWith('是');
      return { f, at: st.at, by: st.who, out, returned: !out ? null : (rt && rt.status === 'approved' ? rt.at : ''), late: out && !(rt && rt.status === 'approved') && f.values.returnDate && f.values.returnDate < K.TODAY };
    }).filter(Boolean).sort((a, b) => a.at < b.at ? 1 : -1);
  }

  /* ---------- 附件：檔案本體存在 IndexedDB（容量大），表單只記錄檔案資訊 ---------- */
  const FILE_MAX = (C.bpmFileMaxMB || 10) * 1024 * 1024, FILE_COUNT = C.bpmFileMaxCount || 10;
  const Files = K.Store.online ? (() => {
    // 線上試行版：存在雲端私有儲存區 attachments，讀取權限依表單可見範圍
    const bk = () => K.Store.sb.storage.from('attachments');
    const chk = r => { if (r.error) throw new Error(r.error.message || '雲端附件存取失敗'); return r.data; };
    return {
      put: (id, blob) => bk().upload(id, blob, { contentType: blob.type || 'application/octet-stream', upsert: false }).then(chk),
      get: id => bk().download(id).then(r => r.error ? undefined : r.data),
      del: id => bk().remove([id]).then(chk)
    };
  })() : (() => {
    const NAME = 'acedelly-inside-files', ST = 'files'; let conn;
    const open = () => conn || (conn = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('這個瀏覽器不支援附件儲存'));
      const q = indexedDB.open(NAME, 1);
      q.onupgradeneeded = () => q.result.createObjectStore(ST);
      q.onsuccess = () => res(q.result);
      q.onerror = () => { conn = null; rej(q.error || new Error('無法開啟附件儲存區')); };
    }));
    const run = (mode, fn) => open().then(d => new Promise((res, rej) => {
      const t = d.transaction(ST, mode); const r = fn(t.objectStore(ST));
      t.oncomplete = () => res(r && r.result);
      t.onerror = t.onabort = () => rej(t.error || new Error('附件儲存失敗'));
    }));
    return {
      put: (id, blob) => run('readwrite', s => s.put(blob, id)),
      get: id => run('readonly', s => s.get(id)),
      del: id => run('readwrite', s => s.delete(id))
    };
  })();
  const fileId = () => 'A' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtSize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  // 舊資料只有檔名字串；統一轉成 { name, demo:true }
  const fileMeta = x => typeof x === 'string' ? { name: x, demo: true } : x;
  function checkFiles(list, existing) {
    const all = (existing || []).length + list.length;
    if (all > FILE_COUNT) return `附件最多 ${FILE_COUNT} 個`;
    const big = list.filter(f => f.size > FILE_MAX);
    if (big.length) return `單一檔案不可超過 ${FILE_MAX / 1048576} MB：` + big.map(f => f.name).join('、');
    if (list.some(f => !f.size)) return '有空白檔案（0 KB），請確認後重新選擇';
    return '';
  }
  // 存入檔案本體，回傳檔案資訊；任何一個失敗就把這批已存的刪掉再丟出錯誤
  async function storeFiles(list, by, at) {
    const done = [];
    try {
      for (const f of list) {
        const m = { id: fileId(), name: f.name, size: f.size, type: f.type || 'application/octet-stream', at, by };
        await Files.put(m.id, f); done.push(m);
      }
      return done;
    } catch (e) {
      for (const m of done) { try { await Files.del(m.id); } catch (_) { /* 略過 */ } }
      throw new Error('附件儲存失敗（' + (e && e.message || e) + '），表單尚未送出');
    }
  }
  const dropFiles = metas => Promise.all((metas || []).map(fileMeta).filter(m => m.id).map(m => Files.del(m.id).catch(() => {})));

  window.BPM = { TPL, STATUS, who, plan, summary, create, approve, reject, withdraw, resubmit, pendingFor, waitDays, overdue, validate, ensure, seed, daysBetween, sealRegister,
    Files, storeFiles, dropFiles, checkFiles, fileMeta, fmtSize, FILE_MAX, FILE_COUNT };
})();
