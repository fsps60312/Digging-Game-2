// ============================================================================
// 02-gfx.js: Surface (Canvas2D + Pixel Ops matching C# BITMAP) & Asset Loader
// ============================================================================

const FONT_FAMILY = '"Microsoft JhengHei", "微軟正黑體", "PingFang TC", "Noto Sans TC", sans-serif';

class Surface {
  constructor(w, h, existingCanvas = null) {
    if (existingCanvas) {
      this.canvas = existingCanvas;
      this.width = existingCanvas.width;
      this.height = existingCanvas.height;
    } else {
      this.width = Math.max(1, w | 0);
      this.height = Math.max(1, h | 0);
      this.canvas = document.createElement("canvas");
      this.canvas.width = this.width;
      this.canvas.height = this.height;
    }
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
  }

  static create(w, h, color = null) {
    if (w <= 0 || h <= 0) return null;
    const s = new Surface(w, h);
    if (color) {
      s.ctx.fillStyle = color.toCss();
      s.ctx.fillRect(0, 0, s.width, s.height);
    }
    return s;
  }

  static fromImage(img) {
    const s = new Surface(img.naturalWidth || img.width, img.naturalHeight || img.height);
    s.ctx.drawImage(img, 0, 0);
    return s;
  }

  get Width() { return this.width; }
  get Height() { return this.height; }
  get Size() { return new Size(this.width, this.height); }
  half() { return new PointD(0.5 * (this.width - 1), 0.5 * (this.height - 1)); }

  clone() {
    const s = new Surface(this.width, this.height);
    s.ctx.drawImage(this.canvas, 0, 0);
    return s;
  }

  subBitmap(x, y, w, h) {
    if (x instanceof Rect) {
      h = x.Height; w = x.Width; y = x.Y; x = x.X;
    }
    w = Math.round(w); h = Math.round(h);
    if (w <= 0 || h <= 0) return null;
    const s = new Surface(w, h);
    s.ctx.drawImage(this.canvas, Math.round(x), Math.round(y), w, h, 0, 0, w, h);
    return s;
  }

  // ---- Pixel Helpers ----
  _mutatePixels(fn, rect = null) {
    const rx = rect ? Math.max(0, Math.floor(rect.X)) : 0;
    const ry = rect ? Math.max(0, Math.floor(rect.Y)) : 0;
    const rw = rect ? Math.min(this.width - rx, Math.ceil(rect.Width)) : this.width;
    const rh = rect ? Math.min(this.height - ry, Math.ceil(rect.Height)) : this.height;
    if (rw <= 0 || rh <= 0) return this;
    const imgData = this.ctx.getImageData(rx, ry, rw, rh);
    fn(imgData.data, rw, rh);
    this.ctx.putImageData(imgData, rx, ry);
    return this;
  }

