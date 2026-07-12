// Synthetic test image generator: draws 3 nested wobbly-circle contours
// (same topology, different shape) directly onto a canvas, for quick
// pipeline testing without needing real uploaded images.
const Sample = (() => {

  function blobPoints(cx, cy, baseR, harmonics, samples = 96) {
    const pts = [];
    for (let i = 0; i < samples; i++) {
      const theta = (i / samples) * Math.PI * 2;
      let r = baseR;
      for (const h of harmonics) r += h.amp * Math.sin(h.k * theta + h.phase);
      pts.push([cx + r * Math.cos(theta), cy + r * Math.sin(theta)]);
    }
    return pts;
  }

  function drawBlob(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.stroke();
  }

  // variant: 0 or 1 selects two related-but-different harmonic sets so the
  // rings share topology but differ mainly in shape, not position.
  // scale: ring radii/amplitudes are tuned for a 100x100 canvas; pass
  // canvas.width/100 so larger resolutions keep the same proportions.
  function getRings(variant, scale = 1) {
    const base = [
      { baseR: 42, harmonics: variant === 0
          ? [{ k: 2, amp: 3, phase: 0.3 }, { k: 3, amp: 2, phase: 1.1 }]
          : [{ k: 2, amp: 6, phase: 0.3 }, { k: 3, amp: 1, phase: 1.1 }] },
      { baseR: 28, harmonics: variant === 0
          ? [{ k: 3, amp: 3, phase: 0.6 }, { k: 5, amp: 1.5, phase: 2.0 }]
          : [{ k: 3, amp: 1, phase: 0.6 }, { k: 5, amp: 4, phase: 2.0 }] },
      { baseR: 14, harmonics: variant === 0
          ? [{ k: 4, amp: 2, phase: 0.9 }]
          : [{ k: 4, amp: 4.5, phase: 0.9 }] },
    ];
    return base.map(ring => ({
      baseR: ring.baseR * scale,
      harmonics: ring.harmonics.map(h => ({ ...h, amp: h.amp * scale })),
    }));
  }

  function render(canvas, variant) {
    const w = canvas.width, h = canvas.height;
    const scale = w / 100;
    const cx = w / 2, cy = h / 2;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5 * scale;

    for (const ring of getRings(variant, scale)) {
      const pts = blobPoints(cx, cy, ring.baseR, ring.harmonics);
      drawBlob(ctx, pts);
    }
  }

  // Same nested shapes, but painted as solid bands with distinct gray levels
  // (darker inward) instead of stroked outlines.
  function renderFilled(canvas, variant) {
    const w = canvas.width, h = canvas.height;
    const scale = w / 100;
    const cx = w / 2, cy = h / 2;
    const ctx = canvas.getContext('2d');
    const rings = getRings(variant, scale);
    const levels = [250, 190, 130, 70]; // background, ring1, ring2, ring3 (innermost)

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = `rgb(${levels[0]},${levels[0]},${levels[0]})`;
    ctx.fillRect(0, 0, w, h);

    rings.forEach((ring, i) => {
      const pts = blobPoints(cx, cy, ring.baseR, ring.harmonics);
      ctx.fillStyle = `rgb(${levels[i + 1]},${levels[i + 1]},${levels[i + 1]})`;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      ctx.closePath();
      ctx.fill();
    });
  }

  return { render, renderFilled };
})();
