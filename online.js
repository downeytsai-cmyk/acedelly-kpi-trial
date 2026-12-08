/* 線上試行版連線設定（Supabase）
 * 有這個檔案、且網址沒有 ?demo=1 時，系統改用雲端資料庫與個人帳號登入。
 * key 是「可公開的」publishable key，資料權限由資料庫的列層級權限（RLS）控管。
 * 要回到單機示範：網址加上 ?demo=1，或移除這個檔案。
 */
if (!/[?&]demo=1\b/.test(location.search)) {
  window.KPI_ONLINE = {
    url: 'https://qhqjgzfttisyuzdbpaif.supabase.co',
    key: 'sb_publishable_C_vukqlBcqE1A8CkGZ-1eQ_aclddp1s',
    // 邀請信／重設密碼信的連結會在網址 # 後面帶 type=invite 或 type=recovery；連線建立時會被清掉，先記下來
    authType: (location.hash.match(/[#&]type=(invite|recovery)\b/) || [])[1] || null
  };
  // 主管「複製連結」產生的連結：#vt=<一次性憑證>&vtype=invite|recovery。
  // 要本人在頁面上按按鈕才驗證，避免 LINE／郵件的連結預覽先把它用掉；讀到後立刻從網址移除。
  const h = new URLSearchParams(location.hash.replace(/^#\/?/, ''));
  if (h.get('vt')) {
    window.KPI_ONLINE.vt = h.get('vt');
    window.KPI_ONLINE.vtype = h.get('vtype') === 'invite' ? 'invite' : 'recovery';
  }
  if (h.get('error_code') || h.get('error')) window.KPI_ONLINE.authErr = h.get('error_code') || h.get('error');
  if (window.KPI_ONLINE.vt || window.KPI_ONLINE.authErr) history.replaceState(null, '', location.pathname + location.search);
}