  transparentize(color) {
    const r = color.R, g = color.G, b = color.B;
    return this._mutatePixels((d) => {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] === r && d[i + 1] === g && d[i + 2] === b) {
          d[i + 3] = 0;
        }
      }
    });
  }

  makeTrueOrFalse() {
    return this._mutatePixels((d) => {
      for (let i = 3; i < d.length; i += 4) {
        d[i] = d[i] > 127 ? 255 : 0;
      }
    });
  }

  multiplyA(ratio) {
    if (ratio === 1.0) return this;
    const r = M.confine(ratio, 0.0, 1.0);
    return this._mutatePixels((d) => {
      for (let i = 3; i < d.length; i += 4) {
        d[i] = M.toByte(d[i] * r);
      }
    });
  }

  multiplyRGB(ratio) {
    if (ratio === 1.0) return this;
    const r = Math.max(0.0, ratio);
    return this._mutatePixels((d) => {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = M.toByte(d[i] * r);
        d[i + 1] = M.toByte(d[i + 1] * r);
        d[i + 2] = M.toByte(d[i + 2] * r);
      }
    });
  }

  merge(color, ratio) {
    if (ratio <= 0) return this;
    const r = M.confine(ratio, 0, 1);
    const inv = 1.0 - r;
    return this._mutatePixels((d) => {
      for (let i = 0; i < d.length; i += 4) {
        d[i] = (d[i] * inv + color.R * r) | 0;
        d[i + 1] = (d[i + 1] * inv + color.G * r) | 0;
        d[i + 2] = (d[i + 2] * inv + color.B * r) | 0;
        d[i + 3] = (d[i + 3] * inv + color.A * r) | 0;
      }
    });
  }

  mergeRGB(color, ratio) {
    if (ratio <= 0) return this;
    const r = M.confine(ratio, 0, 1);
    const inv = 1.0 - r;
    return this._mutatePixels((d) => {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = (d[i] * inv + color.R * r) | 0;
        d[i + 1] = (d[i + 1] * inv + color.G * r) | 0;
        d[i + 2] = (d[i + 2] * inv + color.B * r) | 0;
      }
    });
  }

  addRGB(dis) {
    if (dis === 0) return this;
    const dd = Math.round(dis);
    return this._mutatePixels((d) => {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = M.toByte(d[i] + dd);
        d[i + 1] = M.toByte(d[i + 1] + dd);
        d[i + 2] = M.toByte(d[i + 2] + dd);
      }
    });
  }

  addRMinusGB(dis) {
    if (dis === 0) return this;
    const dd = Math.round(dis);
    return this._mutatePixels((d) => {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = M.toByte(d[i] + dd);
        d[i + 1] = M.toByte(d[i + 1] - dd);
        d[i + 2] = M.toByte(d[i + 2] - dd);
      }
    });
  }

  // Fast Canvas2D gradient overlay matching BITMAP.MergeGradient_RGB!
  mergeGradientRGB(dir, color, mergeRatio, coverRatio) {
    if (mergeRatio * coverRatio <= 0.0) return this;
    const ctx = this.ctx;
    const w = this.width, h = this.height;
    let grad;
    const mr = M.confine(mergeRatio, 0, 1);
    const cStart = `rgba(${color.R},${color.G},${color.B},${mr.toFixed(4)})`;
    const cEnd = `rgba(${color.R},${color.G},${color.B},0)`;
    if (dir === Directions.Up) {
      grad = ctx.createLinearGradient(0, 0, 0, h * coverRatio);
    } else if (dir === Directions.Down) {
      grad = ctx.createLinearGradient(0, h, 0, h * (1 - coverRatio));
    } else if (dir === Directions.Left) {
      grad = ctx.createLinearGradient(0, 0, w * coverRatio, 0);
    } else {
      grad = ctx.createLinearGradient(w, 0, w * (1 - coverRatio), 0);
    }
    grad.addColorStop(0, cStart);
    grad.addColorStop(1, cEnd);
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    return this;
  }

  drawOpaque(src) {
    // Replaces opaque pixels of `this` with corresponding pixels of `src` (same size)
    const d1 = this.ctx.getImageData(0, 0, this.width, this.height);
    const d2 = src.ctx.getImageData(0, 0, src.width, src.height);
    const a = d1.data, b = d2.data;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i + 3] > 0) {
        a[i] = b[i];
        a[i + 1] = b[i + 1];
        a[i + 2] = b[i + 2];
        a[i + 3] = b[i + 3];
      }
    }
    this.ctx.putImageData(d1, 0, 0);
    return this;
  }

  drawGray(color, rect = null) {
    return this._mutatePixels((d) => {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        const ratio = (d[i] + d[i + 1] + d[i + 2]) / (255 * 3);
        d[i] = M.toByte(color.R * ratio);
        d[i + 1] = M.toByte(color.G * ratio);
        d[i + 2] = M.toByte(color.B * ratio);
      }
    }, rect);
  }

  // ---- Geometric Transforms ----
  resize(w, h) {
    if (w instanceof Size) { h = w.Height; w = w.Width; }
    w = Math.round(w); h = Math.round(h);
    if (w <= 0 || h <= 0) return null;
    if (w === this.width && h === this.height) return this.clone();
    const s = new Surface(w, h);
    s.ctx.imageSmoothingEnabled = true;
    s.ctx.drawImage(this.canvas, 0, 0, w, h);
    return s;
  }

  resizeScale(ratio) {
    if (ratio <= 0) return null;
    return this.resize(Math.round(this.width * ratio), Math.round(this.height * ratio));
  }

  resizeAxis(v, isW) {
    if (v <= 0) return null;
    return isW ? this.resize(v, this.height) : this.resize(this.width, v);
  }

  resizeReplaceTransparent(w, h) {
    w = Math.round(w); h = Math.round(h);
    if (w <= 0 || h <= 0) return null;
    const s = new Surface(w, h);
    s.ctx.imageSmoothingEnabled = false;
    s.ctx.drawImage(this.canvas, 0, 0, w, h);
    return s;
  }

  flip(isH) {
    const tmp = this.clone();
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.save();
    if (isH) {
      this.ctx.translate(this.width, 0);
      this.ctx.scale(-1, 1);
    } else {
      this.ctx.translate(0, this.height);
      this.ctx.scale(1, -1);
    }
    this.ctx.drawImage(tmp.canvas, 0, 0);
    this.ctx.restore();
    return this;
  }

  rotate90(dir) {
    let nw, nh;
    if (dir === RotateDirection.Twice) { nw = this.width; nh = this.height; }
    else { nw = this.height; nh = this.width; }
    const s = new Surface(nw, nh);
    s.ctx.save();
    if (dir === RotateDirection.Right) {
      s.ctx.translate(nw, 0);
      s.ctx.rotate(Math.PI / 2);
    } else if (dir === RotateDirection.Twice) {
      s.ctx.translate(nw, nh);
      s.ctx.rotate(Math.PI);
    } else {
      s.ctx.translate(0, nh);
      s.ctx.rotate(-Math.PI / 2);
    }
    s.ctx.drawImage(this.canvas, 0, 0);
    s.ctx.restore();
    return s;
  }

  rotate(angle, centerRef = null) {
    let a = M.mod(angle, 2.0 * Math.PI);
    const W = this.width, H = this.height;
    const cx = centerRef ? centerRef.X : (W - 1) * 0.5;
    const cy = centerRef ? centerRef.Y : (H - 1) * 0.5;
    const cos = Math.cos(a), sin = Math.sin(a);
    const absCos = Math.abs(cos), absSin = Math.abs(sin);
    const nw = Math.max(1, Math.round(H * absSin + W * absCos));
    const nh = Math.max(1, Math.round(H * absCos + W * absSin));
    const s = new Surface(nw, nh);
    s.ctx.save();
    s.ctx.translate(nw * 0.5, nh * 0.5);
    s.ctx.rotate(a);
    s.ctx.drawImage(this.canvas, -W * 0.5, -H * 0.5);
    s.ctx.restore();
    if (centerRef) {
      const dx = cx - (W - 1) * 0.5;
      const dy = cy - (H - 1) * 0.5;
      centerRef.X = (nw - 1) * 0.5 + dx * cos - dy * sin;
      centerRef.Y = (nh - 1) * 0.5 + dx * sin + dy * cos;
    }
    return s;
  }

  takeCenter(w, h) {
    if (w instanceof Size) { h = w.Height; w = w.Width; }
    const s = new Surface(w, h);
    const dx = Math.round((w - this.width) * 0.5);
    const dy = Math.round((h - this.height) * 0.5);
    s.ctx.drawImage(this.canvas, dx, dy);
    return s;
  }

  removeTransparentEdge() {
    const img = this.ctx.getImageData(0, 0, this.width, this.height);
    const d = img.data;
    let minX = this.width, minY = this.height, maxX = -1, maxY = -1;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (d[(y * this.width + x) * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    return this.subBitmap(minX, minY, maxX - minX + 1, maxY - minY + 1);
  }

  join(bmp, centerRef, dir) {
    if (!bmp) return this;
    const c = centerRef || this.half();
    if (dir === Directions.Up) {
      const dis = Math.round(c.X - 0.5 * bmp.width);
      const w1 = Math.min(0, dis), w2 = Math.max(this.width, dis + bmp.width);
      if (centerRef) { centerRef.X += -w1; centerRef.Y += bmp.height; }
      const ans = new Surface(w2 - w1, this.height + bmp.height);
      ans.ctx.drawImage(bmp.canvas, Math.max(0, dis), 0);
      ans.ctx.drawImage(this.canvas, Math.max(0, -dis), bmp.height);
      return ans;
    } else if (dir === Directions.Down) {
      const dis = Math.round(c.X - 0.5 * bmp.width);
      const w1 = Math.min(0, dis), w2 = Math.max(this.width, dis + bmp.width);
      if (centerRef) { centerRef.X += -w1; }
      const ans = new Surface(w2 - w1, this.height + bmp.height);
      ans.ctx.drawImage(this.canvas, Math.max(0, -dis), 0);
      ans.ctx.drawImage(bmp.canvas, Math.max(0, dis), this.height);
      return ans;
    } else if (dir === Directions.Left) {
      const dis = Math.round(c.Y - 0.5 * bmp.height);
      const h1 = Math.min(0, dis), h2 = Math.max(this.height, dis + bmp.height);
      if (centerRef) { centerRef.X += bmp.width; centerRef.Y += -h1; }
      const ans = new Surface(this.width + bmp.width, h2 - h1);
      ans.ctx.drawImage(bmp.canvas, 0, Math.max(0, dis));
      ans.ctx.drawImage(this.canvas, bmp.width, Math.max(0, -dis));
      return ans;
    } else { // Right
      const dis = Math.round(c.Y - 0.5 * bmp.height);
      const h1 = Math.min(0, dis), h2 = Math.max(this.height, dis + bmp.height);
      if (centerRef) { centerRef.Y += -h1; }
      const ans = new Surface(this.width + bmp.width, h2 - h1);
      ans.ctx.drawImage(this.canvas, 0, Math.max(0, -dis));
      ans.ctx.drawImage(bmp.canvas, this.width, Math.max(0, dis));
      return ans;
    }
  }

  // ---- Drawing Primitives ----
  drawRectangle(breadth, backColor, outlineColor) {
    const ctx = this.ctx;
    ctx.fillStyle = backColor.toCss();
    ctx.fillRect(0, 0, this.width, this.height);
    if (breadth > 0 && outlineColor) {
      ctx.fillStyle = outlineColor.toCss();
      ctx.fillRect(0, 0, this.width, breadth);
      ctx.fillRect(0, this.height - breadth, this.width, breadth);
      ctx.fillRect(0, 0, breadth, this.height);
      ctx.fillRect(this.width - breadth, 0, breadth, this.height);
    }
    return this;
  }

  drawLine(color, sp, ep) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color.toCss();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sp.X, sp.Y);
    ctx.lineTo(ep.X, ep.Y);
    ctx.stroke();
    ctx.restore();
    return this;
  }

  drawCircle(center, r, color) {
    if (r <= 0 || color.A <= 0) return this;
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = color.toCss();
    ctx.beginPath();
    ctx.arc(center.X, center.Y, r, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
    return this;
  }

  paste(src, p, mode = ImagePasteMode.Transparent, region = null, srcRect = null) {
    if (!src) return this;
    const x = Math.round(p.X), y = Math.round(p.Y);
    const ctx = this.ctx;
    ctx.save();
    if (region && !region.isEmpty()) {
      ctx.beginPath();
      ctx.rect(region.X, region.Y, region.Width, region.Height);
      ctx.clip();
    }
    if (srcRect) {
      if (mode === ImagePasteMode.Overwrite) {
        ctx.clearRect(x, y, srcRect.Width, srcRect.Height);
      }
      ctx.drawImage(src.canvas, srcRect.X, srcRect.Y, srcRect.Width, srcRect.Height, x, y, srcRect.Width, srcRect.Height);
    } else {
      if (mode === ImagePasteMode.Overwrite) {
        ctx.clearRect(x, y, src.width, src.height);
      }
      ctx.drawImage(src.canvas, x, y);
    }
    ctx.restore();
    return this;
  }

  pasteText(text, p, color, fontPx = 20, bold = true, align = StringAlign.Left, rowAlign = StringRowAlign.Up) {
    const ctx = this.ctx;
    const lines = String(text).replace(/\r\n/g, "\n").split("\n");
    const lineH = Math.ceil(fontPx * 1.28);
    const totalH = lines.length * lineH;
    ctx.save();
    ctx.font = `${bold ? "bold " : ""}${fontPx}px ${FONT_FAMILY}`;
    ctx.fillStyle = color.toCss();
    ctx.textBaseline = "top";
    ctx.textAlign = align === StringAlign.Middle ? "center" : (align === StringAlign.Right ? "right" : "left");
    let startY = p.Y;
    if (rowAlign === StringRowAlign.Middle) startY -= totalH * 0.5;
    else if (rowAlign === StringRowAlign.Down) startY -= totalH;
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], p.X, startY + i * lineH);
    }
    ctx.restore();
    return this;
  }
}

