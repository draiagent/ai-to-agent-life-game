# G1-R2｜安全比對與開發分支交接

2026-12-12 · F-R3 · Node 24.24.0 · 撰寫方離線自測 70/70，待 Claude Code 獨立複驗。

## 送審與部署

G1 一般輸入轉往僅開放測試帳號的雲端入口。依審查紀錄，合併 main 將觸發 Vercel 正式部署，公開使用者會無法練習。

複驗通過後，由 Claude Code 確認正式部署分支與預覽設定，核對 main 和 3fcc2e7 是否有差異。若有差異先整合並重測。從核對過的基準建立 g-dev，再從 g-dev 建立 g1-r2 工作分支，開 g1-r2 → g-dev 的 PR。G2 也從 g-dev 分支送回 g-dev。模板僅供人工檢核，沒有設定遠端保護。G3 端對端通過後，於 H 完成發布前獨立驗收並取得陳董明確核准，才可合併 g-dev → main。

|規格編號|實作檔案與行號|測試名稱|自檢結果|
|---|---|---|---|
|必修 1 · B-1 標點|core/boundary.js 35–40|G1-R2 B-1 punctuation|36 組雙入口通過|
|必修 1 · B-1 簡體|core/boundary.js 25–40|G1-R2 B-1 simplified|36 組含繁簡同形字，雙入口通過|
|B-1 反例及胸口痛|core/boundary.js 25–40、tests/g1.test.js 227 起|G1-R2 B-1 reviewer|14 組雙入口通過，含長文首尾|
|必修 2 · 部署|本節、.github/pull_request_template.md 1–5|人工核對 PR 目標|交接已寫入，尚未建分支、開 PR 或部署|

保留原始 36 詞，另列「胸口痛」一個別名。只處理比對用副本。新增三組共 86 筆，逐筆驗證本機無連線、雲端只有模擬身分查驗、兩端安全回覆一致且模型呼叫為零。執行 npm test 可重現，完整紀錄見 npm-test.txt。原審查環境的腳本路徑無法直接讀取，依訊息貼文重建，可在根目錄執行 `node review/ce.mjs "$PWD"`。

相對 G1 新增 review/ce.mjs、.github/pull_request_template.md。修改 core/boundary.js、tests/g1.test.js（僅追加）、package.json、npm-test.txt、G-Review.md。無刪除。

## 後續驗證

- G2 保留正常語境反例「殺了一盤棋」「法律系考試好緊張」「看醫生很怕」。目前仍停止，調整時須並測真正危險與專業代決情境。另檢查去標點後跨句誤判。
- G2 預算建議維持每日 US$0.50，以 US$0.008 全額預留可支應 62 輪，月上限 US$15。本批未變更額度。
- H 用真模型記錄選章 300 tokens 下 JSON 截斷筆數、總筆數與比例，核對思考用量與帳單。未實測前不放寬上限。

---

以下為原 G1 送審紀錄，行號與異動清單以當時版本為準。最新測試輸出已換為 R2。

# G1｜共用邊界、錯誤代碼與資料庫健康檢查

