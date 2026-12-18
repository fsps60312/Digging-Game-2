// ============================================================================
// 05-core.js: Statistics, Money, OreStorage, GasGauge, Health, Altimeter,
//             PublicVariables, AI_Controler
// ============================================================================

// ---- Statistics ----
const Statistics = {
  PlayTime: 0.0,
  BladeTime: 0.0,
  RotateAngle: 0.0,
  BlocksDigged: 0,
  TimesCrash: 0,
  GasConsumed: 0.0,
  OresGet: 0,
  MoneyCost: 0,
  MovingDistance: 0.0,
  get DaysPassed() { return Statistics.PlayTime / CONST.OneDay; },

  InitialComponents() {
    Statistics.PlayTime = 0.0;
    Statistics.BladeTime = 0.0;
    Statistics.RotateAngle = 0.0;
    Statistics.BlocksDigged = 0;
    Statistics.TimesCrash = 0;
    Statistics.GasConsumed = 0.0;
    Statistics.OresGet = 0;
    Statistics.MoneyCost = 0;
    Statistics.MovingDistance = 0.0;
  },

  SaveString() {
    return [
      Statistics.PlayTime.toFixed(10),
      Statistics.BladeTime.toFixed(10),
      Statistics.RotateAngle.toFixed(10),
      String(Statistics.BlocksDigged),
      String(Statistics.TimesCrash),
      Statistics.GasConsumed.toFixed(10),
      String(Statistics.OresGet),
      String(Statistics.MoneyCost),
      Statistics.MovingDistance.toFixed(10)
    ].join(CONST.FILLMARK1);
  },

  LoadString(s, version) {
    let data = s.split(CONST.FILLMARK1);
    if (version <= 0) {
      data = [data[0], "0", "0", data[1], data[2], data[3], data[4]];
    }
    let idx = 0;
    Statistics.PlayTime = parseFloat(data[idx++]);
    Statistics.BladeTime = parseFloat(data[idx++]);
    Statistics.RotateAngle = parseFloat(data[idx++]);
    Statistics.BlocksDigged = parseInt(data[idx++], 10);
    Statistics.TimesCrash = parseInt(data[idx++], 10);
    Statistics.GasConsumed = parseFloat(data[idx++]);
    Statistics.OresGet = parseInt(data[idx++], 10);
    if (version <= 1) return;
    Statistics.MoneyCost = parseInt(data[idx++], 10);
    Statistics.MovingDistance = parseFloat(data[idx++]);
  }
};

// ---- Money ----
const Money = {
  _VALUE: 500,
  get VALUE() { return Money._VALUE; },
  set VALUE(v) {
    if (v < 0) v = 0;
    Sound.Play("Money");
    const pre = Money._VALUE;
    if (v < pre) Statistics.MoneyCost += pre - v;
    Money._VALUE = Math.floor(v);
  },
  Reset(v = 500) { Money._VALUE = v; },
  DrawImage(bac) {
    bac.pasteText("$" + Money.VALUE, new Point(280, 10), Color.fromArgb(255, 255, 128), 26, true, StringAlign.Left, StringRowAlign.Up);
  },
  SaveString() { return String(Money.VALUE); },
  LoadString(s) { Money._VALUE = parseInt(s, 10); }
};

// ---- OreStorage ----
const OreStorage = {
  INT_MAX: 2147483647,
  LIMIT: 5,
  CNT: 0,
  NAMES: ["Coal", "Sulfur", "Copper", "Iron", "Crystal", "Jadeite", "Silver", "Gold", "Emerald", "Ruby", "Sapphire", "Diamond"],
  counts: {},

  Reset() {
    OreStorage.CNT = 0;
    OreStorage.counts = {};
    for (const n of OreStorage.NAMES) OreStorage.counts[n] = 0;
  },

  Get(name) {
    return Object.prototype.hasOwnProperty.call(OreStorage.counts, name) ? OreStorage.counts[name] : -1;
  },

  Add(name) {
    if (!Object.prototype.hasOwnProperty.call(OreStorage.counts, name)) return true;
    if (OreStorage.CNT + 1 === OreStorage.LIMIT) {
      PodMessage.Add("Storage Full", Color.fromArgb(255, 0, 0), "Error");
    } else if (OreStorage.CNT + 1 > OreStorage.LIMIT) {
      PodMessage.Add("Volumn Limit Exceed!!!", Color.fromArgb(255, 0, 0), "Error");
      return false;
    }
    OreStorage.CNT++;
    OreStorage.counts[name]++;
    return true;
  },

  DrawImage(bac) {
    const limStr = OreStorage.LIMIT >= OreStorage.INT_MAX ? "∞" : String(OreStorage.LIMIT);
    bac.pasteText(
      OreStorage.CNT + "/" + limStr,
      new Point(Background.Size.Width - 10, 10),
      Color.fromArgb(255, 255, 255),
      26, true, StringAlign.Right, StringRowAlign.Up
    );
  },

  SaveString() {
    const vals = OreStorage.NAMES.map(n => String(OreStorage.counts[n] || 0));
    return OreStorage.CNT + CONST.FILLMARK1 + vals.join(CONST.FILLMARK2);
  },

  LoadString(s) {
    const d1 = s.split(CONST.FILLMARK1);
    OreStorage.CNT = parseInt(d1[0], 10);
    const d2 = d1[1].split(CONST.FILLMARK2);
    for (let i = 0; i < OreStorage.NAMES.length; i++) {
      OreStorage.counts[OreStorage.NAMES[i]] = parseInt(d2[i], 10);
    }
  }
};
OreStorage.Reset();

