const presets = {
  classic: { bloom: 46, contrast: 58, color: 52, softness: 42, grain: 26 },
  negative: { bloom: 38, contrast: 42, color: 38, softness: 48, grain: 22 },
  night: { bloom: 70, contrast: 68, color: 58, softness: 36, grain: 30 }
};

const state = {
  image: null,
  preset: "classic",
  values: { ...presets.classic },
  renderToken: 0
};

const controls = ["bloom", "contrast", "color", "softness", "grain"].reduce((all, id) => {
  all[id] = document.getElementById(id);
  return all;
}, {});

const fileInput = document.getElementById("fileInput");
const dropZone = document.getElementById("dropZone");
const canvas = document.getElementById("previewCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const emptyState = document.getElementById("emptyState");
const processing = document.getElementById("processing");
const downloadBtn = document.getElementById("downloadBtn");
const presetButtons = [...document.querySelectorAll(".preset")];

fileInput.addEventListener("change", event => {
  const file = event.target.files[0];
  if (file) loadFile(file);
});

["dragenter", "dragover"].forEach(type => {
  dropZone.addEventListener(type, event => {
    event.preventDefault();
    dropZone.classList.add("dragging");
  });
});

["dragleave", "drop"].forEach(type => {
  dropZone.addEventListener(type, event => {
    event.preventDefault();
    dropZone.classList.remove("dragging");
  });
});

dropZone.addEventListener("drop", event => {
  const file = [...event.dataTransfer.files].find(item => item.type.startsWith("image/"));
  if (file) loadFile(file);
});

presetButtons.forEach(button => {
  button.addEventListener("click", () => {
    state.preset = button.dataset.preset;
    state.values = { ...presets[state.preset] };
    presetButtons.forEach(item => item.classList.toggle("active", item === button));
    syncControls();
    render();
  });
});

Object.entries(controls).forEach(([key, control]) => {
  control.addEventListener("input", () => {
    state.values[key] = Number(control.value);
    render();
  });
});

downloadBtn.addEventListener("click", () => {
  const link = document.createElement("a");
  link.download = `gr3-hdf-${Date.now()}.jpg`;
  link.href = canvas.toDataURL("image/jpeg", 0.94);
  link.click();
});

function syncControls() {
  Object.entries(controls).forEach(([key, control]) => {
    control.value = state.values[key];
  });
}

function loadFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    const image = new Image();
    image.onload = () => {
      state.image = image;
      emptyState.style.display = "none";
      canvas.classList.add("ready");
      downloadBtn.disabled = false;
      render();
    };
    image.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function render() {
  if (!state.image) return;
  const token = ++state.renderToken;
  processing.classList.add("visible");

  requestAnimationFrame(() => {
    if (token !== state.renderToken) return;

    const { width, height } = fitDimensions(state.image.width, state.image.height, 2400);
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(state.image, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const bloomLayer = buildBloomLayer(imageData, state.values.bloom);

    applyLook(data, bloomLayer, width, height, state.values, state.preset);
    ctx.putImageData(imageData, 0, 0);
    processing.classList.remove("visible");
  });
}

function fitDimensions(width, height, maxEdge) {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale)
  };
}

function buildBloomLayer(imageData, amount) {
  const scale = 0.25;
  const width = Math.max(1, Math.round(imageData.width * scale));
  const height = Math.max(1, Math.round(imageData.height * scale));
  const layer = new Float32Array(width * height * 3);
  const src = imageData.data;
  const threshold = 172 - amount * 0.42;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = Math.min(imageData.width - 1, Math.round(x / scale));
      const sy = Math.min(imageData.height - 1, Math.round(y / scale));
      const si = (sy * imageData.width + sx) * 4;
      const lum = 0.2126 * src[si] + 0.7152 * src[si + 1] + 0.0722 * src[si + 2];
      const lift = smoothstep(threshold, 255, lum);
      const di = (y * width + x) * 3;
      layer[di] = src[si] * lift;
      layer[di + 1] = src[si + 1] * lift;
      layer[di + 2] = src[si + 2] * lift;
    }
  }

  boxBlur(layer, width, height, Math.round(7 + amount * 0.28));
  boxBlur(layer, width, height, Math.round(5 + amount * 0.18));
  return { data: layer, width, height, scale };
}

