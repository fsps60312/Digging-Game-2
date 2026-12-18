// ============================================================================
// 06-world.js: Block, Drill, Propel, Pod, Background
// ============================================================================

const THE_MAP_LINES = [
  "               ",
  "       **      ",
  "     **  **    ",
  "   **      **  ",
  " **  ******  **",
  "       **      ",
  "  ************ ",
  "      ****     ",
  "    ** ** **   ",
  "  **   **   ** ",
  "               ",
  "   **     **   ",
  "   **    **    ",
  " ****** *******",
  "   **   **   **",
  "  ****  **   **",
  " * ** * *******",
  "   **   **   **",
  "   **   **   **",
  "   **   *******",
  "               ",
  "      **       ",
  "  *************",
  "  ** ********* ",
  "  **   **  **  ",
  "  ** **********",
  "  **     **  * ",
  "  **   * **    ",
  "  **     ***   ",
  " *       **    ",
  "               ",
  " ***********   ",
  " **        **  ",
  " **         ** ",
  " **        **  ",
  " ***********   ",
  " **         ** ",
  " **          **",
  " **         ** ",
  " ************  ",
  "               ",
  " **          **",
  " **          **",
  " **          **",
  " **          **",
  " **          **",
  " **          **",
  " **          **",
  "  **        ** ",
  "   **********  ",
  "               ",
  " ************  ",
  " **         ** ",
  " **          **",
  " **         ** ",
  " ************  ",
  " **  **        ",
  " **    **      ",
  " **      ***   ",
  " **        ****",
  "               ",
  " ****        **",
  " ** **       **",
  " **  **      **",
  " **   **     **",
  " **    **    **",
  " **     **   **",
  " **      **  **",
  " **       ** **",
  " **        ****",
  "               ",
  " **************",
  " **           *",
  " **            ",
  " **           *",
  " **************",
  " **           *",
  " **            ",
  " **           *",
  " **************",
  "               ",
  " **          **",
  "   **      **  ",
  "     **  **    ",
  "       **      ",
  "       **      ",
  "       **      ",
  "       **      ",
  "       **      ",
  "       **      "
];

class BlockType {
  constructor(name, drillable, price, hardness, distribute) {
    this.NAME = name;
    this.DRILLABLE = drillable;
    this.PRICE = price;
    this.HARDNESS = hardness;
    this.DISTRIBUTE = distribute;
    this.BMP = Assets.get(`Picture/Block/${name}.png`);
    this.X = -1;
    this.Y = -1;
  }
  getDistributeValueOf(height) { return this.DISTRIBUTE.valueOf(height + 0.5); }
}

