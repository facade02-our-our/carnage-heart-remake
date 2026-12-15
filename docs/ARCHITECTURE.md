# 《Carnage Heart》繁體中文正式版 — 系統架構與大戰略設計藍圖

> 本文件為工作區專案版本，與對話中呈現的設計藍圖同步。
> 針對 Windows 一般筆電／內顯桌機設計，採用 **Vite + TypeScript + React 19 + 原生 Canvas 2D** 極輕量架構。

## 一、核心技術與效能指標
- **前端建置**：Vite + TypeScript (Strict) + React 19 + 原生 Canvas 2D（無 WebGL / 無 3D 引擎）
- **離線遊玩**：支援標準 `dist/` 靜態建置與單檔離線打包（`vite-plugin-singlefile`），Windows 雙擊即可開玩
- **效能預算**：
  - 邏輯引擎：60Hz 固定物理步長 + 10Hz AI 求值（單幀 `< 1ms`）
  - 畫面渲染：離屏地形快取 + 60FPS 動態渲染（單幀 `< 2.5ms`），UI 遙測降頻至 10Hz 更新
  - 記憶體佔用：`< 80 MB`，背景／靜態畫面零空轉省電

## 二、目錄架構規劃
- `src/core/`：純 TypeScript 引擎（零 DOM 依賴，支援確定性 Mulberry32 PRNG、Vitest 測試與極速背景演算）
  - `chips/`：28 顆晶片目錄、VM（主盤 + 副程式 A/B + 旗標 F1~F4）、靜態健檢器 (Linter)、內建範本與敵軍 AI
  - `battle/`：5 種 OKE 底盤、武器與彈道物理、3v3 戰鬥狀態機、據點地形庫
  - `campaign/`：木星三大衛星（歐羅巴／艾歐／蓋尼米德）15 據點拓樸、經濟與工廠排程、敵軍戰略 AI
- `src/render/`：離屏快取 Canvas 2D 渲染器 + Web Audio 輕量合成音效
- `src/ui/`：React 介面（戰略地圖 / 機體改裝廠 / 晶片實驗室 / 模擬靶場）

## 三、晶片擴充規劃（共 28 顆）
在 Phase 1 原型 17 顆基礎上，新增 11 顆關鍵晶片：
1. 流程與記憶：`CALL_SUB`（副程式 A/B）、`FLAG_SET`、`FLAG_CHECK`
2. 3v3 協同與目標：`TARGET_LOCK`、`SCAN_ALLY`、`ALLY_STAT`
3. 進階偵測：`CHECK_LOS`（視線遮擋）、`ENEMY_STAT`（敵方血量／過熱）
4. 進階動作與武裝：`JUMP_JET`（越障跳躍）、`FIRE_SHOTGUN`（近距散彈）、`COOL_VENT`（主動排熱）

## 四、OKE 底盤與大戰略模式
- **5 種底盤**：影隼（輕雙足 `800 Cr`）、先鋒（中雙足 `1,200 Cr`）、獵犬（氣墊 `1,350 Cr`）、鐵蜘蛛（四足 `1,650 Cr`）、堡壘（履帶超重 `1,900 Cr`）。
- **精煉戰役**：3 大木星衛星 × 5 據點（共 15 據點），每回合 4 步驟（結算補給 → 整軍量產 → 調度進軍 → 3v3 據點實戰或極速真實演算）。

## 五、實作里程碑
- **M1**：Vite + TypeScript 專案骨架、純 TS 模擬引擎、28 顆晶片 VM、Linter 與 Vitest 測試
- **M2**：晶片實驗室（主盤＋副程式＋Undo/Redo＋健檢）與 3v3 Canvas 2D 模擬靶場
- **M3**：OKE 機體改裝廠、藍圖庫、JSON 匯出入與 5 關互動教學
- **M4**：木星衛星大戰略模式（星圖、產線、3 機小隊、敵軍 AI、自動存檔）
- **M5**：Windows 低配效能調優、Web Audio 輕量音效與單檔離線打包發佈
