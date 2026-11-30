# CLAUDE.md — BoBo 學習樂園（小博的學習書架）

> AI 每次開工前先讀完這份文件。這裡的規則優先於你的預設習慣。
> 讀完後你應該知道：這個專案是什麼、檔案放哪、新增內容照什麼格式、做完怎麼驗收。

## 1. 專案是什麼

- **目的**：把 PAPAYA 電腦教室的教學影片整理成互動式學習網站，並對照各主題的官方文件，讓初學者能「學習 → 驗證 → 實作」。
- **結構**：平台是一個「主題書架」，**每個主題是一本書**（`content/<主題>/`），每本書有多個單元。目前有兩本：
  - LaTeX 排版（`latex`，`idBase: 0`，11 個單元；來源為一支影片 + Overleaf 官方文件）。
  - 網頁 & 開發（`web`，`idBase: 100`，目前 6 個單元 u101–u106，全部整理自一支 SQL 影片，並對照 SQLite 官方文件；播放清單的其他影片之後陸續加入）。
- **讀者**：第一次接觸該主題（LaTeX、SQL…）的大學生，中文（繁體）母語。
- **吉祥物**：「小博（Bobo）」，一本戴學士帽的智慧之書，負責鼓勵與提示。
- **每個單元固定三段**：📖 學習（4 張卡片）→ ✅ 驗證（5 題）→ 🛠 實作（1 個互動練習）。三段都完成才算完成單元並解鎖徽章。
- **成品形式**：打包成**單一 `index.html`**，部署在 GitHub Pages（`main` 分支、根目錄）。沒有後端也能完整使用；Google 登入與雲端題庫是選配。
- **可安裝成手機 App（PWA）**：根目錄有 `manifest.webmanifest`、`sw.js`、`icon-192.png`、`icon-512.png`。推送新版後，已安裝的 App 會自動更新，使用者不用重裝。

## 2. 檔案結構（各放什麼）

```
index.html          ← 打包後的成品（由 build.py 產生，絕對不要手改）
manifest.webmanifest, sw.js, icon-192.png, icon-512.png
                    ← PWA 檔案（讓手機能「安裝」）；sw.js 是「有網路抓最新、斷線才用快取」，不要改成先用快取
build.py            ← 打包 + 資料格式檢查
CLAUDE.md           ← 本文件
NOTES.md            ← 工作日誌：做到哪、下次從哪開始
content/<主題>/      ← 每本書一個資料夾（目前有 latex、web）
  theme.json        ← 這本書的設定：書名、圖示、影片來源、官方文件、id 起始值（見第 5 節）
  u1.json … uN.json ← 每個單元一個檔案，檔名 = 單元 id（新增單元只需要新增這種檔案）
src/
  template.html     ← 頁面骨架（<head>、頁尾文字、各區塊的佔位符）
  style.css         ← 全部樣式
  config.js         ← GAS_URL、GOOGLE_CLIENT_ID（選配後端設定，不要改）
  core.js           ← 共用小工具（$、esc、md、codeHTML…）
  pack.js           ← 私人課程包：從私人 GitHub repo 下載書、音檔快取（見第 5.3 節）
  labs.js           ← 實作元件：Labs.<type> = (root, u, api) => {…}
  viz.js            ← 學習卡片的「排出來長這樣」示意圖（選用）
  app.js            ← 狀態、路由、各頁面渲染、題庫邏輯
  account.js        ← 登入、同步、匯出（選配）
assets/
  icon.png, apple-touch-icon.png   ← 直接嵌入 index.html 的圖示
  mascot/{happy,cheer,sad,think}.webp   ← 小博的四種表情
backend/
  Code.gs           ← Google Apps Script（選配：登入、進度同步、寄成績報告、收回饋）
```

