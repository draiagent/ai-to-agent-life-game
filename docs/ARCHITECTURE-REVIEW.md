# 架構驗收報告：AI to Agent｜人生遊戲贏家法則

> 審查基準：`main` @ `69f94fd`（STEP 08D-16）
> 審查日期：2026-12-12
> 審查原則：**只審架構、不改程式**。全部項目驗收通過後，再統一重構與部署。
> 判定等級：✅ 通過 ／ 🟡 有條件通過 ／ 🔴 不通過（重構前必須補齊）

---

## 0. 總結

| # | 項目 | 判定 | 一句話結論 |
|---|---|---|---|
| 01 | VAE 整體代理架構 | 🔴 | 只有 README 一句話，沒有架構文件；系統裡其實有兩顆互不相通的「大腦」 |
| 02 | VAD 決策模型與判斷邊界 | 🔴 | 本機和雲端的安全邊界不一致，雲端少掉多個自傷與暴力關鍵字 |
| 03 | VAC 任務執行與例外處理 | 🟡 | 呼叫預算、逾時、503 重試都設計得不錯，但程式邏輯全寫死在一個 424 行的檔案裡 |
| 04 | VSC 十章技能規格與交互關係 | 🔴 | 技能本文只存在 Supabase，倉庫裡沒有原文；主章與輔章的搭配規則兩邊不同 |
| 05 | 獨立驗收 Agent 與品質修正 | 🔴 | 驗收寫在同一支程式裡、靠正則比對，不夠獨立；版本 08D-01→16 一路都在補漏洞 |
| 06 | 五星級部署與程式責任分工 | 🟡 | 安全標頭和金鑰處理做得紮實，但沒有 `package.json`、沒有測試、沒有 CI，模組格式也混用 |

**最關鍵的一個發現：** 前台 `index.html` → `ui.js` → `engine.js` **完全沒有呼叫 Gemini**（`ui.js` 裡沒有任何 `fetch`）。Gemini 推理只出現在 `/api/agent` 那個單一 UID 的測試頁。README 說「整合 Gemini 智能推理」，但這和使用者實際拿到的產品不一致。

---

## 01 VAE 整體代理架構 🔴

### 現況：實際的元件圖

```
使用者 ─▶ index.html + ui.js ─▶ engine.js（本機規則引擎，69 行）─▶ localStorage
                                    ✗ 沒有連到雲端

測試者 ─▶ /api/agent（GET 回傳 HTML 測試頁 + POST 推理）
              ├─ Supabase Auth（驗證 UID）
              ├─ Supabase life_skills（11 份技能，SHA-256 鎖定版本）
              └─ Gemini interactions API（最多呼叫 3 次）

測試者 ─▶ /api/skills-check（技能表讀取測試頁）
任何人 ─▶ /api/health（只檢查環境變數有沒有設）
```

### 問題

1. **雙引擎分裂。** `engine.js` 和 `api/agent.js` 各自實作一套選章、追問和行動生成，彼此沒有共用任何規則。
2. **VAE、VAD、VAC、VSC 沒有元件對應。** 程式裡找不到這四個名稱，也看不出哪段程式屬於哪一層。
3. **沒有寫下架構決策。** 例如：為什麼本機優先、為什麼只開放單一 UID、為什麼最多呼叫 3 次。

### 驗收前必須補齊

- [ ] `docs/VAE.md`：元件圖、每個元件的職責、資料流，以及「本機模式 vs 雲端模式」的切換策略
- [ ] 決定定位：engine.js 是**離線備援**，還是**正式產品**？二選一並寫下理由

---

## 02 VAD 決策模型與判斷邊界 🔴

### 現況

VAD 實際上分散在四個地方：

| 決策 | engine.js | agent.js |
|---|---|---|
| 危險（danger） | 33 個關鍵字 | **15 個關鍵字**，另外靠模型判斷 |
| 超出範圍（stop） | 23 個關鍵字（含裸辭、離婚、賭博、貸款） | **7 個關鍵字** |
| 選章 | 正則判斷再加硬寫的優先序（force > anger > rest > wait） | 交給 Gemini 選，再用 `supported()` 檢查證據 |
| 追問 | 每章固定欄位（safe/channel/who/topic/skill/next/goal） | 交給模型決定，只限問一題 |

### 🔴 安全缺口（最高優先）

雲端版**漏掉了**本機版有的這些危險訊號：
`想不開、不想再活、活著沒意思、不想醒來、尋死、活不下去、想跳樓、殺了、想傷人、拿刀、被打、跟蹤我、被追殺、強暴`

雲端版目前只能靠模型判斷 `danger`，等於把安全邊界交給一個機率模型。而且兩邊的 danger 回覆都**沒有提供求助管道**，台灣可以列出：安心專線 1925、生命線 1995、張老師 1980、緊急 110／119。