const Block = {
  Length: 16,
  Size: new Size(50, 50),
  Width: 100,
  Height: 300,
  NullPtr: 100,
  MAP: null, // array of length Width * Height: MAP[y * Width + x]
  LIST: [],
  BY_NAME: {},
  OBJECTS: new Set(),

  GetColorByWorldY(posy) {
    const ratio = M.confine(posy / Block.Height, 0, 1);
    return Color.fromArgb(0, 0, 0).merge(Color.fromArgb(255, 0, 0), ratio);
  },

  Get_Block(idxOrName) {
    if (typeof idxOrName === "number") return Block.LIST[idxOrName];
    return Block.BY_NAME[idxOrName];
  },

  Get_Map(x, y) {
    if (x < 0 || x >= Block.Width || y >= Block.Height) return Things.Border;
    if (y < 0) return null;
    return Block.MAP[y * Block.Width + x];
  },

  Set_Map(x, y, val) {
    if (x < 0 || x >= Block.Width || y < 0 || y >= Block.Height) return;
    Block.MAP[y * Block.Width + x] = val;
  },

  Nothing(x, y) {
    if (typeof x === "string" || x === null) return x === null;
    return Block.Get_Map(x, y) === null;
  },

  Map_NoImage(x, y) {
    const s = (typeof x === "string" || x === null) ? x : Block.Get_Map(x, y);
    return s === null || s === Things.Border;
  },

  Map_CanExplode(x, y) {
    const s = (typeof x === "string" || x === null) ? x : Block.Get_Map(x, y);
    return !Block.Map_NoImage(s) && s !== Things.Ground;
  },

  Map_WorthShowMsg(s) {
    return Block.Map_CanExplode(s) && s !== Things.Soil;
  },

  Drillable(x, y) {
    const s = Block.Get_Map(x, y);
    if (s === Things.Border || s === null || (s === Things.Rock && Station.UpgradePlant.TAB[1].ITEM_EQUIPPED < 8)) {
      return false;
    }
    return Block.Get_Block(s).DRILLABLE;
  },

  AddSmallExplode(naturalgas = false) {
    if (!Pod.ON_GROUND && !naturalgas) return false;
    Block.DiggingInfo.CancelDig(false);
    for (let i = 0; i < 45; i++) {
      Block.OBJECTS.add(new Explode(Pod.POS, Block.Size.multiply(3), 0.5, 0.5));
    }
    const p = Pod.AT_BLOCK;
    for (let y = p.Y - 1; y <= p.Y + 1; y++) {
      for (let x = p.X - 1; x <= p.X + 1; x++) {
        if (!Block.Map_CanExplode(x, y)) continue;
        Block.Set_Map(x, y, null);
      }
    }
    if (naturalgas) Health.ReceiveAttack(100.0);
    return true;
  },

  AddBigExplode() {
    if (!Pod.ON_GROUND) return false;
    Block.DiggingInfo.CancelDig(false);
    for (let i = 0; i < 80; i++) {
      Block.OBJECTS.add(new Explode(Pod.POS, Block.Size.multiply(5), 0.5, 0.5));
    }
    const p = Pod.AT_BLOCK;
    for (let y = p.Y - 2; y <= p.Y + 2; y++) {
      for (let x = p.X - 2; x <= p.X + 2; x++) {
        if (!Block.Map_CanExplode(x, y)) continue;
        Block.Set_Map(x, y, null);
      }
    }
    return true;
  },

  _getLetter() {
    const letters = [];
    const hh = 10, ww = 15;
    for (let i = 0; i < THE_MAP_LINES.length; i += hh) {
      const b = [];
      for (let j = 0; j < hh; j++) {
        const row = [];
        const line = THE_MAP_LINES[i + j];
        for (let k = 0; k < ww; k++) {
          row.push(line[k] !== "*");
        }
        b.push(row);
      }
      letters.push(b);
    }
    return letters;
  },

  _generateRowCell(y) {
    if (y === 0) return Things.Soil;
    if (RANDOM.nextDouble() <= 0.2) return null;
    const odd = new Float64Array(Block.Length + 1);
    odd[0] = 0.0;
    for (let i = 0; i < Block.Length; i++) {
      odd[i + 1] = odd[i] + Block.LIST[i].getDistributeValueOf(y);
    }
    const v = odd[Block.Length] * RANDOM.nextDouble();
    for (let i = 0; i < Block.Length; i++) {
      if (odd[i + 1] >= v) return Block.LIST[i].NAME;
    }
    return Things.Soil;
  },

  _buildMap() {
    Block.MAP = new Array(Block.Width * Block.Height);
    for (let h = 0; h < Block.Height; h++) {
      for (let w = 0; w < Block.Width; w++) {
        Block.MAP[h * Block.Width + w] = Block._generateRowCell(h);
      }
    }
    for (const s of Station.STATIONS) {
      Block.Set_Map(s.LOCATION, 0, Things.Ground);
    }
  },

  InitialComponents(resetDims = true) {
    if (resetDims) { Block.Width = 100; Block.Height = 300; Block.NullPtr = Block.Width; }
    Block.OBJECTS = new Set();
    const names = [
      Things.Ground, Things.Rock, Things.Soil, Things.Coal, Things.Sulfur,
      Things.Copper, Things.Iron, Things.Crystal, Things.Jadeite, Things.Silver,
      Things.Gold, Things.Emerald, Things.Ruby, Things.Sapphire, Things.Diamond, Things.Lava
    ];
    const drillables = [false, true, true, true, true, true, true, true, true, true, true, true, true, true, true, true];
    const prices = [0, 0, 0, 10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000, 300000, 1000000, 10000000, 0];
    const hardnesses = new Array(Block.Length);
    hardnesses[0] = -1.0;
    hardnesses[1] = 50000.0;
    for (let i = 2; i < Block.Length; i++) hardnesses[i] = Math.pow(i - 2, 4.0);
    const H = Block.Height;
    const distParams = [
      [0.50, 0.00, 0],
      [1.00, 0.20, 500.0],
      [0.50, 1000000.0, 2000.0],
      [0.20, 0.20, 500.0],
      [0.30, 0.18, 400.0],
      [0.40, 0.16, 350.0],
      [0.50, 0.14, 300.0],
      [0.60, 0.12, 250.0],
      [0.70, 0.10, 200.0],
      [0.75, 0.09, 150.0],
      [0.80, 0.08, 100.0],
      [0.85, 0.07, 70.0],
      [0.90, 0.06, 50.0],
      [0.95, 0.05, 35.0],
      [1.00, 0.04, 20.0],
      [1.00, 0.15, 500.0]
    ];
    Block.LIST = [];
    Block.BY_NAME = {};
    for (let i = 0; i < Block.Length; i++) {
      const d = distParams[i];
      const b = new BlockType(names[i], drillables[i], prices[i], hardnesses[i], new NormalDistribute(0, H, H, d[0], d[1], d[2]));
      Block.LIST.push(b);
      Block.BY_NAME[names[i]] = b;
    }
    Block._buildMap();
    Block.DiggingInfo.IS_DIGGING = false;
  },

  Process() {
    for (const a of Array.from(Block.OBJECTS)) {
      a.Process();
      if (a.DISPOSED) Block.OBJECTS.delete(a);
    }
    if (Game.EARTHQUAKE === 1.0) {
      const letter = Block._getLetter();
      Block.NullPtr = Block.Width;
      Block.Height += 100;
      Block.InitialComponents(false);
      const cc = letter.length;
      const hh = letter[0].length;
      const ww = letter[0][0].length;
      for (let h = 0; h < Block.Height; h++) {
        for (let w = 0; w < Block.Width; w++) {
          if (Block.Get_Map(w, h) === Things.Ground) continue;
          const isDia = letter[(Math.floor(h / hh) + Math.floor(w / ww)) % cc][h % hh][w % ww];
          Block.Set_Map(w, h, isDia ? Things.Diamond : null);
        }
      }
    }
    const hassoil = Block.NullPtr < Block.Height * Block.Width;
    while (Block.NullPtr < Block.Height * Block.Width && Block.Get_Map(Block.NullPtr % Block.Width, Math.floor(Block.NullPtr / Block.Width)) === null) {
      Block.NullPtr++;
    }
    if (hassoil && Block.NullPtr === Block.Height * Block.Width) {
      Win8Message.Add("You have destroyed the Geological Structure, Go to any store to take shelter now, An EARTHQUAKE is coming!!!", Color.fromArgb(128, 255, 255, 255), 60.0);
    }
  },

  Draw_Image(bac) {
    const sp = Background.ClientToWorld(new Point(0, 0)).Floor;
    const ep = Background.ClientToWorld(new Point(bac.Width, bac.Height)).Ceiling;
    const ctx = bac.ctx;
    for (let h = Math.max(0, sp.Y); h < Math.min(Block.Height, ep.Y); h++) {
      for (let w = Math.max(0, sp.X); w < Math.min(Block.Width, ep.X); w++) {
        const name = Block.MAP[h * Block.Width + w];
        if (!name) continue;
        const scr = Background.WorldToClient(new PointD(w, h));
        ctx.drawImage(Block.BY_NAME[name].BMP.canvas, scr.X, scr.Y);
      }
    }
    Station.DrawExteriorAll(bac);
    for (const a of Block.OBJECTS) a.DrawImage(bac);
  },

  DiggingInfo: {
    IS_DIGGING: false,
    BLOCK_DIGGING: null,
    DIG_DIRECTION: Directions.Down,
    PROGRESS: 0.0,
    SPEED_UP_RATIO: 1.0,
    DIG_TIMES_REMAIN: 0.0,
    X: 0,
    Y: 0,

    get Get_Hardness() {
      return Block.DiggingInfo.BLOCK_DIGGING.HARDNESS + Math.pow(Pod.POS.Y + 10.0, 1.5) / 10.0;
    },
    get DIG_SPEED() {
      return 400.0 / (CONST.UpdateFrequency * Drill.DIG_PERIOD * Block.DiggingInfo.Get_Hardness);
    },

    DigStart(direction) {
      const p = Pod.AT_BLOCK.clone();
      Block.DiggingInfo.IS_DIGGING = true;
      Block.DiggingInfo.DIG_DIRECTION = direction;
      Block.DiggingInfo.PROGRESS = 100.0;
      if (direction === Directions.Down) p.Y++;
      else if (direction === Directions.Left) p.X--;
      else if (direction === Directions.Right) p.X++;
      const name = Block.Get_Map(p.X, p.Y);
      Block.DiggingInfo.BLOCK_DIGGING = Block.Get_Block(name);
      Block.DiggingInfo.X = p.X;
      Block.DiggingInfo.Y = p.Y;
      const period = Block.DiggingInfo.PROGRESS / Block.DiggingInfo.DIG_SPEED / CONST.UpdateFrequency;
      if (period > 1.0) {
        Block.DiggingInfo.SPEED_UP_RATIO = period / Math.pow(period, 0.25);
        PodMessage.Add("↑Speed Up " + (Block.DiggingInfo.SPEED_UP_RATIO * 100.0).toFixed(2) + "%↑", Color.fromArgb(255, 255, 0), null);
      } else {
        Block.DiggingInfo.SPEED_UP_RATIO = 1.0;
      }
      Block.DiggingInfo.DIG_TIMES_REMAIN = 0.0;
      Sound.Begin("Drill");
    },

    NaturalGas() {
      const ratio = Block.DiggingInfo.Y / (Block.Height - 1);
      if (ratio <= 0.8) return 0.0;
      return (ratio - 0.8) / 0.2 / 3.0;
    },

    DoDigging() {
      const di = Block.DiggingInfo;
      const nothalf = di.PROGRESS > 50.0;
      di.DIG_TIMES_REMAIN += di.SPEED_UP_RATIO;
      while (di.DIG_TIMES_REMAIN >= 0.0) {
        di.DIG_TIMES_REMAIN -= 1.0;
        let target;
        if (di.DIG_DIRECTION === Directions.Down) {
          target = new PointD(di.X + 0.5, di.Y + 1.0 - 0.5 * Pod.Size.Height / Block.Size.Height);
        } else if (di.DIG_DIRECTION === Directions.Left) {
          target = new PointD(di.X + 0.5 * Pod.Size.Width / Block.Size.Width, Pod.POS.Y);
        } else {
          target = new PointD(di.X + 1.0 - 0.5 * Pod.Size.Width / Block.Size.Width, Pod.POS.Y);
        }
        const spd = di.DIG_SPEED;
        Pod.POS = Pod.POS.add(target.sub(Pod.POS).mul(Math.min(1.0, spd / di.PROGRESS)));
        if (Game.GAME_OVERED !== null) {
          di.CancelDig(true);
          return;
        }
        di.PROGRESS -= spd;
        GasGauge.Consume.Drill();
        if (RANDOM.nextDouble() <= 0.5) {
          Block.OBJECTS.add(new Clod(Pod.POS, RANDOM.nextDouble(5.0, 10.0), Math.PI + M.dirToDouble(di.DIG_DIRECTION)));
        }
      }
      if (nothalf && di.PROGRESS <= 50.0 && di.BLOCK_DIGGING.NAME === Things.Soil) {
        if (RANDOM.nextDouble() >= di.NaturalGas()) return;
        di.CancelDig(true);
        Block.AddSmallExplode(true);
        for (let d = Directions.Up; d <= Directions.Right; d++) {
          Background.IMPACK_EFFECT.add(new ImpactEffect(d, 0.5, 0.0, Color.fromArgb(255, 0, 0)));
        }
        PodMessage.Add("Natural Gas", Color.fromArgb(128, 255, 128));
      }
    },

    DigComplete() {
      const di = Block.DiggingInfo;
      const name = Block.Get_Map(di.X, di.Y);
      if (Block.Map_WorthShowMsg(name)) PodMessage.Add(name, Color.fromArgb(0, 255, 0));
      OreStorage.Add(name);
      Block.Set_Map(di.X, di.Y, null);
      Statistics.BlocksDigged++;
      di.IS_DIGGING = false;
      Sound.Stop("Drill");
    },

    CancelDig(cleardigblock) {
      const di = Block.DiggingInfo;
      if (!di.IS_DIGGING) return;
      if (cleardigblock) Block.Set_Map(di.X, di.Y, null);
      di.IS_DIGGING = false;
      Sound.Stop("Drill");
    }
  },

  SaveString() {
    const rows = [];
    for (let h = 0; h < Block.Height; h++) {
      const cols = [];
      for (let w = 0; w < Block.Width; w++) {
        const v = Block.MAP[h * Block.Width + w];
        cols.push(v === null ? "null" : v);
      }
      rows.push(cols.join(CONST.FILLMARK1));
    }
    return Block.Width + CONST.FILLMARK3 + Block.Height + CONST.FILLMARK3 + rows.join(CONST.FILLMARK2);
  },

  LoadString(s) {
    const d3 = s.split(CONST.FILLMARK3);
    Block.Width = parseInt(d3[0], 10);
    Block.Height = parseInt(d3[1], 10);
    Block.MAP = new Array(Block.Width * Block.Height);
    const d2 = d3[2].split(CONST.FILLMARK2);
    for (let h = 0; h < Block.Height; h++) {
      const d1 = d2[h].split(CONST.FILLMARK1);
      for (let w = 0; w < Block.Width; w++) {
        Block.MAP[h * Block.Width + w] = d1[w] === "null" ? null : d1[w];
      }
    }
    Block.NullPtr = Block.Width;
  }
};

