(function () {
  const chatMessages = document.getElementById('chat-messages');
  const chatInput = document.getElementById('chat-input');
  const chatSend = document.getElementById('chat-send');

  let history = [];
  const activeStreams = [];

  function appendText(role, text) {
    const el = document.createElement('div');
    el.className = `msg ${role}`;
    el.textContent = text;
    chatMessages.appendChild(el);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return el;
  }

  function appendCard(note, mediaHtml) {
    const el = document.createElement('div');
    el.className = 'msg capture-card';
    const tags = (note.tags || []).map((t) => `<span class="chip">${escapeHtml(t)}</span>`).join(' ');
    el.innerHTML = `
      ${mediaHtml || ''}
      <div style="font-weight:600;margin-bottom:4px;">${escapeHtml(note.title)}</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:4px;">${tags}</div>
      <div style="font-size:12px;color:var(--text-faint);">Saved to vault · <a href="/index.html">open vault →</a></div>
    `;
    chatMessages.appendChild(el);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  async function sendCapture({ type, text, dataUrl, note, filename }, mediaHtmlForCard) {
    try {
      const res = await api('/api/capture', {
        method: 'POST',
        body: JSON.stringify({ type, text, dataUrl, note, filename }),
      });
      appendCard(res.note, mediaHtmlForCard);
      return res.note;
    } catch (err) {
      toast('Could not save: ' + err.message, 'error');
      return null;
    }
  }

  async function sendChat(message) {
    try {
      const res = await api('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ message, history }),
      });
      history.push({ role: 'user', content: message });
      history.push({ role: 'assistant', content: res.reply });
      history = history.slice(-20);
      appendText('agent', res.reply);
    } catch (err) {
      toast('Agent did not respond: ' + err.message, 'error');
    }
  }

  async function handleChatSend() {
    const text = chatInput.value.trim();
    if (!text) return;
    appendText('user', text);
    chatInput.value = '';
    sendCapture({ type: 'text', text });
    sendChat(text);
  }
  chatSend.onclick = handleChatSend;
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleChatSend();
    }
  });

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  // ---------- Tabs ----------
  document.querySelectorAll('.capture-tab').forEach((tab) => {
    tab.onclick = () => {
      document.querySelectorAll('.capture-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.capture-view').forEach((v) => v.classList.remove('active'));
      tab.classList.add('active');
      document.querySelector(`.capture-view[data-view="${tab.dataset.tab}"]`).classList.add('active');
    };
  });

  // ---------- Camera ----------
  (function cameraModule() {
    const video = document.getElementById('camera-video');
    const shot = document.getElementById('camera-shot');
    const placeholder = document.getElementById('camera-placeholder');
    const idleCtrls = document.getElementById('camera-controls-idle');
    const liveCtrls = document.getElementById('camera-controls-live');
    const shotCtrls = document.getElementById('camera-controls-shot');
    const startBtn = document.getElementById('camera-start');
    const snapBtn = document.getElementById('camera-snap');
    const stopBtn = document.getElementById('camera-stop');
    const retakeBtn = document.getElementById('camera-retake');
    const sendBtn = document.getElementById('camera-send');
    const noteField = document.getElementById('camera-note');

    let stream = null;
    let shotDataUrl = null;

    startBtn.onclick = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
        activeStreams.push(stream);
        video.srcObject = stream;
        placeholder.style.display = 'none';
        video.style.display = 'block';
        idleCtrls.style.display = 'none';
        liveCtrls.style.display = 'flex';
      } catch (err) {
        toast('Camera access failed: ' + err.message, 'error');
      }
    };

    snapBtn.onclick = () => {
      const c = document.createElement('canvas');
      c.width = video.videoWidth || 640;
      c.height = video.videoHeight || 480;
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      shotDataUrl = c.toDataURL('image/png');
      shot.src = shotDataUrl;
      shot.style.display = 'block';
      video.style.display = 'none';
      liveCtrls.style.display = 'none';
      shotCtrls.style.display = 'flex';
      sendBtn.disabled = false;
    };

    retakeBtn.onclick = () => {
      shotDataUrl = null;
      shot.style.display = 'none';
      video.style.display = 'block';
      shotCtrls.style.display = 'none';
      liveCtrls.style.display = 'flex';
      sendBtn.disabled = true;
    };

    stopBtn.onclick = () => {
      if (stream) stream.getTracks().forEach((t) => t.stop());
      stream = null;
      video.style.display = 'none';
      shot.style.display = 'none';
      placeholder.style.display = 'flex';
      liveCtrls.style.display = 'none';
      shotCtrls.style.display = 'none';
      idleCtrls.style.display = 'flex';
      sendBtn.disabled = true;
    };

    sendBtn.onclick = async () => {
      if (!shotDataUrl) return;
      sendBtn.disabled = true;
      const note = await sendCapture(
        { type: 'image', dataUrl: shotDataUrl, note: noteField.value.trim() },
        `<img src="${shotDataUrl}" alt="" />`
      );
      if (note) {
        noteField.value = '';
        retakeBtn.onclick();
      } else {
        sendBtn.disabled = false;
      }
    };
  })();

  // ---------- Draw ----------
  (function drawModule() {
    const canvas = document.getElementById('draw-canvas');
    const ctx = canvas.getContext('2d');
    const swatchesEl = document.getElementById('draw-swatches');
    const sizeInput = document.getElementById('draw-size');
    const clearBtn = document.getElementById('draw-clear');
    const sendBtn = document.getElementById('draw-send');
    const noteField = document.getElementById('draw-note');

    const colors = ['#111111', '#ff8a3d', '#4db8ff', '#b38aff', '#5ad1a0', '#ff6b81', '#ffffff'];
    let currentColor = colors[0];
    let drawing = false;
    let last = null;

    colors.forEach((c, i) => {
      const sw = document.createElement('div');
      sw.className = 'swatch' + (i === 0 ? ' selected' : '');
      sw.style.background = c;
      sw.onclick = () => {
        currentColor = c;
        swatchesEl.querySelectorAll('.swatch').forEach((s) => s.classList.remove('selected'));
        sw.classList.add('selected');
      };
      swatchesEl.appendChild(sw);
    });

    function fillWhite() {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    let sized = false;
    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height || sized) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
      fillWhite();
      sized = true;
    }
    new ResizeObserver(resizeCanvas).observe(canvas);

    function pos(e) {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    canvas.addEventListener('pointerdown', (e) => {
      drawing = true;
      last = pos(e);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = pos(e);
      ctx.strokeStyle = currentColor;
      ctx.lineWidth = Number(sizeInput.value);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
    });
    window.addEventListener('pointerup', () => { drawing = false; });

    clearBtn.onclick = () => fillWhite();

    sendBtn.onclick = async () => {
      sendBtn.disabled = true;
      const dataUrl = canvas.toDataURL('image/png');
      const note = await sendCapture(
        { type: 'drawing', dataUrl, note: noteField.value.trim() },
        `<img src="${dataUrl}" alt="" />`
      );
      if (note) {
        noteField.value = '';
        fillWhite();
      }
      sendBtn.disabled = false;
    };
  })();

  // ---------- Audio ----------
  (function audioModule() {
    const placeholder = document.getElementById('audio-placeholder');
    const playback = document.getElementById('audio-playback');
    const startBtn = document.getElementById('audio-start');
    const stopBtn = document.getElementById('audio-stop');
    const retakeBtn = document.getElementById('audio-retake');
    const doneCtrls = document.getElementById('audio-controls-done');
    const indicator = document.getElementById('audio-rec-indicator');
    const timerEl = document.getElementById('audio-timer');
    const sendBtn = document.getElementById('audio-send');
    const noteField = document.getElementById('audio-note');

    let stream = null;
    let recorder = null;
    let chunks = [];
    let blobUrl = null;
    let audioDataUrl = null;
    let timerId = null;
    let seconds = 0;

    function resetIdle() {
      placeholder.style.display = 'flex';
      playback.style.display = 'none';
      startBtn.style.display = 'inline-flex';
      stopBtn.style.display = 'none';
      indicator.style.display = 'none';
      doneCtrls.style.display = 'none';
      sendBtn.disabled = true;
      audioDataUrl = null;
    }

    startBtn.onclick = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        activeStreams.push(stream);
        recorder = new MediaRecorder(stream);
        chunks = [];
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = async () => {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          blobUrl = URL.createObjectURL(blob);
          audioDataUrl = await blobToDataUrl(blob);
          playback.src = blobUrl;
          placeholder.style.display = 'none';
          playback.style.display = 'block';
          doneCtrls.style.display = 'flex';
          sendBtn.disabled = false;
        };
        recorder.start();
        seconds = 0;
        timerEl.textContent = formatTimer(0);
        timerId = setInterval(() => { seconds++; timerEl.textContent = formatTimer(seconds); }, 1000);
        startBtn.style.display = 'none';
        stopBtn.style.display = 'inline-flex';
        indicator.style.display = 'flex';
        placeholder.textContent = 'Listening…';
      } catch (err) {
        toast('Microphone access failed: ' + err.message, 'error');
      }
    };

    stopBtn.onclick = () => {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      if (stream) stream.getTracks().forEach((t) => t.stop());
      clearInterval(timerId);
      stopBtn.style.display = 'none';
      indicator.style.display = 'none';
    };

    retakeBtn.onclick = resetIdle;

    sendBtn.onclick = async () => {
      if (!audioDataUrl) return;
      sendBtn.disabled = true;
      const note = await sendCapture(
        { type: 'audio', dataUrl: audioDataUrl, note: noteField.value.trim() },
        `<audio controls src="${blobUrl}"></audio>`
      );
      if (note) {
        noteField.value = '';
        resetIdle();
        placeholder.textContent = 'Microphone is off';
      } else {
        sendBtn.disabled = false;
      }
    };
  })();

  // ---------- Video ----------
  (function videoModule() {
    const live = document.getElementById('video-live');
    const playback = document.getElementById('video-playback');
    const placeholder = document.getElementById('video-placeholder');
    const startBtn = document.getElementById('video-start');
    const recordBtn = document.getElementById('video-record');
    const stopBtn = document.getElementById('video-stop');
    const retakeBtn = document.getElementById('video-retake');
    const doneCtrls = document.getElementById('video-controls-done');
    const indicator = document.getElementById('video-rec-indicator');
    const timerEl = document.getElementById('video-timer');
    const sendBtn = document.getElementById('video-send');
    const noteField = document.getElementById('video-note');

    let stream = null;
    let recorder = null;
    let chunks = [];
    let blobUrl = null;
    let videoDataUrl = null;
    let timerId = null;
    let seconds = 0;

    function showLive() {
      playback.style.display = 'none';
      playback.removeAttribute('src');
      live.style.display = 'block';
      doneCtrls.style.display = 'none';
      sendBtn.disabled = true;
      videoDataUrl = null;
      recordBtn.style.display = 'inline-flex';
      stopBtn.style.display = 'none';
      indicator.style.display = 'none';
    }

    startBtn.onclick = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        activeStreams.push(stream);
        live.srcObject = stream;
        placeholder.style.display = 'none';
        live.style.display = 'block';
        startBtn.style.display = 'none';
        recordBtn.style.display = 'inline-flex';
      } catch (err) {
        toast('Camera/mic access failed: ' + err.message, 'error');
      }
    };

    recordBtn.onclick = () => {
      chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        blobUrl = URL.createObjectURL(blob);
        videoDataUrl = await blobToDataUrl(blob);
        playback.src = blobUrl;
        live.style.display = 'none';
        playback.style.display = 'block';
        doneCtrls.style.display = 'flex';
        sendBtn.disabled = false;
      };
      recorder.start();
      seconds = 0;
      timerEl.textContent = formatTimer(0);
      timerId = setInterval(() => { seconds++; timerEl.textContent = formatTimer(seconds); }, 1000);
      recordBtn.style.display = 'none';
      stopBtn.style.display = 'inline-flex';
      indicator.style.display = 'flex';
    };

    stopBtn.onclick = () => {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      clearInterval(timerId);
      stopBtn.style.display = 'none';
      indicator.style.display = 'none';
    };

    retakeBtn.onclick = showLive;

    sendBtn.onclick = async () => {
      if (!videoDataUrl) return;
      sendBtn.disabled = true;
      const note = await sendCapture(
        { type: 'video', dataUrl: videoDataUrl, note: noteField.value.trim() },
        `<video controls src="${blobUrl}"></video>`
      );
      if (note) {
        noteField.value = '';
        showLive();
      } else {
        sendBtn.disabled = false;
      }
    };
  })();

  // ---------- File (anything else) ----------
  (function fileModule() {
    const dropzone = document.getElementById('file-dropzone');
    const input = document.getElementById('file-input');
    const preview = document.getElementById('file-preview');
    const sendBtn = document.getElementById('file-send');
    const noteField = document.getElementById('file-note');

    let picked = null; // { dataUrl, name, size, mime, routedType }

    function routeType(mime) {
      if (mime && mime.startsWith('image/')) return 'image';
      if (mime && mime.startsWith('audio/')) return 'audio';
      if (mime && mime.startsWith('video/')) return 'video';
      return 'file';
    }

    function renderPreview() {
      if (!picked) { preview.style.display = 'none'; return; }
      preview.style.display = 'flex';
      const sizeKb = Math.max(1, Math.round(picked.size / 1024));
      const thumb = picked.routedType === 'image'
        ? `<img class="file-thumb" src="${picked.dataUrl}" alt="" />`
        : `<div class="file-glyph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg></div>`;
      preview.innerHTML = `
        ${thumb}
        <div class="file-info">
          <div class="file-name">${escapeHtml(picked.name)}</div>
          <div class="file-size">${sizeKb} KB</div>
        </div>
      `;
    }

    async function pick(file) {
      if (!file) return;
      const dataUrl = await blobToDataUrl(file);
      picked = { dataUrl, name: file.name, size: file.size, mime: file.type, routedType: routeType(file.type) };
      renderPreview();
      sendBtn.disabled = false;
    }

    dropzone.onclick = () => input.click();
    input.addEventListener('change', () => pick(input.files[0]));

    ['dragover', 'dragenter'].forEach((evt) => dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add('drag-over');
    }));
    ['dragleave', 'dragend'].forEach((evt) => dropzone.addEventListener(evt, () => dropzone.classList.remove('drag-over')));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]);
    });

    sendBtn.onclick = async () => {
      if (!picked) return;
      sendBtn.disabled = true;
      const cardHtml = picked.routedType === 'image'
        ? `<img src="${picked.dataUrl}" alt="" />`
        : `<div style="font-size:13px;color:var(--text-dim);margin-bottom:6px;">📎 ${escapeHtml(picked.name)}</div>`;
      const note = await sendCapture(
        { type: picked.routedType, dataUrl: picked.dataUrl, note: noteField.value.trim(), filename: picked.name },
        cardHtml
      );
      if (note) {
        noteField.value = '';
        picked = null;
        input.value = '';
        renderPreview();
      } else {
        sendBtn.disabled = false;
      }
    };
  })();

  window.addEventListener('beforeunload', () => {
    activeStreams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
  });
})();