### 驗收前必須補齊

- [ ] `docs/VAD.md`：一份**唯一的**邊界表（danger／stop／out-of-scope／ask／select），列出規則、例子和反例
- [ ] 安全規則抽成共用模組，本機和雲端都引用同一份，不能各寫各的
- [ ] danger 回覆加入在地求助資源
- [ ] 寫明決策優先序：先硬規則、再模型；規則命中後模型不能推翻

---

## 03 VAC 任務執行與例外處理 🟡

### 做得好的地方 ✅

- 每輪最多呼叫 Gemini 3 次（`CALL_LIMIT`），有額度意識
- 503 錯誤只重試一次，並尊重 `retry-after`，上限 3 秒
- 每個外部呼叫都有 `AbortSignal.timeout`（Supabase 6 秒、Gemini 15 秒）
- 回應會帶出 `diagnostic` 執行軌跡（例如 `ROUTE_503 → CH_9_10 → OBS_MATCH → PASS`），方便追查
- 失敗時一律回 `blocked`，不會發出沒通過檢查的草稿

### 問題

1. **狀態機只存在程式碼裡。** 選章、核章、教練、驗收、修正、輸出這幾個狀態沒有圖，也沒有文件。
2. **錯誤代碼沒有目錄。** 大約 30 個代碼（`S1_CHECK`…`S10_FACT`、`OBS_MATCH`、`INTEGRATE`…）散落各處，前端只能原樣顯示給使用者看。
3. **`blocked` 是死路。** 使用者只看到「已停止」，沒有降級方案，例如退回 engine.js 的本機答案。

### 驗收前必須補齊

- [ ] `docs/VAC.md`：狀態機圖，每個狀態要寫出進入條件、離開條件和失敗出口
- [ ] 錯誤代碼表：代碼、意義、使用者看到的文字、是否可重試
- [ ] 決定 `blocked` 時要不要降級到本機引擎

---

## 04 VSC 十章技能規格與交互關係 🔴

### 現況

| 章 | slug | 名稱 |
|---|---|---|
| 00 | life-game-agent | 總調度 |
| 01 | life-game | 人生是一場遊戲 |
| 02 | prosperity | 富裕法則 |
| 03 | power-of-words | 語言的力量 |
| 04 | non-resistance | 不抵抗法則 |
| 05 | karma-forgiveness | 因果報應法則與寬恕法則 |
| 06 | release-burden | 拋下重擔 |
| 07 | law-of-love | 愛的法則 |
| 08 | intuition | 遵循直覺的指導 |
| 09 | self-expression | 完美的自我表現 |
| 10 | denial-affirmation | 拒絕與認可 |

### 問題

1. **原文不在倉庫。** 技能本文只存在 Supabase，倉庫只有 SHA-256 雜湊。好處是內容被鎖住、改了就會被發現；壞處是 code review 看不到內容，也無法比對差異。
2. **章節定義同時存在四份副本：** `engine.js`（titles、cues、ideas、samples）、`agent.js`（expected、criteria、requirements）、`skills-check.js`（expected），再加上 Supabase。`expected` 陣列在兩支檔案裡逐字重複。
3. **主輔章搭配規則不一致：**
   - engine.js 寫死輔章表：`{1:[10], 2:[10], 3:[9], 4:[2], 5:[3], 6:[3], 7:[3], 8:[10], 9:[3,10]}`
   - agent.js 允許模型自由選 1 到 10 章，沒有搭配限制
4. **沒有交互關係矩陣。** 哪些章節可以合併、哪些互斥（例如 05「別替人決定」和 02「主動準備」）都沒寫下來。

### 驗收前必須補齊

- [ ] `skills/00…10.md` 把技能原文放進倉庫，Supabase 改成部署目標，倉庫才是唯一事實來源
- [ ] `docs/VSC.md`：每章的「啟動雙條件、驗收條件、可搭配輔章、互斥章」，合併成一張 10×10 交互矩陣
- [ ] 所有章節中繼資料只從一份 `skills/manifest.json` 產生，包含雜湊值
- [ ] 用 `textbook-chapter-check` 跑十章一致性檢查

---

## 05 獨立驗收 Agent 與品質修正機制 🔴

### 現況

驗收由 `reject()`、`checkPractice()`、`contextIssue()`、`invented()` 這幾個函式負責，和產出放在**同一個函式、同一個請求**裡：

- 大約 150 行中文關鍵字正則，每章一條規則
- 修正迴圈最多 1 次（`if(calls>=3||correction) return blocked`）

### 問題