// ---- Drill ----
const Drill = {
  DIG_PERIOD: 2.0,
  BMP: null,
  SIZE: new Size(15, 30),
  IS_TURN_RIGHT: true,
  ATTEMPT_TURN_RIGHT: true,
  _FOLD_STATE: 100.0,
  FOLD_STATE_MID: 30.0,
  FOLD_PERIOD: 0.5,
  DRILL_ROTATE: 0.0,
  DRILL_RPM: -0.3,
  CTRL_EFFECTIVE: false,
  USER_NEVER_UP: false,
  FOLD_STATE_REACH_TARGET: false,
  MASS: 500.0,

  get FOLD_STATE() { return Drill._FOLD_STATE; },
  set FOLD_STATE(v) {
    if (Game.GAME_OVERED !== null) return;
    Drill._FOLD_STATE = v;
  },

  get USER_PRESSED() {
    switch (Block.DiggingInfo.DIG_DIRECTION) {
      case Directions.Down: return Pod.PRESS_DOWN;
      case Directions.Left: return Pod.PRESS_LEFT;
      case Directions.Right: return Pod.PRESS_RIGHT;
      default: return false;
    }
  },

  get DIRECTION() {
    if (Drill.FOLD_STATE <= 0.0) return 0;
    return Drill.IS_TURN_RIGHT ? 1 : -1;
  },

  InitialComponents() {
    Drill.BMP = Assets.get("Picture/Pod/Drill.png");
    Drill.SIZE = new Size(15, 30);
    Drill.FOLD_STATE_MID = 30.0;
    Drill.FOLD_PERIOD = 0.5;
    Drill.IS_TURN_RIGHT = true;
    Drill.ATTEMPT_TURN_RIGHT = true;
    Drill._FOLD_STATE = 100.0;
    Drill.DRILL_ROTATE = 0.0;
    Drill.DRILL_RPM = -0.3;
    Drill.CTRL_EFFECTIVE = false;
    Drill.USER_NEVER_UP = false;
    Drill.FOLD_STATE_REACH_TARGET = false;
  },

  _fold(bmp, angle) {
    const w = Math.max(Math.round(bmp.Width * (0.5 * Math.PI - angle) / (0.5 * Math.PI)), 1);
    const h = Math.max(Math.round((0.5 * bmp.Height * angle + bmp.Height * (0.5 * Math.PI - angle)) / (0.5 * Math.PI)), 1);
    let out = bmp.resizeReplaceTransparent(w, h);
    if (!out) return null;
    out = out.rotate(angle);
    return out.removeTransparentEdge();
  },

  GetImage() {
    const n = Math.floor(Drill.BMP.Width / Drill.SIZE.Width);
    const frameIdx = M.mod(Math.floor(Drill.DRILL_ROTATE), n);
    let bmp = Drill.BMP.subBitmap(frameIdx * Drill.SIZE.Width, 0, Drill.SIZE.Width, Drill.SIZE.Height);
    if (Drill.FOLD_STATE <= 0.0) {
      bmp = bmp.rotate90(RotateDirection.Right);
      const h = Math.round(-bmp.Height * Drill.FOLD_STATE / 100.0);
      return bmp.subBitmap(0, bmp.Height - h, bmp.Width, h);
    } else if (Drill.FOLD_STATE <= Drill.FOLD_STATE_MID) {
      bmp = Drill._fold(bmp, 0.5 * Math.PI);
      if (!bmp) return null;
      return bmp.resizeAxis(Math.round(bmp.Width * Drill.FOLD_STATE / 30.0), true);
    } else {
      bmp = Drill._fold(bmp, 0.5 * Math.PI * (100.0 - Drill.FOLD_STATE) / (100.0 - Drill.FOLD_STATE_MID));
      if (!bmp) return null;
      if (!Drill.IS_TURN_RIGHT) bmp.flip(true);
      return bmp;
    }
  },

  _approachFoldState(target, playsound = true) {
    if (Drill.IS_TURN_RIGHT !== Drill.ATTEMPT_TURN_RIGHT) {
      if (Drill.FOLD_STATE <= 0.0) {
        Drill.IS_TURN_RIGHT = Drill.ATTEMPT_TURN_RIGHT;
        Drill._approachFoldState(target, playsound);
      } else {
        Drill.ATTEMPT_TURN_RIGHT = !Drill.ATTEMPT_TURN_RIGHT;
        Drill._approachFoldState(0.0, false);
        Drill.ATTEMPT_TURN_RIGHT = !Drill.ATTEMPT_TURN_RIGHT;
      }
      return;
    }
    const step = 100.0 / (CONST.UpdateFrequency * Drill.FOLD_PERIOD);
    if (Drill.FOLD_STATE < target) Drill.FOLD_STATE = Math.min(target, Drill.FOLD_STATE + step);
    else Drill.FOLD_STATE = Math.max(target, Drill.FOLD_STATE - step);
    if (Drill.FOLD_STATE === target) {
      if (!Drill.FOLD_STATE_REACH_TARGET && playsound) {
        Drill.FOLD_STATE_REACH_TARGET = true;
        Sound.Stop("Drill Folding");
        Sound.Play("Drill Folded");
      }
    } else if (Drill.FOLD_STATE_REACH_TARGET) {
      Drill.FOLD_STATE_REACH_TARGET = false;
      Sound.Begin("Drill Folding");
    }
  },

  _checkUserWantToDig() {
    if (Pod.PRESS_UP || !Pod.READY_TO_DRILL) return;
    if (Drill.CTRL_EFFECTIVE && Drill.USER_NEVER_UP) return;
    if (Pod.PRESS_LEFT && !Pod.PRESS_RIGHT) {
      if (Drill.FOLD_STATE === 100.0 && Pod.READY_TO_DRILL_LEFT && Block.Drillable(Pod.Corner.LeftBlock, Pod.Corner.CenterBlockY)) {
        Block.DiggingInfo.DigStart(Directions.Left);
        Drill.CTRL_EFFECTIVE = !!PublicVariables.KeyPressed[Keys.ControlKey];
        Drill.USER_NEVER_UP = true;
      }
    } else if (Pod.PRESS_RIGHT && !Pod.PRESS_LEFT) {
      if (Drill.FOLD_STATE === 100.0 && Pod.READY_TO_DRILL_RIGHT && Block.Drillable(Pod.Corner.RightBlock, Pod.Corner.CenterBlockY)) {
        Block.DiggingInfo.DigStart(Directions.Right);
        Drill.CTRL_EFFECTIVE = !!PublicVariables.KeyPressed[Keys.ControlKey];
        Drill.USER_NEVER_UP = true;
      }
    }
    if (Pod.PRESS_DOWN) {
      if (Drill.FOLD_STATE === -100.0 && Pod.READY_TO_DRILL && Block.Drillable(Pod.Corner.CenterBlockX, Pod.Corner.DownBlock)) {
        Block.DiggingInfo.DigStart(Directions.Down);
        Drill.CTRL_EFFECTIVE = !!PublicVariables.KeyPressed[Keys.ControlKey];
        Drill.USER_NEVER_UP = true;
      }
    }
  },

  _changeFoldState() {
    if (Pod.PRESS_UP || !Pod.READY_TO_DRILL) {
      Drill._approachFoldState(0.0);
    } else {
      if (Pod.PRESS_LEFT && !Pod.PRESS_RIGHT) Drill.ATTEMPT_TURN_RIGHT = false;
      else if (Pod.PRESS_RIGHT && !Pod.PRESS_LEFT) Drill.ATTEMPT_TURN_RIGHT = true;
      if (Pod.PRESS_DOWN) Drill._approachFoldState(-100.0);
      else Drill._approachFoldState(100.0);
    }
  },

  Process() {
    Drill.CTRL_EFFECTIVE = Drill.CTRL_EFFECTIVE && !!PublicVariables.KeyPressed[Keys.ControlKey];
    Drill.USER_NEVER_UP = Drill.USER_NEVER_UP && Drill.USER_PRESSED;
    if (Block.DiggingInfo.IS_DIGGING) {
      if (Block.DiggingInfo.PROGRESS <= 0.0) {
        Block.DiggingInfo.DigComplete();
      } else {
        Block.DiggingInfo.DoDigging();
        Drill.DRILL_ROTATE += Drill.DRILL_RPM;
        return;
      }
    }
    Drill._changeFoldState();
    Drill._checkUserWantToDig();
  }
};

