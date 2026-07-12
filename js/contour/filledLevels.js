// Depth extraction for "filled" contour images: each nested band is painted
// with its own distinct gray level, so depth can be read directly from
// pixel intensity instead of being reconstructed from line geometry.
// Returns the same { numLevels, masks } shape as Regions.buildDepthMasks so
// the rest of the pipeline (SDF, interpolation, marching squares) is shared.
const FilledLevels = (() => {

  // Detect distinct fill levels via histogram peak picking (robust to
  // anti-aliased edge pixels, which are few and never form their own peak).
  function detectLevels(gray, minSeparation = 20, minCountFrac = 0.005) {
    const hist = new Array(256).fill(0);
    for (let i = 0; i < gray.length; i++) hist[gray[i]]++;
    const minCount = gray.length * minCountFrac;

    const candidates = [];
    for (let v = 0; v < 256; v++) if (hist[v] >= minCount) candidates.push(v);
    candidates.sort((a, b) => hist[b] - hist[a]); // by count desc

    const peaks = [];
    for (const v of candidates) {
      if (peaks.every(p => Math.abs(p - v) >= minSeparation)) peaks.push(v);
    }
    peaks.sort((a, b) => a - b);
    return peaks;
  }

  function nearestLevelIndex(value, peaks) {
    let best = 0, bestDist = Infinity;
    for (let i = 0; i < peaks.length; i++) {
      const d = Math.abs(value - peaks[i]);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    return best;
  }

  function buildDepthMasks(width, height, gray) {
    const peaks = detectLevels(gray);
    if (peaks.length === 0) return { numLevels: 0, masks: [] };

    const levelIdx = new Int32Array(width * height);
    for (let i = 0; i < gray.length; i++) levelIdx[i] = nearestLevelIndex(gray[i], peaks);

    // exterior = majority level among border pixels
    const borderCounts = new Array(peaks.length).fill(0);
    for (let x = 0; x < width; x++) {
      borderCounts[levelIdx[x]]++;
      borderCounts[levelIdx[(height - 1) * width + x]]++;
    }
    for (let y = 0; y < height; y++) {
      borderCounts[levelIdx[y * width]]++;
      borderCounts[levelIdx[y * width + (width - 1)]]++;
    }
    let extIdx = 0;
    for (let i = 1; i < borderCounts.length; i++) if (borderCounts[i] > borderCounts[extIdx]) extIdx = i;

    const depthOfLevel = peaks.map((_, i) => Math.abs(i - extIdx));
    const numLevels = Math.max(...depthOfLevel);

    // representative gray value for each depth (0 = exterior), for re-filling
    // the interpolated output with recognizable colors.
    const levelColor = new Array(numLevels + 1);
    peaks.forEach((v, i) => {
      const d = depthOfLevel[i];
      if (levelColor[d] === undefined) levelColor[d] = v;
    });

    const masks = [];
    for (let k = 1; k <= numLevels; k++) {
      const m = new Uint8Array(width * height);
      for (let i = 0; i < width * height; i++) {
        m[i] = depthOfLevel[levelIdx[i]] >= k ? 1 : 0;
      }
      masks.push(m);
    }

    return { numLevels, masks, levelColor };
  }

  return { buildDepthMasks, detectLevels };
})();