function boxBlur(data, width, height, radius) {
  if (radius < 1) return;
  const temp = new Float32Array(data.length);
  const channels = 3;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const out = (y * width + x) * channels;
      let count = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = -radius; k <= radius; k++) {
        const px = clampInt(x + k, 0, width - 1);
        const i = (y * width + px) * channels;
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        count++;
      }
      temp[out] = r / count;
      temp[out + 1] = g / count;
      temp[out + 2] = b / count;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const out = (y * width + x) * channels;
      let count = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let k = -radius; k <= radius; k++) {
        const py = clampInt(y + k, 0, height - 1);
        const i = (py * width + x) * channels;
        r += temp[i];
        g += temp[i + 1];
        b += temp[i + 2];
        count++;
      }
      data[out] = r / count;
      data[out + 1] = g / count;
      data[out + 2] = b / count;
    }
  }
}

function applyLook(data, bloomLayer, width, height, values, preset) {
  const bloomMix = values.bloom / 100 * (preset === "night" ? 0.72 : 0.56);
  const contrast = 0.82 + values.contrast / 100 * 0.48;
  const saturation = 0.72 + values.color / 100 * 0.48;
  const softness = values.softness / 100;
  const grain = values.grain / 100 * 13;
  const seedBase = width * 13 + height * 17;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const bx = clampInt(Math.round(x * bloomLayer.scale), 0, bloomLayer.width - 1);
      const by = clampInt(Math.round(y * bloomLayer.scale), 0, bloomLayer.height - 1);
      const bi = (by * bloomLayer.width + bx) * 3;
      const lum = luma(data[i], data[i + 1], data[i + 2]);
      const bloomGate = smoothstep(118, 255, lum);

      let r = data[i] + bloomLayer.data[bi] * bloomMix * bloomGate;
      let g = data[i + 1] + bloomLayer.data[bi + 1] * bloomMix * bloomGate;
      let b = data[i + 2] + bloomLayer.data[bi + 2] * bloomMix * bloomGate;

      r = toneCurve(r, contrast);
      g = toneCurve(g, contrast);
      b = toneCurve(b, contrast);

      [r, g, b] = colorGrade(r, g, b, saturation, preset);

      const vignette = 1 - radialVignette(x, y, width, height) * 0.18;
      r *= vignette;
      g *= vignette;
      b *= vignette;

      const softLift = softness * smoothstep(96, 255, luma(r, g, b)) * 10;
      r += softLift;
      g += softLift * 0.96;
      b += softLift * 0.88;

      const noise = (hashNoise(x, y, seedBase) - 0.5) * grain;
      data[i] = clamp(r + noise);
      data[i + 1] = clamp(g + noise * 0.82);
      data[i + 2] = clamp(b + noise * 0.7);
    }
  }
}

function toneCurve(value, contrast) {
  let x = value / 255;
  x = Math.pow(x, 0.96);
  x = (x - 0.5) * contrast + 0.5;
  x = x * 0.92 + 0.035;
  x = 1 - Math.pow(1 - clamp01(x), 1.22);
  return x * 255;
}

function colorGrade(r, g, b, saturation, preset) {
  let y = luma(r, g, b);
  r = y + (r - y) * saturation;
  g = y + (g - y) * saturation;
  b = y + (b - y) * saturation;

  const warm = smoothstep(22, 210, y);
  r += 7 * warm;
  g += preset === "negative" ? 2 : 4;
  b -= preset === "night" ? 2 : 7 * warm;

  const greenBias = Math.max(0, g - Math.max(r, b));
  r += greenBias * (preset === "negative" ? 0.07 : 0.1);
  g -= greenBias * 0.05;

  const blueBias = Math.max(0, b - Math.max(r, g));
  g += blueBias * 0.05;
  b -= blueBias * (preset === "night" ? 0.03 : 0.09);

  if (preset === "negative") {
    r += 3;
    g += 1;
    b -= 4;
  }

  if (preset === "night") {
    r += smoothstep(120, 255, y) * 6;
    b += smoothstep(0, 110, y) * 4;
  }

  return [r, g, b];
}

function radialVignette(x, y, width, height) {
  const dx = (x / width - 0.5) * 2;
  const dy = (y / height - 0.5) * 2;
  return clamp01(Math.sqrt(dx * dx + dy * dy) - 0.35);
}

function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function smoothstep(edge0, edge1, value) {
  const x = clamp01((value - edge0) / (edge1 - edge0));
  return x * x * (3 - 2 * x);
}

function hashNoise(x, y, seed) {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
  return n - Math.floor(n);
}

function clamp(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function clampInt(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

syncControls();
