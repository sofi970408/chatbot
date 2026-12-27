# 聊聊 AI

一個使用原生 HTML、CSS、JavaScript 製作的繁體中文靜態 AI 聊天網站。無需建置工具或伺服器程式，可部署在 GitHub Pages。

## 功能

- 使用 [OpenRouter Chat Completions API](https://openrouter.ai/docs/quickstart) 取得串流 AI 回覆
- 預設使用 `openrouter/free`，也可自行指定 OpenRouter 模型 ID
- 多個對話、對話紀錄儲存在目前瀏覽器、刪除對話、複製回覆
- 可停止生成、重試失敗的請求、手機與桌面版版面
- API 金鑰只保留在目前分頁記憶體中，不寫入程式碼或本機儲存空間

## 使用方式

1. 開啟 `index.html`，或將本儲存庫部署到 GitHub Pages。
2. 到 [OpenRouter 金鑰頁面](https://openrouter.ai/settings/keys) 建立自己的金鑰，建議設定額度上限。
3. 點選「設定與 API 金鑰」，貼上金鑰後即可傳送訊息。

瀏覽器會直接將請求送往 OpenRouter。請使用自己的金鑰，且不要將金鑰寫入原始碼、提交至 GitHub，或在共用裝置上使用。重新整理頁面後必須重新輸入金鑰。對話紀錄儲存在瀏覽器 `localStorage`，清除網站資料會一併刪除。

## GitHub Pages

在儲存庫的 **Settings → Pages**，選擇 **Deploy from a branch**，來源選 `main` 與 `/ (root)`，即可直接發佈。所有網站檔案位於儲存庫根目錄。

## 本機預覽

直接開啟 `index.html` 即可；若瀏覽器對 `file://` 限制較嚴，請用任意靜態檔案伺服器開啟，例如 `python -m http.server 8000`，再前往 `http://localhost:8000`。

此網站沒有後端。若要提供所有訪客共用的 API 額度，需要另外建立受保護的後端代理與使用量限制。
