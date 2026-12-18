// ============================================================================
// Digging Game 2 (鑽礦遊戲2 v2.2.16) - Web Port
// 01-utils.js: Constants, Enums, Math/Point/Color/Random/NormalDistribute/Encoder/Scroll
// ============================================================================

const CONST = {
  FILLMARK0: String.fromCharCode(1),
  FILLMARK1: String.fromCharCode(2),
  FILLMARK2: String.fromCharCode(3),
  FILLMARK3: String.fromCharCode(4),
  EXP: 1e-9,
  UpdateFrequency: 60.0,
  GRAVITY_ACCELERATE: 0.098,
  get OneDay() { return 30.0; },
  get OneHour() { return this.OneDay / 24.0; },
  get OneMinute() { return this.OneHour / 60.0; },
  get OneSecond() { return this.OneMinute / 60.0; }
};

const RotateDirection = { Right: 0, Twice: 1, Left: 2 };
const ImagePasteMode = { Overwrite: 0, Transparent: 1, Gradient: 2 };
const Directions = { Up: 0, Down: 1, Left: 2, Right: 3 };
const EffectDock = { World: 0, Screen: 1, Pod: 2 };
const StringAlign = { Left: 0, Middle: 1, Right: 2 };
const StringRowAlign = { Up: 0, Middle: 1, Down: 2 };
const WeaponType = { Gun: 0, Cannon: 1, Missile: 2 };

const Things = {
  Border: "Border",
  Ground: "Ground",
  Rock: "Rock",
  Soil: "Soil",
  Coal: "Coal",
  Sulfur: "Sulfur",
  Copper: "Copper",
  Iron: "Iron",
  Crystal: "Crystal",
  Jadeite: "Jadeite",
  Silver: "Silver",
  Gold: "Gold",
  Emerald: "Emerald",
  Ruby: "Ruby",
  Sapphire: "Sapphire",
  Diamond: "Diamond",
  Lava: "Lava",
  Gas_Station: "Gas Station",
  Ore_Processing_Zone: "Ore Processing Zone",
  Upgrade_Shop: "Upgrade Shop",
  Grocery_Store: "Grocery Store"
};

const Keys = {
  Up: "Up", Down: "Down", Left: "Left", Right: "Right",
  LButton: "LButton", RButton: "RButton",
  ControlKey: "ControlKey", ShiftKey: "ShiftKey",
  P: "P", Escape: "Escape",
  W: "W", S: "S", A: "A", D: "D",
  M: "M", Q: "Q", Back: "Back",
  N: "N", B: "B", O: "O", K: "K",
  D1: "D1", D2: "D2", D3: "D3", D4: "D4", D5: "D5"
};

function mapDomKey(e) {
  switch (e.code) {
    case "ArrowUp": return Keys.Up;
    case "ArrowDown": return Keys.Down;
    case "ArrowLeft": return Keys.Left;
    case "ArrowRight": return Keys.Right;
    case "ControlLeft": case "ControlRight": return Keys.ControlKey;
    case "ShiftLeft": case "ShiftRight": return Keys.ShiftKey;
    case "Escape": return Keys.Escape;
    case "Backspace": return Keys.Back;
    case "KeyW": return Keys.W;
    case "KeyS": return Keys.S;
    case "KeyA": return Keys.A;
    case "KeyD": return Keys.D;
    case "KeyP": return Keys.P;
    case "KeyM": return Keys.M;
    case "KeyQ": return Keys.Q;
    case "KeyN": return Keys.N;
    case "KeyB": return Keys.B;
    case "KeyO": return Keys.O;
    case "KeyK": return Keys.K;
    case "Digit1": case "Numpad1": return Keys.D1;
    case "Digit2": case "Numpad2": return Keys.D2;
    case "Digit3": case "Numpad3": return Keys.D3;
    case "Digit4": case "Numpad4": return Keys.D4;
    case "Digit5": case "Numpad5": return Keys.D5;
    default: return null;
  }
}

