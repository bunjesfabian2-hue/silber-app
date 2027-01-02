// Phone version: reads one encrypted file instead of asking app.py on the PC.
// The password never leaves the phone; only the key made from it is kept there.
'use strict';

window.mobil = (() => {
  const FILE = 'daten.json';
  const RELOAD_MINUTES = 10;
  const OLD_DAYS = 5;
  let data = null;
  let loadedAt = 0;

  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

  // ---------- Key storage (IndexedDB keeps the key without making it readable) ----------

  function store(mode, action) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('silberprognose', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('schluessel');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const transaction = open.result.transaction('schluessel', mode);
        const request = action(transaction.objectStore('schluessel'));
        transaction.oncomplete = () => { open.result.close(); resolve(request.result); };
        transaction.onerror = () => { open.result.close(); reject(transaction.error); };
      };
    });
  }
  const readKey = () => store('readonly', (s) => s.get('key')).catch(() => null);
  const saveKey = (key) => store('readwrite', (s) => s.put(key, 'key')).catch(() => null);
  const forgetKey = () => store('readwrite', (s) => s.delete('key')).catch(() => null);

  // ---------- Decryption, counterpart of encrypt() in mobil.py ----------

  async function makeKey(password, file) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(file.salt), iterations: file.iterations },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  }

  async function decrypt(file, key) {
    const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(file.iv) }, key, bytes(file.data));
    const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(stream).text());
  }

  async function download() {
    const response = await fetch(FILE, { cache: 'no-cache' });
    if (!response.ok) throw new Error('Die Datei mit den Prognosen fehlt.');
    return response.json();
  }

  // ---------- Password screen ----------

  function askPassword(file) {
    document.body.classList.add('locked');
    const screen = document.createElement('form');
    screen.className = 'lock';
    screen.innerHTML = `
      <img src="icon.svg" alt="" width="72" height="72">
      <h1>Silberprognose</h1>
      <label for="password">Dein App-Passwort</label>
      <input id="password" type="password" autocomplete="current-password" required>
      <button class="primary" type="submit">Öffnen</button>
      <p class="hint" role="alert">Nur beim ersten Mal nötig.</p>`;
    document.body.append(screen);
    const button = screen.querySelector('button');
    const note = screen.querySelector('.hint');
    return new Promise((resolve) => {
      screen.onsubmit = async (event) => {
        event.preventDefault();
        button.disabled = true;
        note.textContent = 'Wird geöffnet …';
        try {
          const key = await makeKey(screen.querySelector('input').value, file);
          data = await decrypt(file, key);
          await saveKey(key);
          screen.remove();
          document.body.classList.remove('locked');
          resolve();
        } catch (error) {
          note.textContent = error.name === 'OperationError' ? 'Das Passwort stimmt nicht.' : `Das hat nicht geklappt: ${error.message}`;
          button.disabled = false;
        }
      };
    });
  }

  /** Load the newest file; asks for the password when no stored key fits. */
  async function load() {
    const file = await download();
    const key = await readKey();
    let opened = false;
    if (key) {
      try {
        data = await decrypt(file, key);
        opened = true;
      } catch (error) {
        if (error.name !== 'OperationError') throw error; // password was changed
      }
    }
    if (!opened) await askPassword(file);
    loadedAt = Date.now();
  }

  function get(path) {
    if (path === 'status') {
      const { day, generated_at, source } = data.snapshot;
      return { day, generated_at, source, stale: false, running: false, step: 0, steps: 1, text: '', error: null };
    }
    if (!(path in data)) throw new Error('In der Handy-App nicht verfügbar');
    return data[path];
  }

  const isOld = () => Date.now() - new Date(data.snapshot.generated_at) > OLD_DAYS * 864e5;
  const needsReload = () => data && Date.now() - loadedAt > RELOAD_MINUTES * 6e4;

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  return { load, get, isOld, needsReload, forgetKey };
})();
