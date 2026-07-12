// Given a binary line grid, recover nesting depth of each background region
// purely via connected-component labeling + adjacency graph (no explicit
// polygon/hierarchy extraction, no cv2 needed).
//
// Convention (Rosenfeld): line pixels use 8-connectivity, background pixels
// use 4-connectivity. This avoids the classic crossing paradox where a
// diagonal line fails to separate two 4-connected background regions.
const Regions = (() => {

  function labelComponents(width, height, mask, wantMask, connectivity) {
    // mask: Uint8Array, 1 where pixel belongs to the set being labeled.
    // wantMask: value (0/1) selecting which pixels to label.
    const label = new Int32Array(width * height).fill(-1);
    const neighbors4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const neighbors8 = neighbors4.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
    const nbrs = connectivity === 8 ? neighbors8 : neighbors4;
    let next = 0;
    const stack = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (mask[idx] !== wantMask || label[idx] !== -1) continue;
        label[idx] = next;
        stack.push(idx);
        while (stack.length) {
          const cur = stack.pop();
          const cy = (cur / width) | 0, cx = cur % width;
          for (const [dx, dy] of nbrs) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
            const nIdx = ny * width + nx;
            if (mask[nIdx] === wantMask && label[nIdx] === -1) {
              label[nIdx] = next;
              stack.push(nIdx);
            }
          }
        }
        next++;
      }
    }
    return { label, count: next };
  }

  // Returns { numLevels, masks: [Uint8Array,...] } masks[0] = depth>=1 (outermost interior)
  // ... masks[numLevels-1] = depth>=numLevels (innermost blob).
  function buildDepthMasks(width, height, isLine) {
    const bg = labelComponents(width, height, isLine, 0, 4);
    const ln = labelComponents(width, height, isLine, 1, 8);

    if (bg.count === 0) return { numLevels: 0, masks: [] };

    // adjacency[curveId] = Set of background labels touching that curve
    const adjacency = Array.from({ length: ln.count }, () => new Set());
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (!isLine[idx]) continue;
        const curveId = ln.label[idx];
        const nbrs4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (const [dx, dy] of nbrs4) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const nIdx = ny * width + nx;
          if (!isLine[nIdx]) adjacency[curveId].add(bg.label[nIdx]);
        }
      }
    }

    // find exterior background label (touches image border)
    function findExteriorLabel() {
      for (let x = 0; x < width; x++) {
        for (const y of [0, height - 1]) {
          const idx = y * width + x;
          if (!isLine[idx]) return bg.label[idx];
        }
      }
      for (let y = 0; y < height; y++) {
        for (const x of [0, width - 1]) {
          const idx = y * width + x;
          if (!isLine[idx]) return bg.label[idx];
        }
      }
      return 0; // degenerate fallback
    }
    const exterior = findExteriorLabel();

    // build region graph: regionId -> [{neighborRegion, curveId}]
    const graph = Array.from({ length: bg.count }, () => []);
    for (let c = 0; c < ln.count; c++) {
      const regs = Array.from(adjacency[c]);
      if (regs.length === 2) {
        graph[regs[0]].push({ to: regs[1], curveId: c });
        graph[regs[1]].push({ to: regs[0], curveId: c });
      }
      // if a curve touches only 1 (or 0/3+) regions it's a degenerate/open
      // stroke; ignore it for depth purposes.
    }

    // BFS from exterior over region graph -> depth per region
    const regionDepth = new Int32Array(bg.count).fill(-1);
    regionDepth[exterior] = 0;
    const queue = [exterior];
    while (queue.length) {
      const r = queue.shift();
      for (const { to } of graph[r]) {
        if (regionDepth[to] === -1) {
          regionDepth[to] = regionDepth[r] + 1;
          queue.push(to);
        }
      }
    }
    // any region unreached (shouldn't happen for single-blob nested topology)
    for (let r = 0; r < bg.count; r++) if (regionDepth[r] === -1) regionDepth[r] = 0;

    // curve depth = depth of the deeper (child) side
    const curveDepth = new Int32Array(ln.count).fill(0);
    for (let c = 0; c < ln.count; c++) {
      const regs = Array.from(adjacency[c]);
      if (regs.length === 2) {
        curveDepth[c] = Math.max(regionDepth[regs[0]], regionDepth[regs[1]]);
      }
    }

    let numLevels = 0;
    for (let r = 0; r < bg.count; r++) numLevels = Math.max(numLevels, regionDepth[r]);

    const masks = [];
    for (let k = 1; k <= numLevels; k++) {
      const m = new Uint8Array(width * height);
      for (let idx = 0; idx < width * height; idx++) {
        if (isLine[idx]) {
          m[idx] = curveDepth[ln.label[idx]] >= k ? 1 : 0;
        } else {
          m[idx] = regionDepth[bg.label[idx]] >= k ? 1 : 0;
        }
      }
      masks.push(m);
    }

    return { numLevels, masks };
  }

  return { buildDepthMasks, labelComponents };
})();