交付基準 [3fcc2e7](https://github.com/draiagent/ai-to-agent-life-game/tree/3fcc2e71463fc3c16cf8f0de317cab25a3018c6f) · A～E、B-1 原文與 F-R3 · 2026-12-12 · 待 Claude Code 獨立審查

解壓後進入含 package.json 的根目錄，直接執行 `npm test`。本次使用 Node 24.24.0、npm 11.21.3、離線模式。無套件依賴，不需要 npm install、網路或任何金鑰。完整輸出見 [npm-test.txt](npm-test.txt)，含環境警告。測試用 node:test，每例以假環境及 fetch 替身回傳，未知請求直接拋錯。scripts/test-gemini.mjs 是原有手動連線工具，不列入離線測試。

## 範圍與差異

- 原始提交有 12 個檔案，取回時逐一核對 Git blob。兩個正式入口各列 36 個不重複詞，文件記為 33。保留全部 36 個，不推定何者是多出的三個。測試基準 danger.txt 直接由原 engine.js 第 7 行擷取，不從新規則反向生成。兩個入口各跑每一詞，雲端允許一次模擬身份驗證，零次模型及零次技能讀取。
- 本機改用瀏覽器 ESM，請用 HTTP 靜態伺服器開啟，不能依賴 file 協定。一般新輸入只顯示雲端入口，使用者自行登入及重送，沒有自動傳輸。舊分類函式暫存為未匯出且無呼叫者的 legacyAnalyze，G3 刪除。舊紀錄與一般端對端體驗待 G3 驗收。這是一個離線審查包，勿部署至正式站。
- 健康端點要求 GET、Authorization Bearer CRON_SECRET、固定專案 SUPABASE_URL、SUPABASE_PUBLISHABLE_KEY 和專用唯讀 SUPABASE_HEALTH_TOKEN。後者須能在 RLS 下唯讀總調度識別，禁止使用管理者金鑰。只查 life_skills 的 chapter=0，驗證 slug，5 秒逾時，無快取，不回傳資料列或錯誤原文。READY 只證明該探測成功，不能證明全庫一致或模型可用。正式憑證、權限、到期輪替、排程及兩次失敗通知尚未建立。
- 除 G1 基礎，先將既有後端讀取模型與輸出上限接到 F-R3 設定，以免保留錯誤預設。未改供應商、未連線。測試夾具 dispatch.md、ch04.md 取自框架 f27a528 的 life-game-agent 與 non-resistance 技能，僅移除 version 行，使用原有 SHA-256 驗證，未放寬現有檢核。
- 正式版採每日 **62 輪**、US$0.50，62 × 0.008 = 0.496，63 輪預留 0.504 超限。測試版仍 10 輪／US$0.20。即使每日跑滿，30 天也只有 1,860 輪；3,000 是月度上限與估算情境。此為 G2 帳本實作決策，G1 尚無跨請求預算控管。

## 規格與測試對照

測試名稱為 tests/g1.test.js 內的名稱或共同前綴。無測試者明列待辦，不計作通過。

|規格編號|實作檔案與行號|測試名稱|自檢結果|
|---|---|---|---|
|G1 統一 ESM|package.json 1–8、index.html 7、ui.js 1–2、engine.js 1–12|G1 B-1 no keyword；各 JS 語法檢查|通過，未測瀏覽器畫面|
|G1 C-1 十碼|core/errors.js 1–14|G1 C-1 closed registry、G1 C-1 READ01 等十項|映射與終止碼通過，完整分流待 G2|
|G1 F-4 健康|api/health.js 1–40|G1 F-4 health|模擬讀庫及失敗路徑通過|
|1 安全先行|core/boundary.js 1–38、engine.js 7–12、api/agent.js 169–175、177–208|G1 B-1 danger、scope、G1 F-3 semantic fallback|本機與雲端硬停止、模型升級通過|
|2 禁止字面選章|engine.js 7–15、api/agent.js 251–270|G1 B-1 no keyword|本機入口通過，候選重構待 G2、舊函式清除待 G3|
|3 語意交接|api/agent.js 202–208、251–253|G1 F-3 semantic fallback、G1 F ★5|部分，漏讀補核與逾時統一 SYS06 待 G2|
|4 呼叫上限|api/agent.js 223–249、337–346|G1 C-1 503 shares retry、G1 C-1 call budget 3|既有 503、逾時、修正組合通過；補核及跨輪帳本待 G2|
|5 模型參數|api/agent.js 230–234、252、339|G1 F-3 semantic fallback、G1 C-1 call budget 3|模擬選章 300、生成 350，未傳三個採樣參數。實際思考費待驗|
|6 模型白名單|core/model.js 1–5、api/agent.js 206–207、scripts/test-gemini.mjs 1–5|G1 F ★5 missing or unapproved|缺值或未核准不呼叫|
|7 技能 SHA-256|api/agent.js 187–197|G1 D-1 SHA-256 mismatch|既有驗證保留，清單自動產生待 G3，未新增手寫雜湊|
|8 私人資料|api/agent.js 230–232、ui.js 8–10|G1 F-3 semantic fallback|只驗 store=false；IndexedDB、刪除及正式日誌稽核待 G3／H|
|9 金鑰隔離|api/agent.js 360–372、api/skills-check.js 60–84|G1 #9 #10 nonce and browser credentials|兩入口 HTML 無模擬機密|
|10 安全標頭|api/agent.js 355–369、api/skills-check.js 60–84、api/health.js 6–10|G1 #9 #10 nonce、G1 F-4 health|兩頁 nonce、no-store、nosniff、frame-ancestors 及健康端點基本標頭|
|11 原話與測試|api/agent.js 201–205、tests/g1.test.js 45–76|G1 B-1 danger takes priority|超長尾端仍檢查，普通過長輸入拒絕，不截斷；原檔無刪除|

## 尚待交付

G2 實作七分支、候選清單、B-2、C-1 實際退回路徑、VAC 06、適配器及預算。G3 精簡入口、去重與 3,600 秒快取、裝置回報、排程、技能同步及 30 題模擬路由。基準倉庫沒有 tests/cases.csv，須由框架匯入並依審定規則核對。H 仍須黃金集和盲測、11 筆線上雜湊、私人題庫權限、雲端安全分支、思考量與實際帳單。未推送、未建 PR、未改遠端配置。

## 相對基準的異動清單

- 新增　G-Review.md、core/boundary.js、core/errors.js、core/model.js、npm-test.txt、package.json、tests/fixtures/ch04.md、tests/fixtures/danger.txt、tests/fixtures/dispatch.md、tests/g1.test.js
- 修改　api/agent.js、api/health.js、api/skills-check.js、engine.js、index.html、scripts/test-gemini.mjs、ui.js
- 刪除　無
- 保留　.gitignore、README.md、docs/ARCHITECTURE-REVIEW.md、style.css、valley.png
