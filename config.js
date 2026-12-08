/* 豪得利 內勤 KPI 管理系統：規則設定
 * KPI 規則沿用 2027 KPI 試行原型（內勤 4 職位、16 項）。
 * formula: ratio  比率：（完成數 ÷ 應完成數 × 100%）÷ 目標 × 100%
 *          lower  逆向：目標 ÷ 實績 × 100%
 *          higher 正向：實績 ÷ 目標 × 100%
 */
window.KPI_CONFIG = {
  year: 2027,
  // 示範用的「今天」。正式上線改成 null，系統就會用真實日期。
  demoToday: '2027-04-01',

  // 官網 logo：優先用本機 system/assets/logo.png（已從 acedelly.com 下載），讀不到才連官網，再不行用暫代圖示。
  logoUrl: 'https://www.acedelly.com/uploads/others/2be84d1c-29fd-4cc2-a30a-b43a930659e2.png',
  // 原型示範密碼（正式版改用公司帳號登入）
  demoPassword: '1234',

  // 登入頁與頂部跑馬燈的激勵話語（可自行增修）
  quotes: [
    { t: '每一筆正確的訂單，都是客戶再次下單的理由。', a: '' },
    { t: '把小事做對，就是最大的專業。', a: '' },
    { t: '今天多核對一次，明天少處理一件客訴。', a: '' },
    { t: '連結世界，驅動未來——從我們準時送出的每一份文件開始。', a: '豪得利' },
    { t: '數字會說話：每週進步 1%，一年後就是另一個自己。', a: '' },
    { t: '快速回覆是一種體貼，正確回覆是一種實力。', a: '' },
    { t: '問題記下來，才有機會不再發生。', a: '' },
    { t: '團隊的達成率，是每個人一起撐起來的。', a: '' },
    { t: '千里之行，始於足下。', a: '老子' },
    { t: '不積跬步，無以至千里。', a: '荀子' },
    { t: '準時，是對同事最好的支援。', a: '' },
    { t: '把今天的事做完，就是給明天最好的禮物。', a: '' }
  ],

  thresholds: { green: 100, yellow: 90 },

  // 每週積分規則（試行建議值，管理者可在「KPI 規則」頁調整）
  points: { onTime: 2, late: 0, missing: -2, green: 3, yellow: 1, red: 0, miss: -1, complaint: -3, bonusMax: 3 },

  roles: ['業務助理', '採購／日文助理', '財務助理', '海外營運助理'],
  depts: ['台南內勤', '台南財務', '海外營運'],
  companies: ['豪得利科技', '英得科技', '待確認'],
  responsibility: ['本人', '業務', '原廠', '客戶', '其他部門', '其他'],

  kpis: [
    { id: 'K009', name: '訂單正確率', role: '業務助理', dept: '台南內勤', weight: 35, unit: '%', formula: 'ratio', target: 99,
      collect: { den: '處理訂單數', num: '正確訂單數', logCat: '訂單錯誤' }, volume: true,
      source: '週報填處理訂單數；錯誤由日常紀錄帶入', seed: { den: 60 } },
    { id: 'K010', name: '訂單準時處理率', role: '業務助理', dept: '台南內勤', weight: 30, unit: '%', formula: 'ratio', target: 98,
      collect: { den: '處理訂單數', num: '準時處理數', logCat: '訂單逾時', denFrom: 'K009' },
      source: '逾時訂單由日常紀錄帶入', seed: { den: 60 } },
    { id: 'K011', name: '異常回覆時數', role: '業務助理', dept: '台南內勤', weight: 20, unit: '小時', formula: 'lower', target: 8,
      collect: { count: '異常件數', sum: '合計回覆時數', logCat: '異常回覆' },
      source: '每件異常處理完登錄回覆時數', seed: { cnt: [2, 5], v: [4, 13] } },
    { id: 'K012', name: '資料完整率', role: '業務助理', dept: '台南內勤', weight: 15, unit: '%', formula: 'ratio', target: 98,
      collect: { den: '建檔／維護筆數', num: '完整筆數', logCat: '資料缺漏' },
      source: '資料缺漏由日常紀錄帶入', seed: { den: 40 } },

    { id: 'K013', name: '採購準時下單率', role: '採購／日文助理', dept: '台南內勤', weight: 35, unit: '%', formula: 'ratio', target: 98,
      collect: { den: '採購單數', num: '準時下單數', logCat: '延遲下單' }, volume: true,
      source: '延遲下單由日常紀錄帶入', seed: { den: 25 } },
    { id: 'K014', name: '進料資料正確率', role: '採購／日文助理', dept: '台南內勤', weight: 30, unit: '%', formula: 'ratio', target: 99,
      collect: { den: '進料筆數', num: '正確筆數', logCat: '進料資料錯誤' },
      source: '進料資料錯誤由日常紀錄帶入', seed: { den: 30 } },
    { id: 'K015', name: '詢價回覆天數', role: '採購／日文助理', dept: '台南內勤', weight: 20, unit: '天', formula: 'lower', target: 2,
      collect: { count: '詢價件數', sum: '合計回覆天數', logCat: '詢價回覆' },
      source: '每件詢價回覆後登錄天數', seed: { cnt: [3, 7], v: [1, 3] } },
    { id: 'K016', name: '供應商資料建檔', role: '採購／日文助理', dept: '台南內勤', weight: 15, unit: '家', formula: 'higher', target: 5,
      collect: { value: '本週建檔家數' },
      source: '週報填寫', seed: { val: 1.1 } },

    { id: 'K017', name: '開票正確率', role: '財務助理', dept: '台南財務', weight: 30, unit: '%', formula: 'ratio', target: 100,
      collect: { den: '開票張數', num: '正確張數', logCat: '開票錯誤' }, volume: true,
      source: '開票錯誤由日常紀錄帶入', seed: { den: 45 } },
    { id: 'K018', name: '銷單準時完成率', role: '財務助理', dept: '台南財務', weight: 25, unit: '%', formula: 'ratio', target: 99,
      collect: { den: '銷單筆數', num: '準時完成數', logCat: '銷單逾時' },
      source: '逾時由日常紀錄帶入', seed: { den: 40 } },
    { id: 'K019', name: '進料帳務核對率', role: '財務助理', dept: '台南財務', weight: 30, unit: '%', formula: 'ratio', target: 100,
      collect: { den: '應核對筆數', num: '已核對筆數' },
      source: '週報填寫', seed: { den: 50 } },
    { id: 'K020', name: '帳務異常結案天數', role: '財務助理', dept: '台南財務', weight: 15, unit: '天', formula: 'lower', target: 3,
      collect: { count: '結案件數', sum: '合計結案天數', logCat: '帳務異常' },
      source: '每件帳務異常結案後登錄天數', seed: { cnt: [1, 2], v: [1, 6] } },

    { id: 'K029', name: '出貨文件正確率', role: '海外營運助理', dept: '海外營運', weight: 30, unit: '%', formula: 'ratio', target: 99,
      collect: { den: '出貨文件份數', num: '正確份數', logCat: '出貨文件錯誤' }, volume: true,
      source: '文件錯誤由日常紀錄帶入', seed: { den: 20 } },
    { id: 'K030', name: '跨部門回覆時數', role: '海外營運助理', dept: '海外營運', weight: 25, unit: '小時', formula: 'lower', target: 8,
      collect: { count: '回覆件數', sum: '合計回覆時數', logCat: '跨部門回覆' },
      source: '每件跨部門詢問回覆後登錄時數', seed: { cnt: [3, 7], v: [4, 11] } },
    { id: 'K031', name: '交貨進度更新率', role: '海外營運助理', dept: '海外營運', weight: 25, unit: '%', formula: 'ratio', target: 100,
      collect: { den: '應更新訂單數', num: '已更新數' },
      source: '週報填寫', seed: { den: 15 } },
    { id: 'K032', name: '月報準時完成率', role: '海外營運助理', dept: '海外營運', weight: 20, unit: '%', formula: 'ratio', target: 100,
      collect: { den: '應交報表數', num: '準時交出數' },
      source: '週報填寫', seed: { den: 2 } }
  ],

  // 日常紀錄類別。kind：缺失／延遲／客訴 計入缺失率與積分；處理紀錄 用來計算時數、天數
  logCats: [
    { id: '訂單錯誤', kind: '缺失', kpi: 'K009', roles: ['業務助理'] },
    { id: '訂單逾時', kind: '延遲', kpi: 'K010', roles: ['業務助理'] },
    { id: '異常回覆', kind: '處理紀錄', kpi: 'K011', roles: ['業務助理'], valueLabel: '回覆時數（小時）' },
    { id: '資料缺漏', kind: '缺失', kpi: 'K012', roles: ['業務助理'] },
    { id: '延遲下單', kind: '延遲', kpi: 'K013', roles: ['採購／日文助理'] },
    { id: '進料資料錯誤', kind: '缺失', kpi: 'K014', roles: ['採購／日文助理'] },
    { id: '詢價回覆', kind: '處理紀錄', kpi: 'K015', roles: ['採購／日文助理'], valueLabel: '回覆天數' },
    { id: '開票錯誤', kind: '缺失', kpi: 'K017', roles: ['財務助理'] },
    { id: '銷單逾時', kind: '延遲', kpi: 'K018', roles: ['財務助理'] },
    { id: '帳務異常', kind: '處理紀錄', kpi: 'K020', roles: ['財務助理'], valueLabel: '結案天數' },
    { id: '出貨文件錯誤', kind: '缺失', kpi: 'K029', roles: ['海外營運助理'] },
    { id: '跨部門回覆', kind: '處理紀錄', kpi: 'K030', roles: ['海外營運助理'], valueLabel: '回覆時數（小時）' },
    { id: '客訴', kind: '客訴', kpi: null, roles: 'all' },
    { id: '其他缺失', kind: '缺失', kpi: null, roles: 'all' }
  ],

  /* BPM 電子簽核：文件用印與內勤常用單據（不含假勤）
   * flow.who：'admin' 內勤主管、'gm' 總經理、'data' 資料管理員、'field:欄位' 由表單欄位指定、'role:職位' 該職位第一位在職人員
   * flow.when：條件關卡。{ field, eq } 等於、{ field, gte } 大於等於、{ field, has } 複選包含、{ any: [...] } 任一成立
   * 簽核人就是申請人本人時，該關自動略過
   * bpmSla：每一關建議處理天數，超過標示「逾時」 */
  bpmSla: 2,
  sealKeeperRole: '財務助理',   // 印鑑保管人（用印登記簿依此顯示）
  // 執行關卡（exec: true，例如用印、提供文件、下單、撥款）的執行人剛好是申請人本人時，改由這個帳號代理，不會自動略過
  execProxy: 'admin',
  // 附件：單檔上限（MB）與每張表單最多幾個檔案；原型存在瀏覽器 IndexedDB，正式版改存雲端
  bpmFileMaxMB: 10,
  bpmFileMaxCount: 10,
  bpmForms: [
    { id: 'seal', name: '用印申請單', desc: '合約、報價單、切結書、授權書等文件蓋公司章', color: '#287A3B',
      fields: [
        { k: 'docName', label: '文件名稱', type: 'text', req: true },
        { k: 'docType', label: '文件類別', type: 'select', options: ['合約／協議', '報價單', '切結書／保證書', '授權書／委託書', '證明文件', '對外公文', '其他'], req: true },
        { k: 'company', label: '用印公司', type: 'select', options: ['豪得利科技', '英得科技'], req: true },
        { k: 'party', label: '用印對象（客戶／廠商／機關）', type: 'text', req: true },
        { k: 'seals', label: '用印種類', type: 'checks', options: ['公司大章', '負責人小章', '發票章', '合約騎縫章'], req: true },
        { k: 'copies', label: '份數', type: 'number', unit: '份', min: 1, step: 1, req: true },
        { k: 'takeOut', label: '印章是否攜出', type: 'select', options: ['否，於公司內用印', '是，需攜出（外借）'], req: true },
        { k: 'returnDate', label: '預計歸還日（攜出才填）', type: 'date' },
        { k: 'purpose', label: '用途說明', type: 'textarea', req: true },
        { k: 'files', label: '附件（待用印文件）', type: 'file' }
      ],
      summary: '{docName}・{seals} × {copies} 份（{company}）',
      flow: [
        { name: '內勤主管核准', who: 'admin' },
        { name: '總經理核准', who: 'gm', when: { any: [{ field: 'seals', has: '公司大章' }, { field: 'docType', eq: '合約／協議' }] }, note: '公司大章或合約' },
        { name: '印鑑保管人用印', who: 'role:財務助理', seal: true, exec: true },
        { name: '印鑑歸還確認', who: 'role:財務助理', when: { field: 'takeOut', eq: '是，需攜出（外借）' }, note: '印章攜出', sealReturn: true, exec: true }
      ] },
    { id: 'contract', name: '合約審閱單', desc: '銷售、採購、代理合約與 NDA 簽署前審閱', color: '#3E8E7E',
      fields: [
        { k: 'title', label: '合約名稱', type: 'text', req: true },
        { k: 'ctype', label: '合約類別', type: 'select', options: ['銷售合約', '採購合約', '代理／經銷合約', '保密協議 NDA', '其他'], req: true },
        { k: 'company', label: '簽約公司', type: 'select', options: ['豪得利科技', '英得科技'], req: true },
        { k: 'party', label: '合約對象', type: 'text', req: true },
        { k: 'amount', label: '合約金額（沒有可不填）', type: 'number', unit: '元', min: 0, step: 1 },
        { k: 'period', label: '合約期間', type: 'text' },
        { k: 'points', label: '重點條款／需注意事項', type: 'textarea', req: true },
        { k: 'files', label: '附件（合約草稿）', type: 'file' }
      ],
      summary: '{title}（{party}）',
      flow: [
        { name: '內勤主管審閱', who: 'admin' },
        { name: '總經理核准', who: 'gm', when: { any: [{ field: 'amount', gte: 500000 }, { field: 'ctype', eq: '代理／經銷合約' }] }, note: '金額 ≥ 50 萬或代理合約' }
      ] },
    { id: 'cert', name: '證明文件申請單', desc: '登記表、原廠代理證明、ISO 證書等提供給客戶', color: '#6C8477',
      fields: [
        { k: 'certType', label: '文件種類', type: 'select', options: ['公司登記／變更登記表', '原廠代理證明', 'ISO／品質證書', '納稅／完稅證明', '其他證明'], req: true },
        { k: 'company', label: '公司', type: 'select', options: ['豪得利科技', '英得科技'], req: true },
        { k: 'party', label: '提供對象', type: 'text', req: true },
        { k: 'copies', label: '份數', type: 'number', unit: '份', min: 1, step: 1, req: true },
        { k: 'original', label: '正本或影本', type: 'select', options: ['影本即可（加蓋與正本相符）', '需要正本'], req: true },
        { k: 'needBy', label: '需要日期', type: 'date', req: true },
        { k: 'purpose', label: '用途說明', type: 'textarea', req: true },
        { k: 'files', label: '附件（客戶要求格式、稽核通知等）', type: 'file' }
      ],
      summary: '{certType} × {copies} 份（{party}）',
      flow: [
        { name: '內勤主管核准', who: 'admin' },
        { name: '總經理核准', who: 'gm', when: { field: 'original', eq: '需要正本' }, note: '正本外借' },
        { name: '文件管理提供', who: 'data', exec: true }
      ] },
    { id: 'purchase', name: '請購單', desc: '設備、耗材、軟體採購', color: '#B98900',
      fields: [
        { k: 'item', label: '品項', type: 'text', req: true },
        { k: 'qty', label: '數量', type: 'number', min: 1, step: 1, req: true },
        { k: 'amount', label: '預估總金額', type: 'number', unit: '元', min: 1, step: 1, req: true },
        { k: 'vendor', label: '建議廠商', type: 'text' },
        { k: 'purpose', label: '用途說明', type: 'textarea', req: true },
        { k: 'files', label: '附件（報價單、型錄）', type: 'file' }
      ],
      summary: '{item} × {qty}，約 {amount} 元',
      flow: [
        { name: '內勤主管核准', who: 'admin' },
        { name: '總經理核准', who: 'gm', when: { field: 'amount', gte: 30000 }, note: '金額 ≥ 30,000 元' },
        { name: '採購下單', who: 'role:採購／日文助理', exec: true }
      ] },
    { id: 'expense', name: '費用報銷單', desc: '郵資、快遞、文具等代墊費用', color: '#8A6D3B',
      fields: [
        { k: 'category', label: '費用類別', type: 'select', options: ['郵資快遞', '交通費', '文具用品', '規費', '其他'], req: true },
        { k: 'date', label: '發生日期', type: 'date', req: true },
        { k: 'amount', label: '金額', type: 'number', unit: '元', min: 1, step: 1, req: true },
        { k: 'desc', label: '說明（單據號碼）', type: 'textarea', req: true },
        { k: 'files', label: '附件（收據／發票照片）', type: 'file', req: true }
      ],
      summary: '{category} {amount} 元（{date}）',
      flow: [
        { name: '內勤主管核准', who: 'admin' },
        { name: '財務覆核撥款', who: 'role:財務助理', exec: true }
      ] },
    { id: 'improve', name: '異常改善單', desc: 'KPI 紅燈、缺失、客訴的改善對策', color: '#B3362B',
      fields: [
        { k: 'kpi', label: '相關 KPI', type: 'kpi', req: true },
        { k: 'week', label: '發生週次', type: 'week', req: true },
        { k: 'problem', label: '異常描述', type: 'textarea', req: true },
        { k: 'cause', label: '原因分析', type: 'textarea', req: true },
        { k: 'action', label: '改善對策', type: 'textarea', req: true },
        { k: 'due', label: '預計完成', type: 'date', req: true },
        { k: 'files', label: '附件（佐證資料，選填）', type: 'file' }
      ],
      summary: '{kpi}・W{week}：{problem}',
      flow: [
        { name: '內勤主管確認對策', who: 'admin' },
        { name: '總經理知會', who: 'gm', when: { field: 'kpiLight', eq: 'r' }, note: '紅燈指標' }
      ] }
  ],

  // 示範人員（姓名為虛構）
  employees: [
    { id: 'E01', name: '林雅婷', role: '業務助理', dept: '台南內勤', company: '待確認', active: true },
    { id: 'E02', name: '陳佩珊', role: '業務助理', dept: '台南內勤', company: '待確認', active: true },
    { id: 'E03', name: '黃詩涵', role: '採購／日文助理', dept: '台南內勤', company: '待確認', active: true },
    { id: 'E04', name: '吳淑芬', role: '財務助理', dept: '台南財務', company: '待確認', active: true },
    { id: 'E05', name: '張家豪', role: '海外營運助理', dept: '海外營運', company: '待確認', active: true }
  ]
};

// 線上試行版：用真實日期，年度＝今天所在的 ISO 週年度
if (window.KPI_ONLINE && window.KPI_ONLINE.url) {
  const d = new Date(), t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const thu = t + (3 - (new Date(t).getUTCDay() + 6) % 7) * 864e5; // 同一週的週四決定所屬年度
  window.KPI_CONFIG.year = new Date(thu).getUTCFullYear();
  window.KPI_CONFIG.demoToday = null;
}