**打包規則**：`build.py` 把 `src/template.html` 內的 `{{CSS}}`、`{{CONFIG}}`、`{{DATA}}`、`{{JS}}`、`{{b64:路徑}}` 換成對應檔案內容；JS 依序是 core → pack → labs → viz → app → account（pack 要在 app 之前，才能把已下載的私人書併進資料）。

## 3. 開發流程

1. 改 `content/`、`src/`、`assets/` 裡的檔案（**不是** `index.html`）。
2. 執行 `python3 build.py`（Windows 可用 `python build.py` 或 `py build.py`）。
   - 它會先檢查所有單元的資料格式；有 `✗` 錯誤就不會產生 `index.html`，請依訊息修正。
   - `⚠` 是警告，不會中斷，但新內容不應再產生警告。
3. 本機預覽：直接用瀏覽器開 `index.html`，或 `python3 -m http.server 8000` 後開 `http://localhost:8000`。
4. 推到 `main`，GitHub Pages 約 1–2 分鐘後更新。**`index.html` 要一起 commit**（Pages 直接讀它）。
   - 本專案的擁有者習慣用 **GitHub Desktop 自己 commit 與推送**：AI 只改檔案，**不要執行 `git commit` / `git push`**，改完附上建議的 commit 訊息即可。

## 4. 視覺與語氣規範

**色票（定義在 `src/style.css` 的 `:root`，只能用這些變數，不要自己加新顏色）**

| 變數 | 色碼 | 用途 |
|---|---|---|
| `--navy` / `--navy2` | #1f3a6b / #2f5597 | 標題、深色區塊 |
| `--blue` / `--sky` | #3b82c8 / #d6ecfb | 連結、淺藍底 |
| `--cream` / `--paper` | #fff8e8 / #fffdf6 | 卡片與頁面底色 |
| `--gold` / `--gold-d` | #f7c948 / #d9a521 | 主要按鈕、星星 |
| `--mint` / `--mint-bg` / `--mint-d` | #58c79a / #e2f8ee / #2a8f68 | 答對、成功 |
| `--pink` / `--pink-bg` / `--pink-d` | #ff8fa3 / #ffe6ec / #c94661 | 答錯、警示 |
| `--wood` / `--wood-d` | #c98c52 / #9c6a37 | 書桌木紋裝飾 |
| `--ink` / `--ink2` / `--line` | #24324d / #566684 / #e6dcc3 | 文字、次要文字、分隔線 |

- 圓角統一 `--r: 22px`；字體用 `--font`（Noto Sans TC 系列）、程式碼用 `--mono`。
- 版面以「卡片」（`.card`）為單位，手機寬度（390px）不可出現橫向捲動。
- 單元圖示、徽章用 emoji，不放外部圖片。
- **語氣**：親切、直白、像小博在陪學；繁體中文，**中文一律用全形標點**（，。：；？！「」）；英文與指令用半形。一句話講一件事，不用艱深術語，必要時先白話再給名詞。
- **不引入框架或新的外部套件**。目前只有 KaTeX（CDN，用於數學示意）；要加任何外部資源必須先問使用者。

## 5. 資料格式

### 5.1 書的設定（`content/<主題>/theme.json`）

```jsonc
{
  "id": "latex",                 // 必須等於資料夾名稱
  "order": 1,                    // 書架上的排序
  "icon": "📄", "title": "LaTeX 排版", "sub": "用 Overleaf 做出專業的報告",
  "idBase": 0,                   // 單元 id 的起始值：0、100、200…（見下方「id 規則」）
  "intro": "這個主題把一支 LaTeX／Overleaf 教學影片拆成小單元",   // 地圖頁開頭那句話
  "channel": {"name": "PAPAYA 電腦教室", "url": "https://www.youtube.com/@papayaclass"},
  "videos": [{"title": "影片標題", "url": "https://youtu.be/…"}],   // 這本書參考的影片，至少 1 支
  "official": {"name": "Overleaf 官方文件", "url": "https://www.overleaf.com/learn"},
  "labNote": "選填：實作頁底部的提醒文字",
  "credit": "選填：單元頁底的來源說明，{video} 會換成這個單元的影片；不寫就用「內容整理自影片《…》…」",
  "labels": {"sup": "補充", "ref": "參考", "sortTitle": "把步驟排成正確順序", "sortPlain": true}
                                 // 選填：覆寫介面用語，沒寫的沿用預設（官方補充、官方、把程式行排成正確順序…）
}
```

