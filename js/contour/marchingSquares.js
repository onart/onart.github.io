// Self-contained marching squares: extract the zero-level-set of a scalar
// grid as a list of line segments in grid coordinates.
const MarchingSquares = (() => {

  function extractContours(grid, width, height, threshold = 0) {
    const segments = [];
    const val = (x, y) => grid[y * width + x];
    const interp = (x1, y1, v1, x2, y2, v2) => {
      const t = (threshold - v1) / (v2 - v1);
      return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
    };

    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const v00 = val(x, y), v10 = val(x + 1, y), v11 = val(x + 1, y + 1), v01 = val(x, y + 1);
        const b0 = v00 >= threshold, b1 = v10 >= threshold, b2 = v11 >= threshold, b3 = v01 >= threshold;
        const caseIdx = (b0 ? 1 : 0) | (b1 ? 2 : 0) | (b2 ? 4 : 0) | (b3 ? 8 : 0);
        if (caseIdx === 0 || caseIdx === 15) continue;

        let top = null, right = null, bottom = null, left = null;
        if (b0 !== b1) top = interp(x, y, v00, x + 1, y, v10);
        if (b1 !== b2) right = interp(x + 1, y, v10, x + 1, y + 1, v11);
        if (b2 !== b3) bottom = interp(x + 1, y + 1, v11, x, y + 1, v01);
        if (b3 !== b0) left = interp(x, y + 1, v01, x, y, v00);

        switch (caseIdx) {
          case 1: case 14: segments.push([left, top]); break;
          case 2: case 13: segments.push([top, right]); break;
          case 3: case 12: segments.push([left, right]); break;
          case 4: case 11: segments.push([right, bottom]); break;
          case 6: case 9: segments.push([top, bottom]); break;
          case 7: case 8: segments.push([left, bottom]); break;
          case 5: {
            const center = (v00 + v10 + v11 + v01) / 4;
            if (center >= threshold) { segments.push([left, top]); segments.push([right, bottom]); }
            else { segments.push([top, right]); segments.push([left, bottom]); }
            break;
          }
          case 10: {
            const center = (v00 + v10 + v11 + v01) / 4;
            if (center >= threshold) { segments.push([top, right]); segments.push([left, bottom]); }
            else { segments.push([left, top]); segments.push([right, bottom]); }
            break;
          }
        }
      }
    }
    return segments;
  }

  return { extractContours };
})();
