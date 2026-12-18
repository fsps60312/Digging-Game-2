// ============================================================================
// 04-types.js: Objects, Effect, Clod, Explode, Fume, ImpactEffect, DelayAction,
//              PodMessage, Win8Message, MyPicture, MyButton, IndexedButton, Arrow
// ============================================================================

class GameObject {
  constructor(text, image, rectOrLoc, imagePasteMode, region = null) {
    this.TEXT = text;
    this.IMAGE = image;
    if (rectOrLoc instanceof Rect) {
      this.RECT = rectOrLoc.clone();
    } else if (rectOrLoc instanceof Point) {
      this.RECT = new Rect(rectOrLoc.X, rectOrLoc.Y, 0, 0);
    } else {
      this.RECT = new Rect(0, 0, 0, 0);
    }
    this.IMAGE_PASTE_MODE = imagePasteMode;
    this.REGION = region ? region.clone() : new Rect(0, 0, 0, 0);
    this.VISABLE = true;
    this.DISPOSED = false;
  }
  get Size() { return this.RECT.Size; }
  set Size(s) { this.RECT.Size = s; }
  get Location() { return this.RECT.Location; }
  set Location(p) { this.RECT.Location = p; }
  Process() {}
  GetImage() { return this.IMAGE; }
  GetLocation() { return this.RECT.Location; }
  GetSize() { return this.RECT.Size; }
  GetRECT() { return new Rect(this.GetLocation().X, this.GetLocation().Y, this.GetSize().Width, this.GetSize().Height); }
  GetREGION() { return this.REGION; }
  DrawImage(bac) {
    if (!this.VISABLE) return;
    const bmp = this.GetImage();
    if (!bmp) return;
    bac.paste(bmp, this.GetLocation(), this.IMAGE_PASTE_MODE, this.GetREGION());
  }
}

class Effect extends GameObject {
  constructor(image, pos, imagePasteMode, effectDock, region = null) {
    super(null, image, effectDock === EffectDock.Screen ? new Point(Math.round(pos.X), Math.round(pos.Y)) : new Point(0, 0), imagePasteMode, region);
    this.EFFECT_DOCK = effectDock;
    this.LOC = new PointD(pos);
  }
  GetLOC() { return this.LOC; }
  GetScreenLocation() {
    let loc = this.GetLOC();
    if (this.EFFECT_DOCK === EffectDock.World) return Background.WorldToClientD(loc);
    if (this.EFFECT_DOCK === EffectDock.Pod) return Background.WorldToClientD(Pod.POS.add(loc));
    return loc;
  }
  DrawImage(bac) {
    const bmp = this.GetImage();
    if (!bmp) return;
    bac.paste(bmp, this.GetScreenLocation().add(bmp.half().neg()), this.IMAGE_PASTE_MODE, this.GetREGION());
  }
}

// ---- Clod ----
class Clod extends Effect {
  static IMAGES = [];
  static GRAVITY = 3.0 * CONST.GRAVITY_ACCELERATE;

  static InitialComponents() {
    Clod.IMAGES = [];
    for (let i = 0; i <= 5; i++) {
      Clod.IMAGES.push(Assets.get(`Picture/Effects/Clod/${i}.png`));
    }
  }