（選填）`"chapters"`：把幾個單元組成一章（例如一週），地圖頁會依章分組，單元顯示成「5-1」這種小節編號：
```jsonc
"chapters": [{"id": "w5", "no": 5, "icon": "🔁", "title": "W5 Seq2Seq 與 Attention", "sub": "一句話",
  "units": ["u210", "u211", "u212"],
  "listen": {"sources": ["要在 NotebookLM 勾選的來源"], "prompt": "語音摘要的 prompt", "audio": "w5"}}]
```
`no` 通常是數字；作業這類不屬於某一週的章可以用 1–6 個英數字（例如 `"HW3"`），小節就顯示成「HW3-1」。章在地圖上的順序就是陣列的順序。
`listen` 選填：章的開頭會有「🎧 先聽本章音檔」頁（`#/c/<書>/<章>`），音檔只聽一次；`audio` 對應私人課程包的 `audio/w5.m4a`，沒寫就用章 id。不在任何章裡的單元照舊排在後面。

**用語規則**：介面預設用語是給「影片＋官方文件」型的書（PAPAYA 系列）。來源不同的書（例如課堂筆記）用 `labels` 與 `credit` 改成自己的說法，**不要改預設文字**，也不要在共用的頁尾寫死某個來源。可覆寫的鍵：`sup`、`ref`、`cardLink`、`sortTitle`、`sortPlain`（排序題改用一般字型）、`learnTip`、`videos`、`official`（定義在 `src/app.js` 的 `LABEL_DEFAULT`）。

**id 規則（重要）**：單元 id = `u` + (`idBase` + `n`)。LaTeX 用 `idBase: 0`（u1、u2…），第二本書用 `100`（u101、u102…），第三本 `200`……
原因：選配後端（`backend/Code.gs`）與 `src/account.js` 只接受 `u` 加 1–3 位數字的 id（`/^u\d{1,3}$/`），其他格式的成績會在雲端同步時被丟掉，且改後端還要使用者重新部署。`build.py` 會檢查這條規則。

### 5.2 單元（`content/<主題>/uN.json`）

（選填）卡片示意圖：卡片加 `"fig": "<svg …>…</svg>"`（一段 SVG，顯示在標題下方）與 `"figCap": "一句說明"`。SVG 只用第 4 節的色票色碼、寬 640 的 viewBox、字至少 20（手機上會縮到約 340px 寬）；不可含 script。載入時會拿掉 script 與 on* 事件屬性。

```jsonc
{
  "id": "u11",                 // 固定 "u" + (theme.json 的 idBase + n)，建立後永遠不改（進度以 id 儲存）
  "n": 11,                     // 這本書裡的第幾個單元，必須從 1 連續
  "video": 0,                  // 選填：對應 theme.json 的 videos 索引（頁尾會顯示該影片），預設第 0 支
  "icon": "🎞️",                // 一個 emoji
  "title": "Beamer 簡報",       // 短，不超過 12 字
  "sub": "frame、標題頁、主題、\\pause",   // 一行副標，列出本單元的關鍵詞
  "official": [{"label": "Beamer（Overleaf 官方）", "url": "https://…"}],   // 最多顯示 3 個
  "cards": [                   // 恰好 4 張
    {
      "t": "卡片標題",
      "body": "內文，支援 `行內程式碼` 與 **粗體**，\n\n 分段",
      "code": "選填：多行 LaTeX 範例",
      "url": "選填：官方連結", "label": "選填：連結按鈕文字",
      "sup": true              // 選填：影片沒講、來自官方文件的補充；標題要加「官方補充：」前綴
    }
  ],
  "questions": [               // 恰好 5 題：2 單選 + 1 是非 + 2 填空
    {"type": "choice", "q": "題目", "options": ["…","…","…","…"], "answer": 1, "explain": "解析"},
    {"type": "tf",     "q": "敘述", "answer": true, "explain": "解析"},
    {"type": "fill",   "q": "補上…", "code": "\\begin{___}", "answers": ["document"],
     "hints": ["第一層提示", "第二層提示（可給字母數）"], "explain": "解析"}
  ],
  "lab": {"type": "sort", "task": "給使用者看的任務說明", "…": "依 lab.type 而定，見第 7 節"}
}
```

