# Carnage Heart 繁體中文復刻版

經典 PS1 戰術 AI 編程遊戲《Carnage Heart》的現代繁體中文輕量 2D 復刻專案，專為一般／內顯 Windows 筆電與桌機最佳化。

## 專案特色
- **極輕量、零依賴**：純 TypeScript 模組架構 + 原生 HTML5 Canvas 2D，無 WebGL／3D 負擔，低配電腦亦能穩跑 60 FPS。
- **全繁體中文 28 顆核心晶片**：支援 3 階 CPU 規格（`8×6` / `10×8+副A` / `12×10+雙副程式`）、副程式 A/B、記憶體旗標 `F1~F4`、3v3 隊友協同與 AI 靜態健檢器（Linter）。
- **100% 確定性物理模擬引擎**：內建 Mulberry32 種子亂數與 60Hz 固定物理步長，同時支援即時除錯觀戰、戰局重播與大戰略背景極速真實演算。
- **Windows 單檔離線暢玩**：使用 Node 22 內建 TypeScript 引擎一鍵打包成單一離線 HTML（`dist-offline/carnage-heart.html`），不需安裝任何後端或框架，雙擊瀏覽器即可遊玩。

## 開發與建置指令（需 Node.js >= 22.18，零 `npm install` 依賴）
```bash
npm test              # 執行 Node 22 原生 TypeScript 單元與 3v3 確定性測試
npm run build:offline # 編譯打包單檔離線版 -> dist-offline/carnage-heart.html
```

## 開發里程碑
- [x] **M1**：正式模組化 TypeScript 專案、28 顆晶片 VM、靜態健檢器、5 種底盤、3v3 確定性戰鬥引擎、單元測試與單檔離線打包管線
- [x] **M2**：正式版晶片實驗室（主盤＋副程式分頁＋復原重做＋健檢高亮）與 3v3 離屏快取 Canvas 2D 模擬靶場
- [x] **M3**：OKE 機體改裝廠（底盤／武器／CPU 造價平衡）與 5 關繁中互動教學
- [x] **M4**：木星三大衛星 15 據點大戰略模式（經濟、量產、3 機小隊、敵軍 AI、自動存檔）
- [x] **M5**：Web Audio 輕量合成音效、低配省電最佳化與單檔離線發行版（276.5 KB）
- [x] **v2.0（3D 視覺與晶片可讀性大升級）**：零依賴低多邊形 3D 機甲戰場渲染器（5 種動態 3D 機體、高低立體掩體、3D 跳躍／飛彈弧線、斜視／追尾／低角／2D 自由切換）、SVG 動態訊號連線、區塊註解標籤與三套戰術主題（324.9 KB）

## 設計文件
- [架構與大戰略設計藍圖](docs/ARCHITECTURE.md)
- [分階段開發路線圖](docs/ROADMAP.md)
- [Phase 1 單頁原型](docs/prototype.html)