// ---- Text-to-Surface Helpers (matching STRING.cs) ----
const _measureCanvas = document.createElement("canvas");
const _measureCtx = _measureCanvas.getContext("2d");

const TextGfx = {
  measure(text, fontPx, bold = true) {
    _measureCtx.font = `${bold ? "bold " : ""}${fontPx}px ${FONT_FAMILY}`;
    const lines = String(text).replace(/\r\n/g, "\n").split("\n");
    let maxW = 1;
    for (const line of lines) {
      const w = _measureCtx.measureText(line).width;
      if (w > maxW) maxW = w;
    }
    const lineH = Math.ceil(fontPx * 1.3);
    return { width: Math.ceil(maxW + 4), height: Math.max(1, lines.length * lineH), lineH, lines };
  },

  toSurface(text, fontPx, color, bold = true, align = StringAlign.Left, backColor = null) {
    const m = TextGfx.measure(text, fontPx, bold);
    const s = Surface.create(m.width, m.height, backColor);
    const x = align === StringAlign.Middle ? m.width * 0.5 : (align === StringAlign.Right ? m.width - 2 : 2);
    s.pasteText(text, new PointD(x, 0), color, fontPx, bold, align, StringRowAlign.Up);
    return s;
  },

  fitToSize(text, sz, color = new Color(0, 0, 0), bold = true, align = StringAlign.Middle, backColor = null) {
    let lo = 6, hi = Math.max(8, sz.Height);
    let best = lo;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const m = TextGfx.measure(text, mid, bold);
      if (m.width <= sz.Width - 6 && m.height <= sz.Height - 2) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (backColor) {
      const s = Surface.create(sz.Width, sz.Height, backColor);
      const x = align === StringAlign.Middle ? sz.Width * 0.5 : (align === StringAlign.Right ? sz.Width - 3 : 3);
      s.pasteText(text, new PointD(x, sz.Height * 0.5), color, best, bold, align, StringRowAlign.Middle);
      return s;
    }
    return TextGfx.toSurface(text, best, color, bold, align, null);
  },

  wrapToWidth(text, width, fontPx, color, bold = true, align = StringAlign.Left, backColor = null, minSize = null) {
    _measureCtx.font = `${bold ? "bold " : ""}${fontPx}px ${FONT_FAMILY}`;
    const rawParas = String(text).replace(/\r\n/g, "\n").split("\n");
    const wrapped = [];
    const maxW = Math.max(20, width - 8);
    for (const para of rawParas) {
      if (para.length === 0) { wrapped.push(""); continue; }
      const words = para.split(" ");
      let cur = "";
      for (const word of words) {
        const test = cur ? cur + " " + word : word;
        if (_measureCtx.measureText(test).width <= maxW) {
          cur = test;
        } else {
          if (cur) wrapped.push(cur);
          // Break very long single tokens if needed
          if (_measureCtx.measureText(word).width > maxW) {
            let chunk = "";
            for (const ch of word) {
              if (_measureCtx.measureText(chunk + ch).width > maxW && chunk) {
                wrapped.push(chunk);
                chunk = ch;
              } else {
                chunk += ch;
              }
            }
            cur = chunk;
          } else {
            cur = word;
          }
        }
      }
      if (cur) wrapped.push(cur);
    }
    const lineH = Math.ceil(fontPx * 1.3);
    const h = Math.max(minSize ? minSize.Height : 1, wrapped.length * lineH + 6);
    const w = Math.max(minSize ? minSize.Width : 1, width);
    const s = Surface.create(w, h, backColor);
    const x = align === StringAlign.Middle ? w * 0.5 : (align === StringAlign.Right ? w - 4 : 4);
    s.pasteText(wrapped.join("\n"), new PointD(x, 3), color, fontPx, bold, align, StringRowAlign.Up);
    return s;
  }
};

