(() => {
  'use strict';

  const STORAGE_KEY = 'liaoliao-ai-chats-v1';
  const MODEL_KEY = 'liaoliao-ai-model-v1';
  const API_URL = 'https://openrouter.ai/api/v1/chat/completions';
  const DEFAULT_MODEL = 'openrouter/free';
  const $ = (selector) => document.querySelector(selector);
  const els = {
    sidebar: $('#sidebar'), mobileScrim: $('#mobileScrim'), openSidebar: $('#openSidebar'),
    chatList: $('#chatList'), welcome: $('#welcome'), messages: $('#messages'),
    stage: $('#chatStage'), form: $('#composerForm'), input: $('#promptInput'),
    send: $('#sendButton'), stop: $('#stopButton'), dialog: $('#settingsDialog'),
    settingsForm: $('#settingsForm'), keyInput: $('#apiKeyInput'), modelInput: $('#modelInput'),
    modelLabel: $('#modelLabel'), toast: $('#toast')
  };

  const state = {
    chats: loadChats(),
    currentId: null,
    apiKey: '',
    model: localStorage.getItem(MODEL_KEY) || DEFAULT_MODEL,
    active: null,
    sendAfterSettings: false
  };
  state.currentId = state.chats[0]?.id || null;
  els.modelInput.value = state.model;
  updateModelLabel();
  render();

  function id() {
    return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function loadChats() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(value)) return [];
      return value.filter(chat => chat && typeof chat.id === 'string' && Array.isArray(chat.messages))
        .map(chat => ({
          id: chat.id,
          title: typeof chat.title === 'string' ? chat.title.slice(0, 80) : '新對話',
          updatedAt: Number(chat.updatedAt) || Date.now(),
          messages: chat.messages.filter(message => message && ['user', 'assistant'].includes(message.role) && typeof message.content === 'string')
            .map(message => ({ id: String(message.id || id()), role: message.role, content: message.content.slice(0, 40000), status: message.status === 'error' ? 'error' : 'done', createdAt: Number(message.createdAt) || Date.now() }))
        })).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100);
    } catch { return []; }
  }

  function saveChats() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.chats)); }
    catch { showToast('儲存空間不足，這段對話可能無法保留。'); }
  }

  function currentChat() { return state.chats.find(chat => chat.id === state.currentId); }
  function getChat(chatId) { return state.chats.find(chat => chat.id === chatId); }

  function render() {
    renderChatList();
    renderMessages();
    updateComposer();
  }

  function renderChatList() {
    els.chatList.replaceChildren();
    state.chats.sort((a, b) => b.updatedAt - a.updatedAt);
    for (const chat of state.chats) {
      const row = document.createElement('div');
      row.className = `chat-item${chat.id === state.currentId ? ' active' : ''}`;
      const select = document.createElement('button');
      select.className = 'chat-select';
      select.type = 'button';
      select.title = chat.title;
      select.setAttribute('aria-label', `開啟對話：${chat.title}`);
      const icon = document.createElement('span');
      icon.className = 'chat-item-icon'; icon.setAttribute('aria-hidden', 'true'); icon.textContent = '▤';
      const title = document.createElement('span');
      title.className = 'chat-item-title'; title.textContent = chat.title;
      select.append(icon, title);
      select.addEventListener('click', () => {
        if (state.active) state.active.controller.abort();
        state.currentId = chat.id;
        closeSidebar(); render();
      });
      const remove = document.createElement('button');
      remove.className = 'delete-chat'; remove.type = 'button';
      remove.title = '刪除對話'; remove.setAttribute('aria-label', `刪除對話：${chat.title}`);
      remove.textContent = '✕';
      remove.addEventListener('click', () => deleteChat(chat.id));
      row.append(select, remove);
      els.chatList.append(row);
    }
  }

  function deleteChat(chatId) {
    if (state.active?.chatId === chatId) state.active.controller.abort();
    state.chats = state.chats.filter(chat => chat.id !== chatId);
    if (state.currentId === chatId) state.currentId = state.chats[0]?.id || null;
    saveChats(); render(); showToast('對話已刪除');
  }

  function renderMessages() {
    const chat = currentChat();
    const hasMessages = Boolean(chat?.messages.length);
    els.welcome.hidden = hasMessages;
    els.messages.hidden = !hasMessages;
    els.messages.replaceChildren();
    if (!hasMessages) return;
    for (const message of chat.messages) els.messages.append(createMessageElement(message));
    scrollToBottom();
  }

  function createMessageElement(message) {
    const item = document.createElement('article');
    item.className = `message ${message.role}`;
    item.dataset.messageId = message.id;
    const avatar = document.createElement('span');
    avatar.className = 'avatar'; avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = message.role === 'assistant' ? '✦' : '你';
    const body = document.createElement('div'); body.className = 'message-body';
    const meta = document.createElement('div'); meta.className = 'message-meta';
    const name = document.createElement('strong'); name.textContent = message.role === 'assistant' ? '聊聊 AI' : '你';
    const time = document.createElement('span');
    time.textContent = new Date(message.createdAt).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' });
    meta.append(name, time);
    const content = document.createElement('div'); content.className = 'message-text';
    if (message.status === 'error') content.classList.add('error-text');
    if (message.status === 'loading' && !message.content) {
      const typing = document.createElement('span'); typing.className = 'typing'; typing.setAttribute('aria-label', '正在思考');
      for (let i = 0; i < 3; i++) typing.append(document.createElement('i'));
      content.append(typing);
    } else content.textContent = message.content;
    body.append(meta, content);
    if (message.role === 'assistant' && message.status !== 'loading') {
      const tools = document.createElement('div'); tools.className = 'message-tools';
      const action = document.createElement('button'); action.className = 'copy-button'; action.type = 'button';
      if (message.status === 'error') {
        action.textContent = '↻ 重新嘗試';
        action.addEventListener('click', () => retryMessage(message.id));
      } else if (message.content) {
        action.textContent = '⧉ 複製內容';
        action.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(message.content); showToast('已複製內容'); }
          catch { showToast('複製失敗，請手動選取文字。'); }
        });
      }
      tools.append(action); body.append(tools);
    }
    item.append(avatar, body);
    return item;
  }

  function scrollToBottom() { requestAnimationFrame(() => { els.stage.scrollTop = els.stage.scrollHeight; }); }
  function resizeInput() { els.input.style.height = 'auto'; els.input.style.height = `${Math.min(els.input.scrollHeight, 170)}px`; }
  function updateComposer() {
    els.send.disabled = !els.input.value.trim() || Boolean(state.active);
    els.stop.hidden = !state.active;
  }
  function updateModelLabel() { els.modelLabel.textContent = state.model === DEFAULT_MODEL ? 'OpenRouter Free' : state.model; }

  function showToast(message) {
    els.toast.textContent = message; els.toast.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => els.toast.classList.remove('show'), 3500);
  }

  function openSettings(sendAfter = false) {
    state.sendAfterSettings = sendAfter;
    els.keyInput.value = state.apiKey;
    els.modelInput.value = state.model;
    els.dialog.showModal();
    els.keyInput.focus();
  }

  function closeSidebar() {
    els.sidebar.classList.remove('open');
    els.mobileScrim.hidden = true;
    els.openSidebar.setAttribute('aria-expanded', 'false');
  }

  function newChat() {
    if (state.active) state.active.controller.abort();
    state.currentId = null;
    els.input.value = ''; resizeInput(); closeSidebar(); render(); els.input.focus();
  }

  async function sendMessage() {
    const prompt = els.input.value.trim();
    if (!prompt || state.active) return;
    if (!state.apiKey) { openSettings(true); return; }
    let chat = currentChat();
    if (!chat) {
      chat = { id: id(), title: prompt.replace(/\s+/g, ' ').slice(0, 28), updatedAt: Date.now(), messages: [] };
      state.chats.unshift(chat); state.currentId = chat.id;
    }
    const userMessage = { id: id(), role: 'user', content: prompt, status: 'done', createdAt: Date.now() };
    chat.messages.push(userMessage); chat.updatedAt = Date.now();
    els.input.value = ''; resizeInput(); saveChats(); render();
    await requestReply(chat.id);
  }

  async function retryMessage(messageId) {
    if (state.active) return;
    if (!state.apiKey) { openSettings(false); return; }
    const chat = currentChat();
    if (!chat) return;
    chat.messages = chat.messages.filter(message => message.id !== messageId);
    saveChats(); render();
    await requestReply(chat.id);
  }

  async function requestReply(chatId) {
    const chat = getChat(chatId);
    if (!chat) return;
    const context = chat.messages.filter(message => message.status !== 'error' && message.content)
      .slice(-30).map(({ role, content }) => ({ role, content }));
    const reply = { id: id(), role: 'assistant', content: '', status: 'loading', createdAt: Date.now() };
    chat.messages.push(reply);
    const controller = new AbortController();
    state.active = { controller, chatId };
    render();
    try {
      const response = await fetch(API_URL, {
        method: 'POST', signal: controller.signal,
        headers: { 'Authorization': `Bearer ${state.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: state.model, messages: context, stream: true })
      });
      if (!response.ok) {
        let detail = '';
        try { const data = await response.json(); detail = data.error?.message || data.message || ''; } catch { /* no JSON error body */ }
        throw new Error(detail || `請求失敗（HTTP ${response.status}）`);
      }
      if (!response.body) throw new Error('瀏覽器無法讀取串流回應。');
      await readStream(response.body, delta => {
        reply.content += delta;
        if (state.currentId !== chatId) return;
        const node = [...els.messages.children].find(item => item.dataset.messageId === reply.id);
        const text = node?.querySelector('.message-text');
        if (text) text.textContent = reply.content;
        scrollToBottom();
      });
      if (!reply.content.trim()) throw new Error('模型沒有回傳文字，請再試一次。');
      reply.status = 'done';
    } catch (error) {
      if (error.name === 'AbortError') {
        reply.status = 'done';
        if (!reply.content) chat.messages = chat.messages.filter(message => message.id !== reply.id);
      } else {
        reply.status = 'error';
        reply.content = `連線失敗：${error.message || '未知錯誤'}\n請確認金鑰、模型與網路連線。`;
      }
    } finally {
      chat.updatedAt = Date.now();
      state.active = null; saveChats(); render();
    }
  }

  async function readStream(body, onDelta) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let done = false;
    try {
      while (!done) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || '';
        for (const event of events) {
          const data = event.split(/\r?\n/).filter(line => line.startsWith('data:'))
            .map(line => line.slice(5).trim()).join('');
          if (!data) continue;
          if (data === '[DONE]') { done = true; break; }
          let parsed;
          try { parsed = JSON.parse(data); } catch { continue; }
          if (parsed.error) throw new Error(parsed.error.message || '模型回傳錯誤。');
          const delta = parsed.choices?.[0]?.delta?.content;
          if (typeof delta === 'string') onDelta(delta);
        }
      }
    } finally { reader.releaseLock(); }
  }

  $('#newChat').addEventListener('click', newChat);
  $('#openSettings').addEventListener('click', () => openSettings());
  $('#openSettingsSidebar').addEventListener('click', () => { closeSidebar(); openSettings(); });
  $('#openSidebar').addEventListener('click', () => {
    els.sidebar.classList.add('open'); els.mobileScrim.hidden = false;
    els.openSidebar.setAttribute('aria-expanded', 'true');
  });
  $('#closeSidebar').addEventListener('click', closeSidebar);
  els.mobileScrim.addEventListener('click', closeSidebar);
  els.form.addEventListener('submit', event => { event.preventDefault(); sendMessage(); });
  els.input.addEventListener('input', () => { resizeInput(); updateComposer(); });
  els.input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault(); sendMessage();
    }
  });
  els.stop.addEventListener('click', () => state.active?.controller.abort());
  document.querySelectorAll('[data-prompt]').forEach(button => button.addEventListener('click', () => {
    els.input.value = button.dataset.prompt; resizeInput(); updateComposer(); sendMessage();
  }));
  $('#toggleKey').addEventListener('click', event => {
    const showing = els.keyInput.type === 'text';
    els.keyInput.type = showing ? 'password' : 'text';
    event.currentTarget.textContent = showing ? '顯示' : '隱藏';
    event.currentTarget.setAttribute('aria-label', showing ? '顯示金鑰' : '隱藏金鑰');
  });
  els.settingsForm.addEventListener('submit', event => {
    event.preventDefault();
    state.apiKey = els.keyInput.value.trim();
    state.model = els.modelInput.value.trim() || DEFAULT_MODEL;
    localStorage.setItem(MODEL_KEY, state.model);
    updateModelLabel();
    els.dialog.close();
    showToast('設定已儲存，可以開始聊天了');
    if (state.sendAfterSettings) sendMessage();
    state.sendAfterSettings = false;
  });
  els.dialog.addEventListener('close', () => { state.sendAfterSettings = false; els.keyInput.type = 'password'; $('#toggleKey').textContent = '顯示'; });
})();