  static _initialImage() {
    const src = Clod.IMAGES[RANDOM.next(0, Clod.IMAGES.length - 1)];
    const bmp = src.resizeScale(RANDOM.nextDouble(0.2, 0.3));
    const color = RANDOM.nextColor(Color.fromArgb(128, 64, 0), 15).addRGB(-30);
    bmp._mutatePixels((d) => {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] === 0) continue;
        d[i] = color.R; d[i + 1] = color.G; d[i + 2] = color.B; d[i + 3] = color.A;
      }
    });
    return bmp;
  }

  constructor(pos, speed, angle) {
    super(Clod._initialImage(), pos, ImagePasteMode.Gradient, EffectDock.World);
    angle += RANDOM.nextDouble(0.2 * Math.PI);
    this.SPEED = new PointD(speed * Math.sin(angle), -speed * Math.cos(angle));
    this.ROTATE_SPEED = RANDOM.nextDouble(2.0 * Math.PI) / CONST.UpdateFrequency;
    this.ANGLE = RANDOM.nextDouble(Math.PI);
    this.GRADIENT = 1.0;
  }

  Process() {
    this.SPEED.Y += Clod.GRAVITY;
    this.LOC = this.LOC.add(this.SPEED.div(CONST.UpdateFrequency));
    this.ANGLE += this.ROTATE_SPEED;
    this.GRADIENT -= 1.0 / (2.0 * CONST.UpdateFrequency);
    if (this.GRADIENT <= 0.0) this.DISPOSED = true;
  }

  DrawImage(bac) {
    if (this.GRADIENT <= 0) return;
    const p = this.GetScreenLocation();
    const ctx = bac.ctx;
    ctx.save();
    ctx.globalAlpha = M.confine(this.GRADIENT, 0, 1);
    ctx.translate(p.X, p.Y);
    ctx.rotate(this.ANGLE);
    ctx.drawImage(this.IMAGE.canvas, -this.IMAGE.width * 0.5, -this.IMAGE.height * 0.5);
    ctx.restore();
  }
}

// ---- Explode ----
class Explode extends Effect {
  static IMAGES = [];

  static InitialComponents() {
    Explode.IMAGES = [Assets.get("Picture/Effects/Explode/0.png")];
  }

  constructor(pos, sz, period, delay = 0.0) {
    const img = Explode.IMAGES[RANDOM.next(0, Explode.IMAGES.length - 1)];
    const p = Background.WorldToClientD(pos).add(RANDOM.nextPointD(sz.half()));
    super(img, Background.ClientToWorld(p), ImagePasteMode.Gradient, EffectDock.World);
    this.STATE = 0.0;
    this.STATE_SPEED = 2.0 / (CONST.UpdateFrequency * period);
    this.DELAY = M.round(CONST.UpdateFrequency * RANDOM.nextDouble() * delay);
  }

  Process() {
    if ((this.DELAY--) > 0) return;
    if (this.STATE === 0) Sound.Play("Explode");
    this.STATE += this.STATE_SPEED;
    if (this.STATE >= 2.0) this.DISPOSED = true;
  }

  DrawImage(bac) {
    if (this.STATE <= 0 || this.STATE >= 2.0) return;
    const scale = Math.sqrt(this.STATE);
    const w = this.IMAGE.width * scale, h = this.IMAGE.height * scale;
    if (w < 1 || h < 1) return;
    const p = this.GetScreenLocation();
    const ctx = bac.ctx;
    ctx.save();
    if (this.STATE > 1.0) {
      const bmp = this.IMAGE.resize(Math.round(w), Math.round(h));
      if (bmp) {
        bmp.addRGB(M.round(-300.0 * (this.STATE - 1.0)));
        ctx.globalAlpha = M.confine(2.0 - this.STATE, 0, 1);
        ctx.drawImage(bmp.canvas, Math.round(p.X - bmp.width * 0.5), Math.round(p.Y - bmp.height * 0.5));
      }
    } else {
      ctx.drawImage(this.IMAGE.canvas, p.X - w * 0.5, p.Y - h * 0.5, w, h);
    }
    ctx.restore();
  }
}

// ---- Fume ----
class Fume extends Effect {
  constructor(locInWorld, preColor, dis, angle, existPeriod, oriRadius, finalRadius, damp = -1.0) {
    super(null, locInWorld, ImagePasteMode.Gradient, EffectDock.World);
    this.PRE_COLOR = preColor;
    const tick = CONST.UpdateFrequency * existPeriod;
    const step = dis / tick;
    this.SPEED = new PointD(step * Math.sin(angle), -step * Math.cos(angle));
    this.RADIUS = oriRadius;
    this.PERVADE_SPEED = (finalRadius - oriRadius) / tick;
    this.GRADIENT = 1.0;
    this.GRADIENT_SPEED = 1.0 / tick;
    this.DAMP = damp >= 0 ? Math.pow(damp, 1.0 / tick) : -1.0;
  }

