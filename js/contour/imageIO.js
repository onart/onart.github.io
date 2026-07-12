// Load an image file into a canvas, then extract a binary "isLine" grid.
const ImageIO = (() => {

  function loadFileToCanvas(file, canvas) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(img.src);
        resolve();
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  // Returns { width, height, isLine: Uint8Array } thresholded at mid-gray.
  // By convention line pixels are dark on light background; pass invert=true
  // if the source uses bright lines on a dark background.
  function canvasToLineGrid(canvas, invert) {
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, w, h).data;
    const isLine = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      const gray = (r + g + b) / 3;
      let line = gray < 128;
      if (invert) line = !line;
      isLine[i] = line ? 1 : 0;
    }
    return { width: w, height: h, isLine };
  }

  // Returns { width, height, gray: Uint8Array } raw grayscale, for the
  // filled-levels path (depth is read from intensity, not line geometry).
  function canvasToGrayscale(canvas) {
    const w = canvas.width, h = canvas.height;
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, w, h).data;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      gray[i] = Math.round((r + g + b) / 3);
    }
    return { width: w, height: h, gray };
  }

  return { loadFileToCanvas, canvasToLineGrid, canvasToGrayscale };
})();
