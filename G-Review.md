# G2-R2｜移除指定例句的放行規則

2026-12-12 · 待獨立複驗 · PR 目標 g-dev。以下 G2 對照表的異動數以 g-dev 為基準。

|規格|位置|測試|自檢|
|---|---|---|---|
|B-1／第 11 條|core/boundary.js 38–41、tests/g2.test.js 100–110|G2-R2 B-1 正常語境保守停止（三例）|本機與雲端均停止，零模型、零預算 RPC、零技能讀取|

比對 G2 原包僅修改上述兩檔、本文件與 npm-test.txt，無增刪。保留原有 128 項測試，只依審查決議更改三例預期。依貼文重建 ce3.mjs 在包外複驗，棋局五例、法律系兩例、看醫生三例及愛心符號一例均 stop，潤稿一例 handoff。H 再統計誤擋率並審議是否放寬。未更動預算、資料庫或部署。

---

# G2｜核心重構送審

基準為 [g-dev · 1173894](https://github.com/draiagent/ai-to-agent-life-game/tree/1173894497ace9dd3c6abf8d1678f8187965c5e3)。2026-12-12，依 BCDE-R2、B-1 方案 C、F-R3 與正式版每日 62 輪修訂。待 Claude Code 獨立複驗。僅交付 ZIP，PR 目標為 g-dev。禁止直接合併 main，合併會觸發正式部署。

## 重現

在解壓根目錄使用 Node 22 以上執行 `npm test`。不需安裝相依套件、設定憑證或連線。撰寫方以 Node 24.24.0 執行，原 70 項、新增 58 項，共 128 項通過。完整 TAP 見 [npm-test.txt](npm-test.txt)。環境的 npm http-proxy 警告也保留。

原始 /tmp 路徑在此環境不可讀，依交辦訊息重建 [ce2.mjs](review/ce2.mjs)。以 `node review/ce2.mjs "$PWD"` 執行。原版前七筆 PASS，修訂後 11 筆均 stop。另測 36 詞逐字插入七種符號，共 252 個比對。原測試與三份 fixtures 逐位元組保留。

## 規格對照

|規格編號|實作檔案與行號|測試名稱（共同前綴 G2，另註 G1）|自檢結果|
|---|---|---|---|
|1 安全優先|core/boundary.js 35–53、core/executor.js 19–35|B-1 ce2、全部 36 詞、正常語境、前文高風險|通過，兩端零模型。保留引用危險角色時的攔截|
|2 及 D-2 候選|core/router.js 1–49、core/executor.js 98–122|B-1 D-2 主輔排除、D-2 排除章不讀取|通過，依角色讀取，不靠關鍵字排序|
|3、B-2 追問|core/router.js 51–71、core/executor.js 90–115、174–192|B-2 時間同義與優先已定、更正為未定、C-1 生成追問|通過，問句比對含前文與更正，未解回 SYS06|
|C-2 七分支|core/executor.js 19–59、90–119、170–206、core/router.js 72–82|C-2 answer、ask、choice、handoff、stop、report、blocked|七種均經模擬 API 測試|
|C-1 十代碼|core/errors.js 1–15、api/agent.js 24–31、core/executor.js 50–88、186–206|C-1 AUTH01、ACT07、READ01、INT02、SEL03、HASH04、SKILL04、MERGE05、CHECK06、SYS06|十種均實際走過失敗分支|
|4 三次預算|core/executor.js 61–89、175–197|C-1 VAC06、G1 C-1 call budget|通過，503、逾時、漏讀、格式或品質修正共用一次，選章預留下一次生成|
|5、6 模型與輸出|core/model.js 1–5、adapters/gemini.js 1–17、core/executor.js 96–108、170–178|G1 F ★5、G1 F-3、tests/g2.test.js 62–99 共用檢查|通過，300／350、minimal，未送溫度等參數|
|7 技能完整性|adapters/supabase.js 1–84|G1 D-1、C-1 HASH04|通過，總調度或技能異動停止。沿用基準雜湊，產生器在 G3|
|VAC 06 自檢|core/acceptance/index.js 1–105、core/executor.js 170–198|C-1 VAC06 quality recheck、CHECK06、SKILL04|通過，修正後重驗，失敗不交付草稿|
|8、9、10 隱私與授權|api/agent.js 1–32、core/executor.js 19–48、adapters/gemini.js 1–17|G1 #9 #10、AUTH01 交付前身分失效、ACT07|通過，測試中僅傳必要情境，模型 store=false，權限失效攔下成果|
|11 保留原測試及原話|tests/g1.test.js 全檔、tests/g2.test.js 45–99|G1 全套、G2 模擬送出原話比對|通過，超長一般輸入拒絕，不截字|
|F-6 日月額|core/budget.js 1–33、db/g2.sql 全檔|F-6 正式與測試日額、月額優先、部署未設定|本機邊界及模擬 RPC 通過。SQL 未在資料庫執行|

## 供複驗的介面與決策

- 選章只讀模型的 skills。角色為 main、aux、exclude。quote 與 second 定位原話，計算 UTF-16 起訖位置，末端不含。主輔證據不可重疊。支援 G1 單章舊格式，僅模型明選唯一一章且未傳 role 時沿用其唯一選擇。多章必須明列角色和作用。排除只需一段原話與理由。十章語意品質仍要用真模型複驗。
- 追問提供 field、missing 與 question。可帶 previous 字串。只實作時間、優先、對象、行動、目標五類核對與部分明確更正，其他不確定情況保守補核。G2-R2 取消例句放行，保留保守停止。
- 回報測試見 tests/g2.test.js 的 progress 和 report。owner 必須與登入者一致，id 與 actionId 相符，action 有內容，progress 和本輪文字一致，newRequest=false 時才零模型接回。只視為本人陳述。新增需求交回語意判斷。前端紀錄選取與 IndexedDB 留 G3。
- F-6 採整輪預留 US$0.008，已含最多三次呼叫。台北日界，測試 10 輪／US$0.20、正式 62 輪／US$0.50，每戶每日 10 輪。現行單一 UID 只能使用 10 輪。月額分別 300 輪／US$6、3,000 輪／US$15，以先到者停止。正式版滿額預留每天 US$0.496，未釋放差額時每月最多 1,875 輪。這是預留值，尚未驗證實際計費上界。
- 本機無部署設定時採單程序測試帳，重啟會歸零。Vercel 或 production 環境必須有 G2_PLAN（test 或 production）、伺服端專用 G2_LEDGER_KEY（供 RPC 驗證的 service_role JWT）及 G2_COST_VERIFIED=yes。費用上界未核准前請保持停用。RPC 僅傳方案與帳戶，按方案交易鎖序列化。授權、表權限、跨程序併發及回復須在隔離環境複驗。未安裝 SQL，沒有新增線上金鑰。
- 尚未實作實支釋放、全站與單戶併發租約、同版備份回復。G3 接續去重與快取、裝置保存、入口整理、舊引擎清理、排程與技能同步、30 組整合測試。H 驗證真實思考費用、輸入用量、300 tokens 選章截斷率、真實技能雜湊及正式環境。此包不可直接發布。

## 相對 g-dev 的異動

新增 10 個檔案

- adapters/gemini.js、adapters/supabase.js
- core/acceptance/index.js、core/budget.js、core/executor.js、core/guard.js、core/router.js
- db/g2.sql、review/ce2.mjs、tests/g2.test.js

修改 5 個檔案

- api/agent.js、core/boundary.js、package.json、G-Review.md、npm-test.txt

刪除 0 個檔案。G1 歷史對照表可由基準提交取得。