  Process() {
    this.LOC = this.LOC.add(this.SPEED);
    this.RADIUS += this.PERVADE_SPEED;
    this.GRADIENT -= this.GRADIENT_SPEED;
    if (this.DAMP >= 0.0) {
      this.SPEED.Y -= Math.abs(this.SPEED.X) * (1.0 - this.DAMP);
      this.SPEED.X *= this.DAMP;
    }
    if (this.GRADIENT <= 0.0) this.DISPOSED = true;
  }

  DrawImage(bac) {
    if (this.GRADIENT <= 0 || this.RADIUS <= 0) return;
    const p = Background.WorldToClientD(this.LOC);
    bac.drawCircle(p, this.RADIUS, this.PRE_COLOR.multiplyA(this.GRADIENT));
  }
}

// ---- ImpactEffect ----
class ImpactEffect extends GameObject {
  constructor(direction, period, midtime, color, maxratio = 0.5) {
    super(null, null, new Rect(0, 0, 0, 0), ImagePasteMode.Gradient);
    this.DIRECTION = direction;
    this.PERIOD = period;
    this.MID_TIME = midtime;
    this.COLOR = color;
    this.TIME = 0.0;
    this.MERGE_RATIO = maxratio;
    this.COVER_RATIO = 0.5;
  }

  Process() {
    this.TIME += 1.0 / CONST.UpdateFrequency;
    if (this.TIME >= this.PERIOD) this.DISPOSED = true;
  }

  DrawImage(bac) {
    let ratio;
    if (this.TIME < this.MID_TIME && this.MID_TIME > 0) {
      ratio = this.MERGE_RATIO * this.TIME / this.MID_TIME;
    } else {
      ratio = this.MERGE_RATIO * (this.PERIOD - this.TIME) / (this.PERIOD - this.MID_TIME);
    }
    bac.mergeGradientRGB(this.DIRECTION, this.COLOR, ratio, this.COVER_RATIO);
  }
}

// ---- DelayAction ----
class DelayAction {
  static PENDING = [];

  static ProcessAll() {
    const keep = [];
    for (let i = 0; i < DelayAction.PENDING.length; i++) {
      const a = DelayAction.PENDING[i];
      a.DELAY -= 1.0 / CONST.UpdateFrequency;
      if (a.DELAY <= 0.0) {
        a.ACTION();
      } else {
        keep.push(a);
      }
    }
    DelayAction.PENDING = keep;
  }

  static Add(delay, action) {
    DelayAction.PENDING.push({ DELAY: delay, ACTION: action });
  }
}

// ---- PodMessage ----
class PodMessage extends Effect {
  static MSGS = [];
  static LAST_TIME = Date.now();
  static LAST_LOCY = 0.0;

  static Add(text, color, soundname = "PodMessage") {
    PodMessage.MSGS.push(new PodMessage(text, color, soundname));
  }

  constructor(text, color, soundname = "PodMessage") {
    const img = TextGfx.toSurface(text, 14, color, true, StringAlign.Middle);
    super(img, Background.WorldToClient(Pod.POS), ImagePasteMode.Gradient, EffectDock.Screen);
    this.PERIOD = 3.0;
    this.DIS = 2.0 * Block.Size.Height;
    this.TIME_PASS = 0.0;
    this.END_EXPAND = 0.25;
    this.END_SHRINK = 0.5;
    this.MAX_RATIO = 1.5;
    this.HIDE_PERIOD = 1.0;
    const speed = this.SPEED;
    const elapsedSec = (Date.now() - PodMessage.LAST_TIME) / 1000.0;
    this.LOC.Y = Math.max(this.LOC.Y, 15.0 + PodMessage.LAST_LOCY - elapsedSec * speed * CONST.UpdateFrequency);
    if (soundname !== null) Sound.Play(soundname);
    if (this.LOC.Y >= Background.Size.Height) this.LOC.Y = Background.Size.Height - 1;
    else if (this.LOC.Y - this.DIS < 0) this.LOC.Y = this.DIS;
    PodMessage.LAST_TIME = Date.now();
    PodMessage.LAST_LOCY = this.LOC.Y;
  }