// ---- Propel ----
const Propel = {
  BMP: null,
  ANGLE: 0.0,
  RPM: 0.0,
  ROTATE_POWER: 1000.0,
  MAX_ROTATE_FORCE: 200.0,
  ROTATE_MASS: 100.0,
  _FOLD_STATE: 100.0,
  FOLD_STATE_MID: 30.0,
  FOLD_SPEED: 2.0,
  FOLD_STATE_INCREASING: 0,
  MASS: 500.0,

  get FOLD_STATE() { return Propel._FOLD_STATE; },
  set FOLD_STATE(v) {
    if (Game.GAME_OVERED !== null) return;
    Propel._FOLD_STATE = v;
  },
  get ROTATE_FRICTION() { return Math.max(0.2, Propel.RPM * 0.2 / Propel.MASS); },
  get RPM_TO_UPWARD_SPEED() { return Propel.RPM * 0.2; },
  get LIFT_FORCE() { return (Propel.RPM_TO_UPWARD_SPEED - Pod.UPWARD_SPEED) * 2.0 * Propel.FOLD_STATE; },
  get ADJUST_ROTATE_FORCE() {
    if (Propel.RPM === 0.0) return Propel.MAX_ROTATE_FORCE;
    return Math.min(Propel.MAX_ROTATE_FORCE, Propel.ROTATE_POWER / Math.abs(Propel.RPM));
  },

  Set_ROTATE_POWER(v) {
    Propel.ROTATE_POWER = v;
    Propel.MAX_ROTATE_FORCE = 0.2 * v;
  },

  InitialComponents() {
    Propel.BMP = Assets.get("Picture/Pod/Propel.png");
    Propel.ROTATE_MASS = 100.0;
    Propel.FOLD_STATE_MID = 30.0;
    Propel.FOLD_SPEED = 2.0;
    Propel.ANGLE = 0.0;
    Propel.RPM = 0.0;
    Propel._FOLD_STATE = 100.0;
    Propel.FOLD_STATE_INCREASING = 0;
    Sound.Begin("Propel", true);
    Sound.SetVolumn("Propel", -4000);
  },

  _foldUp() {
    Propel.FOLD_STATE = M.approach(Propel.FOLD_STATE, 100.0, Propel.FOLD_SPEED);
    if (Propel.FOLD_STATE === 100.0) {
      if (Propel.FOLD_STATE_INCREASING !== 0) {
        Propel.FOLD_STATE_INCREASING = 0;
        Sound.Stop("Propel Folding");
        Sound.Play("Propel Folded");
      }
    } else if (Propel.FOLD_STATE_INCREASING !== 1) {
      Propel.FOLD_STATE_INCREASING = 1;
      Sound.Begin("Propel Folding", false);
    }
  },

  _foldDown() {
    Propel.FOLD_STATE = M.approach(Propel.FOLD_STATE, 0.0, Propel.FOLD_SPEED);
    if (Propel.FOLD_STATE === 0.0) {
      if (Propel.FOLD_STATE_INCREASING !== 0) {
        Propel.FOLD_STATE_INCREASING = 0;
        Sound.Stop("Propel Folding");
        Sound.Play("Propel Folded");
      }
    } else if (Propel.FOLD_STATE_INCREASING !== -1) {
      Propel.FOLD_STATE_INCREASING = -1;
      Sound.Begin("Propel Folding", false);
    }
  },

  Process() {
    let force = 0.0;
    Sound.SetVolumn("Propel", M.round((Math.min(1.0, Propel.RPM / 30.0) - 1.0) * 4000.0));
    if (Pod.PRESS_UP && !Pod.PRESS_DOWN) {
      Propel._foldUp();
      force += Propel.ADJUST_ROTATE_FORCE;
      GasGauge.Consume.Fly();
    } else if (Pod.ON_GROUND) {
      Propel._foldDown();
    } else {
      Propel._foldUp();
      if (Pod.PRESS_DOWN && !Pod.PRESS_UP) force -= Propel.ADJUST_ROTATE_FORCE;
    }
    Propel.RPM = M.approach(Propel.RPM, 0.0, Game.GAME_OVERED !== null ? Propel.ROTATE_FRICTION * 5.0 : Propel.ROTATE_FRICTION);
    Propel.RPM += force / Propel.ROTATE_MASS;
    if (Propel.RPM < 0.0) Propel.RPM = 0.0;
    Propel.ANGLE += Propel.RPM / CONST.UpdateFrequency / 10.0;
  },

  _fold(bmp, angle) {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const wc = (bmp.Width - 1) * 0.5, hc = (bmp.Height - 1) * 0.5;
    const min = wc - hc, max = wc + hc;
    const disX = wc * (1.0 - cos), disY = Math.min(hc, max * sin);
    const aw = Math.max(1, Math.ceil(bmp.Width * cos));
    const ah = Math.max(1, Math.ceil(bmp.Height + min * sin - disY));
    const ans = new Surface(aw, ah);
    const srcImg = bmp.ctx.getImageData(0, 0, bmp.Width, bmp.Height);
    const dstImg = ans.ctx.createImageData(aw, ah);
    const sd = srcImg.data, dd = dstImg.data;
    const sqrt2 = Math.SQRT2;
    for (let h = 0; h < bmp.Height; h++) {
      const nowY = h - hc;
      const l = (bmp.Height - 1 - h) + min;
      for (let w = 0; w < bmp.Width; w++) {
        const si = (h * bmp.Width + w) * 4;
        if (sd[si + 3] === 0) continue;
        const nowX = w - wc;
        const rx = wc > 0 ? nowX / wc : 0, ry = hc > 0 ? nowY / hc : 0;
        const ratio = Math.sqrt(rx * rx + ry * ry) / sqrt2;
        let y = Math.round(h + l * ratio * sin - disY);
        let x = Math.round(wc + (w - wc) * cos - disX);
        if (y < 0) y = 0; else if (y >= ah) y = ah - 1;
        if (x < 0) x = 0; else if (x >= aw) x = aw - 1;
        const di = (y * aw + x) * 4;
        if (dd[di + 3] !== 0) continue;
        dd[di] = sd[si]; dd[di + 1] = sd[si + 1]; dd[di + 2] = sd[si + 2]; dd[di + 3] = sd[si + 3];
      }
    }
    const startH = Math.max(0, Math.round(hc - disY));
    const midW = aw >> 1;
    for (let h = startH; h < ah; h++) {
      const di = (h * aw + midW) * 4;
      if (dd[di + 3] !== 0) continue;
      dd[di] = 100; dd[di + 1] = 100; dd[di + 2] = 100; dd[di + 3] = 255;
    }
    ans.ctx.putImageData(dstImg, 0, 0);
    return ans;
  },

  GetImage() {
    let bmp = Propel.BMP.rotate(Propel.ANGLE);
    bmp = bmp.takeCenter(Propel.BMP.Size);
    bmp = bmp.resizeAxis(9, false);
    if (Propel.FOLD_STATE > Propel.FOLD_STATE_MID) {
      return Propel._fold(bmp, (100.0 - Propel.FOLD_STATE) / (100.0 - Propel.FOLD_STATE_MID) * 0.5 * Math.PI);
    }
    bmp = Propel._fold(bmp, 0.5 * Math.PI);
    const h = Math.round(Propel.FOLD_STATE / Propel.FOLD_STATE_MID * bmp.Height);
    return bmp.resizeAxis(h, false);
  },

  GenerateImage(propelAngle) {
    let bmp = Propel.BMP.rotate(propelAngle);
    bmp = bmp.takeCenter(Propel.BMP.Size);
    return bmp.resizeAxis(9, false);
  }
};