// ---- Math / Extension Helpers ----
const M = {
  round(v) { return Math.round(v); },
  floor(v) { return Math.floor(v); },
  ceil(v) { return Math.ceil(v); },
  mod(v, div) { return ((v % div) + div) % div; },
  atRange(v, l, r) { return v >= l && v <= r; },
  approach(v, t, dis) {
    if (v < t) return v + Math.min(t - v, dis);
    return v - Math.min(v - t, dis);
  },
  approachAngle(v, t, maxperiod) {
    const dis = Math.PI / (CONST.UpdateFrequency * maxperiod);
    const d1 = M.mod(t - v, 2.0 * Math.PI);
    if (d1 <= Math.PI) return v + Math.min(d1, dis);
    const d2 = M.mod(v - t, 2.0 * Math.PI);
    return v - Math.min(d2, dis);
  },
  merge(v, t, ratio) { return v + (t - v) * ratio; },
  toByte(v) {
    if (v >= 255) return 255;
    if (v <= 0) return 0;
    return Math.round(v);
  },
  confine(v, l, r) {
    if (v < l) return l;
    if (v > r) return r;
    return v;
  },
  confineAbs(v, maxAbs) { return M.confine(v, -maxAbs, maxAbs); },
  asAngle(v) { return new PointD(Math.sin(v), -Math.cos(v)); },
  dirToDouble(d) {
    switch (d) {
      case Directions.Up: return 0.0;
      case Directions.Right: return 0.5 * Math.PI;
      case Directions.Down: return Math.PI;
      case Directions.Left: return 1.5 * Math.PI;
      default: return 0.0;
    }
  }
};

// ---- Point / Size / Rect / PointD ----
class Point {
  constructor(x = 0, y = 0) {
    this.X = x | 0;
    this.Y = y | 0;
  }
  clone() { return new Point(this.X, this.Y); }
  add(dx, dy) {
    if (dx instanceof Point) return new Point(this.X + dx.X, this.Y + dx.Y);
    return new Point(this.X + dx, this.Y + dy);
  }
  addX(dx) { return new Point(this.X + dx, this.Y); }
  addY(dy) { return new Point(this.X, this.Y + dy); }
  equals(p) { return p && this.X === p.X && this.Y === p.Y; }
  atRange(rect) {
    if (!rect || (rect.Width === 0 && rect.Height === 0 && rect.X === 0 && rect.Y === 0)) return true;
    return this.X >= rect.X && this.X < rect.X + rect.Width && this.Y >= rect.Y && this.Y < rect.Y + rect.Height;
  }
  getRectangle(p2) {
    const x1 = Math.min(this.X, p2.X), y1 = Math.min(this.Y, p2.Y);
    const x2 = Math.max(this.X, p2.X), y2 = Math.max(this.Y, p2.Y);
    return new Rect(x1, y1, x2 - x1, y2 - y1);
  }
  static parse(s) {
    const m = s.match(/\(\s*(-?\d+)\s*,\s*(-?\d+)\s*\)/);
    if (!m) throw new Error("Invalid Point: " + s);
    return new Point(parseInt(m[1], 10), parseInt(m[2], 10));
  }
}

class Size {
  constructor(w = 0, h = 0) {
    this.Width = w | 0;
    this.Height = h | 0;
  }
  half() { return new PointD(0.5 * (this.Width - 1), 0.5 * (this.Height - 1)); }
  min() { return Math.min(this.Width, this.Height); }
  multiply(k) { return new Size(Math.round(this.Width * k), Math.round(this.Height * k)); }
  toPointD() { return new PointD(this.Width, this.Height); }
  equals(s) { return s && this.Width === s.Width && this.Height === s.Height; }
}

class Rect {
  constructor(x = 0, y = 0, w = 0, h = 0) {
    this.X = x;
    this.Y = y;
    this.Width = w;
    this.Height = h;
  }
  get Location() { return new Point(this.X, this.Y); }
  set Location(p) { this.X = p.X; this.Y = p.Y; }
  get Size() { return new Size(this.Width, this.Height); }
  set Size(s) { this.Width = s.Width; this.Height = s.Height; }
  isEmpty() { return this.X === 0 && this.Y === 0 && this.Width === 0 && this.Height === 0; }
  clone() { return new Rect(this.X, this.Y, this.Width, this.Height); }
}