  get SPEED() { return this.DIS / (CONST.UpdateFrequency * this.PERIOD); }

  Process() {
    this.LOC.Y -= this.SPEED;
    this.TIME_PASS += 1.0 / CONST.UpdateFrequency;
    if (this.TIME_PASS > this.PERIOD) this.DISPOSED = true;
  }

  DrawImage(bac) {
    const p = this.GetScreenLocation();
    let scale = 1.0, alpha = 1.0, whiteMix = 0.0;
    if (this.TIME_PASS < this.END_EXPAND) {
      whiteMix = 1.0;
      scale = this.MAX_RATIO * this.TIME_PASS / this.END_EXPAND;
    } else if (this.TIME_PASS < this.END_SHRINK) {
      const r = (this.TIME_PASS - this.END_EXPAND) / (this.END_SHRINK - this.END_EXPAND);
      whiteMix = 1.0 - r;
      scale = M.merge(this.MAX_RATIO, 1.0, r);
    } else if (this.TIME_PASS >= this.PERIOD - this.HIDE_PERIOD) {
      const r = (this.TIME_PASS - (this.PERIOD - this.HIDE_PERIOD)) / this.HIDE_PERIOD;
      alpha = M.confine(1.0 - r, 0, 1);
    }
    if (scale <= 0.02 || alpha <= 0) return;
    let img = this.IMAGE;
    if (whiteMix > 0) {
      img = img.clone().mergeRGB(Color.fromArgb(255, 255, 255), whiteMix);
    }
    const w = img.width * scale, h = img.height * scale;
    const ctx = bac.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img.canvas, p.X - w * 0.5, p.Y - h * 0.5, w, h);
    ctx.restore();
  }
}

// ---- Win8Message ----
class Win8Message extends Effect {
  static WIDTH = 200;
  static MOVE_RATIO = 0.05;
  static NOW_HEIGHT = 0;
  static ON_SCREEN = [];
  static PENDING = [];

  static Reset() {
    Win8Message.NOW_HEIGHT = 0;
    Win8Message.ON_SCREEN = [];
    Win8Message.PENDING = [];
  }

  static Add(text, color, period = 10.0, delay = 0.0) {
    DelayAction.Add(delay, () => {
      Win8Message.PENDING.push(new Win8Message(text, color, period));
    });
  }

  static ProcessAll() {
    const dispose = [];
    for (let i = 0; i < Win8Message.ON_SCREEN.length; i++) {
      const msg = Win8Message.ON_SCREEN[i];
      msg.Process();
      if (msg.DISPOSED) dispose.push(msg);
    }
    for (const msg of dispose) {
      for (let i = msg.INDEX + 1; i < Win8Message.ON_SCREEN.length; i++) {
        Win8Message.ON_SCREEN[i].INDEX--;
      }
      Win8Message.ON_SCREEN.splice(msg.INDEX, 1);
    }
    while (Win8Message.PENDING.length > 0 && Win8Message.NOW_HEIGHT + Win8Message.PENDING[0].IMAGE.Height <= Background.Size.Height) {
      const msg = Win8Message.PENDING.shift();
      msg.VISABLE = true;
      msg.LOC.Y = msg.TARGET.Y = Win8Message.NOW_HEIGHT;
      msg.INDEX = Win8Message.ON_SCREEN.length;
      Win8Message.ON_SCREEN.push(msg);
      Sound.Play("Win8Message");
      Win8Message.NOW_HEIGHT += msg.IMAGE.Height;
    }
  }

