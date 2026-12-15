# 《Carnage Heart》繁體中文復刻版 — 跨對話開發交接文件（v3.0 → 下一版）

> 本文件提供給新對話串的開發代理快速掌握專案全貌、環境慣例與後續演進方向。

---

## 一、專案與線上發行資訊
- **GitHub Repository**：`facade02-our-our/carnage-heart-remake`
- **目前最新開發分支**：`feat/v3-parts-chips-3d-evolution`（基於 `feat/v2-3d-visual-upgrade` 完整演進）
- **線上直玩網址（GitHub Pages）**：`https://facade02-our-our.github.io/carnage-heart-remake/`（由 `gh-pages` 分支根目錄 `index.html` + `.nojekyll` 提供）
- **最新發行版**：`v3.0.0`（離線單檔版存於 `releases/carnage-heart-v3-offline.html` 與 `docs/index.html`）
- **使用者目標環境**：Windows 一般筆電／內顯桌機（**極度重視輕量、低記憶體佔用與 60 FPS 流暢度，且支援免安裝單檔離線遊玩或網頁直開**）。

---

## 二、核心技術架構與關鍵開發守則（務必遵守）

1. **零外部依賴架構（Zero-Dependency Modular TypeScript）**
   - 雲端開發沙盒預設無法存取 `registry.npmjs.org`，因此本專案刻意**不依賴任何 `node_modules`**。
   - 使用 **Node.js 22+ 內建 TypeScript 引擎**（`node --test` + `module.stripTypeScriptTypes`）：
     - 相對匯入路徑必須保留 `.ts` 副檔名（例如 `import { ... } from '../types.ts'`），型別匯入一律使用 `import type`。
     - **執行自動化測試**：`npm test`（目前 **10/10 測試全數通過**，涵蓋 36 顆晶片、靜態健檢器含硬體不符警告、8 套範本、副程式/旗標、狙擊雷射／光束刃破盾／護盾／EMP／ECM／越牆迫擊砲、3v3 確定性模擬、15 據點拓樸、大戰略經濟循環與 5 堂教學解答驗收）。
     - **單檔離線打包**：`npm run build:offline`（透過 `scripts/build-offline.mjs` 將 26 個 TS 模組＋CSS 打包為 `dist-offline/carnage-heart.html`，約 **421 KB**，內建 `vm.Script` 語法驗證）。
   - **重要打包注意事項**：`scripts/build-offline.mjs` 將所有模組 strip 後包進同一個頂層 IIFE，因此新增檔案時請避免與其他模組使用重複的頂層 `const` / `function` 名稱。
   - **存檔與藍圖相容守則**：`OkeModelBlueprint` 新增的 `auxModule`、`armorType` 等欄位皆維持可選並提供預設回退值（`'none'` / `'standard'`），100% 相容 v1/v2 既有 `LocalStorage` 戰役存檔與舊 AI 藍圖。

2. **GitHub 推送與發佈慣例**
   - 沙盒策略禁止直接 `git push` 到 `main`（會回傳 HTTP 403），請一律在 feature 分支開發並推送。
   - **更新線上直玩版（GitHub Pages）流程**：
     ```bash
     npm test && npm run build:offline
     cp dist-offline/carnage-heart.html docs/index.html
     # 更新 gh-pages 分支（切至 gh-pages、更新 index.html 並 push -f origin gh-pages，最後切回開發分支）
     ```

---

## 三、目前已完成系統（v3.0 現況）

| 模組路徑 | 功能說明 |
| :--- | :--- |
| `src/core/types.ts`, `prng.ts` | 嚴格型別定義、3 階 CPU 規格、Mulberry32 確定性亂數、v3.0 武器／特裝模組／裝甲／3D 特效型別 |
| `src/core/chips/catalog.ts` | 全 **36 顆繁體中文晶片**（新增 `SCAN_COVER`、`SCAN_STATUS`、`FIRE_LASER`、`MELEE_SLASH`、`FIRE_EMP`、`FIRE_MORTAR`、`TOGGLE_SHIELD`、`ACTIVATE_ECM`，並擴充 `SELF_STAT`/`ENEMY_STAT` 支援護盾與干擾狀態） |
| `src/core/chips/vm.ts` | 晶片虛擬機（主盤＋副程式 A/B＋旗標 `F1~F4`＋3v3 集火策略＋電戰／掩體／護盾即時感測） |
| `src/core/chips/linter.ts` | AI 靜態健檢器（斷線、超界、孤立晶片、CPU 未解鎖副程式、無條件迴圈、**硬體裝備不符即時警告 `HARDWARE_MISMATCH`**） |
| `src/core/chips/presets.ts` | **8 套零健檢錯誤範本**（含 v3.0 狙擊神盾、光束刺客、曲射電戰與繁中區塊註解） |
| `src/core/battle/` | 5 種 OKE 底盤 × **5 種主武**（機槍／散彈／電漿／狙擊雷射／光束刃）× **5 種副武**（無／輕飛彈／雙聯飛彈／EMP彈／曲射迫擊砲）× **5 種輔助模組**（無／能量護盾／ECM干擾／液冷散熱／高出力爐）× **3 種裝甲調校**（標準／輕複合／耐熱反應甲），60Hz 確定性 3v3 物理引擎 |
| `src/core/campaign/` | 木星三大衛星 15 據點拓樸、經濟量產、維修、小隊調度、免費演習／實戰／極速演算與 LocalStorage 自動無痛升級 |
| `src/core/tutorial/lessons.ts` | 5 堂繁中互動實戰學院課程（含練習起手盤、參考解答與過關紀錄） |
| `src/render/renderer3d.ts`, `battleCanvas.ts`, `battleView.ts` | **v3.0 低多邊形 3D 渲染器**：3D 機體隨零件即時換裝、木星三大衛星專屬地貌（歐羅巴冰原星空／艾歐火山熔爐／蓋尼米德巨型木星環）、雷射光束／光束刃刀光／越牆迫擊砲弧線與著彈圈／能量護盾光罩／EMP與ECM衝擊波／砲口火光／受擊閃白／推力尾焰／殘骸冒煙／戰場擊殺播報／點擊機甲切換追尾／高畫質與輕量60FPS切換＋**改裝廠可拖曳 3D 實裝展示台** |
| `src/render/soundSynth.ts` | 零音檔 Web Audio 輕量程序合成音效（含雷射／光束刃／EMP／迫擊砲／ECM 專屬合成音） |
| `src/ui/` | 四大主分頁（木星大戰略／機體改裝廠含 3D 實裝預覽／晶片實驗室＆3D 靶場含 6 支敵方流派／實戰學院）、三套戰術主題 |

---

## 四、後續建議演進 Backlog（v3.1+ 候選方向）

1. **新底盤與進階機構**
   - 反重力飛行底盤（幽靈 Mirage-A）與雙肩重砲重雙足（泰坦 Colossus-H）＋專屬 3D 模型
2. **大戰略深度進化（Campaign 2.0）**
   - 敵軍主動反攻 AI、小隊自由拆併與單機跨隊調換、科技樹研發解鎖、戰役存檔完整 JSON 匯出／匯入
3. **社群對決與 AI 跑分神器（Lab & PvP 2.0）**
   - 匯入朋友 AI 藍圖當成 3v3 敵方對手 PK
   - 百場勝率跑分模擬器（`<1 秒` 跑 30～50 個種子並一鍵重播敗場）
   - 晶片盤框選區塊複製貼上
4. **OKE 競技場錦標賽模式（Arena Tournament）**
   - 8 隊風格迥異流派循環／淘汰賽與積分排行。