// ---- GasGauge ----
const GasGauge = {
  CRITICAL_SHRINK: 0.1,
  DOWN_Y: 62,
  LOW_RATIO: 0.3,
  LOW_RED_PERIOD: 1.0,
  CRITICAL_RATIO: 0.1,
  CRITICAL_RED_PERIOD: 0.3,
  FUME_PER_UNIT: 100.0,
  FUMES_LEFT: 0,
  RED_ANGLE: Math.PI,
  _MAXIMUM: 50.0,
  _VALUE: 50.0,
  EMPTY: null,
  FRAME: null,
  FUEL: null,
  TOP_SURFACE: null,

  Consume: {
    Standby() {
      if (Game.GAME_OVERED !== null) return;
      GasGauge.VALUE -= 50.0 / (CONST.UpdateFrequency * 1200.0);
    },
    Drive() {
      if (Game.GAME_OVERED !== null) return;
      GasGauge.VALUE -= 50.0 / (CONST.UpdateFrequency * 600.0);
    },
    Fly() {
      if (Game.GAME_OVERED !== null) return;
      GasGauge.VALUE -= 50.0 / (CONST.UpdateFrequency * 240.0);
    },
    Drill() {
      if (Game.GAME_OVERED !== null) return;
      GasGauge.VALUE -= 50.0 / (CONST.UpdateFrequency * 120.0);
    }
  },

  get RED_VALUE() { return 0.5 * (Math.cos(GasGauge.RED_ANGLE) + 1.0); },
  get RATIO() { return GasGauge.MAXIMUM > 0 ? GasGauge.VALUE / GasGauge.MAXIMUM : 0; },

  get MAXIMUM() { return GasGauge._MAXIMUM; },
  set MAXIMUM(v) {
    if (GasGauge._VALUE > v) GasGauge._VALUE = v;
    GasGauge._MAXIMUM = v;
  },

  get VALUE() { return GasGauge._VALUE; },
  set VALUE(value) {
    if (value > GasGauge._MAXIMUM) value = GasGauge._MAXIMUM;
    else if (value <= 0.0) {
      Game.Game_Over("OUT OF GAS!!!");
      GasGauge._VALUE = 0.0;
      return;
    }
    if (value > GasGauge._VALUE) {
      GasGauge.FUMES_LEFT = Math.floor(value * GasGauge.FUME_PER_UNIT);
    } else {
      Statistics.GasConsumed += GasGauge._VALUE - value;
      const goal = Math.floor(value * GasGauge.FUME_PER_UNIT);
      while (GasGauge.FUMES_LEFT > goal) {
        GasGauge.FUMES_LEFT--;
        Block.OBJECTS.add(new Fume(
          Pod.POS.addY(-(0.5 * Pod.Size.Height - 5.0) / Block.Size.Height),
          Color.fromArgb(64, 128, 128, 128),
          1.0, RANDOM.nextDouble(Math.PI / 12.0), 1.0, 5.0, 25.0
        ));
      }
    }
    const low = GasGauge.RATIO <= GasGauge.LOW_RATIO;
    const critical = GasGauge.RATIO <= GasGauge.CRITICAL_RATIO;
    GasGauge._VALUE = value;
    if (GasGauge.RATIO <= GasGauge.LOW_RATIO) {
      if (!low) Sound.Begin("Fuel Low");
    } else Sound.Stop("Fuel Low");
    if (GasGauge.RATIO <= GasGauge.CRITICAL_RATIO) {
      if (!critical) Sound.Begin("Fuel Critical");
    } else Sound.Stop("Fuel Critical");
  },

  Process() {
    if (GasGauge.RATIO >= GasGauge.LOW_RATIO) {
      GasGauge.RED_ANGLE = M.approachAngle(GasGauge.RED_ANGLE, Math.PI, 2.0);
    } else if (GasGauge.RATIO >= GasGauge.CRITICAL_RATIO) {
      GasGauge.RED_ANGLE += 2.0 * Math.PI / (CONST.UpdateFrequency * GasGauge.LOW_RED_PERIOD);
    } else {
      GasGauge.RED_ANGLE += 2.0 * Math.PI / (CONST.UpdateFrequency * GasGauge.CRITICAL_RED_PERIOD);
    }
  },

  Get_Image() {
    const bac = GasGauge.EMPTY.clone();
    if (GasGauge.VALUE >= GasGauge.CRITICAL_SHRINK * GasGauge.MAXIMUM) {
      const bmp1 = GasGauge.FUEL.clone();
      const ratio = (GasGauge.VALUE / GasGauge.MAXIMUM - GasGauge.CRITICAL_SHRINK) / (1.0 - GasGauge.CRITICAL_SHRINK);
      const y = Math.round(GasGauge.DOWN_Y * (1.0 - ratio));
      bmp1.paste(GasGauge.TOP_SURFACE, new Point(0, y), ImagePasteMode.Transparent);
      const bmp2 = bmp1.subBitmap(0, y, bmp1.Width, bmp1.Height - y);
      if (bmp2) {
        bmp2.transparentize(Color.fromArgb(255, 255, 255));
        bac.paste(bmp2, new Point(1, 1 + y), ImagePasteMode.Transparent);
      }
      bac.paste(GasGauge.FRAME, new Point(0, 0), ImagePasteMode.Transparent);
    } else {
      const ratio = GasGauge.VALUE / GasGauge.MAXIMUM / GasGauge.CRITICAL_SHRINK;
      const bmp = GasGauge.TOP_SURFACE.resizeScale(ratio);
      if (bmp) {
        bmp.transparentize(Color.fromArgb(255, 255, 255));
        const pos = new PointD(1, 1 + GasGauge.DOWN_Y).add(GasGauge.TOP_SURFACE.half()).sub(bmp.half());
        bac.paste(bmp, pos, ImagePasteMode.Transparent);
      }
      bac.paste(GasGauge.FRAME, new Point(0, 0), ImagePasteMode.Transparent);
    }
    const redDis = M.round(GasGauge.RED_VALUE * 100.0);
    if (redDis !== 0) bac.addRMinusGB(redDis);
    return bac;
  },

  Draw_Image(bac) {
    const bmp = GasGauge.Get_Image();
    const p = new PointD(130, 10);
    bac.paste(bmp, p, ImagePasteMode.Gradient);
    let text;
    if (GasGauge.RATIO >= GasGauge.LOW_RATIO) text = "Fuel";
    else if (GasGauge.RATIO >= GasGauge.CRITICAL_RATIO) text = "Fuel\nLow";
    else text = "Fuel\nCritical\n!!!";
    const textColor = Color.fromArgb(0, 0, 255).merge(Color.fromArgb(255, 255, 255), GasGauge.RED_VALUE);
    bac.pasteText(text, p.add(bmp.half()), textColor, 18, true, StringAlign.Middle, StringRowAlign.Middle);
  },

  InitialComponents() {
    GasGauge._VALUE = 0.0;
    GasGauge._VALUE = GasGauge._MAXIMUM;
    GasGauge.FUMES_LEFT = Math.floor(GasGauge._VALUE * GasGauge.FUME_PER_UNIT);
    GasGauge.RED_ANGLE = Math.PI;
    GasGauge.EMPTY = Assets.get("Picture/Panel/Gas Guage/Empty.png");
    GasGauge.FRAME = Assets.get("Picture/Panel/Gas Guage/Frame.png");
    GasGauge.FUEL = Assets.get("Picture/Panel/Gas Guage/Fuel.png");
    GasGauge.TOP_SURFACE = Assets.get("Picture/Panel/Gas Guage/Top.png");
  },

  SaveString() { return GasGauge.VALUE.toFixed(10); },
  LoadString(s) { GasGauge._VALUE = Math.min(GasGauge._MAXIMUM, parseFloat(s)); GasGauge.FUMES_LEFT = Math.floor(GasGauge._VALUE * GasGauge.FUME_PER_UNIT); }
};

