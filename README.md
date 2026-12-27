# 聊聊 AI

繁體中文 AI 聊天網站。前端是原生 HTML、CSS 和 JavaScript；`functions/api/chat.js` 是 Cloudflare Pages Function，負責從伺服器讀取私密變數並轉送串流回覆。原始碼位於 [sofi970408/chatbot](https://github.com/sofi970408/chatbot)。

## 功能

- 串流 AI 回覆、停止生成、錯誤重試與複製回覆
- 多個對話與瀏覽器本機對話紀錄
- 桌面及手機版介面
- OpenRouter 金鑰只存在 Cloudflare Pages 的私密變數，不出現在前端程式碼或 GitHub 儲存庫
- 網站存取密碼保護 API 代理；瀏覽器只在目前分頁記憶體保留此密碼

## 部署到 Cloudflare Pages

1. 在 Cloudflare **Workers & Pages** 建立 Pages 專案，選擇 **Import an existing Git repository**，連結 `sofi970408/chatbot`。
2. 選擇 `main` 作為正式分支。Framework preset 選 **None**，Build command 填 `npm run build`，Build output directory 填 `dist`。
3. 在專案 **Settings → Variables and Secrets**，為 **Production** 新增兩個 **Secret**：
   - `OPENROUTER_API_KEY`：從個人保險庫貼入既有 OpenRouter 金鑰。不要填在前端程式、一般環境變數或 GitHub Actions 設定檔。
   - `CHAT_ACCESS_TOKEN`：另設一組至少 32 個字元的高強度隨機密碼，供網站登入對話使用。請存入密碼管理器，不要提交到 GitHub。
4. 重新部署正式版，使私密變數生效。開啟 Cloudflare Pages 網址，輸入 `CHAT_ACCESS_TOKEN`，即可聊天。

可選擇設定 `OPENROUTER_MODEL`，預設為 `openrouter/free`。建議在 OpenRouter 為金鑰設定使用額度上限。部署前請確認兩個 Secret 均已設定；缺少其中一個時，代理會拒絕請求。

Cloudflare Pages 的 [Functions 文件](https://developers.cloudflare.com/pages/functions/get-started/)與[私密變數文件](https://developers.cloudflare.com/pages/functions/bindings/)說明了此部署方式。GitHub Pages 只能顯示靜態前端，無法執行 `/api/chat`，因此完整聊天功能需使用 Cloudflare Pages。

直接以 `file:///.../index.html` 開啟時也只會顯示前端，聊天請求會失敗；請使用部署後的 Cloudflare Pages 網址。

## 開發與檢查

```bash
npm test
npm run build
```

`npm run build` 會將靜態檔案複製到 `dist/`；Cloudflare Pages 會從專案根目錄的 `functions/` 辨識 API 代理。正式金鑰不需要放在本機，也不需要加入測試。

## 安全提醒

公開儲存庫中的程式碼不含 OpenRouter 金鑰。網站存取密碼是呼叫代理的憑證，請勿公開分享；若懷疑外洩，請在 Cloudflare 更換 `CHAT_ACCESS_TOKEN`。代理只接受同來源的 JSON POST 請求，限制請求大小和訊息格式。對話紀錄僅存在使用者的瀏覽器，但訊息會傳送到 OpenRouter 及其模型提供者以產生回覆。