// ---- Pod ----
const Pod = {
  BMP: null,
  TILT: 0.0,
  TILT_SPEED: Math.PI / (10.0 * CONST.UpdateFrequency),
  TILT_LIMIT: 10.0 * Math.PI / 180.0,
  AIR_FRICTION: 0.01,
  GROUND_FRICTION: 0.02,
  BOUNCE: new PointD(0.5, 0.5),
  POWER: 500.0,
  MAX_FORCE: 500.0,
  SPEED: new PointD(0.0, 0.0),
  _POS: new PointD(0.5, -0.5),
  CENTER: new PointD(15, 15),
  PAUSED: false,
  Size: new Size(30, 30),
  CRASHED: [false, false, false, false],

  GetTilt() { return Pod.TILT; },
  SetPOWER(v) {
    Pod.POWER = Pod.MAX_FORCE = v;
    Propel.Set_ROTATE_POWER(2.0 * v);
  },
  ResetSPEED() { Pod.SPEED = new PointD(0.0, 0.0); },

  get POS() { return Pod._POS; },
  set POS(v) {
    if (Pod._POS && v) {
      Statistics.MovingDistance += Pod._POS.sub(v).hypot();
    }
    Pod._POS = v;
  },

  get GROUND_TOUCHED() {
    if (!Pod.ON_GROUND || Pod.Corner.DownBlock !== 0 || Pod.SPEED.Y !== 0.0) return -1;
    return Pod.Corner.CenterBlockX;
  },

  get MouseWorldLoc() {
    return Background.ClientToWorld(PublicVariables.Cursor);
  },

  get PRESS_LEFT() {
    if (!PublicVariables.KeyPressed[Keys.RButton]) return !!(PublicVariables.KeyPressed[Keys.Left] || PublicVariables.KeyPressed[Keys.A]);
    const v = Pod.MouseWorldLoc.sub(Pod.POS);
    if (v.hypot() === 0.0) return false;
    return Math.sin(v.angle() - Pod.TILT) < 0.0;
  },
  get PRESS_RIGHT() {
    if (!PublicVariables.KeyPressed[Keys.RButton]) return !!(PublicVariables.KeyPressed[Keys.Right] || PublicVariables.KeyPressed[Keys.D]);
    const v = Pod.MouseWorldLoc.sub(Pod.POS);
    if (v.hypot() === 0.0) return false;
    return Math.sin(v.angle() - Pod.TILT) > 0.0;
  },
  get PRESS_DOWN() {
    if (!PublicVariables.KeyPressed[Keys.RButton]) return !!(PublicVariables.KeyPressed[Keys.Down] || PublicVariables.KeyPressed[Keys.S]);
    const v = Pod.MouseWorldLoc.sub(Pod.POS);
    return v.Y > 0.5 * Math.abs(v.X);
  },
  get PRESS_UP() {
    if (!PublicVariables.KeyPressed[Keys.RButton]) return !!(PublicVariables.KeyPressed[Keys.Up] || PublicVariables.KeyPressed[Keys.W]);
    const v = Pod.MouseWorldLoc.sub(Pod.POS);
    return v.Y < -0.5 * Math.abs(v.X);
  },

  get ON_GROUND() {
    if (Block.DiggingInfo.IS_DIGGING) return true;
    return Pod.Crash.Down && Pod.SPEED.Y === 0.0;
  },
  get READY_TO_DRILL() { return Pod.ON_GROUND && Pod.TILT === 0.0; },
  get READY_TO_DRILL_LEFT() { return Pod.SPEED.X === 0.0 && Pod.Crash.Left && Pod.READY_TO_DRILL; },
  get READY_TO_DRILL_RIGHT() { return Pod.SPEED.X === 0.0 && Pod.Crash.Right && Pod.READY_TO_DRILL; },

  get ADJUST_FORCE() {
    if (Pod.SPEED.X === 0.0) return Pod.MAX_FORCE;
    return Math.min(Pod.MAX_FORCE, Pod.POWER / Math.abs(Pod.SPEED.X));
  },
  get USER_FORCE() {
    if (!Pod.ON_GROUND) return new PointD(0.0, 0.0);
    if (Pod.PRESS_LEFT && !Pod.PRESS_RIGHT) {
      GasGauge.Consume.Drive();
      return new PointD(-Pod.ADJUST_FORCE, 0.0);
    } else if (Pod.PRESS_RIGHT && !Pod.PRESS_LEFT) {
      GasGauge.Consume.Drive();
      return new PointD(Pod.ADJUST_FORCE, 0.0);
    }
    return new PointD(0.0, 0.0);
  },
  get GRAVITY_FORCE() { return new PointD(0.0, CONST.GRAVITY_ACCELERATE * Pod.MASS); },
  get PROPEL_FORCE() { return new PointD(Math.sin(Pod.TILT) * Propel.LIFT_FORCE, -Math.cos(Pod.TILT) * Propel.LIFT_FORCE); },
  get FRICTION_FORCE() {
    const ans = Pod.SPEED.neg().mul(Pod.AIR_FRICTION * Pod.MASS);
    if (Pod.ON_GROUND) ans.X += M.confine(-Pod.SPEED.X, -Pod.GROUND_FRICTION, Pod.GROUND_FRICTION);
    return ans;
  },
  get FORCE() { return Pod.USER_FORCE.add(Pod.GRAVITY_FORCE).add(Pod.PROPEL_FORCE).add(Pod.FRICTION_FORCE); },
  get UPWARD_SPEED() { return Pod.SPEED.X * Math.sin(Pod.TILT) - Pod.SPEED.Y * Math.cos(Pod.TILT); },
  get AT_BLOCK() { return new Point(Pod.Corner.CenterBlockX, Pod.Corner.CenterBlockY); },
  get MASS() { return 10000.0 + Propel.MASS + Drill.MASS; },

  Corner: {
    get Up() { return (Pod.POS.Y * Block.Size.Height - 0.5 * Pod.Size.Height) / Block.Size.Height; },
    get Down() { return (Pod.POS.Y * Block.Size.Height + 0.5 * Pod.Size.Height) / Block.Size.Height; },
    get Left() { return (Pod.POS.X * Block.Size.Width - 0.5 * Pod.Size.Width) / Block.Size.Width; },
    get Right() { return (Pod.POS.X * Block.Size.Width + 0.5 * Pod.Size.Width) / Block.Size.Width; },
    get UpBlock() { return Math.floor(Pod.Corner.Up - CONST.EXP); },
    get DownBlock() { return Math.floor(Pod.Corner.Down + CONST.EXP); },
    get LeftBlock() { return Math.floor(Pod.Corner.Left - CONST.EXP); },
    get RightBlock() { return Math.floor(Pod.Corner.Right + CONST.EXP); },
    get CenterBlockX() { return Math.floor(Pod.POS.X); },
    get CenterBlockY() { return Math.floor(Pod.POS.Y); },
    get NothingUp() { return Block.Nothing(Pod.Corner.CenterBlockX, Pod.Corner.UpBlock); },
    get NothingDown() { return Block.Nothing(Pod.Corner.CenterBlockX, Pod.Corner.DownBlock); },
    get NothingLeft() { return Block.Nothing(Pod.Corner.LeftBlock, Pod.Corner.CenterBlockY); },
    get NothingRight() { return Block.Nothing(Pod.Corner.RightBlock, Pod.Corner.CenterBlockY); },
    get NothingLeftUp() { return Block.Nothing(Pod.Corner.LeftBlock, Pod.Corner.UpBlock); },
    get NothingLeftDown() { return Block.Nothing(Pod.Corner.LeftBlock, Pod.Corner.DownBlock); },
    get NothingRightUp() { return Block.Nothing(Pod.Corner.RightBlock, Pod.Corner.UpBlock); },
    get NothingRightDown() { return Block.Nothing(Pod.Corner.RightBlock, Pod.Corner.DownBlock); }
  },

  Crash: {
    get Up() {
      const c = Pod.Corner;
      if (c.UpBlock < Sky.MaxHeight) return true;
      if (c.UpBlock < 0 || Pod.SPEED.Y > 0.0 || c.UpBlock === Math.floor(Pod.POS.Y)) return false;
      return (!c.NothingLeftUp && c.NothingLeft) || (!c.NothingRightUp && c.NothingRight);
    },
    get Down() {
      const c = Pod.Corner;
      if (c.DownBlock < 0 || Pod.SPEED.Y < 0.0 || c.DownBlock === Math.floor(Pod.POS.Y)) return false;
      if (c.DownBlock >= Block.Height) return true;
      return (!c.NothingLeftDown && c.NothingLeft) || (!c.NothingRightDown && c.NothingRight);
    },
    get Left() {
      const c = Pod.Corner;
      if (Pod.SPEED.X > 0.0 || c.LeftBlock === Math.floor(Pod.POS.X)) return false;
      if (c.LeftBlock < 0) return true;
      return (!c.NothingLeftUp && c.NothingUp) || (!c.NothingLeftDown && c.NothingDown);
    },
    get Right() {
      const c = Pod.Corner;
      if (Pod.SPEED.X < 0.0 || c.RightBlock === Math.floor(Pod.POS.X)) return false;
      if (c.RightBlock >= Block.Width) return true;
      return (!c.NothingRightUp && c.NothingUp) || (!c.NothingRightDown && c.NothingDown);
    },
    StickUp() {
      if (!Block.DiggingInfo.IS_DIGGING) {
        const dis = 0.5 * Pod.Size.Height / Block.Size.Height;
        Pod.POS.Y = Math.round(Pod.POS.Y - dis) + dis;
      }
    },
    StickDown() {
      if (!Block.DiggingInfo.IS_DIGGING) {
        const dis = 0.5 * Pod.Size.Height / Block.Size.Height;
        Pod.POS.Y = Math.round(Pod.POS.Y + dis) - dis;
      }
    },
    StickLeft() {
      if (!Block.DiggingInfo.IS_DIGGING) {
        const dis = 0.5 * Pod.Size.Width / Block.Size.Width;
        Pod.POS.X = Math.round(Pod.POS.X - dis) + dis;
      }
    },
    StickRight() {
      if (!Block.DiggingInfo.IS_DIGGING) {
        const dis = 0.5 * Pod.Size.Width / Block.Size.Width;
        Pod.POS.X = Math.round(Pod.POS.X + dis) - dis;
      }
    },
    Vertical(isup) {
      const ans = Math.abs((1.0 + Pod.BOUNCE.Y) * Pod.SPEED.Y * Pod.MASS);
      Pod.SPEED.Y *= -Pod.BOUNCE.Y;
      if (isup) Pod.Crash.StickUp();
      else Pod.Crash.StickDown();
      return ans;
    },
    Horizontal(isleft) {
      const ans = Math.abs((1.0 + Pod.BOUNCE.X) * Pod.SPEED.X * Pod.MASS);
      Pod.SPEED.X *= -Pod.BOUNCE.X;
      if (isleft) Pod.Crash.StickLeft();
      else Pod.Crash.StickRight();
      return ans;
    }
  },

  _checkCrash() {
    let impulse = 0.0;
    const cu = Pod.Crash.Up, cd = Pod.Crash.Down, cl = Pod.Crash.Left, cr = Pod.Crash.Right;
    Pod.CRASHED = [cu, cl, cu || cd, cl || cr];
    if (Pod.CRASHED[2] && !Pod.CRASHED[3]) impulse += Pod.Crash.Vertical(Pod.CRASHED[0]);
    else if (Pod.CRASHED[3] && !Pod.CRASHED[2]) impulse += Pod.Crash.Horizontal(Pod.CRASHED[1]);
    else if (Pod.CRASHED[2] && Pod.CRASHED[3]) {
      const c = Pod.Corner;
      if ((Pod.CRASHED[0] ? c.NothingUp : c.NothingDown) && (Pod.CRASHED[1] ? c.NothingLeft : c.NothingRight)) {
        const p = new PointD(Pod.CRASHED[1] ? c.Left : c.Right, Pod.CRASHED[0] ? c.Up : c.Down);
        const t = new PointD(Pod.CRASHED[1] ? c.LeftBlock + 1.0 : c.RightBlock, Pod.CRASHED[0] ? c.UpBlock + 1.0 : c.DownBlock);
        const y_needptoh = !Pod.CRASHED[0];
        const x_needptoh = Pod.CRASHED[1];
        let v = p.xWhenAddYTo(t.Y, Pod.SPEED);
        if (Number.isNaN(v) || !Number.isFinite(v)) {
          v = p.yWhenAddXTo(t.X, Pod.SPEED);
          if (!Number.isNaN(v) && Number.isFinite(v)) {
            if (y_needptoh === (v > t.Y)) impulse += Pod.Crash.Horizontal(Pod.CRASHED[1]);
            else impulse += Pod.Crash.Vertical(Pod.CRASHED[0]);
          }
        } else {
          if (x_needptoh === (v > t.X)) impulse += Pod.Crash.Horizontal(Pod.CRASHED[1]);
          else impulse += Pod.Crash.Vertical(Pod.CRASHED[0]);
        }
      } else {
        impulse += Pod.Crash.Vertical(Pod.CRASHED[0]) + Pod.Crash.Horizontal(Pod.CRASHED[1]);
      }
    }
    return impulse;
  },

  _rotatePod() {
    if (Pod.TILT > Math.PI) Pod.TILT -= 2.0 * Math.PI;
    if (Pod.TILT < -Math.PI) Pod.TILT += 2.0 * Math.PI;
    const preTilt = Pod.TILT;
    if (Pod.ON_GROUND) {
      Pod.TILT = M.approach(Pod.TILT, 0.0, 3.0 * Pod.TILT_SPEED);
    } else {
      if (Pod.PRESS_LEFT && !Pod.PRESS_RIGHT) {
        Pod.TILT -= Pod.TILT_SPEED;
        GasGauge.Consume.Drive();
      } else if (Pod.PRESS_RIGHT && !Pod.PRESS_LEFT) {
        Pod.TILT += Pod.TILT_SPEED;
        GasGauge.Consume.Drive();
      } else {
        Pod.TILT = M.approach(Pod.TILT, 0.0, Pod.TILT_SPEED);
      }
      Pod.TILT = M.confineAbs(Pod.TILT, Pod.TILT_LIMIT);
    }
    if (Math.abs(Pod.TILT) === Pod.TILT_LIMIT) {
      Statistics.BladeTime += (PublicVariables.BoostPressed ? 0.2 : 1.0) / CONST.UpdateFrequency;
    }
    Statistics.RotateAngle += Math.abs(Pod.TILT - preTilt);
  },

  Process(timeshrink = 1.0) {
    if (Pod.PAUSED) return;
    if (timeshrink === 1.0) {
      if (PublicVariables.BoostPressed) Statistics.PlayTime += 0.2 / CONST.UpdateFrequency;
      else Statistics.PlayTime += 1.0 / CONST.UpdateFrequency;
      if (Game.GAME_OVERED === null) {
        for (const item of Station.GroceryStore.ITEMS) {
          if (PublicVariables.KeyDownNow[item.KEY_TO_USE]) item.PerformAction();
        }
      }
    }
    if (Math.abs(Pod.SPEED.X * timeshrink) >= 0.3 * Pod.Size.Width || Math.abs(Pod.SPEED.Y * timeshrink) >= 0.3 * Pod.Size.Height) {
      Pod.Process(0.5 * timeshrink);
      Pod.Process(0.5 * timeshrink);
    } else if (Block.DiggingInfo.IS_DIGGING) {
      Pod.ResetSPEED();
    } else {
      const CrashedUp = Pod.Crash.Up;
      const CrashedDown = Pod.Crash.Down;
      const CrashedLeft = Pod.Crash.Left;
      const CrashedRight = Pod.Crash.Right;
      const prespeed = Pod.SPEED.clone();
      const impulse = Pod._checkCrash();
      const damaged = Health.ReceiveImpulse(impulse);
      if (damaged) {
        if (Pod.CRASHED[2]) Background.IMPACK_EFFECT.add(new ImpactEffect(Pod.CRASHED[0] ? Directions.Up : Directions.Down, 0.5, 0.0, Color.fromArgb(255, 0, 0)));
        if (Pod.CRASHED[3]) Background.IMPACK_EFFECT.add(new ImpactEffect(Pod.CRASHED[1] ? Directions.Left : Directions.Right, 0.5, 0.0, Color.fromArgb(255, 0, 0)));
      }
      Pod.SPEED = Pod.SPEED.add(Pod.FORCE.div(Pod.MASS).mul(timeshrink));
      if (CrashedUp) {
        if (Pod.SPEED.Y <= 0) Pod.SPEED.Y = 0;
        else if (!damaged && prespeed.Y < 0.0) Sound.Play("Small Crash");
      } else if (CrashedDown) {
        if (Pod.SPEED.Y >= 0) Pod.SPEED.Y = 0;
        else if (!damaged && prespeed.Y > 0.0) Sound.Play("Small Crash");
      }
      if (CrashedLeft) {
        if (Pod.SPEED.X <= 0.0) Pod.SPEED.X = 0.0;
        else if (!damaged && prespeed.X < 0.0) Sound.Play("Small Crash");
      } else if (CrashedRight) {
        if (Pod.SPEED.X >= 0.0) Pod.SPEED.X = 0.0;
        else if (!damaged && prespeed.X > 0.0) Sound.Play("Small Crash");
      }
      Pod.POS = Pod.POS.add(Pod.SPEED.mul(timeshrink / CONST.UpdateFrequency));
    }
    if (timeshrink === 1.0) {
      GasGauge.Consume.Standby();
      Propel.Process();
      Drill.Process();
      Pod._rotatePod();
      if (Game.GAME_OVERING) {
        Background.OBJECTS.add(new Explode(Pod.POS, Pod.Size, 1.0));
      }
      if (Game.GAME_OVERED !== null) {
        const b = RANDOM.nextByte();
        Block.OBJECTS.add(new Fume(Pod.POS, Color.fromArgb(32, b, b, b), 5.0, RANDOM.nextDouble(0.5 * Math.PI), 5.0, 0.5 * Pod.Size.min(), Pod.Size.min(), 0.2));
      }
    }
  },

  GetImage() {
    const n = Math.floor(Pod.BMP.Width / Pod.Size.Width);
    const frameIdx = M.mod(Math.round(Pod.POS.X * Block.Size.Width), n);
    let bac = Pod.BMP.subBitmap(frameIdx * Pod.Size.Width, 0, Pod.Size.Width, Pod.Size.Height);
    Pod.CENTER = bac.half();
    bac = bac.join(Propel.GetImage(), Pod.CENTER, Directions.Up);
    const d = Drill.DIRECTION;
    const dbmp = Drill.GetImage();
    if (d === 0) bac = bac.join(dbmp, Pod.CENTER, Directions.Down);
    else if (d === -1) bac = bac.join(dbmp, Pod.CENTER, Directions.Left);
    else if (d === 1) bac = bac.join(dbmp, Pod.CENTER, Directions.Right);
    bac = bac.rotate(Pod.TILT, Pod.CENTER);
    if (Game.GAME_OVERED !== null) {
      bac.multiplyRGB(Math.max(0.0, Game.GAME_OVER_STATE / Game.GAME_OVER_EXPLODE_PERIOD));
    }
    return bac;
  },

  GenerateImage(tilt, propel) {
    const center = new PointD(Pod.Size.Width * 0.5, Pod.Size.Height * 0.5);
    let bmp = Pod.BMP.subBitmap(0, 0, Pod.Size.Width, Pod.Size.Height).join(Propel.GenerateImage(propel), center, Directions.Up);
    return bmp.rotate(tilt);
  },

  InitialComponents() {
    Pod.PAUSED = false;
    Pod.BMP = Assets.get("Picture/Pod/Machine.png");
    Pod.BOUNCE = new PointD(0.5, 0.5);
    Pod.AIR_FRICTION = 0.01;
    Pod.GROUND_FRICTION = 0.02;
    Pod.TILT = 0.0;
    Pod.SPEED = new PointD(0.0, 0.0);
    Pod._POS = new PointD(0.5, -0.5);
    Propel.InitialComponents();
    Drill.InitialComponents();
    const upg = Station.UpgradePlant;
    for (let i = 0; i < UpgradeInfo.UPGRADE_LIST.length; i++) {
      UpgradeInfo.Get(UpgradeInfo.UPGRADE_LIST[i] + upg.TAB[i].ITEM_EQUIPPED).UpgradeAction();
    }
  },

  SaveString() { return Pod.POS.toSaveString(); },
  LoadString(s) {
    Pod._POS = PointD.parse(s);
    Pod._POS.Y = Math.max(Sky.MaxHeight + 0.5 * Pod.Size.Height / Block.Size.Height, Pod._POS.Y);
  }
};