// ---- Health ----
const Health = {
  BEAT_PERIOD: 1.0,
  LOW_RATIO: 0.3,
  LOW_BLACK_PERIOD: 1.0,
  LOW_BEAT_PERIOD: 0.5,
  CRITICAL_RATIO: 0.1,
  CRITICAL_BLACK_PERIOD: 0.25,
  CRITICAL_BEAT_PERIOD: 0.3,
  _VALUE: 50.0,
  _MAXIMUM: 50.0,
  WITHSTAND: 45000.0,
  BEAT_ANGLE: 0.0,
  BLACK_ANGLE: Math.PI,
  EMPTY: null,
  FULL: null,

  get RATIO() { return Health._MAXIMUM > 0 ? Health._VALUE / Health._MAXIMUM : 0; },
  get SIZE_RATIO() { return Math.min(Math.cos(Health.BEAT_ANGLE) + 1.0, 1.0) * 0.3 + 0.7; },
  get BLACK_VALUE() { return 0.5 * (Math.cos(Health.BLACK_ANGLE) + 1.0); },

  get MAXIMUM() { return Health._MAXIMUM; },
  set MAXIMUM(v) {
    if (Health._VALUE > v) Health._VALUE = v;
    Health._MAXIMUM = v;
  },

  get VALUE() { return Health._VALUE; },
  set VALUE(value) {
    if (value <= 0.0) {
      Game.Game_Over("DAMAGED!!!");
      value = 0.0;
    }
    const low = Health.RATIO <= Health.LOW_RATIO;
    const critical = Health.RATIO <= Health.CRITICAL_RATIO;
    Health._VALUE = Math.min(Health._MAXIMUM, value);
    if (Health.RATIO <= Health.LOW_RATIO) {
      if (!low) Sound.Begin("Health Low");
    } else Sound.Stop("Health Low");
    if (Health.RATIO <= Health.CRITICAL_RATIO) {
      if (!critical) Sound.Begin("Health Critical");
    } else Sound.Stop("Health Critical");
  },

  Process() {
    const TwoPi = 2.0 * Math.PI;
    if (Health.RATIO >= Health.LOW_RATIO) {
      Health.BLACK_ANGLE = M.approachAngle(Health.BLACK_ANGLE, Math.PI, 2.0);
      Health.BEAT_ANGLE += TwoPi / (CONST.UpdateFrequency * Health.BEAT_PERIOD);
    } else if (Health.RATIO >= Health.CRITICAL_RATIO) {
      Health.BLACK_ANGLE += TwoPi / (CONST.UpdateFrequency * Health.LOW_BLACK_PERIOD);
      Health.BEAT_ANGLE += TwoPi / (CONST.UpdateFrequency * Health.LOW_BEAT_PERIOD);
    } else {
      Health.BLACK_ANGLE += TwoPi / (CONST.UpdateFrequency * Health.CRITICAL_BLACK_PERIOD);
      Health.BEAT_ANGLE += TwoPi / (CONST.UpdateFrequency * Health.CRITICAL_BEAT_PERIOD);
    }
  },

  Get_Image() {
    const full = Health.FULL;
    const py = M.round((1.0 - Health.RATIO) * full.Height);
    const sh = full.Height - py;
    const bac = Health.EMPTY.clone();
    if (sh > 0) {
      bac.paste(full, new Point(0, py), ImagePasteMode.Transparent, null, new Rect(0, py, full.Width, sh));
    }
    const blk = M.round(-Health.BLACK_VALUE * 100.0);
    if (blk !== 0) bac.addRGB(blk);
    const text = (Health.RATIO * 100.0).toFixed(2) + " %";
    const textColor = Color.fromArgb(0, 255, 0).merge(Color.fromArgb(0, 0, 0), Health.BLACK_VALUE);
    bac.pasteText(text, bac.half(), textColor, 16, true, StringAlign.Middle, StringRowAlign.Middle);
    return bac.resizeScale(Health.SIZE_RATIO);
  },

  Draw_Image(bac) {
    const bmp = Health.Get_Image();
    if (!bmp) return;
    const p = new PointD(200, 10).add(Health.FULL.half()).sub(bmp.half());
    bac.paste(bmp, p, ImagePasteMode.Gradient);
  },

  ReceiveImpulse(impulse) {
    if (impulse <= Health.WITHSTAND) return false;
    Statistics.TimesCrash++;
    const hurt = (impulse - Health.WITHSTAND) / 1000.0;
    if (hurt <= 8.0) Sound.Play("Medium Crash");
    else Sound.Play("Large Crash");
    Health.VALUE -= hurt;
    return true;
  },

  ReceiveAttack(damage) {
    Health.VALUE -= damage;
    Sound.Play("Large Crash");
  },

  InitialComponents() {
    Health._VALUE = Health._MAXIMUM;
    Health.WITHSTAND = 45000.0;
    Health.BEAT_ANGLE = 0.0;
    Health.BLACK_ANGLE = Math.PI;
    Health.EMPTY = Assets.get("Picture/Panel/Health/Empty.png");
    Health.FULL = Assets.get("Picture/Panel/Health/Full.png");
  },

  SaveString() { return Health.VALUE.toFixed(10); },
  LoadString(s) { Health._VALUE = Math.min(Health._MAXIMUM, parseFloat(s)); }
};