JSON 裡的反斜線要寫成 `\\`（例如 LaTeX 的 `\section` 寫成 `"\\section"`）。

**題目規則**
- 星星：單選與是非各 1 顆、填空 2 顆（一次答對且沒用提示），所以每單元固定 7 顆。這個設計不要改。
- `choice` 的 `answer` 是 **0 起算的索引**。**正確答案的位置必須分散在 A–D**，同一單元的兩題不可都放 A（目前 u1、u3–u10 有這個問題，見第 9 節）。
- 錯誤選項要「看起來合理」，不要放荒謬選項。
- `fill` 的 `code` 必須含 `___`；`answers` 是可接受答案陣列（不含反斜線；比對時會忽略空白）；`hints` 至少兩層，由模糊到具體。
- 預設**區分大小寫**（LaTeX 指令如 `\HUGE` 與 `\huge` 不同，答案要寫對）。像 SQL 關鍵字這種大小寫都算對的主題，在題目加 `"ci": true`（不分大小寫），答案寫小寫即可。
- 每題都要有 `explain`：說明「為什麼」，不只是重複答案。

**內容正確性（最重要）**
- 所有技術說法必須能在**影片**或該主題的**官方文件**找到依據。查不到就不要寫，或問使用者。
- **影片說得不精確或有誤的地方，以官方文件為準**，用 `"sup": true` 的卡片更正並附官方連結，不要照抄錯誤。實例：SQL 影片說 `BETWEEN 80 AND 90` 等同「大於等於 80 且小於 90」，但 SQLite 官方文件指出 BETWEEN 兩端都包含（u103）；影片說 `VARCHAR(15)` 限制 15 字，但 SQLite 會忽略括號內數字（u105）。
- 來自官方文件而非影片的卡片，要設 `"sup": true` 並附官方連結。
- 不確定某個語法在該工具（Overleaf、Sqliteviz…）能不能執行時，不要猜；標明「待確認」並告訴使用者。

### 5.3 私人課程包（不放進這個 repo 的書）

只給使用者自己看的書（例如課堂投影片與錄音整理）**不可以**放進 `content/`（會被打包進公開的 `index.html`）。它放在使用者的私人 GitHub repo，結構相同：`content/<書>/theme.json`、`content/<書>/uNNN.json`，音檔放 `audio/<名稱>.m4a`（或 mp3、wav…）。

- 使用者在網站的「🔐 私人課程包」頁（`#/pack`）輸入 repo 與 fine-grained 唯讀 token，`src/pack.js` 透過 GitHub API 下載，內容存在 localStorage（`bobo-pack-v1`、設定 `bobo-pack-cfg`），音檔點了才下載並存在 IndexedDB。repo 是公開的會拒絕下載。
- 規則同 5.1、5.2，差別：影片、頻道、官方資料的 `url` 可以省略；單元可以跳號（`n` 不必從 1 連續，但 `id` 仍等於 `u` + idBase + n）；`id`、`idBase` 不能和內建的書重複。
- 檢查：`python3 build.py --check-pack ../nlp-course-pack`（只檢查、不打包）。
- 已有私人書使用 `idBase: 200`，內建的書不要再用 200。