  static DrawImageAll(bac) {
    for (let i = 0; i < Win8Message.ON_SCREEN.length; i++) {
      Win8Message.ON_SCREEN[i].DrawImage(bac);
    }
  }

  constructor(text, color, period) {
    const textColor = color.rgbSum() >= 255 * 1.5
      ? Color.fromArgb(color.A, 0, 0, 0)
      : Color.fromArgb(color.A, 255, 255, 255);
    const img = TextGfx.wrapToWidth(text, Win8Message.WIDTH, 16, textColor, true, StringAlign.Left, color);
    super(img, new Point(Background.Size.Width, Win8Message.NOW_HEIGHT), ImagePasteMode.Gradient, EffectDock.Screen);
    this.TARGET = this.LOC.addX(-Win8Message.WIDTH);
    this.VISABLE = false;
    this.PERIOD = period;
    this.INDEX = -1;
  }

  Process() {
    this.LOC = this.LOC.add(this.TARGET.sub(this.LOC).mul(Win8Message.MOVE_RATIO));
    const prePositive = this.PERIOD > 0.0;
    this.PERIOD -= 1.0 / CONST.UpdateFrequency;
    if (this.PERIOD <= -1.0) {
      this.DISPOSED = true;
    } else if (this.PERIOD <= 0.0 && prePositive) {
      const h = this.IMAGE.Height;
      Win8Message.NOW_HEIGHT -= h;
      for (let i = this.INDEX + 1; i < Win8Message.ON_SCREEN.length; i++) {
        Win8Message.ON_SCREEN[i].TARGET.Y -= h;
      }
    }
  }

  DrawImage(bac) {
    const ctx = bac.ctx;
    ctx.save();
    if (M.atRange(this.PERIOD, -1.0, 0.0)) {
      ctx.globalAlpha = M.confine(this.PERIOD + 1.0, 0, 1);
    }
    ctx.drawImage(this.IMAGE.canvas, Math.round(this.LOC.X), Math.round(this.LOC.Y));
    ctx.restore();
  }
}

// ---- Arrow (Planet target pointer around Pod) ----
class Arrow extends Effect {
  constructor(angle) {
    super(Assets.get("Picture/Pod/Arrow.png"), new PointD(0.0, 0.0), ImagePasteMode.Gradient, EffectDock.Pod);
    this.ANGLE = angle;
    this.FLASH_PERIOD = 1.0;
    this.FLASH_ANGLE = 0.0;
    this._ACTIVE = false;
  }
  get FLASH_RATIO() { return 0.25 * Math.cos(this.FLASH_ANGLE) + 0.25; }
  set ACTIVE(v) {
    if (this._ACTIVE === v) return;
    if (v) Background.OBJECTS.add(this);
    else Background.OBJECTS.delete(this);
    this._ACTIVE = v;
  }
  Process() {
    this.FLASH_ANGLE += 2.0 * Math.PI / (CONST.UpdateFrequency * this.FLASH_PERIOD);
  }
  GetLOC() {
    return super.GetLOC().add(M.asAngle(this.ANGLE));
  }
  DrawImage(bac) {
    const p = this.GetScreenLocation();
    const ctx = bac.ctx;
    ctx.save();
    ctx.globalAlpha = M.confine(this.FLASH_RATIO, 0, 1);
    ctx.translate(p.X, p.Y);
    ctx.rotate(this.ANGLE);
    ctx.drawImage(this.IMAGE.canvas, -this.IMAGE.width * 0.5, -this.IMAGE.height * 0.5);
    ctx.restore();
  }
}

// ---- MyPicture & MyButton & IndexedButton ----
class MyPicture extends GameObject {
  static LOCK_BRIGHT_RATIO = 0.2;

