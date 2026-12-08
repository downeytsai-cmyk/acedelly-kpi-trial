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
}
