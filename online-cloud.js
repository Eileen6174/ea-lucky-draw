(() => {
  'use strict';
  const SUPABASE_URL = 'https://upshwbkhcdgdjrdjzimx.supabase.co';
  const PUBLISHABLE_KEY = 'sb_publishable_ZxWwjYK-U-B_zdZXsuwgDQ_a9O0SBdC';
  const scripts = ['language-catalog.js', 'language.js', 'sound.js', 'player-files.js', 'app.js'];
  let lastSnapshot = '';
  let saveTimer = 0;
  let statusElement = null;
  const loadingMessage = document.getElementById('onlineLoadingMessage');
  const setLoading = text => { if (loadingMessage) loadingMessage.textContent = text; };

  async function request(path, options = {}) {
    const response = await fetch(SUPABASE_URL + path, {
      ...options,
      headers: {apikey: PUBLISHABLE_KEY, ...(options.headers || {})}
    });
    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!response.ok) throw new Error(body?.message || body?.hint || `Cloud request failed (${response.status}).`);
    return body;
  }

  function collectStorage() {
    const data = {};
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key) data[key] = localStorage.getItem(key);
    }
    return data;
  }

  function applyStorage(data) {
    localStorage.clear();
    for (const [key, value] of Object.entries(data || {})) {
      if (typeof value === 'string') localStorage.setItem(key, value);
    }
  }

  async function loadCloudState() {
    const local = collectStorage();
    const rows = await request('/rest/v1/lucky_draw_public_state?id=eq.global&select=data,updated_at&limit=1', {
      headers: {Accept: 'application/json'}
    });
    const row = rows?.[0];
    const remote = row?.data;
    let localUpdated = 0;
    try { localUpdated = Date.parse(JSON.parse(local.luckyRunDraw || '{}').updatedAt || '') || 0; } catch {}
    const remoteUpdated = Date.parse(row?.updated_at || '') || 0;
    if (local.luckyRunDraw && localUpdated > remoteUpdated) await saveCloudState(true);
    else if (remote && Object.keys(remote).length) applyStorage(remote);
    else await saveCloudState(true);
    lastSnapshot = JSON.stringify(collectStorage());
  }

  async function saveCloudState(force = false) {
    const data = collectStorage();
    const snapshot = JSON.stringify(data);
    if (!force && snapshot === lastSnapshot) return;
    setCloudStatus('Saving…');
    try {
      await request('/rest/v1/lucky_draw_public_state?on_conflict=id', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({id: 'global', data, updated_at: new Date().toISOString()})
      });
      lastSnapshot = snapshot;
      setCloudStatus('Saved online');
    } catch (error) {
      setCloudStatus('Not saved — check internet');
      console.error(error);
    }
  }

  window.LuckyCloudSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveCloudState(), 100);
  };

  function setCloudStatus(text) {
    if (statusElement) statusElement.textContent = text;
  }

  function monitorChanges() {
    setInterval(() => {
      const snapshot = JSON.stringify(collectStorage());
      if (snapshot !== lastSnapshot) {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => saveCloudState(), 700);
      }
    }, 500);
    window.addEventListener('online', () => saveCloudState());
    window.addEventListener('offline', () => setCloudStatus('Offline — changes pending'));
    window.addEventListener('pagehide', () => {
      if (JSON.stringify(collectStorage()) !== lastSnapshot) saveCloudState();
    });
  }

  function loadScript(source) {
    return new Promise((resolve, reject) => {
      const element = document.createElement('script');
      element.src = source;
      element.onload = resolve;
      element.onerror = () => reject(new Error(`Could not load ${source}.`));
      document.body.append(element);
    });
  }

  async function openApp() {
    setLoading('Loading shared draw data…');
    await loadCloudState();
    for (const source of scripts) await loadScript(source);
    const nav = document.querySelector('.topbar nav');
    statusElement = document.createElement('span');
    statusElement.className = 'online-cloud-status';
    statusElement.textContent = 'Saved online';
    nav?.append(statusElement);
    document.body.classList.remove('online-loading');
    document.body.classList.add('online-ready');
    monitorChanges();
  }

  openApp().catch(error => {
    setLoading(`${error.message} Check the internet connection, then reload this page.`);
    console.error(error);
  });
})();