// ---- Asset Loader ----
const Assets = {
  baseUrl: "",
  images: {},
  total: 0,
  loaded: 0,

  MANIFEST: [
    "Picture/GoodBye.webp",
    "Picture/Block/Ground.png", "Picture/Block/Rock.png", "Picture/Block/Soil.png",
    "Picture/Block/Coal.png", "Picture/Block/Sulfur.png", "Picture/Block/Copper.png",
    "Picture/Block/Iron.png", "Picture/Block/Crystal.png", "Picture/Block/Jadeite.png",
    "Picture/Block/Silver.png", "Picture/Block/Gold.png", "Picture/Block/Emerald.png",
    "Picture/Block/Ruby.png", "Picture/Block/Sapphire.png", "Picture/Block/Diamond.png",
    "Picture/Block/Lava.png",
    "Picture/Effects/Clod/0.png", "Picture/Effects/Clod/1.png", "Picture/Effects/Clod/2.png",
    "Picture/Effects/Clod/3.png", "Picture/Effects/Clod/4.png", "Picture/Effects/Clod/5.png",
    "Picture/Effects/Explode/0.png",
    "Picture/Panel/Altimeter/Disk.png",
    "Picture/Panel/Gas Guage/Empty.png", "Picture/Panel/Gas Guage/Frame.png",
    "Picture/Panel/Gas Guage/Fuel.png", "Picture/Panel/Gas Guage/Top.png",
    "Picture/Panel/Health/Empty.png", "Picture/Panel/Health/Full.png",
    "Picture/Pod/Arrow.png", "Picture/Pod/Drill.png", "Picture/Pod/Machine.png", "Picture/Pod/Propel.png",
    "Picture/Sky/Moon.png", "Picture/Sky/Sun/Base.png",
    "Picture/Sky/Planet/Mercury.png", "Picture/Sky/Planet/Venus.png", "Picture/Sky/Planet/Earth.png",
    "Picture/Sky/Planet/Mars.png", "Picture/Sky/Planet/Jupiter.png", "Picture/Sky/Planet/Saturn.png",
    "Picture/Sky/Planet/Uranus.png", "Picture/Sky/Planet/Neptune.png", "Picture/Sky/Planet/Pluto.png",
    "Picture/Sky/Weapon/Cannon Ball.png", "Picture/Sky/Weapon/Cannon.png",
    "Picture/Sky/Weapon/Gun Bullet.png", "Picture/Sky/Weapon/Gun.png",
    "Picture/Sky/Weapon/Missile Launcher.png", "Picture/Sky/Weapon/Missile.png",
    "Picture/Station/Gas Station/Exterior.png", "Picture/Station/Gas Station/Panel.png",
    "Picture/Station/Gas Station/Empty Tank.png", "Picture/Station/Gas Station/Full Tank.png",
    "Picture/Station/Gas Station/Your Budget.png", "Picture/Station/Gas Station/Fill Tank Cost.png",
    "Picture/Station/Gas Station/Number Monitor/Panel.png", "Picture/Station/Gas Station/Number Monitor/Numbers.png",
    "Picture/Station/Grocery Store/Exterior.png", "Picture/Station/Grocery Store/Panel.png",
    "Picture/Station/Grocery Store/Layout Rectangle.png",
    "Picture/Station/Grocery Store/Items/Small Dynamic.png", "Picture/Station/Grocery Store/Items/Big Dynamic.png",
    "Picture/Station/Grocery Store/Items/Barrel.png", "Picture/Station/Grocery Store/Items/First Aid.png",
    "Picture/Station/Grocery Store/Items/Any Door.png",
    "Picture/Station/Maintenance Plant/Exterior.png", "Picture/Station/Maintenance Plant/Panel.png",
    "Picture/Station/Maintenance Plant/Gear/Background.png", "Picture/Station/Maintenance Plant/Gear/Outline.png",
    "Picture/Station/Ore Processing Zone/Exterior.png", "Picture/Station/Ore Processing Zone/Panel.png",
    "Picture/Station/Ore Processing Zone/Layout Rectangle.png", "Picture/Station/Ore Processing Zone/Today's Material Prices.png",
    "Picture/Station/Upgrade Plant/Exterior.png", "Picture/Station/Upgrade Plant/Panel.png"
  ],

  normalizeKey(path) {
    let k = path.replace(/\\/g, "/");
    if (k.startsWith("Picture/Station/Upgrade Plant/") && k.endsWith(".png") && !k.endsWith("Exterior.png") && !k.endsWith("Panel.png")) {
      k = k.slice(0, -4) + ".webp";
    }
    if (k === "Picture/GoodBye.png") k = "Picture/GoodBye.webp";
    return k;
  },

  encodeUrlPath(relPath) {
    return relPath.split("/").map(seg => encodeURIComponent(seg)).join("/");
  },

  get(path) {
    const k = Assets.normalizeKey(path);
    const s = Assets.images[k];
    if (!s) throw new Error("Missing image asset: " + k);
    return s;
  },

  baseUrls: [],

  _loadImageOnce(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Image load error: " + url));
      img.src = url;
    });
  },

  async _resolveBaseUrl(candidates) {
    const list = (Array.isArray(candidates) ? candidates : [candidates]).map(u =>
      u.endsWith("/") ? u : (u ? u + "/" : "")
    );
    Assets.baseUrls = list;
    if (list.length <= 1) {
      Assets.baseUrl = list[0] || "";
      return Assets.baseUrl;
    }
    const probeRel = "Picture/Pod/Machine.png";
    for (const base of list) {
      try {
        const img = await Assets._loadImageOnce(base + Assets.encodeUrlPath(probeRel));
        Assets.baseUrl = base;
        Assets.images[probeRel] = Surface.fromImage(img);
        return base;
      } catch (_) {}
    }
    Assets.baseUrl = list[0];
    return Assets.baseUrl;
  },

  async _loadImageWithRetry(rel, maxRetries = 4) {
    if (Assets.images[rel]) return Assets.images[rel];
    const encoded = Assets.encodeUrlPath(rel);
    const bases = Assets.baseUrls.length > 0 ? Assets.baseUrls : [Assets.baseUrl];
    const startIdx = Math.max(0, bases.indexOf(Assets.baseUrl));
    const delays = [300, 700, 1500, 3000];
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const base = bases[(startIdx + (attempt >= 2 ? attempt - 1 : 0)) % bases.length];
      try {
        const img = await Assets._loadImageOnce(base + encoded);
        const surf = Surface.fromImage(img);
        Assets.images[rel] = surf;
        return surf;
      } catch (_) {
        if (attempt < maxRetries) {
          await new Promise(r => setTimeout(r, delays[attempt] || 2000));
        }
      }
    }
    console.warn("Failed to load asset after retries:", rel);
    const fallback = Surface.create(32, 32, new Color(255, 0, 255));
    Assets.images[rel] = fallback;
    return fallback;
  },

  async loadAll(baseUrlOrList, onProgress) {
    await Assets._resolveBaseUrl(baseUrlOrList);
    const list = Assets.MANIFEST.slice();
    for (const cat of ["Engine", "Drill", "Tank", "Shield", "Cargo"]) {
      for (let lv = 0; lv < 9; lv++) {
        list.push(`Picture/Station/Upgrade Plant/${cat}/LV${lv}.webp`);
      }
    }
    Assets.total = list.length;
    Assets.loaded = 0;

    // Concurrency-limited worker pool (max 6 in-flight) to avoid GitHub/CDN 403 rate limiting
    const CONCURRENCY = 6;
    let nextIdx = 0;
    const worker = async () => {
      while (nextIdx < list.length) {
        const rel = list[nextIdx++];
        await Assets._loadImageWithRetry(rel, 4);
        Assets.loaded++;
        if (onProgress) onProgress(Assets.loaded, Assets.total, rel);
      }
    };
    const workers = [];
    for (let i = 0; i < CONCURRENCY; i++) workers.push(worker());
    await Promise.all(workers);
  }
};
