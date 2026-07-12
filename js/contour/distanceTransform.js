// Exact Euclidean distance transform (Felzenszwalt & Huttenlocher, 2-pass 1D)
// used to build a signed distance field per binary mask: positive inside,
// negative outside, zero at the boundary.
const DistanceTransform = (() => {
  const INF = 1e20;

  // 1D squared distance transform of a sampled function f (lower envelope of parabolas).
  function dt1d(f) {
    const n = f.length;
    const d = new Float64Array(n);
    const v = new Int32Array(n);
    const z = new Float64Array(n + 1);
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < n; q++) {
      let s;
      while (true) {
        s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        if (s <= z[k]) { k--; } else break;
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
    return d;
  }

  // grid: Float64Array where target pixels = 0, everything else = INF.
  // Returns squared distance to nearest target pixel, per pixel.
  function dt2dSquared(grid, width, height) {
    const temp = new Float64Array(width * height);
    const colBuf = new Float64Array(height);
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) colBuf[y] = grid[y * width + x];
      const d = dt1d(colBuf);
      for (let y = 0; y < height; y++) temp[y * width + x] = d[y];
    }
    const out = new Float64Array(width * height);
    const rowBuf = new Float64Array(width);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) rowBuf[x] = temp[y * width + x];
      const d = dt1d(rowBuf);
      for (let x = 0; x < width; x++) out[y * width + x] = d[x];
    }
    return out;
  }

  // mask: Uint8Array (1 = inside). Returns Float32Array signed distance
  // (positive inside, negative outside).
  function computeSignedDistance(mask, width, height) {
    const n = width * height;
    const fInside = new Float64Array(n);  // 0 at inside pixels -> dist-to-inside
    const fOutside = new Float64Array(n); // 0 at outside pixels -> dist-to-outside
    for (let i = 0; i < n; i++) {
      fInside[i] = mask[i] ? 0 : INF;
      fOutside[i] = mask[i] ? INF : 0;
    }
    const distToInsideSq = dt2dSquared(fInside, width, height);
    const distToOutsideSq = dt2dSquared(fOutside, width, height);
    const signed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      signed[i] = Math.sqrt(distToOutsideSq[i]) - Math.sqrt(distToInsideSq[i]);
    }
    return signed;
  }

  return { computeSignedDistance };
})();