class PointD {
  constructor(x = 0, y = 0) {
    if (x instanceof PointD || x instanceof Point) {
      this.X = x.X;
      this.Y = x.Y;
    } else if (x instanceof Size) {
      this.X = x.Width;
      this.Y = x.Height;
    } else {
      this.X = x;
      this.Y = y;
    }
  }
  clone() { return new PointD(this.X, this.Y); }
  get Round() { return new Point(Math.round(this.X), Math.round(this.Y)); }
  get Floor() { return new Point(Math.floor(this.X), Math.floor(this.Y)); }
  get Ceiling() { return new Point(Math.ceil(this.X), Math.ceil(this.Y)); }
  neg() { return new PointD(-this.X, -this.Y); }
  abs() { return new PointD(Math.abs(this.X), Math.abs(this.Y)); }
  addX(dx, ratio = 1.0) { return new PointD(this.X + dx * ratio, this.Y); }
  addY(dy, ratio = 1.0) { return new PointD(this.X, this.Y + dy * ratio); }
  add(dx, dy = 1.0, ratio = 1.0) {
    if (dx instanceof PointD || dx instanceof Point) {
      return new PointD(this.X + dx.X * dy, this.Y + dx.Y * dy);
    }
    return new PointD(this.X + dx * ratio, this.Y + dy * ratio);
  }
  sub(b) { return new PointD(this.X - b.X, this.Y - b.Y); }
  mul(b) {
    if (b instanceof PointD) return new PointD(this.X * b.X, this.Y * b.Y);
    if (b instanceof Size) return new PointD(this.X * b.Width, this.Y * b.Height);
    return new PointD(this.X * b, this.Y * b);
  }
  div(b) {
    if (b instanceof PointD) return new PointD(this.X / b.X, this.Y / b.Y);
    if (b instanceof Size) return new PointD(this.X / b.Width, this.Y / b.Height);
    return new PointD(this.X / b, this.Y / b);
  }
  hypot() { return Math.sqrt(this.X * this.X + this.Y * this.Y); }
  yWhenAddXTo(x, vec) { return this.Y + ((x - this.X) / vec.X) * vec.Y; }
  xWhenAddYTo(y, vec) { return this.X + ((y - this.Y) / vec.Y) * vec.X; }
  angle() {
    let angle;
    const x = -this.Y;
    const y = this.X;
    if (Math.abs(y) < Math.abs(x)) {
      angle = Math.atan(y / x);
      if (x < 0) angle += Math.PI;
    } else {
      const xx = y;
      const yy = -x;
      angle = Math.atan(yy / xx);
      if (xx < 0) angle += Math.PI;
      angle += 0.5 * Math.PI;
    }
    return angle;
  }
  atRangeRect(rect) {
    return M.atRange(this.X, rect.X, rect.X + rect.Width) && M.atRange(this.Y, rect.Y, rect.Y + rect.Height);
  }
  atRangeCenter(center, sz) {
    const sx = (sz instanceof Size) ? sz.Width : sz.X;
    const sy = (sz instanceof Size) ? sz.Height : sz.Y;
    const hfx = sx * 0.5, hfy = sy * 0.5;
    return M.atRange(this.X, center.X - hfx, center.X + hfx) && M.atRange(this.Y, center.Y - hfy, center.Y + hfy);
  }
  approach(t, speed) {
    const diff = t.sub(this);
    const d = diff.hypot();
    if (d <= speed) return t.clone();
    return this.add(diff.div(d).mul(speed));
  }
  toSaveString() { return `{X=${this.X.toFixed(10)},Y=${this.Y.toFixed(10)}}`; }
  static parse(s) {
    const i0 = s.indexOf("{X=") + 3;
    const i1 = s.indexOf(",Y=");
    const i2 = i1 + 3;
    const i3 = s.indexOf("}");
    return new PointD(parseFloat(s.substring(i0, i1)), parseFloat(s.substring(i2, i3)));
  }
}

// ---- Color ----
class Color {
  constructor(a, r, g, b) {
    if (b === undefined) {
      this.A = 255;
      this.R = a | 0;
      this.G = r | 0;
      this.B = g | 0;
    } else {
      this.A = a | 0;
      this.R = r | 0;
      this.G = g | 0;
      this.B = b | 0;
    }
  }
  static fromArgb(a, r, g, b) { return new Color(a, r, g, b); }
  addRGB(dis) { return new Color(this.A, M.toByte(this.R + dis), M.toByte(this.G + dis), M.toByte(this.B + dis)); }
  multiplyRGB(ratio) { return new Color(this.A, M.toByte(this.R * ratio), M.toByte(this.G * ratio), M.toByte(this.B * ratio)); }
  multiplyA(ratio) { return new Color(M.toByte(this.A * ratio), this.R, this.G, this.B); }
  merge(t, ratio) {
    return new Color(
      M.toByte(M.merge(this.A, t.A, ratio)),
      M.toByte(M.merge(this.R, t.R, ratio)),
      M.toByte(M.merge(this.G, t.G, ratio)),
      M.toByte(M.merge(this.B, t.B, ratio))
    );
  }
  rgbSum() { return this.R + this.G + this.B; }
  toCss() { return `rgba(${this.R},${this.G},${this.B},${(this.A / 255).toFixed(4)})`; }
  static fromRToG(ratio) {
    if (ratio <= 0.5) return new Color(255, M.toByte(255 * (ratio / 0.5)), 0);
    return new Color(M.toByte(255 * ((1.0 - ratio) / 0.5)), 255, 0);
  }
}

