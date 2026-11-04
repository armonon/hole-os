/* In-memory, explicitly paired loopback client. No credentials in Hole storage. */
(() => {
  'use strict';
  const DEFAULT = 'http://127.0.0.1:8790';
  function create({ fetchImpl = (...args) => fetch(...args), base = DEFAULT } = {}) {
    const url = new URL(base);
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname) || url.port !== '8790' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('Operator only connects to the fixed loopback companion port 8790.');
    let key = null;
    async function request(path, { method = 'GET', body, signal, auth = key } = {}) {
      if (!auth) throw new Error('Pair with the companion before connecting to a model.');
      const response = await fetchImpl(url.origin + path, { method, signal, cache: 'no-store',
        headers: { Authorization: `Bearer ${auth}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Companion returned ${response.status}.`);
      return payload;
    }
    async function streamChat({ model, prompt, system, signal, onDelta }) {
      if (!key) throw new Error('Pair with the companion before connecting to a model.');
      const response = await fetchImpl(url.origin + '/v1/chat/stream', { method: 'POST', signal, cache: 'no-store',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt, system }) });
      if (!response.ok) {
        const problem = await response.json().catch(() => ({}));
        throw new Error(problem.error || `Local model stream failed (${response.status}).`);
      }
      if (!response.body?.getReader) throw new Error('This browser cannot read streaming model responses.');
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let pending = '', content = '', completed = false;
      const line = raw => {
        if (!raw.trim()) return;
        let data;
        try { data = JSON.parse(raw); } catch { throw new Error('The companion returned an invalid streaming response.'); }
        if (data.error) throw new Error(data.error);
        if (data.done === true) { completed = true; return; }
        if (typeof data.delta !== 'string') throw new Error('Unexpected local model stream event.');
        content += data.delta;
        if (content.length > 50000) throw new Error('Local model response exceeded its size limit.');
        if (data.delta) onDelta(data.delta);
      };
      try {
        while (!completed) {
          const { done, value } = await reader.read();
          if (done) break;
          pending += decoder.decode(value, { stream: true });
          if (pending.length > 128000) throw new Error('Local model stream event exceeded its size limit.');
          let newline;
          while ((newline = pending.indexOf('\n')) >= 0) {
            line(pending.slice(0, newline)); pending = pending.slice(newline + 1);
            if (completed) break;
          }
        }
        if (!completed && pending.trim()) line(pending + decoder.decode());
        if (!completed || !content.trim()) throw new Error('The local model stream ended before a complete response.');
        return content;
      } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    }
    return Object.freeze({
      get paired() { return !!key; },
      async pair(token) {
        if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{32,128}$/.test(token)) throw new Error('Paste the pairing code printed by the local companion.');
        const status = await request('/v1/status', { auth: token });
        key = token; return status;
      },
      disconnect() { key = null; },
      status: () => request('/v1/status'),
      models: () => request('/v1/models'),
      chat: async ({ model, prompt, system, signal, onDelta }) => typeof onDelta === 'function'
        ? streamChat({ model, prompt, system, signal, onDelta })
        : (await request('/v1/chat', { method: 'POST', body: { model, prompt, system }, signal })).response,
      nativeStatus: () => request('/v1/native/status'),
      nativePlan: action => request('/v1/native/plan', { method: 'POST', body: action }),
      nativeExecute: (planId, code, signal) => request('/v1/native/execute', { method: 'POST', body: { planId, code }, signal }),
      nativeCancel: planId => request('/v1/native/cancel', { method: 'POST', body: { planId } }),
      async nativeCapture(captureId) {
        if (!key || !/^[a-zA-Z0-9_-]{24}$/.test(captureId)) throw new Error('Pair this browser and choose an approved temporary capture.');
        const response = await fetchImpl(url.origin + '/v1/native/capture/' + captureId, { cache: 'no-store',
          headers: { Authorization: `Bearer ${key}` } });
        if (!response.ok) { const failure = await response.json().catch(() => ({})); throw new Error(failure.error || 'The temporary capture expired.'); }
        if (Number(response.headers.get('content-length')) > 8 * 1024 * 1024) throw new Error('Screen capture exceeds 8 MiB.');
        const blob = await response.blob();
        if (blob.type !== 'image/png' || !blob.size || blob.size > 8 * 1024 * 1024) throw new Error('Native capture is not a bounded PNG.');
        return blob;
      },
      queueWorkflow: workflow => request('/v1/comfy/queue', { method: 'POST', body: { workflow } }),
      async uploadImage(blob, signal) {
        if (!key) throw new Error('Pair this browser before uploading an image.');
        if (!(blob instanceof Blob) || !['image/png', 'image/jpeg', 'image/webp'].includes(blob.type) || !blob.size || blob.size > 16 * 1024 * 1024)
          throw new Error('Choose a real PNG, JPEG or WebP file up to 16 MiB.');
        const response = await fetchImpl(url.origin + '/v1/comfy/upload-image', { method: 'POST', body: blob,
          cache: 'no-store', signal, headers: { Authorization: `Bearer ${key}`, 'Content-Type': blob.type } });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `Image upload failed (${response.status}).`);
        if (!result || result.type !== 'input' || !/^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,179}$/.test(result.name))
          throw new Error('ComfyUI did not return a valid image upload receipt.');
        return result;
      },
      async importOutput(id, file) {
        if (!key) throw new Error('Pair with the companion before importing output.');
        if (!/^[a-zA-Z0-9-]{8,100}$/.test(id) || !file || !/^[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,179}$/.test(file.filename) || file.type !== 'output') throw new Error('Choose a valid completed ComfyUI output.');
        const params = new URLSearchParams({ filename: file.filename, subfolder: file.subfolder || '', type: 'output' });
        const response = await fetchImpl(url.origin + '/v1/comfy/output/' + encodeURIComponent(id) + '?' + params, {
          cache: 'no-store', headers: { Authorization: `Bearer ${key}` }
        });
        if (!response.ok) { const problem = await response.json().catch(() => ({})); throw new Error(problem.error || `ComfyUI import failed (${response.status}).`); }
        const blob = await response.blob();
        if (!blob.size || blob.size > 32 * 1024 * 1024) throw new Error('ComfyUI output must contain 1–32 MiB of material.');
        return blob;
      },
      workflowStatus: id => {
        if (!/^[a-zA-Z0-9-]{8,100}$/.test(id)) throw new Error('Invalid ComfyUI task ID.');
        return request('/v1/comfy/history/' + encodeURIComponent(id));
      }
    });
  }
  globalThis.HoleOperatorBridge = Object.freeze({ create, DEFAULT });
})();