  constructor(text, parent, rect, image, region = null) {
    super(text, image, rect, ImagePasteMode.Overwrite, region);
    this.PARENT = parent;
    this.ENABLED = true;
    this.MOUSE_DOWNED = false;
    this.UNLOCKED = () => true;
    this._clickHandlers = [];
  }

  get Image() { return this.IMAGE; }
  set Image(v) { this.IMAGE = v; }

  onClick(fn) { this._clickHandlers.push(fn); }
  triggerClick() { for (const fn of this._clickHandlers) fn(this); }

  AvailableClickPoint() {
    const r = this.GetRECT();
    const reg = this.GetREGION();
    const x1 = Math.max(r.X, reg.X);
    const x2 = Math.min(r.X + r.Width - 1, reg.Width === 0 ? 1e9 : reg.X + reg.Width - 1);
    const y1 = Math.max(r.Y, reg.Y);
    const y2 = Math.min(r.Y + r.Height - 1, reg.Height === 0 ? 1e9 : reg.Y + reg.Height - 1);
    let px = Math.floor((x1 + x2) / 2);
    let py = Math.floor((y1 + y2) / 2);
    px += Math.floor((Background.Size.Width - this.PARENT.Size.Width) / 2);
    py += Math.floor((Background.Size.Height - this.PARENT.Size.Height) / 2);
    return new Point(px, py);
  }

  MOUSE_IN_RECT(p) {
    const q = new Point(
      p.X - Math.floor((Background.Size.Width - this.PARENT.Size.Width) / 2),
      p.Y - Math.floor((Background.Size.Height - this.PARENT.Size.Height) / 2)
    );
    return q.atRange(this.GetRECT()) && q.atRange(this.GetREGION());
  }

  DrawLOCKED(bac) {
    if (this.UNLOCKED()) return;
    bac.multiplyRGB(MyPicture.LOCK_BRIGHT_RATIO);
    const ctx = bac.ctx;
    ctx.save();
    ctx.translate(bac.width * 0.5, bac.height * 0.5);
    ctx.rotate(-Math.PI / 12.0);
    const px = Math.max(12, Math.floor(Math.min(bac.width / 4.2, bac.height / 1.8)));
    ctx.font = `bold ${px}px ${FONT_FAMILY}`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LOCKED", 0, 0);
    ctx.restore();
  }

  GetImage() {
    let bac = this.IMAGE;
    if (!bac) return null;
    const sz = this.GetSize();
    if (bac.Width !== sz.Width || bac.Height !== sz.Height) {
      bac = bac.resize(sz.Width, sz.Height);
    } else {
      bac = bac.clone();
    }
    this.DrawLOCKED(bac);
    return bac;
  }
}

class MyButton extends MyPicture {
  static LIGHT_PERIOD = 0.5;
  static MAXIMUM_LIGHT = 100.0;
  static MINIMUM_LIGHT = -100.0;
  static MINIMUM_ZOOM = 0.9;
  static ZOOM_PERIOD = 0.5;
  static BORDER_WIDTH = 5;

  static createButtonImage(sz, s, backColor) {
    const ans = Surface.create(sz.Width, sz.Height);
    const bcolor = backColor || Color.fromArgb(255, 0, 0);
    ans.drawRectangle(MyButton.BORDER_WIDTH, bcolor, Color.fromArgb(0, 0, 0));
    if (sz.Width <= 0 || sz.Height <= 0) return ans;
    const lines = String(s).replace(/\r\n/g, "\n").split("\n");
    for (let i = 0; i < lines.length; i++) {
      const y = Math.floor(sz.Height * i / lines.length);
      const h = Math.floor(sz.Height * (i + 1) / lines.length) - y;
      if (h <= 0) continue;
      const tbmp = TextGfx.fitToSize(lines[i], new Size(sz.Width - MyButton.BORDER_WIDTH * 2, h), Color.fromArgb(0, 0, 0), true, StringAlign.Middle);
      const px = Math.round((sz.Width - tbmp.width) * 0.5);
      const py = y + Math.round((h - tbmp.height) * 0.5);
      ans.paste(tbmp, new Point(px, py), ImagePasteMode.Transparent);
    }
    return ans;
  }