// ---- RANDOM (matching C# System.Random semantics) ----
const RANDOM = {
  next(min, max) {
    if (min === undefined) return Math.floor(Math.random() * 2147483647);
    if (max === undefined) return Math.floor(Math.random() * min);
    if (min >= max) return min;
    return min + Math.floor(Math.random() * (max - min));
  },
  nextDouble(a, b) {
    if (a === undefined) return Math.random();
    if (b === undefined) return -a + 2.0 * a * Math.random();
    return a + (b - a) * Math.random();
  },
  nextByte() { return RANDOM.next(0, 255); },
  nextColor(preColor, dis) {
    if (preColor instanceof Color) {
      return new Color(
        preColor.A,
        M.toByte(preColor.R + RANDOM.next(-dis, dis)),
        M.toByte(preColor.G + RANDOM.next(-dis, dis)),
        M.toByte(preColor.B + RANDOM.next(-dis, dis))
      );
    }
    const A = preColor === undefined ? 255 : preColor;
    return new Color(A, RANDOM.next(0, 255), RANDOM.next(0, 255), RANDOM.next(0, 255));
  },
  nextPointD(rangeOrRect) {
    if (rangeOrRect instanceof Rect) {
      return new PointD(
        RANDOM.nextDouble(rangeOrRect.X, rangeOrRect.X + rangeOrRect.Width),
        RANDOM.nextDouble(rangeOrRect.Y, rangeOrRect.Y + rangeOrRect.Height)
      );
    }
    return new PointD(RANDOM.nextDouble(rangeOrRect.X), RANDOM.nextDouble(rangeOrRect.Y));
  }
};

// ---- NormalDistribute ----
class NormalDistribute {
  constructor(rangeMin, rangeMax, magnification, average, stdDeviate, ratio) {
    this.AVERAGE = average * magnification;
    this.STD_DEVIATE = stdDeviate * magnification;
    this.RATIO = 1.0;
    if (this.STD_DEVIATE === 0.0) {
      this.RATIO = ratio;
    } else {
      let area = 0.0;
      for (let i = rangeMin; i <= rangeMax; i++) area += this.valueOf(i + 0.5);
      this.RATIO = ratio / area;
    }
  }
  valueOf(v) {
    if (this.STD_DEVIATE === 0.0) {
      return M.atRange(v, this.AVERAGE - 0.5, this.AVERAGE + 0.5) ? this.RATIO : 0.0;
    }
    const d = v - this.AVERAGE;
    return this.RATIO * Math.exp(-(d * d) / (2.0 * this.STD_DEVIATE * this.STD_DEVIATE)) / (this.STD_DEVIATE * Math.sqrt(2.0 * Math.PI));
  }
}

// ---- Encoder (100% compatible with original Windows Save.sav XOR format!) ----
const Encoder = {
  encodeBytes(data) {
    const ans = new Uint8Array(data.length);
    if (data.length === 0) return ans;
    ans[0] = data[0];
    for (let i = 1; i < data.length; i++) {
      ans[i] = (ans[i - 1] ^ data[i]) & 0xff;
    }
    return ans;
  },
  decodeBytes(data) {
    const ans = new Uint8Array(data.length);
    if (data.length === 0) return ans;
    ans[0] = data[0];
    for (let i = 1; i < data.length; i++) {
      ans[i] = (data[i] ^ data[i - 1]) & 0xff;
    }
    return ans;
  }
};

// ---- Scroll ----
class Scroll {
  constructor(initialValue, period, gap) {
    this.VALUE = initialValue;
    this.BASIS = initialValue;
    this.PERIOD = period;
    this.GAP = gap;
  }
  get DIS() { return this.GAP / (CONST.UpdateFrequency * this.PERIOD); }
  inc() { this.BASIS += this.GAP; }
  dec() { this.BASIS -= this.GAP; }
  process() { this.VALUE = M.approach(this.VALUE, this.BASIS, this.DIS); }
}