## 6. 新增單元的標準步驟（照做，不要跳）

1. 讀本文件與 `NOTES.md`；任選一個現有單元（例如 `content/latex/u11.json`）當格式範本。要加在哪一本書，就放進那本書的資料夾。
2. 查官方文件，確認要寫的語法（見第 5 節「內容正確性」）。
3. 新增 `content/<主題>/u{idBase+N+1}.json`：`n` 接續該書現有最大編號，`id` = `u` + (idBase + n)。
4. 選實作元件（見第 7 節）：能用現成的 `sort` 就用資料驅動；否則在 `src/labs.js` 新增 `Labs.<新type>`。
5. （選用）想要卡片示意圖，在 `src/viz.js` 加 `Viz['u{N}:{卡片索引}'] = () => …`。
6. 執行 `python3 build.py`，必須顯示 `built index.html`，且新單元沒有 `✗`、沒有新的 `⚠`。
7. 開瀏覽器實測新單元：四張卡片都能翻、5 題都能作答、實作能做出「完成」（用對的答案與錯的答案各試一次）、手機寬度無橫向捲動、主控台沒有錯誤。
8. 更新 `NOTES.md`（做了什麼、下次從哪開始）。
9. 一個單元一個 commit，訊息用中文，例如「新增第 12 單元：TikZ 繪圖」。

新增單元**不需要**改 `app.js`：地圖、徽章、進度、成就頁、雲端同步都是依資料自動長出來的（單元總數會自動更新）。

## 6.5 新增一本書（一個新主題）的標準步驟

1. 先向使用者確認：主題、**內容來源**（影片網址 + 官方文件網址）、單元數量。**沒有來源資料不要動手寫內容**；若看不到影片內容（例如 YouTube 打不開），請使用者提供標題、說明欄、逐字稿或重點。
   - 拿到逐字稿後：先依影片的段落切成單元（一支長影片可以拆成多個單元，每個單元 4 張卡片、5 題、1 個實作）；用自己的話整理，不複製逐字稿；逐一查證影片中可疑的說法（見第 5 節「內容正確性」）；影片的正式標題若不知道，不要編造，請使用者提供。
2. 建立 `content/<新主題>/theme.json`（格式見 5.1），`idBase` 取下一個沒用過的 100 的倍數，`order` 接續。
3. 依第 6 節逐一新增單元。每個單元的 `video` 指向對應的影片索引；影片沒講、取自官方文件的卡片設 `"sup": true`。
4. 實作元件優先用資料驅動的 `sort`；需要新互動才在 `src/labs.js` 加 `Labs.<type>`（所有書共用）。
5. `python3 build.py`，再實測：書架出現新書、地圖頁、每個單元的三個分頁、成就頁出現新書區塊、關於頁列出新來源。**同時確認 LaTeX 那本沒有被影響**（進度、單元頁都正常）。
6. 更新本文件第 1 節的書目清單與 `NOTES.md`。

地圖、書架、徽章、成就頁、關於頁、雲端同步都是依 `theme.json` 與單元資料自動長出來的，**新增一本書不需要改 `app.js`**。

## 7. 實作元件（`lab.type`）

| type | 內容 | 資料欄位 |
|---|---|---|
| `sort` | 把打亂的程式行排成正確順序（**可重用**） | `lines`（打亂的行）、`answer`（正確順序，需與 lines 是同一組行）、`hint`（排錯時的提示）、`task`、`ok`（選填：完成時顯示的文字，預設「順序正確，可以編譯了！」，非 LaTeX 的主題請改寫，例如 SQL 用「這段 SQL 可以執行了」） |
| `compile` | 補完中文設定、選編譯器（u2 專用） | `task` |
| `layout` / `cover` / `lists` / `float` / `table` / `math` / `cite` / `pageno` | 各單元專用的互動模擬（u3–u10） | `task` |