// ---- Altimeter ----
const Altimeter = {
  IMAGE: null,
  LONG_NEEDLE: null,
  SHORT_NEEDLE: null,
  VALUE: 0.0,

  Process() { Altimeter.VALUE = -Pod.POS.Y; },

  DrawImage(bac) {
    const img = Altimeter.IMAGE;
    const ox = 10, oy = 10;
    bac.paste(img, new Point(ox, oy), ImagePasteMode.Gradient);
    const cx = ox + img.half().X, cy = oy + img.half().Y;
    const ctx = bac.ctx;
    // Short cyan needle (1 rev = 500 blocks)
    const aShort = Altimeter.VALUE * 0.004 * Math.PI;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(aShort);
    ctx.fillStyle = "rgb(0,255,255)";
    ctx.fillRect(-2.5, -25, 5, 25);
    ctx.restore();
    // Long yellow needle (1 rev = 50 blocks)
    const aLong = Altimeter.VALUE * 0.04 * Math.PI;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(aLong);
    ctx.fillStyle = "rgb(255,255,0)";
    ctx.fillRect(-1, -40, 2, 40);
    ctx.restore();
  },

  InitialComponents() {
    const img = Assets.get("Picture/Panel/Altimeter/Disk.png").clone();
    const p = img.half();
    for (let i = 0; i < 50; i++) {
      const angle = i * 0.04 * Math.PI;
      const vec = new PointD(Math.sin(angle), -Math.cos(angle));
      img.drawLine(
        Color.fromArgb(255, 255, 0),
        p.add(vec, i % 5 === 0 ? 35 : 45),
        p.add(vec, i % 5 === 0 ? 25 : 40)
      );
    }
    for (let i = 0; i < 10; i++) {
      const angle = i * 0.2 * Math.PI;
      const vec = new PointD(Math.sin(angle), -Math.cos(angle));
      img.pasteText(String(i), p.add(vec, 40.0), Color.fromArgb(255, 255, 255), 13, false, StringAlign.Middle, StringRowAlign.Middle);
    }
    img.multiplyA(0.5);
    Altimeter.IMAGE = img;
  }
};