  constructor(text, parent, rect, imageOrColor = null, region = null) {
    let img;
    if (imageOrColor instanceof Surface) {
      img = imageOrColor;
    } else if (imageOrColor === null) {
      img = null;
    } else if (imageOrColor instanceof Color) {
      img = MyButton.createButtonImage(rect.Size, text, imageOrColor);
    } else {
      img = MyButton.createButtonImage(rect.Size, text, Color.fromArgb(255, 0, 0));
    }
    super(text, parent, rect, img, region);
    this.LIGHT = 0.0;
    this.ZOOM = 1.0;
    this._clickLockedHandlers = [];
  }

  onClickLocked(fn) { this._clickLockedHandlers.push(fn); }
  triggerClickLocked() { for (const fn of this._clickLockedHandlers) fn(this); }

  Process() {
    if (!this.VISABLE) return;
    const dis = 100.0 / (CONST.UpdateFrequency * MyButton.LIGHT_PERIOD);
    const zis = (1.0 - MyButton.MINIMUM_ZOOM) / (CONST.UpdateFrequency * MyButton.ZOOM_PERIOD);
    if (!this.ENABLED) {
      this.LIGHT = M.approach(this.LIGHT, MyButton.MINIMUM_LIGHT, dis);
      this.ZOOM = M.approach(this.ZOOM, 1.0, zis);
      return;
    } else if (this.MOUSE_IN_RECT(PublicVariables.Cursor)) {
      this.LIGHT = M.approach(this.LIGHT, MyButton.MAXIMUM_LIGHT, dis);
      if (this.MOUSE_DOWNED) this.ZOOM = M.approach(this.ZOOM, MyButton.MINIMUM_ZOOM, zis);
      else this.ZOOM = M.approach(this.ZOOM, 1.0, zis);
    } else {
      this.LIGHT = M.approach(this.LIGHT, 0.0, dis);
      this.ZOOM = M.approach(this.ZOOM, 1.0, zis);
    }
    const e = PublicVariables.ONGOING_LBUTTONVENT;
    if (e && e.Location) {
      if (this.MOUSE_IN_RECT(e.Location)) {
        if (e.IsKeyDown && !e.FastClick) {
          Sound.Play("Button");
          this.MOUSE_DOWNED = true;
        } else if (e.FastClick || (!e.IsKeyDown && this.MOUSE_DOWNED)) {
          this.MOUSE_DOWNED = false;
          this.ZOOM = MyButton.MINIMUM_ZOOM;
          Sound.Play("Button");
          if (this.UNLOCKED()) this.triggerClick();
          else this.triggerClickLocked();
        }
      }
    }
    if (!PublicVariables.KeyPressed[Keys.LButton]) this.MOUSE_DOWNED = false;
  }

  DrawImage(bac) {
    if (!this.VISABLE) return;
    const bmp1 = this.GetImage();
    if (!bmp1) return;
    const bmp2 = bmp1.resizeScale(this.ZOOM);
    if (!bmp2) return;
    if (this.UNLOCKED() && Math.round(this.LIGHT) !== 0) {
      bmp2.addRGB(Math.round(this.LIGHT));
    }
    const loc = this.GetLocation();
    const p = new PointD(loc.X + bmp1.half().X - bmp2.half().X, loc.Y + bmp1.half().Y - bmp2.half().Y);
    bac.paste(bmp2, p, ImagePasteMode.Overwrite, this.REGION);
  }
}

class IndexedButton extends MyButton {
  constructor(index, text, parent, rect, image, region = null) {
    super(text, parent, rect, image, region);
    this.INDEX = index;
  }
}