- 新增類型：在 `src/labs.js` 加 `Labs.<type> = (root, u, api) => {…}`；`root` 是要渲染的容器，`u` 是單元資料，完成時呼叫 `api.done()`，要小博說話呼叫 `api.say(文字, 表情)`。`build.py` 會檢查 `lab.type` 是否存在。
- `sort` 支援**拖曳排序**（每行左側 ⠿ 把手，滑鼠與觸控皆可）與 ↑↓ 按鈕（給鍵盤使用）。修改時兩種操作都要保留。
- 這些是**簡化模擬**，頁面底部的提醒文字由各書 `theme.json` 的 `labNote` 決定（例如「真正的編譯結果請到 Overleaf 確認」），不要把它寫成真的編譯器或執行環境。

## 8. 不能做的事

- ❌ 手動編輯 `index.html`（下次打包會被覆蓋）。
- ❌ 修改、重新編號、刪除既有單元的 `id`：使用者的進度（`localStorage` 的 `bobo-lab-v1`）與雲端資料都以 id 為鍵。
- ❌ 更動 `src/config.js`、`backend/Code.gs` 的設定值與金鑰，除非使用者明確要求。
- ❌ 新增色彩變數、外部套件、框架、追蹤碼。
- ❌ 寫沒有依據的 LaTeX 說法；❌ 複製影片逐字稿或官方文件大段原文（用自己的話整理並附連結）。
- ❌ 在一次修改裡順手重構不相關的程式；要重構先說明理由。
- ❌ 讓 `sw.js` 改成「快取優先」（會讓使用者卡在舊版）；❌ 讓它攔截雲端帳號（Apps Script）的請求。
- ❌ 刪檔、強制推送（`git push --force`）、改寫歷史。
- ❌ 把私人課程包的內容、token 或音檔放進這個 repo（包括測試用的副本）。

## 9. 已知限制與待辦（動手前先知道）

1. 單元 id 受後端格式限制（`u` + 1–3 位數字），因此全站最多 9 本書（`idBase` 0–800）、每本最多 99 個單元。要突破需同時改 `src/account.js` 與 `backend/Code.gs`（使用者要重新部署），請先討論。
2. 舊單元 u1、u3–u10 的單選題答案幾乎都在 A（程式沒有洗牌選項）。建議之後補上「載入時隨機排列選項並重新對應 answer」，或手動分散。`build.py` 會對這些單元顯示 ⚠。
3. 題目一律內建在 `content/`。`Code.gs` 仍保留讀取試算表 `questions` 分頁的選配功能（沒有這個分頁就自動用內建題目），但專案已不附範本檔，也不要為新單元去維護雲端題庫。
4. 新增單元會讓該書「全部單元徽章」的門檻提高：先前已集滿徽章的使用者，需要補完新單元才會再次拿到那本書的「得意門生」稱號。
5. 實作元件（`Labs.*`）除 `sort` 外都是各單元專用的 LaTeX 模擬；非 LaTeX 的書請優先用 `sort`（「網頁 & 開發」全部用 `sort`），需要新互動時再新增元件。
6. 「網頁 & 開發」目前的 `theme.json` 影片標題是描述性的暫定文字，需要換成 YouTube 上的正式標題。

### 介面慣例
- 「🏅 我的成就」每本書用 `<details class="tsect">` 呈現，**預設收合**；新增書不用改，會自動出現。
- 書架 `.grid` 裡的卡片不要加上邊距（`.card + .card` 的間距在 `.grid` 內已被覆蓋），否則同一排高度會不一致。

## 10. 做完要

回報時簡短列出：
1. 改了哪些檔案（路徑）；
2. `python3 build.py` 的輸出（是否有 ⚠）；
3. 實測結果（見第 6 節第 7 點）；
4. 需要使用者決定或確認的事。

並更新 `NOTES.md`。