1. **不夠獨立。** 驗收者和產出者共用同一份 prompt 脈絡和程式碼，沒有隔離，也沒有自己的版本號。
2. **正則一直在打地鼠。** 從 commit 訊息「08D-16」看得出，已經修了 16 輪。每遇到一個新案例就加一條正則，誤擋率和漏擋率都無法量化。
3. **沒有黃金測試集。** 沒有固定的「輸入→期望章節→期望判定」案例，沒辦法做回歸測試。
4. **修正只做一輪，也沒有評分。** 只看過或不過，沒有分數，也不知道失敗主要集中在哪幾章。

### 建議架構

```
產出 Agent（Gemini） ──草稿──▶ 驗收 Agent（獨立模組 / 獨立 prompt）
                                 ├─ L1 硬規則：安全、格式、虛構人物或時間（保留正則，只留在這一層）
                                 ├─ L2 章節契約：requirements[n]，以結構化方式檢查
                                 └─ L3 評分：0–5 分＋失敗原因
                         ◀──修正指令（最多 N 輪）── 不通過
                                 └─ 超過 N 輪 → blocked 或降級
```

### 驗收前必須補齊

- [ ] `docs/ACCEPTANCE.md`：三層驗收規格，加上修正上限與停止條件
- [ ] `tests/golden/*.json`：每章至少 5 個正例、3 個反例，另外包含所有安全案例
- [ ] 定義上線門檻，例如黃金集通過率 ≥ 95%、安全案例 100%

---

## 06 五星級部署架構與程式責任分工 🟡

### 做得好的地方 ✅

- 瀏覽器只會拿到 `sb_publishable_` 金鑰；Gemini 金鑰只放在伺服器端
- 有 CSP nonce、`frame-ancestors 'none'`、`no-store`、`nosniff`
- 會檢查 UID 白名單，並拒絕匿名使用者
- 技能內容用 SHA-256 鎖定，被竄改就會擋下
- 送給 Gemini 時設 `store:false`

### 問題

| 問題 | 位置 |
|---|---|
| 模組格式混用：`health.js` 用 ESM 的 `export default`，其他檔案用 CommonJS，而且沒有 `package.json` 宣告 | `api/health.js` |
| `health` 沒有檢查 `AGENT_ALLOWED_USER_ID` | `api/health.js` |
| Supabase origin 寫死在兩支檔案 | `agent.js`、`skills-check.js` |
| `agent.js` 一個檔案包了路由、驗證、prompt、驗收和 HTML 頁面五種職責 | `api/agent.js` |
| `skills-check.js` 的 CSP 用 `script-src 'unsafe-inline'`，比 agent.js 的 nonce 寬鬆 | `api/skills-check.js` |
| 沒有 `package.json`、測試、CI、`vercel.json` | 根目錄 |
| 程式是壓縮過的長行寫法，不利 review | 全部 |

### 建議的程式責任分工（重構目標，現在不實作）

```
skills/            00–10.md + manifest.json        ← VSC：唯一事實來源
core/
  boundary.js      danger / stop 規則               ← VAD 安全層（本機與雲端共用）
  router.js        選章與證據檢查                    ← VAD 決策層
  executor.js      狀態機、呼叫預算、重試            ← VAC
  acceptance/      L1 / L2 / L3 驗收                 ← 獨立驗收
  errors.js        錯誤代碼目錄
adapters/
  gemini.js  supabase.js
api/
  agent.js         只做 HTTP 入口與驗證（目標 < 60 行）
  health.js        檢查全部環境變數
web/
  index.html  ui.js  engine.js（改為 import core/）
pages/             測試頁 HTML 從 API 中拆出
tests/golden/      黃金測試集
.github/workflows/ lint + test + 技能雜湊檢查
```

### 驗收前必須補齊

- [ ] `docs/DEPLOY.md`：環境變數清單、Vercel 設定、Supabase RLS 政策、成本上限
- [ ] 定義「五星級」的具體指標，例如安全 100%、黃金集 ≥ 95%、p95 延遲、每次對話成本上限

---

## 建議驗收順序

```
01 VAE 定位（雙引擎二選一）
   └▶ 02 VAD 邊界表（先修安全缺口）
        └▶ 03 VAC 狀態機
             └▶ 04 VSC 技能原文入庫＋交互矩陣
                  └▶ 05 驗收 Agent＋黃金測試集
                       └▶ 06 部署分工 → 統一重構
```

## 需要陳董拍板的三個決策

1. **產品主體**：engine.js（本機、免額度）和 Gemini 雲端，哪一個是正式產品？
2. **技能原文**：可不可以把 11 份技能本文放進這個私人倉庫？
3. **安全規則**：雲端缺漏的危險字詞，要不要在重構前先補上作為緊急修補？這是唯一建議**不用等**的項目。