// ---- PublicVariables ----
const PublicVariables = {
  LOW_PERFORMANCE_MODE: false,
  MOUSEEVENT: [],
  KEYEVENT: [],
  ProcessTime: 0,
  KeyPressed: {},
  KeyDownNow: {},
  ONGOING_LBUTTONVENT: { Location: null, IsKeyDown: false, FastClick: false },
  ONGOING_RBUTTONVENT: { Location: null, IsKeyDown: false, FastClick: false },
  CURSOR_CLIENT: new Point(0, 0),
  FirstNonEmptyBlock: new Point(0, 0),
  MonitorVisible: false,

  get Cursor() { return PublicVariables.CURSOR_CLIENT; },
  get BoostPressed() { return !!(PublicVariables.KeyPressed[Keys.ShiftKey] || PublicVariables.KeyPressed[Keys.Q]); },

  Add_Key(k, b = false) {
    PublicVariables.KeyPressed[k] = b;
    PublicVariables.KeyDownNow[k] = b;
  },

  Reset_KeyPressed(pressed) {
    for (const k of Object.keys(PublicVariables.KeyPressed)) {
      PublicVariables.KeyPressed[k] = pressed;
    }
  },

  Reset_KeyNow(pressed) {
    for (const k of Object.keys(PublicVariables.KeyDownNow)) {
      PublicVariables.KeyDownNow[k] = pressed;
    }
  },

  Clear_ONGOING() {
    PublicVariables.ONGOING_LBUTTONVENT = { Location: null, IsKeyDown: false, FastClick: false };
    PublicVariables.ONGOING_RBUTTONVENT = { Location: null, IsKeyDown: false, FastClick: false };
  },

  EnqueueKey(key, isDown) {
    if (!key) return;
    PublicVariables.KEYEVENT.push({ KeyCode: key, IsKeyDown: isDown, Time: performance.now() });
  },

  EnqueueMouse(button, loc, isDown) {
    PublicVariables.MOUSEEVENT.push({ Button: button, Location: loc, IsKeyDown: isDown, FastClick: false, Time: performance.now() });
  },

  SendMouseEvent(p, keypressed) {
    PublicVariables.MOUSEEVENT.push({ Button: 0, Location: p, IsKeyDown: keypressed, FastClick: false, Time: PublicVariables.ProcessTime - 1 });
  },

  SendMouseClick(p) {
    PublicVariables.SendMouseEvent(p, true);
    PublicVariables.SendMouseEvent(p, false);
  },

  OnEarthQuakeCompleted() {
    PublicVariables.FirstNonEmptyBlock = new Point(0, 0);
  },

  _findNextBlock() {
    const f = PublicVariables.FirstNonEmptyBlock;
    while (true) {
      const blk = Block.Get_Map(f.X, f.Y);
      if (blk !== null && blk !== Things.Ground) break;
      f.Y++;
      if (f.Y === Block.Height) {
        f.X++;
        f.Y = 0;
      }
      if (f.X === Block.Width) return { dest: new Point(-1, -1), useDynamic: false };
    }
    if (f.Y === 1 && Block.Get_Map(f.X, 0) === Things.Ground) {
      return { dest: new Point(f.X, -1), useDynamic: true };
    }
    return { dest: f.addY(-1), useDynamic: false };
  },

  _getBigDynamic() {
    for (const a of Station.GroceryStore.ITEMS) {
      if (a.TEXT === "Big Dynamic") return a;
    }
    return null;
  },

  _getStationNow() {
    for (const s of Station.STATIONS) {
      if (s.LOCATION === Pod.AT_BLOCK.X) return s;
    }
    return null;
  },

  _goToGasStation() {
    AI_Controler.Destination = new Point(Station.GasStation.LOCATION, -1);
    if (AI_Controler.DestinationReached()) {
      const btn = Station.GasStation.CONTROLS["Fill\r\nTank"];
      PublicVariables.SendMouseClick(btn.AvailableClickPoint());
    }
  },

  _goToMaintenancePlant() {
    AI_Controler.Destination = new Point(Station.MaintenancePlant.LOCATION, -1);
    if (AI_Controler.DestinationReached()) {
      const btn = Station.MaintenancePlant.CONTROLS["Full\r\nRepair"];
      PublicVariables.SendMouseClick(btn.AvailableClickPoint());
    }
  },

  _goToOreProcessingZone() {
    AI_Controler.Destination = new Point(Station.OreProcessingZone.LOCATION, -1);
    if (AI_Controler.DestinationReached()) {
      const btn = Station.OreProcessingZone.CONTROLS["Sell All"];
      PublicVariables.SendMouseClick(btn.AvailableClickPoint());
    }
  },

  _goToDigNext() {
    const { dest, useDynamic } = PublicVariables._findNextBlock();
    if (dest.X === -1) {
      AI_Controler.Destination = new Point(Station.GasStation.LOCATION, -1);
      return;
    }
    if (useDynamic) {
      const dyn = PublicVariables._getBigDynamic();
      if (dyn.OWNED === 0) {
        AI_Controler.Destination = new Point(Station.GroceryStore.LOCATION, -1);
        if (AI_Controler.DestinationReached()) PublicVariables.SendMouseClick(dyn.AvailableClickPoint());
      } else {
        AI_Controler.Destination = dest;
        if (AI_Controler.DestinationReached()) {
          const st = PublicVariables._getStationNow();
          if (st && st.GetInStation()) AI_Controler.PressKey(Keys.Escape, true);
          else if (Pod.ON_GROUND) AI_Controler.PressKey(dyn.KEY_TO_USE, true);
        }
      }
    } else {
      AI_Controler.Destination = dest;
      if (AI_Controler.DestinationReached()) AI_Controler.PressDown();
    }
  },

  Preprocess_KeyMouseEvents() {
    PublicVariables.Reset_KeyNow(false);
    PublicVariables.Clear_ONGOING();
    while (PublicVariables.KEYEVENT.length > 0 && PublicVariables.KEYEVENT[0].Time <= PublicVariables.ProcessTime) {
      const e = PublicVariables.KEYEVENT.shift();
      PublicVariables.Add_Key(e.KeyCode, e.IsKeyDown);
    }
    while (PublicVariables.MOUSEEVENT.length > 0 && PublicVariables.MOUSEEVENT[0].Time <= PublicVariables.ProcessTime) {
      const e = PublicVariables.MOUSEEVENT.shift();
      if (e.Button === 0) {
        if (PublicVariables.KeyPressed[Keys.LButton] !== e.IsKeyDown) {
          if (PublicVariables.ONGOING_LBUTTONVENT.Location && PublicVariables.ONGOING_LBUTTONVENT.IsKeyDown && !e.IsKeyDown) {
            PublicVariables.ONGOING_LBUTTONVENT.FastClick = true;
            PublicVariables.Add_Key(Keys.LButton, false);
          } else {
            PublicVariables.ONGOING_LBUTTONVENT = e;
            PublicVariables.Add_Key(Keys.LButton, e.IsKeyDown);
          }
        }
      } else if (e.Button === 2) {
        if (PublicVariables.KeyPressed[Keys.RButton] !== e.IsKeyDown) {
          if (PublicVariables.ONGOING_RBUTTONVENT.Location && PublicVariables.ONGOING_RBUTTONVENT.IsKeyDown && !e.IsKeyDown) {
            PublicVariables.ONGOING_RBUTTONVENT.FastClick = true;
            PublicVariables.Add_Key(Keys.RButton, false);
          } else {
            PublicVariables.ONGOING_RBUTTONVENT = e;
            PublicVariables.Add_Key(Keys.RButton, e.IsKeyDown);
          }
        }
      }
    }
  },

  Process() {
    PublicVariables.Preprocess_KeyMouseEvents();
    if (PublicVariables.KeyDownNow[Keys.O]) {
      PublicVariables.MonitorVisible = !PublicVariables.MonitorVisible;
      Win8Message.Add("Memory Monitor " + (PublicVariables.MonitorVisible ? "Activated" : "Deactivated"), Color.fromArgb(128, 0, 128, 0));
    }
    if (PublicVariables.KeyDownNow[Keys.N]) {
      AI_Controler.ACTIVATED = !AI_Controler.ACTIVATED;
      Win8Message.Add("AI " + (AI_Controler.ACTIVATED ? "Activated" : "Deactivated"), Color.fromArgb(128, 0, 128, 0));
      PublicVariables.Reset_KeyPressed(false);
    }
    if (PublicVariables.KeyDownNow[Keys.B]) {
      AI_Controler.BOOSTED = !AI_Controler.BOOSTED;
      Win8Message.Add("AI-Boost " + (AI_Controler.BOOSTED ? "Activated" : "Deactivated"), Color.fromArgb(128, 0, 64, 0));
    }
    if (AI_Controler.ACTIVATED) {
      PublicVariables.Reset_KeyPressed(false);
      if (Money.VALUE < 10000) PublicVariables._goToOreProcessingZone();
      else if (GasGauge.VALUE <= 200.0) PublicVariables._goToGasStation();
      else if (Health.VALUE <= 200.0) PublicVariables._goToMaintenancePlant();
      else PublicVariables._goToDigNext();
      AI_Controler.Process();
      PublicVariables.Preprocess_KeyMouseEvents();
    }
    if (Game.GAME_OVERED !== null) {
      PublicVariables.Reset_KeyPressed(false);
    }
    if (PublicVariables.BoostPressed) {
      const shift = PublicVariables.KeyPressed[Keys.ShiftKey];
      const q = PublicVariables.KeyPressed[Keys.Q];
      PublicVariables.Reset_KeyPressed(false);
      PublicVariables.KeyPressed[Keys.ShiftKey] = shift;
      PublicVariables.KeyPressed[Keys.Q] = q;
    }
  },

  InitialComponents() {
    PublicVariables.LOW_PERFORMANCE_MODE = false;
    PublicVariables.MOUSEEVENT = [];
    PublicVariables.KEYEVENT = [];
    PublicVariables.ProcessTime = performance.now();
    PublicVariables.KeyPressed = {};
    PublicVariables.KeyDownNow = {};
    PublicVariables.Clear_ONGOING();
    PublicVariables.FirstNonEmptyBlock = new Point(0, 0);
    for (const k of Object.values(Keys)) {
      PublicVariables.Add_Key(k, false);
    }
  }
};

