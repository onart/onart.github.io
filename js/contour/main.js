(() => {
  const canvasA = document.getElementById('canvasA');
  const canvasB = document.getElementById('canvasB');
  const canvasOut = document.getElementById('canvasOut');
  const fileA = document.getElementById('fileA');
  const fileB = document.getElementById('fileB');
  const btnSample = document.getElementById('btnSample');
  const btnSampleFilled = document.getElementById('btnSampleFilled');
  const chkInvert = document.getElementById('chkInvert');
  const lblInvert = document.getElementById('lblInvert');
  const modeLine = document.getElementById('modeLine');
  const modeFilled = document.getElementById('modeFilled');
  const resSelect = document.getElementById('resSelect');
  const slider = document.getElementById('slider');
  const tValue = document.getElementById('tValue');
  const statusEl = document.getElementById('status');

  const state = { A: null, B: null };
  // remembers how each canvas's content was produced, so switching
  // resolution can regenerate it instead of requiring a re-upload.
  const source = { A: null, B: null }; // { kind: 'file', file } | { kind: 'sample', variant, mode }

  function log(msg) { statusEl.textContent = msg; }

  function currentMode() { return modeFilled.checked ? 'filled' : 'line'; }

  function updateInvertVisibility() {
    lblInvert.style.display = currentMode() === 'line' ? '' : 'none';
  }

  function processCanvas(canvas) {
    let depth, width, height;
    if (currentMode() === 'filled') {
      const g = ImageIO.canvasToGrayscale(canvas);
      depth = FilledLevels.buildDepthMasks(g.width, g.height, g.gray);
      width = g.width; height = g.height;
    } else {
      const grid = ImageIO.canvasToLineGrid(canvas, chkInvert.checked);
      depth = Regions.buildDepthMasks(grid.width, grid.height, grid.isLine);
      width = grid.width; height = grid.height;
    }
    const sdfs = depth.masks.map(m => DistanceTransform.computeSignedDistance(m, width, height));
    return { width, height, numLevels: depth.numLevels, sdfs, levelColor: depth.levelColor };
  }

  function recomputeBoth() {
    if (!canvasA.dataset.loaded || !canvasB.dataset.loaded) return;
    state.A = processCanvas(canvasA);
    state.B = processCanvas(canvasB);
    const nA = state.A.numLevels, nB = state.B.numLevels;
    if (nA !== nB) {
      log(`경고: 위상이 다릅니다 (A: ${nA}겹, B: ${nB}겹). 겹 수가 적은 쪽 기준으로 보간합니다.`);
    } else {
      log(`OK: ${nA}겹의 등고선을 인식했습니다.`);
    }
    render(parseFloat(slider.value));
  }

  function render(t) {
    if (!state.A || !state.B) return;
    const w = state.A.width, h = state.A.height;
    const n = Math.min(state.A.numLevels, state.B.numLevels);
    const interps = [];
    for (let k = 0; k < n; k++) {
      const a = state.A.sdfs[k], b = state.B.sdfs[k];
      const interp = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) interp[i] = (1 - t) * a[i] + t * b[i];
      interps.push(interp);
    }

    if (currentMode() === 'filled' && state.A.levelColor && state.B.levelColor) {
      drawFilled(canvasOut, interps, w, h, n, state.A.levelColor, state.B.levelColor, t);
    } else {
      const segments = [];
      for (const interp of interps) segments.push(...MarchingSquares.extractContours(interp, w, h, 0));
      drawSegments(canvasOut, segments, w, h);
    }
  }

  function drawSegments(canvas, segments, w, h) {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [[x1, y1], [x2, y2]] of segments) {
      ctx.moveTo(x1 + 0.5, y1 + 0.5);
      ctx.lineTo(x2 + 0.5, y2 + 0.5);
    }
    ctx.stroke();
  }

  // Re-fill each pixel using its nesting depth (how many interpolated masks
  // contain it) and the depth-matched, t-blended gray level from A/B.
  function drawFilled(canvas, interps, w, h, n, levelColorA, levelColorB, t) {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      let depth = 0;
      for (let k = 0; k < n; k++) if (interps[k][i] >= 0) depth++;
      const cA = levelColorA[Math.min(depth, levelColorA.length - 1)];
      const cB = levelColorB[Math.min(depth, levelColorB.length - 1)];
      const val = Math.round((1 - t) * cA + t * cB);
      const o = i * 4;
      imgData.data[o] = val; imgData.data[o + 1] = val; imgData.data[o + 2] = val; imgData.data[o + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  async function handleFile(key, canvas, file) {
    if (!file) return;
    source[key] = { kind: 'file', file };
    await ImageIO.loadFileToCanvas(file, canvas);
    canvas.dataset.loaded = '1';
    recomputeBoth();
  }

  async function regenerateFromSource(key, canvas) {
    const s = source[key];
    if (!s) return;
    if (s.kind === 'file') {
      await ImageIO.loadFileToCanvas(s.file, canvas);
    } else if (s.kind === 'sample') {
      (s.mode === 'filled' ? Sample.renderFilled : Sample.render)(canvas, s.variant);
    }
    canvas.dataset.loaded = '1';
  }

  fileA.addEventListener('change', (e) => handleFile('A', canvasA, e.target.files[0]));
  fileB.addEventListener('change', (e) => handleFile('B', canvasB, e.target.files[0]));
  chkInvert.addEventListener('change', recomputeBoth);
  modeLine.addEventListener('change', () => { updateInvertVisibility(); recomputeBoth(); });
  modeFilled.addEventListener('change', () => { updateInvertVisibility(); recomputeBoth(); });
  updateInvertVisibility();

  btnSample.addEventListener('click', () => {
    modeLine.checked = true;
    updateInvertVisibility();
    source.A = { kind: 'sample', variant: 0, mode: 'line' };
    source.B = { kind: 'sample', variant: 1, mode: 'line' };
    Sample.render(canvasA, 0);
    Sample.render(canvasB, 1);
    canvasA.dataset.loaded = '1';
    canvasB.dataset.loaded = '1';
    recomputeBoth();
  });

  btnSampleFilled.addEventListener('click', () => {
    modeFilled.checked = true;
    updateInvertVisibility();
    source.A = { kind: 'sample', variant: 0, mode: 'filled' };
    source.B = { kind: 'sample', variant: 1, mode: 'filled' };
    Sample.renderFilled(canvasA, 0);
    Sample.renderFilled(canvasB, 1);
    canvasA.dataset.loaded = '1';
    canvasB.dataset.loaded = '1';
    recomputeBoth();
  });

  resSelect.addEventListener('change', async () => {
    const size = parseInt(resSelect.value, 10);
    for (const [key, canvas] of [['A', canvasA], ['B', canvasB]]) {
      canvas.width = size;
      canvas.height = size;
      canvas.dataset.loaded = '';
      await regenerateFromSource(key, canvas);
    }
    recomputeBoth();
  });

  slider.addEventListener('input', () => {
    const t = parseFloat(slider.value);
    tValue.textContent = t.toFixed(2);
    render(t);
  });
})();
