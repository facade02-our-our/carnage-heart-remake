# 《Carnage Heart》繁體中文復刻版 — 跨對話開發交接文件（v2.0 → v2.1+）

> 本文件提供給新對話串的開發代理快速掌握專案全貌、環境慣例與後續演進方向。

---

## 一、專案與線上發行資訊
- **GitHub Repository**：`facade02-our-our/carnage-heart-remake`
- **目前最新開發分支**：`feat/v2-3d-visual-upgrade`（所有 v1.0 + v2.0 最新程式碼皆在此分支）
- **線上直玩網址（GitHub Pages）**：`https://facade02-our-our.github.io/carnage-heart-remake/`（由 `gh-pages` 分支根目錄 `index.html` + `.nojekyll` 提供）
- **最新發行版**：`v2.0.0`（離線單檔版亦存於 `releases/carnage-heart-v2-3d-offline.html`）
- **使用者目標環境**：Windows 一般筆電／內顯桌機（**極度重視輕量、低記憶體佔用與 60 FPS 流暢度，且支援免安裝單檔離線遊玩或網頁直開**）。

---

## 二、核心技術架構與關鍵開發守則（務必遵守）

1. **零外部依賴架構（Zero-Dependency Modular TypeScript）**
   - 雲端開發沙盒預設無法存取 `registry.npmjs.org`，因此本專案刻意**不依賴任何 `node_modules`**。
   - 使用 **Node.js 22+ 內建 TypeScript 引擎**（`node --test` + `module.stripTypeScriptTypes`）：
     - 相對匯入路徑必須保留 `.ts` 副檔名（例如 `import { ... } from '../types.ts'`），型別匯入一律使用 `import type`。
     - **執行自動化測試**：`npm test`（目前 **9/9 測試全數通過**，涵蓋 28 顆晶片、靜態健檢器、副程式/旗標、3v3 確定性模擬、15 據點拓樸、大戰略經濟/演習/佔領循環與 5 堂教學解答驗收）。
     - **單檔離線打包**：`npm run build:offline`（透過 `scripts/build-offline.mjs` 將 26 個 TS 模組＋CSS 打包為 `dist-offline/carnage-heart.html`，目前僅 **324.9 KB**，內建 `vm.Script` 語法驗證）。
   - **重要打包注意事項**：`scripts/build-offline.mjs` 目前將所有模組 strip 後包進同一個頂層 IIFE，因此新增檔案時請避免與其他模組使用重複的頂層 `const` / `function` 名稱（或可優先把 `build-offline.mjs` 升級成模組作用域隔離版）。

2. **GitHub 推送與發佈慣例**
   - 沙盒策略禁止直接 `git push` 到 `main`（會回傳 HTTP 403），請一律在 feature 分支開發並推送（例如從 `feat/v2-3d-visual-upgrade` 切新分支，或繼續推新 feature 分支）。
   - 上傳 GitHub Release 附件時 `uploads.github.com` 會被沙盒 DNS 擋下；替代方案是將編譯後的離線檔存入 `releases/` 推上分支，並用 `gh release create <tag> --notes "..."` 指向該檔。
   - **更新線上直玩版（GitHub Pages）流程**：
     ```bash
     npm test && npm run build:offline
     cp dist-offline/carnage-heart.html docs/index.html
     # 更新 gh-pages 分支（切至 gh-pages、更新 index.html 並 push -f origin gh-pages，最後切回開發分支）
     ```

---

## 三、目前已完成系統（v2.0 現況）

| 模組路徑 | 功能說明 |
| :--- | :--- |
| `src/core/types.ts`, `prng.ts` | 嚴格型別定義、3 階 CPU 規格（`8×6` / `10×8+副A` / `12×10+副A/B`）、Mulberry32 確定性亂數 |
| `src/core/chips/catalog.ts` | 全 **28 顆繁體中文晶片**（含完整白話說明與實戰建議） |
| `src/core/chips/vm.ts` | 晶片虛擬機（主盤＋副程式 A/B＋旗標 `F1~F4`＋3v3 集火策略＋隊友感測＋視線檢查） |
| `src/core/chips/linter.ts` | AI 靜態健檢器（斷線、超界、孤立晶片、CPU 未解鎖副程式、無條件迴圈） |
| `src/core/chips/presets.ts` | 5 套零健檢錯誤範本（含預設繁中區塊註解） |
| `src/core/battle/` | 5 種 OKE 底盤（影隼/先鋒/獵犬/鐵蜘蛛/堡壘）、主副武器經濟、4 座高低掩體戰場、60Hz 確定性 3v3 物理引擎與 `<150ms` 極速演算 `autoResolveBattle` |
| `src/core/campaign/` | 木星三大衛星（歐羅巴／艾歐／蓋尼米德）15 據點拓樸、經濟量產、維修、小隊調度、免費演習／實戰／極速演算與 LocalStorage 自動存檔 |
| `src/core/tutorial/lessons.ts` | 5 堂繁中互動實戰學院課程（含練習起手盤、參考解答與過關紀錄） |
| `src/render/renderer3d.ts`, `battleCanvas.ts`, `battleView.ts` | **零依賴低多邊形 3D 戰場渲染器**（5 種立體動態機甲、3D 跳躍與飛彈弧線、斜視／追尾／低角／2D 俯視即時切換、滑鼠拖曳旋轉與螢幕微震）＋離屏快取 2D 渲染器 |
| `src/render/soundSynth.ts` | 零音檔 Web Audio 輕量程序合成音效 |
| `src/ui/` | 四大主分頁（木星大戰略／機體改裝廠／晶片實驗室＆3D靶場／實戰學院）、SVG 動態訊號連線、區塊註解標籤、三套戰術主題（深藍／復古雷達綠／工程淺色） |

---

## 四、後續建議演進 Backlog（v2.1 / v3.0 候選方向）

1. **大戰略深度進化（Campaign 2.0）**
   - 敵軍主動反攻 AI（會進攻我方防守薄弱的邊界據點，強化守家量產機的戰略價值）
   - 小隊自由拆併、單機跨小隊調換、過時機體報廢換錢
   - 科技樹研發解鎖系統（透過攻佔衛星或投入軍費解鎖高階底盤／武裝／CPU）
   - 戰役存檔完整 JSON 匯出／匯入（跨裝置同步進度）
2. **玩家社群互動與 AI 調校神器（Lab & PvP 2.0）**
   - **匯入朋友 AI 藍圖當成 3v3 敵方對手 PK**（直接跟朋友寫的 OKE 在 3D 戰場實戰對決！）
   - **百場勝率跑分模擬器**（利用 `autoResolveBattle` 在 `<1 秒` 內跑 30～50 個不同種子，統計勝率並支援「一鍵重播敗場」）
   - 晶片盤框選區塊複製貼上
3. **戰鬥機制與 3D 表現深化**
   - 環境地形效果（艾歐火山高熱區散熱減緩、歐羅巴冰面低摩擦滑行、可破壞掩體）
   - 新武器與晶片：近戰光束刃、EMP 電磁干擾彈（強制提升敵方熱量）、集火信標
   - 3D 視覺細節再強化（彈道砲口火光、殘骸冒煙粒子、3D 戰場環境背景物件、低配畫質切換開關）
4. **OKE 競技場錦標賽模式（Arena Tournament）**
   - 8 隊風格迥異流派（全輕裝狼群、重甲堡壘、飛彈海、跳躍散彈刺客等）循環／淘汰賽與積分排行。