// ---- Background ----
const Background = {
  BLACK_PERIOD: 0.5,
  MAX_BLACK_RATIO: 0.5,
  IMPACK_EFFECT: new Set(),
  CAN_PAUSE: true,
  POS: new PointD(0.0, 0.0),
  OBJECTS: new Set(),
  UNDER: new Set(),
  BLACK_RATIO: 0.0,
  LAVA_TIME: 0.0,
  LAVAING: false,
  PAUSED: false,
  Size: new Size(750, 500),

  get X_Range() { const wc = 0.5 * Background.Size.Width; return new PointD(wc / Block.Size.Width, Block.Width - wc / Block.Size.Width); },
  get Y_Range() { const hc = 0.5 * Background.Size.Height; return new PointD(-100000000.0, Block.Height - hc / Block.Size.Height); },

  InitialComponents() {
    Background.POS = new PointD(0.0, 0.0);
    Background.OBJECTS = new Set();
    Background.UNDER = new Set();
    Background.IMPACK_EFFECT = new Set();
    Background.CAN_PAUSE = true;
    Background.BLACK_RATIO = 0.0;
    Background.LAVA_TIME = 0.0;
    Background.LAVAING = false;
    Background.PAUSED = false;
  },

  WorldToClientD(pos) {
    const center = new PointD(Background.Size.Width * 0.5, Background.Size.Height * 0.5);
    return center.add(pos.sub(Background.POS).mul(Block.Size));
  },
  WorldToClient(pos) { return Background.WorldToClientD(pos).Round; },
  ClientToWorld(loc) {
    const p = loc instanceof PointD ? loc : new PointD(loc);
    const half = new PointD(Background.Size.Width * 0.5, Background.Size.Height * 0.5);
    return Background.POS.add(p.sub(half).div(Block.Size));
  },

  TogglePause() {
    if (!Background.CAN_PAUSE) return;
    Background.PAUSED = !Background.PAUSED;
    Pod.PAUSED = Background.PAUSED;
  },

  Process() {
    Station.ProcessAll();
    UpgradeInfo.Process();
    Background.BLACK_RATIO = M.approach(Background.BLACK_RATIO, Background.PAUSED ? Background.MAX_BLACK_RATIO : 0.0, Background.MAX_BLACK_RATIO / (CONST.UpdateFrequency * Background.BLACK_PERIOD));
    if (Background.CAN_PAUSE && PublicVariables.KeyDownNow[Keys.P]) {
      Background.TogglePause();
    }
    Altimeter.Process();
    GasGauge.Process();
    Health.Process();
    Background.POS = Background.POS.add(Pod.POS.sub(Background.POS).div(CONST.UpdateFrequency * 0.2));
    Background.POS.X = M.confine(Background.POS.X, Background.X_Range.X, Background.X_Range.Y);
    Background.POS.Y = M.confine(Background.POS.Y, Background.Y_Range.X, Background.Y_Range.Y);

    for (const a of Array.from(Background.OBJECTS)) { a.Process(); if (a.DISPOSED) Background.OBJECTS.delete(a); }
    for (const a of Array.from(Background.UNDER)) { a.Process(); if (a.DISPOSED) Background.UNDER.delete(a); }
    for (let i = PodMessage.MSGS.length - 1; i >= 0; i--) {
      PodMessage.MSGS[i].Process();
      if (PodMessage.MSGS[i].DISPOSED) PodMessage.MSGS.splice(i, 1);
    }
    for (const a of Array.from(Background.IMPACK_EFFECT)) { a.Process(); if (a.DISPOSED) Background.IMPACK_EFFECT.delete(a); }
    Win8Message.ProcessAll();
    DelayAction.ProcessAll();

    if ((Pod.ON_GROUND && Math.floor(Pod.POS.Y) === Block.Height - 1) || (Block.DiggingInfo.IS_DIGGING && Block.DiggingInfo.BLOCK_DIGGING.NAME === Things.Lava)) {
      Health.VALUE -= 5.0 / CONST.UpdateFrequency;
      Background.LAVA_TIME += Math.PI / CONST.UpdateFrequency;
      const g = RANDOM.next(128, 255);
      Block.OBJECTS.add(new Fume(Pod.POS, Color.fromArgb(32, 255, g, 0), 5.0, RANDOM.nextDouble(0.5 * Math.PI), 5.0, 0.5 * Pod.Size.min(), Pod.Size.min(), 0.2));
      if (!Background.LAVAING) {
        Sound.Begin("Lava Alarm");
        Sound.Begin("Airflow");
        Background.LAVAING = true;
      }
    } else {
      if (Background.LAVAING) {
        Sound.Stop("Lava Alarm");
        Sound.Stop("Airflow");
        Background.LAVAING = false;
      }
      Background.LAVA_TIME = M.approachAngle(Background.LAVA_TIME, 0.0, 0.5);
    }
  },

  _getColorByScreenY(screeny) {
    const worldy = Background.ClientToWorld(new Point(0, screeny)).Y;
    if (worldy >= 0.0) return Block.GetColorByWorldY(worldy);
    return Sky.GetColorByWorldY(worldy);
  },

  _drawBackgroundSkyAndGround(bac) {
    // Fast band/gradient fill matching exact per-row worldY colors
    const ctx = bac.ctx;
    const w = bac.Width, h = bac.Height;
    for (let y = 0; y < h; y += 2) {
      const c = Background._getColorByScreenY(y);
      ctx.fillStyle = `rgb(${c.R},${c.G},${c.B})`;
      ctx.fillRect(0, y, w, 2);
    }
    for (const a of Background.UNDER) a.DrawImage(bac);
    Sky.DrawImage(bac);
  },

  RenderTo(bac) {
    Background._drawBackgroundSkyAndGround(bac);
    if (!Pod.PAUSED || !PublicVariables.LOW_PERFORMANCE_MODE) {
      Block.Draw_Image(bac);
      const podBmp = Pod.GetImage();
      const pos = Background.WorldToClientD(Pod.POS).sub(Pod.CENTER);
      bac.paste(podBmp, pos, ImagePasteMode.Transparent);
    }
    for (const a of Background.OBJECTS) a.DrawImage(bac);
    Altimeter.DrawImage(bac);
    GasGauge.Draw_Image(bac);
    Health.Draw_Image(bac);
    Money.DrawImage(bac);
    OreStorage.DrawImage(bac);
    for (const m of PodMessage.MSGS) m.DrawImage(bac);
    for (const ie of Background.IMPACK_EFFECT) ie.DrawImage(bac);
    Station.DrawImageAll(bac);
    Win8Message.DrawImageAll(bac);

    const ctx = bac.ctx;
    if (Math.cos(Background.LAVA_TIME) !== 1.0) {
      const ratio = 0.5 * (-0.5 * Math.cos(Background.LAVA_TIME) + 0.5);
      ctx.save();
      ctx.fillStyle = `rgba(255,255,0,${ratio.toFixed(4)})`;
      ctx.fillRect(0, 0, bac.Width, bac.Height);
      ctx.globalAlpha = ratio;
      bac.pasteText("LAVA", bac.half(), Color.fromArgb(255, 255, 255), 52, true, StringAlign.Middle, StringRowAlign.Middle);
      ctx.restore();
    }
    if (Background.BLACK_RATIO > 0.0) {
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${Background.BLACK_RATIO.toFixed(4)})`;
      ctx.fillRect(0, 0, bac.Width, bac.Height);
      ctx.globalAlpha = Background.BLACK_RATIO;
      bac.pasteText("PAUSED", bac.half(), Color.fromArgb(255, 255, 255), 52, true, StringAlign.Middle, StringRowAlign.Middle);
      ctx.restore();
    }
    if (Game.GAME_OVERED !== null && Game.GAME_OVER_STATE <= 0.0) {
      const ratio = 0.5 * Math.min(Game.GAME_OVER_PERIOD, -Game.GAME_OVER_STATE) / Game.GAME_OVER_PERIOD;
      ctx.save();
      ctx.fillStyle = `rgba(255,0,0,${ratio.toFixed(4)})`;
      ctx.fillRect(0, 0, bac.Width, bac.Height);
      ctx.globalAlpha = ratio;
      bac.pasteText(Game.GAME_OVERED, bac.half(), Color.fromArgb(255, 255, 255), 52, true, StringAlign.Middle, StringRowAlign.Middle);
      ctx.restore();
    }
  }
};
