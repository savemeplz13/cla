# CLA / WORK 自由工作日誌

原生 HTML、CSS、JavaScript；工作、薪資、銀行與願望繼續存於本機 localStorage。這個版本加入 Cloudflare Pages + D1 的唯讀共享行事曆與版本化 PWA。

## 快速建立與設定

選取日期後輸入主旨，按表頭 ✓ 或底部確認。時間與工作地點選填，未填完整時間不計工時。設定可編輯本機暱稱、兩家常用銀行，歷史工作保留原銀行。舊版超過兩家時，首次儲存設定先以 fw_banks_legacy 保存舊清單。帳號登入尚未提供。
設定內可調整整份工作日誌的唯讀連結或撤銷全部存取，並非逐人授權。等同步成功才生效。離線或同步失敗時，原內容可能仍公開。更新前請關閉舊版分頁避免以舊規則同步。

## 分享行事曆

- 在月曆頁右上方按「分享」並明確確認，才會上傳整份行事曆的日期以及勾選的名稱和時間（含逐日覆寫）。關閉名稱顯示「工作」，關閉時間不傳單日時間。薪資、收款銀行、備註、收款狀態與願望不會上傳。
- 持有連結的任何人都可唯讀查看；不必登入。分享者儲存本機變更後會自動同步，查看者每 30 秒、回到前景時或按重新整理讀取最新內容。
- 分享者的管理權杖只存於原瀏覽器 localStorage；勿清除網站資料。尚未提供會員登入、管理權跨裝置同步或遺失權杖的復原功能。若離線，變更待恢復連線後同步。
- 連結以高熵隨機讀取權杖授權，伺服器僅保存讀、寫權杖的 SHA-256 雜湊，不傳送管理權杖給查看者。撤銷會刪除該共享資料。已開啟的頁面在下一次同步時清除，接收者先前自行保存的內容無法收回。
- 每份共享最多 2,000 筆工作、單筆工作最多 1,000 筆時間覆寫、每次 API 請求最多 250 KB。正式商用前建議增加帳號身分驗證、Turnstile／速率限制與備份策略。

## 佈署到 Cloudflare Pages

1. 在目標 Cloudflare 帳號新增 D1 資料庫（建議命名 `cla-calendar-share`），在 D1 Console 執行 `migrations/0001_calendar_shares.sql`（可重複執行）。
2. 建立 Pages 專案，使用 Git 整合連接此 repository；設定 build command：`python3 scripts/build.py`，build output directory：`dist`。若採手動 Direct Upload，先執行同一建置命令，再部署 dist（含 advanced-mode `_worker.js`）。之後每次修改程式都必須重新建置部署。
3. Pages → Settings → Bindings → D1 database，新增名稱 **DB** 指向該資料庫。部署環境（production、preview）需各自設定；預覽建議使用不同資料庫。
4. 在 Pages secrets 設定隨機 `RATE_LIMIT_SECRET`（至少 32 bytes，不要提交 Git）；用來 HMAC 避免保留來源原始 IP，並啟用每日每網路最多 20 次的建立限制；另有全站每日 1,500 次建立上限。沒有 secret 時只有全站限制。
5. 重新部署並測試分享、更新、撤銷。網站本身採 HTTPS。不要把 Cloudflare API Token 或資料庫管理權限放前端。

## PWA 更新

建置腳本對所有部署檔案計算內容雜湊，寫入 Service Worker 的 cache 名稱。每次新部署會自動產生版本，而不須手動修改版本號。程式在啟動、回前景、恢復連線及前景定時檢查 SW，完成下載後會安全啟動新版本。若仍開著編輯對話框或正在拖曳選取，會等待編輯完成才重新載入。新版本刪除舊 CLA shell cache；不清除 localStorage。離線保持舊版可用。舊版尚未有 Service Worker 的已安裝 PWA，需先在線上重新整理或重新開啟取得本版本，不保證作業系統在背景即刻刷新。

主頁及唯讀共享頁使用 viewport、touch-action: pan-x pan-y 及手勢事件抑制頁面雙指／雙擊縮放，並停用一般文字選取及原生拖曳。月曆原有日期拖曳保持 touch-action: none；表單文字編輯及分享連結的備援複製保留。瀏覽器或系統強制輔助縮放不受網頁完整控制；需在 iPhone Safari 與主畫面安裝版實機驗收。

## 帳號／站點搬遷

- 原始碼、migration 與 build 指令均隨 Git 可攜；部署不需要 NAS。
- 若欲保存現有分享記錄，在舊 D1 匯出 SQL（勿公開匯出檔），再匯入新帳號 D1，重新綁定 DB，設定新 secret 並部署。D1 uuid 為帳號專屬，勿沿用舊 ID。
- `pages.dev` 網址可能更改，既有分享 URL 需重新分享或以自己的自訂網域維持地址。瀏覽器本機資料依網域隔離；新網域不會自動繼承舊站 localStorage，請在切換前另行規劃匯出／匯入。本專案並未加入本機全部資料的備份及遷移介面。

## 驗證

- `python3 scripts/build.py`
- `node tests/interaction-test.mjs`（欄位順序、手勢事件及建置整合）
- `node tests/settings-test.mjs`（表單、銀行、分享欄位）
- `node tests/sw-test.mjs`（離線快取與更新）
- Node.js 22+ 本機 SQLite 模擬：`node tests/local-server.mjs`（獨立開啟）
- 安裝 Python Playwright 和 Chromium 後：`python tests/browser-test.py`
- 部署後仍需 iPhone Safari / 安裝至主畫面的 PWA 實機驗證。


## 工作提示

新增成功顯示「工作已建立」。執行 `node tests/status-test.mjs` 測試純文字提示。

## 分類標籤
新增工作時可自訂標籤或從既有工作選取。免費可選香檳金、嬰兒藍（#A2CFFE）、薰衣草紫和玫瑰粉。月曆及串流以整檔工作為單位顯色，完成加勾。僅當日編輯不改分類。原本的收款銀行選單收合在標籤下方。
既有工作資料鍵不變，選用欄位 tagName 和 tagColor 只保存在本機。fw_last_category_v1 記住上次新增成功的名稱與顏色。未分類預設金色，未提供額外付費色或訂閱購買。分享同步不傳上述欄位。