// ---- AI_Controler (Exact A* RouteFinder + Flight Controller) ----
const AI_Controler = {
  RATIO: 5000.0,
  ACTIVATED: false,
  BOOSTED: false,
  _DESTINATION_BASE: new Point(0, 0),
  REACH_TIME: 0.0,
  DIRECTION_DATA: Directions.Up,
  LENGTH_DATA: 0,

  get Destination() { return AI_Controler._DESTINATION_BASE; },
  set Destination(v) {
    if (AI_Controler._DESTINATION_BASE.equals(v)) return;
    AI_Controler.REACH_TIME = 0.0;
    AI_Controler._DESTINATION_BASE = v.clone();
  },

  DestinationReached() {
    return AI_Controler.REACH_TIME > 0.0 && AI_Controler.Destination.X === Pod.AT_BLOCK.X;
  },

  _vis: null,
  _grid: null,
  _visW: 0,
  _visH: 0,
  _kase: 0,

  _findRoute(start, target) {
    const W = Block.Width, H = Block.Height + 5;
    if (AI_Controler._visW !== W || AI_Controler._visH !== H) {
      AI_Controler._vis = new Int32Array(W * H);
      AI_Controler._grid = new Int32Array(W * H);
      AI_Controler._visW = W;
      AI_Controler._visH = H;
      AI_Controler._kase = 0;
    }
    AI_Controler._kase++;
    const kase = AI_Controler._kase;
    const vis = AI_Controler._vis;
    const grid = AI_Controler._grid;

    // Min-heap A*
    const heap = [];
    const push = (node) => {
      heap.push(node);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f < heap[i].f || (heap[p].f === heap[i].f && heap[p].g >= heap[i].g)) break;
        const tmp = heap[p]; heap[p] = heap[i]; heap[i] = tmp;
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        const n = heap.length;
        while (true) {
          let l = i * 2 + 1, r = l + 1, s = i;
          if (l < n && (heap[l].f < heap[s].f || (heap[l].f === heap[s].f && heap[l].g > heap[s].g))) s = l;
          if (r < n && (heap[r].f < heap[s].f || (heap[r].f === heap[s].f && heap[r].g > heap[s].g))) s = r;
          if (s === i) break;
          const tmp = heap[i]; heap[i] = heap[s]; heap[s] = tmp;
          i = s;
        }
      }
      return top;
    };

    const hCost = (x, y) => Math.abs(x - target.X) + Math.abs(y - target.Y);
    push({ x: start.X, y: start.Y, pre: -1, g: 0, f: hCost(start.X, start.Y) });

    let found = false;
    while (heap.length > 0) {
      const st = pop();
      const x = st.x, y = st.y;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const idx = y * W + x;
      if (vis[idx] === kase) continue;
      if (y >= 5 && Block.Get_Map(x, y - 5) !== null) continue;
      vis[idx] = kase;
      grid[idx] = st.pre;
      if (x === target.X && y === target.Y) { found = true; break; }
      const ng = st.g + 1;
      push({ x, y: y - 1, pre: idx, g: ng, f: ng + hCost(x, y - 1) });
      push({ x, y: y + 1, pre: idx, g: ng, f: ng + hCost(x, y + 1) });
      push({ x: x - 1, y, pre: idx, g: ng, f: ng + hCost(x - 1, y) });
      push({ x: x + 1, y, pre: idx, g: ng, f: ng + hCost(x + 1, y) });
    }

    if (!found) return { direction: Directions.Up, length: 0 };
    const route = [];
    let cur = target.Y * W + target.X;
    while (cur !== -1) {
      route.push(new Point(cur % W, Math.floor(cur / W)));
      cur = grid[cur];
    }
    route.reverse();
    if (route.length <= 1) return { direction: Directions.Up, length: 0 };
    const dx = route[1].X - route[0].X;
    const dy = route[1].Y - route[0].Y;
    let dir = Directions.Up;
    if (dy === -1) dir = Directions.Up;
    else if (dy === 1) dir = Directions.Down;
    else if (dx === -1) dir = Directions.Left;
    else if (dx === 1) dir = Directions.Right;
    let len = 1;
    while (len + 1 < route.length && route[len + 1].X - route[len].X === dx && route[len + 1].Y - route[len].Y === dy) {
      len++;
    }
    return { direction: dir, length: len };
  },

  PodPOS() {
    return Pod.POS.add(Pod.SPEED.mul(Pod.SPEED.abs()).mul(new PointD(0.015, 0.005)).mul(CONST.UpdateFrequency));
  },

  PressKey(key, pressed) {
    PublicVariables.KEYEVENT.push({ KeyCode: key, IsKeyDown: pressed, Time: PublicVariables.ProcessTime - 1 });
  },
  PressUp() { AI_Controler.PressKey(Keys.Up, RANDOM.nextDouble() < 0.99); AI_Controler.PressKey(Keys.Down, false); },
  PressDown() { AI_Controler.PressKey(Keys.Down, RANDOM.nextDouble() < 0.99); AI_Controler.PressKey(Keys.Up, false); },
  PressLeft() { AI_Controler.PressKey(Keys.Left, true); AI_Controler.PressKey(Keys.Right, false); },
  PressRight() { AI_Controler.PressKey(Keys.Right, true); AI_Controler.PressKey(Keys.Left, false); },

  MaintainHeight() {
    if (Pod.POS.Y + Pod.SPEED.Y > Pod.AT_BLOCK.Y + 0.5) AI_Controler.PressUp();
    else AI_Controler.PressDown();
  },

  FlyLeft(limit) {
    if (Pod.ON_GROUND) { AI_Controler.PressUp(); return; }
    if (Pod.GetTilt() < -limit / 180.0 * Math.PI) AI_Controler.PressRight();
    else if (Pod.GetTilt() > -limit / 180.0 * Math.PI && AI_Controler.PodPOS().Y < Pod.AT_BLOCK.Y + 0.6) AI_Controler.PressLeft();
    AI_Controler.MaintainHeight();
  },

  FlyRight(limit) {
    if (Pod.ON_GROUND) { AI_Controler.PressUp(); return; }
    if (Pod.GetTilt() < limit / 180.0 * Math.PI && AI_Controler.PodPOS().Y < Pod.AT_BLOCK.Y + 0.6) AI_Controler.PressRight();
    else if (Pod.GetTilt() > limit / 180.0 * Math.PI) AI_Controler.PressLeft();
    AI_Controler.MaintainHeight();
  },

  Process() {
    if (Pod.AT_BLOCK.Y < -5) { AI_Controler.PressDown(); return; }
    const res = AI_Controler._findRoute(Pod.AT_BLOCK.addY(5), AI_Controler.Destination.addY(5));
    AI_Controler.DIRECTION_DATA = res.direction;
    AI_Controler.LENGTH_DATA = res.length;
    const ppos = AI_Controler.PodPOS();
    const at = Pod.AT_BLOCK;
    if (AI_Controler.LENGTH_DATA === 0) {
      if (Pod.GetTilt() > 10.0 / 180.0 * Math.PI) AI_Controler.PressLeft();
      else if (Pod.GetTilt() < -10.0 / 180.0 * Math.PI) AI_Controler.PressRight();
      else if (ppos.X - (at.X + 0.5) > Pod.GetTilt() * 0.05) AI_Controler.PressLeft();
      else AI_Controler.PressRight();
      AI_Controler.REACH_TIME += 1.0 / CONST.UpdateFrequency;
      return;
    }
    AI_Controler.REACH_TIME = 0.0;
    const RATIO = AI_Controler.RATIO;
    if (AI_Controler.DIRECTION_DATA === Directions.Up) {
      if (Pod.GetTilt() > 10.0 / 180.0 * Math.PI) AI_Controler.PressLeft();
      else if (Pod.GetTilt() < -10.0 / 180.0 * Math.PI) AI_Controler.PressRight();
      else if (ppos.X - (at.X + 0.5) > Pod.GetTilt() * 0.05) AI_Controler.PressLeft();
      else AI_Controler.PressRight();
      if (Math.abs(Pod.GetTilt()) <= 15.0 / 180.0 * Math.PI && Pod.Corner.LeftBlock === Pod.Corner.CenterBlockX && Pod.Corner.RightBlock === Pod.Corner.CenterBlockX) {
        if (-Pod.SPEED.Y < (AI_Controler.LENGTH_DATA + (ppos.Y - (at.Y + 0.5))) * RATIO) AI_Controler.PressUp();
        else AI_Controler.PressDown();
      } else AI_Controler.MaintainHeight();
    } else if (AI_Controler.DIRECTION_DATA === Directions.Down) {
      if (Pod.GetTilt() > 10.0 / 180.0 * Math.PI) AI_Controler.PressLeft();
      else if (Pod.GetTilt() < -10.0 / 180.0 * Math.PI) AI_Controler.PressRight();
      else if (ppos.X - (at.X + 0.5) > Pod.GetTilt() * 0.05) AI_Controler.PressLeft();
      else AI_Controler.PressRight();
      if (Math.abs(Pod.GetTilt()) <= 15.0 / 180.0 * Math.PI && Pod.Corner.LeftBlock === Pod.Corner.CenterBlockX && Pod.Corner.RightBlock === Pod.Corner.CenterBlockX) {
        if (Pod.SPEED.Y < (AI_Controler.LENGTH_DATA + ((at.Y + 0.5) - ppos.Y)) * RATIO) AI_Controler.PressDown();
        else AI_Controler.PressUp();
      } else AI_Controler.MaintainHeight();
    } else if (AI_Controler.DIRECTION_DATA === Directions.Left) {
      const length = AI_Controler.LENGTH_DATA + (ppos.X - (at.X + 0.5));
      if (-Pod.SPEED.X < length * RATIO) AI_Controler.FlyLeft(Math.min(30.0, (length + 1.0) * 15.0));
      else AI_Controler.FlyRight(Math.min(5.0, ((-Pod.SPEED.X) - length * RATIO) / RATIO * 3.0));
    } else if (AI_Controler.DIRECTION_DATA === Directions.Right) {
      const length = AI_Controler.LENGTH_DATA + ((at.X + 0.5) - ppos.X);
      if (Pod.SPEED.X < length * RATIO) AI_Controler.FlyRight(Math.min(30.0, (length + 1.0) * 15.0));
      else AI_Controler.FlyLeft(Math.min(5.0, (Pod.SPEED.X - length * RATIO) / RATIO * 3.0));
    }
  }
};
