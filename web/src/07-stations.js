// ============================================================================
// 07-stations.js: UpgradeInfo, Station Base, Gas Station, Ore Processing Zone,
//                 Maintenance Plant, Grocery Store, Upgrade Plant
// ============================================================================

// ---- UpgradeInfo (verbatim from UpgradeInfo.cs) ----
const UpgradeInfo = {
  UPGRADE_LIST: ["Engine", "Drill", "Tank", "Shield", "Cargo", "Blade", "Swashplate"],
  MAIN_DATA: {},

  Get(str) {
    if (!UpgradeInfo.MAIN_DATA[str]) {
      const upgtype = str.slice(0, -1);
      const grade = parseInt(str.slice(-1), 10);
      const db = UpgradeInfo.DataBase;
      const prices = db[upgtype + "Prices"];
      if (!prices || grade < 0 || grade >= prices.length) return null;
      UpgradeInfo.MAIN_DATA[str] = {
        Price: prices[grade],
        Name: db[upgtype + "Names"][grade],
        Description: db[upgtype + "Descriptions"][grade],
        UpgradeAction: db[upgtype + "UpgradeActions"][grade],
        UnlockRequire: db[upgtype + "UnlockRequires"][grade]
      };
    }
    return UpgradeInfo.MAIN_DATA[str];
  },

  Process() { UpgradeInfo.DataBase.Process(); },

  DataBase: (() => {
    const N = 9;
    const EnginePrices = [50, 500, 2000, 10000, 50000, 200000, 1000000, 5000000, 50000000];

    const EngineNames = [
      "Weeder Engine", "Motorcycle Engine", "Car Engine", "Bus Engine",
      "Helicopter Engine", "Train Engine", "Cruise Engine",
      "Aircraft Carrier Engine", "Double Rocket Jet Engine"
    ];
    const EngineDescriptions = [
      "Yeah, I have to admit that it looks ... a little too much \"Basic\". But ... it works, isn't it? Come on, every family relies on it for wedding, right?",
      "How come motorcycles can be balanced? It's because this powerful motorcycle engine! Well ... perhaps.",
      "What's the best choice to move boxes with wheels at tons of weight? Right, it's this car engine!",
      "Do you know who's breakdown cause your late for school? Hummm ... Let's find out what's inside the bus.",
      "It's the first time that a vehicle can stay in the sky without moving! What's the reason? Now you can experience the pioneering, too!",
      "Reportedly in Alaska runs a kind of train with 142 cabs! Wow! Now it's inside you pod! If you have paid the money first.",
      "This ultimate engine is the key to provide months of maritime journey. It not only move the ship but also generate inormous power offering these luxurious tourists!",
      "Shh ... Top secret is here. As long as you have enough $$$, you'll have the ability to start up the strongest weapon in the world!",
      "Sky is the limit? Absolutely NO!!! We'll prove you wrong. But you know that, \"Money is not everything, but NO MONEY, NOTHING can't be done!\""
    ];
    const EnginePowers = [500, 700, 1000, 1400, 2000, 2500, 3100, 3800, 5000];
    const EngineUnlockValues = [0, 300, 600, 1200, 1800, 2700, 3600, 5400, 7200];

    const TankNames = [
      "Basic Pattern Portable Plastic Tank", "Basic Pattern Steel Car Tank",
      "Standard Steel Bus Tank", "Large Plastic Tank", "Large Steal Plane Tank",
      "Super Steal Freighter Tank", "Super Composite Material Tank",
      "CT Build-In Gas Storer", "Invincible Dual Gas Condenser"
    ];
    const TankDescriptions = [
      "What's most common-used. It's \"Plastic Tank\"!",
      "You won't miss this deal! For it's cheap price and large volumn. Well, for me.",
      "If you didn't buy this, you would regret it! Although it's \"Standard\", you may think over how buses can drive so far.",
      "Where is this used? Nowhere, it's trailor-made! However, producing it consumes a lot of material.",
      "Its size was far beyond our ability, but how do we get this? From a plane. Listen, a PLANE!",
      "Powerful engine needs much fuel. Why one single cargo ship can travel 13664 nautical miles? You know what I mean.",
      "This time, we paid a lot of $$$ to recruit a secret agent and get the material. That is, there is no free meal.",
      "CT is Compression Technology, right? Look, it's so ... formidable!",
      "Just look at this. You'll be convinced it can hold all the fuel around the universe!"
    ];
    const TankCaps = [50, 100, 150, 200, 300, 400, 500, 700, 1000];
    const TankUnlockValues = [0, 50, 100, 200, 350, 500, 650, 800, 1000];

    const DrillNames = [
      "Ecru Drill", "Auburn Drill", "Amber Drill", "Beryl Drill",
      "Azure Sapphire Drill", "Scarlet Lava Drill", "Hades Incandescent Drill",
      "Sorcery Radioactive Drill", "Atramentous Dark Matter Drill"
    ];
    const DrillDescriptions = [
      "This present the most honest itself. How it look, feel, touch, are all like ... Steel!",
      "Upgrade will speed up digging and save your precious fuel",
      "Upgrade will speed up digging and save your precious fuel",
      "Upgrade will speed up digging and save your precious fuel",
      "Upgrade will speed up digging and save your precious fuel",
      "Upgrade will speed up digging and save your precious fuel",
      "Upgrade will speed up digging and save your precious fuel",
      "Upgrade will speed up digging and save your precious fuel",
      "Upgrade will speed up digging and save your precious fuel"
    ];
    const DrillPeriods = [2.0, 1.0, 0.3, 0.1, 0.03, 0.01, 0.003, 0.001, 0.0003];
    const DrillUnlockValues = [0, 10, 30, 60, 100, 200, 400, 600, 1000];

    const ShieldNames = [
      "Wood Shield", "Plastic Shield", "Concrete Shield", "Steel Shield",
      "Copper Shield", "Glass Shield", "Glass Fiber Shield",
      "Carbon Fiber Shield", "Bubble Shield"
    ];
    const ShieldDescriptions = Array(N).fill("Upgrade will let you receive more damage without breaking down");
    const ShieldCaps = [50, 100, 150, 200, 300, 400, 500, 700, 1000];
    const ShieldUnlockValues = [0, 10, 25, 50, 75, 100, 125, 175, 250];

    const CargoNames = [
      "Small Plastic Box", "Medium Plastic Box", "Large Plastic Box",
      "Treasure Chest", "Mystery Box", "Small Steel Container",
      "Medium Steel Container", "Large Steel Container",
      "Five-Dimensional Storage System"
    ];
    const CargoDescriptions = Array(N).fill("Upgrade will let you load more minerals at once");
    const CargoCaps = [5, 10, 15, 20, 30, 40, 50, 100, OreStorage.INT_MAX];
    const CargoUnlockValues = [0, 10, 30, 60, 100, 150, 225, 325, 500];

    const BladeNames = Array.from({ length: N }, (_, i) => "Blade Level" + i);
    const BladeDescriptions = [
      "Make your rotor blade strong enough to support 10 degree of tilting",
      "Make your rotor blade strong enough to support 20 degree of tilting",
      "Make your rotor blade strong enough to support 30 degree of tilting",
      "Make your rotor blade strong enough to support 40 degree of tilting",
      "Make your rotor blade strong enough to support 50 degree of tilting",
      "Make your rotor blade strong enough to support 60 degree of tilting",
      "Make your rotor blade strong enough to support 75 degree of tilting",
      "Make your rotor blade strong enough to support 90 degree of tilting",
      "Make your rotor blade so strong that any degree of tilting is not a problem"
    ];
    const BladeUpgradeValues = [10, 20, 30, 40, 50, 60, 75, 90].map(d => d * Math.PI / 180.0).concat([Number.MAX_VALUE]);
    const BladeUnlockValues = [0, 60, 120, 180, 240, 300, 360, 480, 600];

    const SwashplateNames = Array.from({ length: N }, (_, i) => "Swashplate Level" + i);
    const SwashplateDescriptions = Array(N).fill("Upgrade Swashplate to increase rotate speed");
    const SwashplateUpgradeValues = [10.0, 8.0, 6.5, 5.5, 4.5, 3.5, 3.0, 2.5, 2.0];
    const SwashplateUnlockValues = [0, 2, 10, 20, 30, 40, 50, 70, 100].map(k => k * Math.PI);

    const db = {
      EngineUnlocked: [true, false, false, false, false, false, false, false, false],
      TankUnlocked: [true, false, false, false, false, false, false, false, false],
      DrillUnlocked: [true, false, false, false, false, false, false, false, false],
      ShieldUnlocked: [true, false, false, false, false, false, false, false, false],
      CargoUnlocked: [true, false, false, false, false, false, false, false, false],
      BladeUnlocked: [true, false, false, false, false, false, false, false, false],
      SwashplateUnlocked: [true, false, false, false, false, false, false, false, false],

      EngineNames, EngineDescriptions, EnginePrices,
      EngineUpgradeActions: EnginePowers.map(p => () => Pod.SetPOWER(p)),
      EngineUnlockRequires: EngineUnlockValues.map(v => () => Statistics.PlayTime >= v),

      TankNames, TankDescriptions, TankPrices: EnginePrices,
      TankUpgradeActions: TankCaps.map(c => () => { GasGauge.MAXIMUM = c; }),
      TankUnlockRequires: TankUnlockValues.map(v => () => Statistics.GasConsumed >= v),

      DrillNames, DrillDescriptions, DrillPrices: EnginePrices,
      DrillUpgradeActions: DrillPeriods.map(p => () => { Drill.DIG_PERIOD = p; }),
      DrillUnlockRequires: DrillUnlockValues.map(v => () => Statistics.BlocksDigged >= v),

      ShieldNames, ShieldDescriptions, ShieldPrices: EnginePrices,
      ShieldUpgradeActions: ShieldCaps.map(c => () => { Health.MAXIMUM = c; }),
      ShieldUnlockRequires: ShieldUnlockValues.map(v => () => Statistics.TimesCrash >= v),

      CargoNames, CargoDescriptions, CargoPrices: EnginePrices,
      CargoUpgradeActions: CargoCaps.map(c => () => { OreStorage.LIMIT = c; }),
      CargoUnlockRequires: CargoUnlockValues.map(v => () => Statistics.OresGet >= v),

      BladeNames, BladeDescriptions, BladePrices: EnginePrices,
      BladeUpgradeValues,
      BladeUpgradeActions: BladeUpgradeValues.map(v => () => { Pod.TILT_LIMIT = v; }),
      BladeUnlockRequires: BladeUnlockValues.map(v => () => Statistics.BladeTime >= v),

      SwashplateNames, SwashplateDescriptions, SwashplatePrices: EnginePrices,
      SwashplateUpgradeValues,
      SwashplateUpgradeActions: SwashplateUpgradeValues.map(v => () => { Pod.TILT_SPEED = Math.PI / (v * CONST.UpdateFrequency); }),
      SwashplateUnlockRequires: SwashplateUnlockValues.map(v => () => Statistics.RotateAngle >= v),

      ResetUnlocked() {
        for (const k of ["EngineUnlocked", "TankUnlocked", "DrillUnlocked", "ShieldUnlocked", "CargoUnlocked", "BladeUnlocked", "SwashplateUnlocked"]) {
          db[k] = [true, false, false, false, false, false, false, false, false];
        }
      },

      Process() {
        for (let i = 0; i < N; i++) {
          if (db.EngineUnlockRequires[i]() && !db.EngineUnlocked[i]) {
            Win8Message.Add("You unlocked " + EngineNames[i] + " : Play " + (EngineUnlockValues[i] / 60.0).toFixed(0) + " Minutes", Color.fromArgb(128, 255, 255, 0));
            db.EngineUnlocked[i] = true;
          }
          if (db.TankUnlockRequires[i]() && !db.TankUnlocked[i]) {
            Win8Message.Add("You unlocked " + TankNames[i] + " : Consume " + TankUnlockValues[i].toFixed(0) + " Liters of Gas", Color.fromArgb(128, 255, 255, 0));
            db.TankUnlocked[i] = true;
          }
          if (db.DrillUnlockRequires[i]() && !db.DrillUnlocked[i]) {
            Win8Message.Add("You unlocked " + DrillNames[i] + " : Dig " + DrillUnlockValues[i] + " Times", Color.fromArgb(128, 255, 255, 0));
            db.DrillUnlocked[i] = true;
          }
          if (db.ShieldUnlockRequires[i]() && !db.ShieldUnlocked[i]) {
            Win8Message.Add("You unlocked " + ShieldNames[i] + " : Crash " + ShieldUnlockValues[i] + " Times", Color.fromArgb(128, 255, 255, 0));
            db.ShieldUnlocked[i] = true;
          }
          if (db.CargoUnlockRequires[i]() && !db.CargoUnlocked[i]) {
            Win8Message.Add("You unlocked " + CargoNames[i] + " : Sold " + CargoUnlockValues[i] + " Units of Minerals", Color.fromArgb(128, 255, 255, 0));
            db.CargoUnlocked[i] = true;
          }
          if (db.BladeUnlockRequires[i]() && !db.BladeUnlocked[i]) {
            Win8Message.Add("You unlocked " + BladeNames[i] + " : Maximum Tilting " + BladeUnlockValues[i].toFixed(0) + " Seconds", Color.fromArgb(128, 255, 255, 0));
            db.BladeUnlocked[i] = true;
          }
          if (db.SwashplateUnlockRequires[i]() && !db.SwashplateUnlocked[i]) {
            Win8Message.Add("You unlocked " + SwashplateNames[i] + " : Tilt " + (SwashplateUnlockValues[i] / Math.PI * 180.0).toFixed(0) + " Degrees", Color.fromArgb(128, 255, 255, 0));
            db.SwashplateUnlocked[i] = true;
          }
        }
      },

      SaveString() {
        const keys = ["EngineUnlocked", "TankUnlocked", "DrillUnlocked", "ShieldUnlocked", "CargoUnlocked", "BladeUnlocked", "SwashplateUnlocked"];
        return keys.map(k => db[k].map(v => v ? "True" : "False").join(CONST.FILLMARK2)).join(CONST.FILLMARK1);
      },

      LoadString(s, version) {
        const d1 = s.split(CONST.FILLMARK1);
        const keys = ["EngineUnlocked", "TankUnlocked", "DrillUnlocked", "ShieldUnlocked", "CargoUnlocked", "BladeUnlocked", "SwashplateUnlocked"];
        const count = version <= 0 ? 5 : 7;
        for (let k = 0; k < count && k < d1.length; k++) {
          const d2 = d1[k].split(CONST.FILLMARK2);
          for (let i = 0; i < N && i < d2.length; i++) {
            db[keys[k]][i] = d2[i].toLowerCase() === "true";
          }
        }
      }
    };
    return db;
  })()
};

// ---- Embedded Station Layout Settings (100% verbatim from Layout Settings.txt) ----
const STATION_LAYOUTS = {
  GasStation: {
    base: "Picture/Station/Gas Station/",
    location: 20,
    exterior: "Exterior.png",
    panel: "Panel.png",
    loadImages: [
      ["Empty Tank.png", "Empty Tank"],
      ["Full Tank.png", "Full Tank"],
      ["Your Budget.png", "Your Budget"],
      ["Fill Tank Cost.png", "Fill Tank Cost"],
      ["Number Monitor/Panel.png", "Number Panel"],
      ["Number Monitor/Numbers.png", "Numbers"]
    ],
    imagesOnPanel: [
      ["Empty Tank", 25, 25],
      ["Your Budget", 175, 25],
      ["Number Panel", 175, 100],
      ["Fill Tank Cost", 175, 175],
      ["Number Panel", 175, 250]
    ],
    buttons: [
      ["$5", 175, 315, 160, 50],
      ["$10", 175, 375, 160, 50],
      ["$20", 345, 315, 160, 50],
      ["Exit", 345, 375, 160, 50],
      ["Fill\r\nTank", 515, 315, 160, 110]
    ]
  },
  OreProcessingZone: {
    base: "Picture/Station/Ore Processing Zone/",
    location: 35,
    exterior: "Exterior.png",
    panel: "Panel.png",
    loadImages: [
      ["Layout Rectangle.png", "Layout Rectangle"],
      ["Today's Material Prices.png", "Caption"]
    ],
    imagesOnPanel: [
      ["Caption", 120, 0],
      ["Layout Rectangle", 50, 60]
    ],
    buttons: [
      ["Pre", 50, 375, 100, 50],
      ["Next", 150, 375, 100, 50],
      ["Sell All", 275, 375, 175, 50],
      ["Exit", 475, 375, 175, 50]
    ],
    fumeLocations: [[130, 50], [182, 30], [240, 5]]
  },
  MaintenancePlant: {
    base: "Picture/Station/Maintenance Plant/",
    location: 50,
    exterior: "Exterior.png",
    panel: "Panel.png",
    loadImages: [
      ["Gear/Background.png", "GearB"],
      ["Gear/Outline.png", "GearO"]
    ],
    imagesOnPanel: [],
    buttons: [
      ["$25", 450, 25, 225, 50],
      ["$50", 450, 100, 225, 50],
      ["$100", 450, 175, 225, 50],
      ["Full\r\nRepair", 450, 250, 225, 100],
      ["Exit", 450, 375, 225, 50]
    ]
  },
  UpgradePlant: {
    base: "Picture/Station/Upgrade Plant/",
    location: 65,
    exterior: "Exterior.png",
    panel: "Panel.png",
    loadImages: (() => {
      const list = [];
      for (const cat of ["Engine", "Drill", "Tank", "Shield", "Cargo"]) {
        for (let lv = 0; lv < 9; lv++) list.push([`${cat}/LV${lv}.webp`, `${cat}${lv}`]);
      }
      return list;
    })(),
    imagesOnPanel: [],
    buttons: [
      ["↑", 25, 325, 50, 50],
      ["↓", 75, 325, 50, 50],
      ["Exit", 25, 375, 100, 50],
      ["←", 625, 325, 50, 50],
      ["→", 625, 375, 50, 50]
    ]
  },
  GroceryStore: {
    base: "Picture/Station/Grocery Store/",
    location: 80,
    exterior: "Exterior.png",
    panel: "Panel.png",
    loadImages: [
      ["Layout Rectangle.png", "Layout Rectangle"],
      ["Items/Small Dynamic.png", "Small Dynamic"],
      ["Items/Big Dynamic.png", "Big Dynamic"],
      ["Items/Barrel.png", "Barrel"],
      ["Items/First Aid.png", "First Aid"],
      ["Items/Any Door.png", "Any Door"]
    ],
    imagesOnPanel: [["Layout Rectangle", 50, 60]],
    buttons: [
      ["Page Up", 50, 375, 200, 50],
      ["Page Down", 250, 375, 200, 50],
      ["Exit", 450, 375, 200, 50]
    ]
  }
};

// ---- Base Station ----
class Station {
  static STATIONS = [];
  static FORMOPEN_BRIGHTNESS = 0.5;
  static FORMOPEN_PERIOD = 0.5;

  static get GasStation() { return Station.STATIONS[0]; }
  static get OreProcessingZone() { return Station.STATIONS[1]; }
  static get UpgradePlant() { return Station.STATIONS[2]; }
  static get GroceryStore() { return Station.STATIONS[3]; }
  static get MaintenancePlant() { return Station.STATIONS[4]; }

  static ProcessAll() { for (const s of Station.STATIONS) s.Process(); }
  static DrawImageAll(bac) { for (const s of Station.STATIONS) s.Draw_Image(bac); }
  static DrawExteriorAll(bac) { for (const s of Station.STATIONS) s.Draw_Exterior(bac); }
  static AnyOpen() { return Station.STATIONS.some(s => s.IN_STATION || s.FORM_OPEN_STATE > 5.0); }

  static InitialComponents() {
    UpgradeInfo.MAIN_DATA = {};
    UpgradeInfo.DataBase.ResetUnlocked();
    Upgrade_Plant_Type.SELECTED_TAB = -1;
    Upgrade_Plant_Type.TAB_SCROLL = new Scroll(0, 0.3, 100);
    Station.STATIONS = [
      new Gas_Station_Type(),
      new Ore_Processing_Zone_Type(),
      new Upgrade_Plant_Type(),
      new Grocery_Store_Type(),
      new Maintenance_Plant_Type()
    ];
  }

  static SaveString() {
    return Station.STATIONS.map(s => s.VISITED ? "True" : "False").join(CONST.FILLMARK1);
  }

  static LoadString(s) {
    const data = s.split(CONST.FILLMARK1);
    for (let i = 0; i < data.length && i < Station.STATIONS.length; i++) {
      Station.STATIONS[i].VISITED = data[i].toLowerCase() === "true";
    }
  }

  constructor(cfg) {
    this.VISITED = false;
    this.INSTRUCTION = [];
    this.LOCATION = cfg.location;
    this.EXTERIOR = Assets.get(cfg.base + cfg.exterior);
    this.PANEL = Assets.get(cfg.base + cfg.panel).clone();
    this.IMAGES = {};
    this.IMAGE_LOCATIONS = {};
    this.CONTROLS = {};
    this.IN_STATION = false;
    this.STATION_DOOR_LEAVED = true;
    this.STATION_LEAVED = true;
    this.KEY_RELEASED = false;
    this.FORM_OPEN_STATE = 0.0;
    this._enterHandlers = [() => this._showInstructionOnFirstVisit()];

    for (const [rel, key] of cfg.loadImages) {
      this.IMAGES[key] = Assets.get(cfg.base + rel);
    }
    for (const [key, x, y] of cfg.imagesOnPanel) {
      if (!this.IMAGE_LOCATIONS[key]) this.IMAGE_LOCATIONS[key] = [];
      this.IMAGE_LOCATIONS[key].push(new Point(x, y));
      this.PANEL.paste(this.IMAGES[key], new Point(x, y), ImagePasteMode.Transparent);
    }
    for (const [label, x, y, w, h] of cfg.buttons) {
      this.CONTROLS[label] = new MyButton(label, this, new Rect(x, y, w, h), Color.fromArgb(255, 0, 0));
    }
  }

  get Size() { return this.PANEL.Size; }
  GetInStation() { return this.IN_STATION; }
  onStationEntered(fn) { this._enterHandlers.push(fn); }

  _showInstructionOnFirstVisit() {
    if (!this.VISITED) {
      const color = Color.fromArgb(128, 0, 0, 0);
      let delay = 0.0;
      const delayPeriod = 3.0;
      const period = delayPeriod * 3;
      for (const line of this.INSTRUCTION) {
        Win8Message.Add(line, color, period, delay);
        delay += delayPeriod;
      }
      this.VISITED = true;
    }
  }

  Draw_PANEL_Image(bac) {
    for (const key of Object.keys(this.CONTROLS)) {
      this.CONTROLS[key].DrawImage(bac);
    }
  }

  Get_PANEL_Image() {
    const bac = this.PANEL.clone();
    this.Draw_PANEL_Image(bac);
    return bac;
  }

  Check_BUTTONS_ENABLED() {}

  Process() {
    if (Game.GAME_OVERED !== null) return;
    this.FORM_OPEN_STATE = M.approach(this.FORM_OPEN_STATE, this.IN_STATION ? 100.0 : 0.0, 100.0 / (CONST.UpdateFrequency * Station.FORMOPEN_PERIOD));
    if (Pod.GROUND_TOUCHED === this.LOCATION) {
      if (this.STATION_DOOR_LEAVED) {
        this.IN_STATION = true;
        this.STATION_DOOR_LEAVED = false;
        this.STATION_LEAVED = false;
        this.KEY_RELEASED = false;
        Pod.ResetSPEED();
        Pod.PAUSED = true;
        Background.CAN_PAUSE = false;
        for (const fn of this._enterHandlers) fn();
        if (Block.NullPtr === Block.Width * Block.Height && Game.EARTHQUAKE === 0.0) {
          Game.EARTHQUAKE += 0.2 / CONST.UpdateFrequency;
          Sound.Begin("Earthquake");
        }
      } else if (!this.IN_STATION && !this.STATION_LEAVED) {
        Background.CAN_PAUSE = true;
        Pod.PAUSED = false;
        this.STATION_LEAVED = true;
        return;
      }
    } else if (!this.STATION_DOOR_LEAVED) {
      this.STATION_DOOR_LEAVED = true;
      return;
    }
    if (!this.IN_STATION) return;
    if (!Pod.PRESS_UP && !Pod.PRESS_DOWN && !Pod.PRESS_LEFT && !Pod.PRESS_RIGHT) this.KEY_RELEASED = true;
    if (PublicVariables.KeyPressed[Keys.Escape] || Game.EARTHQUAKE > 0.0 ||
        (this.KEY_RELEASED && (Pod.PRESS_UP || Pod.PRESS_DOWN || Pod.PRESS_LEFT || Pod.PRESS_RIGHT))) {
      this.IN_STATION = false;
    }
    if (this.IN_STATION) {
      this.Check_BUTTONS_ENABLED();
      for (const key of Object.keys(this.CONTROLS)) {
        this.CONTROLS[key].Process();
      }
    }
  }

  Draw_Image(bac) {
    if (this.FORM_OPEN_STATE === 0.0) return;
    const ratio = this.FORM_OPEN_STATE / 100.0;
    const panel = this.Get_PANEL_Image();
    const scale = 0.3 + 0.7 * ratio;
    const w = panel.Width * scale, h = panel.Height * scale;
    const ctx = bac.ctx;
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${(ratio * (1.0 - Station.FORMOPEN_BRIGHTNESS)).toFixed(4)})`;
    ctx.fillRect(0, 0, bac.Width, bac.Height);
    ctx.globalAlpha = ratio;
    ctx.drawImage(panel.canvas, Math.round((bac.Width - w) * 0.5), Math.round((bac.Height - h) * 0.5), w, h);
    ctx.restore();
  }

  Draw_Exterior(bac) {
    const p = Background.WorldToClient(new PointD(this.LOCATION, 0));
    bac.paste(this.EXTERIOR, new Point(p.X, p.Y - this.EXTERIOR.Height), ImagePasteMode.Transparent);
  }
}

// ---- 1. Gas Station ----
class Gas_Station_Type extends Station {
  constructor() {
    super(STATION_LAYOUTS.GasStation);
    this.EXCHANGE_OIL = 1.0;
    this.CONTROLS["$5"].onClick(() => { GasGauge.VALUE += 5.0 * this.EXCHANGE_OIL; Money.VALUE -= 5; });
    this.CONTROLS["$10"].onClick(() => { GasGauge.VALUE += 10.0 * this.EXCHANGE_OIL; Money.VALUE -= 10; });
    this.CONTROLS["$20"].onClick(() => { GasGauge.VALUE += 20.0 * this.EXCHANGE_OIL; Money.VALUE -= 20; });
    this.CONTROLS["Fill\r\nTank"].onClick(() => {
      const m = this.FILL_TANK_COST;
      GasGauge.VALUE = GasGauge.MAXIMUM;
      Money.VALUE -= m;
    });
    this.CONTROLS["Exit"].onClick(() => { this.IN_STATION = false; });
    this.INSTRUCTION = [
      "Welcome to Gas Station",
      "If You Are Runing Out Of Gas, Come Here",
      "There Are Three Buttons : $5, $10, $20",
      "Which Clicked Will Refull You Tank With Fixed Amount",
      "If You Add Too Mush Gas, It Will Spill Over.",
      "But It Doesn't Matter, We'll Recycle It But Won't Refund You",
      "It's Recommended To Refull By Clicking \"Fill Tank\"",
      "Your Tank Will Be Filled Without Any Waste",
      "But This Requires Extra Fee",
      "On The Left You Can View Your Gas Storage",
      "On The First Screen You Can View Your Money Left",
      "On The Second Screen You Can View How Mush You Have To Cost When Click \"Fill Tank\"",
      "Hang In There~~~"
    ];
  }

  get FILL_TANK_COST() {
    const v = (GasGauge.MAXIMUM - GasGauge.VALUE) / this.EXCHANGE_OIL;
    return Math.ceil(v * 1.5);
  }

  _displayNumberOn(bac, p, v) {
    const bmp = this.IMAGES["Numbers"];
    const dw = Math.floor(bmp.Width / 10), dh = bmp.Height;
    let x = p.X;
    let showed = false;
    v = Math.max(0, Math.floor(v));
    while (v > 0 || !showed) {
      x -= dw;
      const digit = v % 10;
      bac.paste(bmp, new Point(x, p.Y), ImagePasteMode.Gradient, null, new Rect(dw * digit, 0, dw, dh));
      v = Math.floor(v / 10);
      showed = true;
    }
  }

  Get_PANEL_Image() {
    const bac = super.Get_PANEL_Image();
    const s = "Number Panel";
    const npw = this.IMAGES[s].Width;
    this._displayNumberOn(bac, this.IMAGE_LOCATIONS[s][0].addX(npw), Money.VALUE);
    this._displayNumberOn(bac, this.IMAGE_LOCATIONS[s][1].addX(npw), this.FILL_TANK_COST);
    const ratio = GasGauge.VALUE / GasGauge.MAXIMUM;
    const full = this.IMAGES["Full Tank"];
    const ep = this.IMAGE_LOCATIONS["Empty Tank"][0];
    const h = Math.round(full.Height * ratio);
    if (h > 0) {
      bac.paste(full, new Point(ep.X, ep.Y + (full.Height - h)), ImagePasteMode.Transparent, null, new Rect(0, full.Height - h, full.Width, h));
    }
    return bac;
  }

  Check_BUTTONS_ENABLED() {
    this.CONTROLS["$5"].ENABLED = Money.VALUE >= 5;
    this.CONTROLS["$10"].ENABLED = Money.VALUE >= 10;
    this.CONTROLS["$20"].ENABLED = Money.VALUE >= 20;
    this.CONTROLS["Fill\r\nTank"].ENABLED = Money.VALUE >= this.FILL_TANK_COST;
  }
}

// ---- 2. Ore Processing Zone ----
class Ore_Processing_Zone_Type extends Station {
  constructor() {
    super(STATION_LAYOUTS.OreProcessingZone);
    this.SCROLL_PERIOD = 0.5;
    this.LAYOUT_RECT = new Rect(50, 100, 600, 250);
    this.SCROLL_BASIS = 0;
    this.SCROLL_POSITION = 0.0;
    this.FUME_POS = STATION_LAYOUTS.OreProcessingZone.fumeLocations.map(([x, y]) => new Point(x, y));
    this.onStationEntered(() => { this.SCROLL_BASIS = 0; this.SCROLL_POSITION = 0.0; });
    this.CONTROLS["Pre"].onClick(() => { this.SCROLL_BASIS -= Block.Size.Height; });
    this.CONTROLS["Next"].onClick(() => { this.SCROLL_BASIS += Block.Size.Height; });
    this.CONTROLS["Exit"].onClick(() => { this.IN_STATION = false; });
    this.CONTROLS["Sell All"].onClick(() => {
      const list = this._getAvailableBlocks();
      let sum = 0;
      for (const b of list) {
        const cnt = OreStorage.Get(b.NAME);
        Statistics.OresGet += cnt;
        sum += cnt * b.PRICE;
      }
      OreStorage.Reset();
      Money.VALUE += sum;
      Win8Message.Add("You Earned $" + sum, Color.fromArgb(128, 255, 255, 0));
    });
    this.INSTRUCTION = [
      "Welcome to Ore Processing Zone",
      "You can sell your minerals here",
      "If you found something rare",
      "We'll pay you heavy for your hard work",
      "Go and find your treasure~~~"
    ];
  }

  _getAvailableBlocks() {
    const ans = [];
    for (let i = 0; i < Block.Length; i++) {
      const b = Block.Get_Block(i);
      if (b.PRICE === 0 || OreStorage.Get(b.NAME) === 0) continue;
      ans.push(b);
    }
    return ans;
  }

  get MAX_PAGE() {
    const c = this._getAvailableBlocks().length;
    return Math.max(0, c - 1);
  }

  get MONEY_CAN_GET() {
    return this._getAvailableBlocks().reduce((acc, b) => acc + OreStorage.Get(b.NAME) * b.PRICE, 0);
  }

  Get_PANEL_Image() {
    const bac = super.Get_PANEL_Image();
    const blocks = this._getAvailableBlocks();
    const lr = this.LAYOUT_RECT;
    const bh = Block.Size.Height;
    let y = -Math.round(this.SCROLL_POSITION);
    for (let i = 0; i < blocks.length; i++, y += bh) {
      if (!M.atRange(y, -bh + 1, lr.Height - 1)) continue;
      const b = blocks[i];
      const row = Surface.create(lr.Width, bh);
      row.paste(b.BMP, new Point(0, 0), ImagePasteMode.Overwrite);
      const col = 125;
      let px = Block.Size.Width;
      row.pasteText(b.NAME, new Point(px, 10), Color.fromArgb(255, 255, 0), 20, true);
      px += col;
      row.pasteText("$" + b.PRICE, new Point(px, 10), Color.fromArgb(255, 255, 255), 20, true);
      px += col;
      const v = OreStorage.Get(b.NAME);
      row.pasteText(v + (v === 1 ? " pc" : " pcs"), new Point(px, 10), Color.fromArgb(255, 255, 255), 20, true);
      px += col;
      row.pasteText("$" + (b.PRICE * v), new Point(px, 10), Color.fromArgb(255, 255, 255), 20, true);
      bac.paste(row, new Point(lr.X, lr.Y + y), ImagePasteMode.Transparent, lr);
    }
    return bac;
  }

  Process() {
    super.Process();
    for (const fp of this.FUME_POS) {
      if (RANDOM.nextDouble() > 0.5) continue;
      const p0 = new PointD(this.LOCATION, 0);
      const p1 = new PointD(fp.X, fp.Y - this.EXTERIOR.Height);
      const sz = Block.Size.toPointD();
      const r = 5.0;
      Block.OBJECTS.add(new Fume(p0.add(p1.addY(r / sz.Y).div(sz)), Color.fromArgb(64, 128, 128, 128), 3.0, RANDOM.nextDouble(Math.PI * 0.05), 2.0, r, 15.0));
    }
    this.SCROLL_POSITION = M.approach(this.SCROLL_POSITION, this.SCROLL_BASIS, this.LAYOUT_RECT.Height / (CONST.UpdateFrequency * this.SCROLL_PERIOD));
  }

  Check_BUTTONS_ENABLED() {
    const idx = Math.floor(this.SCROLL_BASIS / Block.Size.Height);
    this.CONTROLS["Pre"].ENABLED = idx > 0;
    this.CONTROLS["Next"].ENABLED = idx < this.MAX_PAGE;
    this.CONTROLS["Sell All"].ENABLED = this.MONEY_CAN_GET > 0;
  }
}

// ---- 3. Maintenance Plant ----
class Maintenance_Plant_Type extends Station {
  constructor() {
    super(STATION_LAYOUTS.MaintenancePlant);
    this.EXCHANGE_HEALTH = 0.25;
    this.GEAR_ANGLE = 0.0;
    this.PERCENT_ANGLE = 0.0;
    this.CONTROLS["$25"].onClick(() => { Health.VALUE += 25.0 * this.EXCHANGE_HEALTH; Money.VALUE -= 25; });
    this.CONTROLS["$50"].onClick(() => { Health.VALUE += 50.0 * this.EXCHANGE_HEALTH; Money.VALUE -= 50; });
    this.CONTROLS["$100"].onClick(() => { Health.VALUE += 100.0 * this.EXCHANGE_HEALTH; Money.VALUE -= 100; });
    this.CONTROLS["Full\r\nRepair"].onClick(() => {
      const m = this.FULL_REPAIR_COST;
      Health.VALUE = Health.MAXIMUM;
      Money.VALUE -= m;
    });
    this.CONTROLS["Exit"].onClick(() => { this.IN_STATION = false; });
    this.INSTRUCTION = [
      "Welcome to Maintenance Plant",
      "You can repair your Pod here",
      "There are three buttons : $25, $50, $100",
      "Which clicked will perform fuselage check of different quality for your Pod",
      "If your Pod is intact, we'll be very happy",
      "It's recommended to repair your Pod by clicking \"Full Repair\"",
      "We'll try our best to make your Pod look like a new one",
      "As long as you paid us extra fee",
      "Remember, time is much more important than damage",
      "Because we'll support you here!"
    ];
  }

  get GEAR_ROTATE_PERIOD() { return M.merge(1.0, 6.0, Health.RATIO); }
  get PERCENT_PERIOD() { return M.merge(0.3, 2.0, Health.RATIO); }
  get FULL_REPAIR_COST() { return Math.ceil((Health.MAXIMUM - Health.VALUE) / this.EXCHANGE_HEALTH * 1.5); }

  _produceGearImage() {
    const gearO = this.IMAGES["GearO"];
    const gearB = this.IMAGES["GearB"];
    const h1 = gearO.Height;
    let bac = gearO.rotate(this.GEAR_ANGLE).takeCenter(gearB.Size);
    bac.drawOpaque(gearB);
    const h2 = bac.Height;
    const h = Math.round(gearB.Height * Health.RATIO - 0.5 * (h1 - h2));
    if (h > 0) {
      const rect = new Rect(0, Math.max(0, bac.Height - h), bac.Width, Math.min(bac.Height, h));
      bac.drawGray(Color.fromRToG(Health.RATIO), rect);
    }
    return bac;
  }

  Draw_PANEL_Image(bac) {
    super.Draw_PANEL_Image(bac);
    const p = new PointD(225, 225);
    const gear = this._produceGearImage();
    bac.paste(gear, p.sub(gear.half()), ImagePasteMode.Transparent);
    const txt = (Health.RATIO * 100.0).toFixed(2) + " %\n" + Health.VALUE.toFixed(0) + " HP";
    const alpha = 0.5 * Math.cos(this.PERCENT_ANGLE) + 0.5;
    const col = Color.fromRToG(Health.RATIO).multiplyRGB(0.5).multiplyA(alpha);
    bac.pasteText(txt, p, col, 48, false, StringAlign.Middle, StringRowAlign.Middle);
  }

  Process() {
    super.Process();
    if (this.IN_STATION) {
      this.GEAR_ANGLE += (2.0 * Math.PI) / (CONST.UpdateFrequency * this.GEAR_ROTATE_PERIOD);
      this.PERCENT_ANGLE += (2.0 * Math.PI) / (CONST.UpdateFrequency * this.PERCENT_PERIOD);
    }
  }

  Check_BUTTONS_ENABLED() {
    this.CONTROLS["$25"].ENABLED = Money.VALUE >= 25;
    this.CONTROLS["$50"].ENABLED = Money.VALUE >= 50;
    this.CONTROLS["$100"].ENABLED = Money.VALUE >= 100;
    this.CONTROLS["Full\r\nRepair"].ENABLED = Money.VALUE >= this.FULL_REPAIR_COST;
  }
}

// ---- 4. Grocery Store & GroceryItem ----
class GroceryItem extends IndexedButton {
  static BLOCK_SIZE = new Size(100, 100);
  static LAYOUT_RECT = new Rect(50, 60, 600, 290);
  static BACKGROUND = null;

  constructor(index, text, parent, image, description, key, price, owned, action) {
    if (!GroceryItem.BACKGROUND) {
      GroceryItem.BACKGROUND = Surface.create(GroceryItem.LAYOUT_RECT.Width, GroceryItem.BLOCK_SIZE.Height, Color.fromArgb(0, 0, 128));
    }
    const lr = GroceryItem.LAYOUT_RECT;
    const bs = GroceryItem.BLOCK_SIZE;
    super(index, text, parent, new Rect(lr.X, lr.Y + index * bs.Height, lr.Width, bs.Height), image.clone().makeTrueOrFalse(), lr);
    this.DESCRIPTION = description;
    this.KEY_TO_USE = key;
    PublicVariables.Add_Key(key, false);
    this._PRICE = price;
    this.OWNED = owned;
    this.USE_ACTION = action;
    this.onClick(() => {
      if (Money.VALUE < this.PRICE) {
        Win8Message.Add("Not Enough Money, You Need $" + this.PRICE + "To Buy This Item.", Color.fromArgb(128, 255, 0, 0));
      } else {
        Money.VALUE -= this.PRICE;
        this.OWNED++;
      }
    });
  }

  get PRICE() { return Math.round(this._PRICE * Math.pow(1.1, this.OWNED)); }

  PerformAction() {
    if (this.OWNED === 0) {
      PodMessage.Add("You have no " + this.TEXT, Color.fromArgb(255, 0, 0));
      return;
    }
    if (this.USE_ACTION()) {
      this.OWNED--;
      PodMessage.Add("Use " + this.TEXT, Color.fromArgb(128, 128, 255));
    } else {
      PodMessage.Add("You can't use " + this.TEXT + " now", Color.fromArgb(255, 255, 0));
    }
  }

  GetLocation() {
    return super.GetLocation().add(0, -Math.round(Grocery_Store_Type.SCROLL_POSITION));
  }

  GetImage() {
    const bmp = GroceryItem.BACKGROUND.clone();
    bmp.paste(this.IMAGE, new Point(0, 0), ImagePasteMode.Overwrite);
    const bh = GroceryItem.BLOCK_SIZE.Height;
    bmp.pasteText("Name: " + this.TEXT, new Point(104, 2), Color.fromArgb(255, 255, 0), 19, true);
    bmp.pasteText("Price: " + this.PRICE, new Point(104, Math.floor(bh / 4) + 2), Color.fromArgb(255, 255, 255), 19, true);
    bmp.pasteText("Owned: " + this.OWNED, new Point(104, Math.floor(bh / 2) + 2), Color.fromArgb(255, 255, 255), 19, true);
    bmp.pasteText("Description: " + this.DESCRIPTION, new Point(104, Math.floor(3 * bh / 4) + 2), Color.fromArgb(255, 255, 255), 19, true);
    this.DrawLOCKED(bmp);
    return bmp;
  }
}

class Grocery_Store_Type extends Station {
  static SCROLL_BASIS = 0;
  static SCROLL_POSITION = 0.0;

  constructor() {
    super(STATION_LAYOUTS.GroceryStore);
    this.SCROLL_PERIOD = 0.5;
    this.ITEMS = [];
    this.onStationEntered(() => {
      Grocery_Store_Type.SCROLL_BASIS = 0;
      Grocery_Store_Type.SCROLL_POSITION = 0.0;
    });
    this.CONTROLS["Exit"].onClick(() => { this.IN_STATION = false; });
    this.CONTROLS["Page Up"].onClick(() => { Grocery_Store_Type.SCROLL_BASIS -= GroceryItem.BLOCK_SIZE.Height; });
    this.CONTROLS["Page Down"].onClick(() => { Grocery_Store_Type.SCROLL_BASIS += GroceryItem.BLOCK_SIZE.Height; });
    let idx = 0;
    const defs = [
      ["Small Dynamic", "Press 1 to use", Keys.D1, 2000, () => Block.AddSmallExplode()],
      ["Big Dynamic", "Press 2 to use", Keys.D2, 10000, () => Block.AddBigExplode()],
      ["Barrel", "Press 3 to use", Keys.D3, 2000, () => { GasGauge.VALUE += 50.0; return true; }],
      ["First Aid", "Press 4 to use", Keys.D4, 10000, () => { Health.VALUE += 50.0; return true; }],
      ["Any Door", "Press 5 to use", Keys.D5, 500000, () => { if (Block.DiggingInfo.IS_DIGGING) return false; Pod.POS = new PointD(0.5, -0.5); return true; }]
    ];
    for (const [name, desc, key, price, fn] of defs) {
      const item = new GroceryItem(idx++, name, this, this.IMAGES[name], desc, key, price, 0, fn);
      this.ITEMS.push(item);
      this.CONTROLS[name] = item;
    }
    this.INSTRUCTION = [
      "Welcome to Grocery Store",
      "You can buy many useful items here",
      "Press \"Page Up\" and \"Page Down\" to browse our merchandise",
      "Click on the list to buy the items",
      "Price will rise if you buy too much",
      "So consider carefully please",
      "Happy shopping~~~"
    ];
  }

  get MAX_PAGE() { return this.ITEMS.length - 1; }

  Process() {
    super.Process();
    if (!this.IN_STATION) return;
    Grocery_Store_Type.SCROLL_POSITION = M.approach(
      Grocery_Store_Type.SCROLL_POSITION,
      Grocery_Store_Type.SCROLL_BASIS,
      GroceryItem.LAYOUT_RECT.Height / (CONST.UpdateFrequency * this.SCROLL_PERIOD)
    );
  }

  Check_BUTTONS_ENABLED() {
    const idx = Math.floor(Grocery_Store_Type.SCROLL_BASIS / GroceryItem.BLOCK_SIZE.Height);
    this.CONTROLS["Page Up"].ENABLED = idx > 0;
    this.CONTROLS["Page Down"].ENABLED = idx < this.MAX_PAGE;
  }

  SaveString() {
    return this.ITEMS.map(a => String(a.OWNED)).join(CONST.FILLMARK1);
  }

  LoadString(s, version) {
    const data = s.split(CONST.FILLMARK1);
    for (let i = 0; i < this.ITEMS.length; i++) {
      this.ITEMS[i].OWNED = i < data.length ? parseInt(data[i], 10) : 0;
    }
  }
}

// ---- 5. Upgrade Plant, TabButton, ItemButton ----
class ItemButton extends IndexedButton {
  constructor(tabParent, index, text, parent, rect, image, region) {
    super(index, text, parent, rect, image, region);
    this.TAB_PARENT = tabParent;
    this.PRODUCT_SCROLL = new Scroll(0, 0.3, 20);
    this.PRODUCT_LOCATION = new Point(450, 75);
    this.UPGRADE_INFO = UpgradeInfo.Get(text);
    this.UNLOCKED = this.UPGRADE_INFO.UnlockRequire;
    this.NAME_IMAGE = TextGfx.fitToSize(
      this.UPGRADE_INFO.Name,
      parent.CONTROLS["ProductName"].Size,
      Color.fromArgb(255, 255, 255),
      true, StringAlign.Left, Color.fromArgb(255, 0, 0)
    );
    this.DESCRIPTION_IMAGE = TextGfx.wrapToWidth(
      "$" + this.UPGRADE_INFO.Price + "\n" + this.UPGRADE_INFO.Description,
      parent.CONTROLS["ProductDescription"].Size.Width,
      16, Color.fromArgb(0, 0, 0), true, StringAlign.Left,
      Color.fromArgb(128, 128, 255), new Size(225, 200)
    );
    parent.CONTROLS["item↑"].onClick(() => {
      if (Upgrade_Plant_Type.SELECTED_TAB === this.TAB_PARENT.INDEX && this.TAB_PARENT.ITEM_SELECTED === this.INDEX) {
        this.PRODUCT_SCROLL.dec();
      }
    });
    parent.CONTROLS["item↓"].onClick(() => {
      if (Upgrade_Plant_Type.SELECTED_TAB === this.TAB_PARENT.INDEX && this.TAB_PARENT.ITEM_SELECTED === this.INDEX) {
        this.PRODUCT_SCROLL.inc();
      }
    });
    parent.CONTROLS["Purchase"].onClick(() => {
      if (Upgrade_Plant_Type.SELECTED_TAB !== this.TAB_PARENT.INDEX) return;
      if (this.TAB_PARENT.ITEM_SELECTED !== this.INDEX) return;
      if (Money.VALUE < this.UPGRADE_INFO.Price) {
        Win8Message.Add("Not Enough Money, You Need At Least $" + this.UPGRADE_INFO.Price, Color.fromArgb(128, 255, 0, 0));
        return;
      }
      Money.VALUE -= this.UPGRADE_INFO.Price;
      this.TAB_PARENT.ITEM_EQUIPPED = this.INDEX;
      this.UPGRADE_INFO.UpgradeAction();
    });
  }

  GetLocation() {
    return super.GetLocation().addX(-Math.round(this.TAB_PARENT.ITEM_SCROLL.VALUE));
  }

  GetImage() {
    if (this.TEXT.includes("Blade") || this.TEXT.includes("Swashplate")) {
      const time = Game.TIME;
      let angle = time;
      if (this.TEXT.includes("Blade")) {
        const limit = UpgradeInfo.DataBase.BladeUpgradeValues[this.INDEX];
        if (limit !== Number.MAX_VALUE) {
          angle = M.mod(angle, 2.0 * limit);
          if (angle > limit) angle = 2.0 * limit - angle;
          angle -= 0.5 * limit;
        }
        angle *= 2.0;
      } else {
        angle = 0.5 * Math.cos(Math.PI * time / UpgradeInfo.DataBase.SwashplateUpgradeValues[this.INDEX]) * Math.PI;
      }
      const bmp = Pod.GenerateImage(angle, Math.PI * Game.TIME);
      let bac = Surface.create(50, 50, Color.fromArgb(0, 0, 128));
      bac.paste(bmp, bac.half().sub(bmp.half()), ImagePasteMode.Transparent);
      bac = bac.resizeScale(2.0);
      this.DrawLOCKED(bac);
      return bac;
    } else {
      const bmp = super.GetImage();
      const bac = Surface.create(bmp.Width, bmp.Height, Color.fromArgb(0, 0, 128));
      bac.paste(bmp, new Point(0, 0), ImagePasteMode.Transparent);
      return bac;
    }
  }

  _putOnProductInfo() {
    this.PARENT.CONTROLS["ProductPicture"].Image = this.GetImage();
    this.PARENT.CONTROLS["ProductName"].Image = this.NAME_IMAGE;
    const pd = this.PARENT.CONTROLS["ProductDescription"];
    if (this.DESCRIPTION_IMAGE) {
      pd.Image = this.DESCRIPTION_IMAGE;
      pd.Size = this.DESCRIPTION_IMAGE.Size;
      pd.Location = this.PRODUCT_LOCATION.addY(-Math.round(this.PRODUCT_SCROLL.VALUE));
      this.PARENT.CONTROLS["item↑"].ENABLED = this.PRODUCT_SCROLL.BASIS > 0;
      this.PARENT.CONTROLS["item↓"].ENABLED = this.PRODUCT_SCROLL.BASIS + this.PRODUCT_SCROLL.GAP < this.DESCRIPTION_IMAGE.Height;
    }
  }

  Process() {
    super.Process();
    if (this.TAB_PARENT.ITEM_SELECTED !== this.INDEX) {
      this.PRODUCT_SCROLL = new Scroll(0, 0.3, 20);
      return;
    }
    this._putOnProductInfo();
    this.PRODUCT_SCROLL.process();
  }
}

class TabButton extends IndexedButton {
  constructor(index, images, text, parent, rect, region) {
    super(index, text, parent, rect, null, region);
    this.ITEM_REGION = new Rect(150, 325, 475, 100);
    this.ITEM_RECT = new Rect(150, 325, 100, 100);
    this.ITEM_SCROLL = new Scroll(0, 0.3, this.ITEM_RECT.Width);
    this.ITEM_SELECTED = -1;
    this.ITEM_EQUIPPED = 0;
    this.ITEM = [];
    const ir = this.ITEM_RECT.clone();
    for (let i = 0; ; i++, ir.X += ir.Width) {
      const s = text + i;
      if (!UpgradeInfo.Get(s)) break;
      const img = (text !== "Blade" && text !== "Swashplate") ? images[s] : null;
      const item = new ItemButton(this, i, s, parent, ir.clone(), img, this.ITEM_REGION);
      item.onClick(() => {
        this.ITEM_SELECTED = (this.ITEM_SELECTED === i) ? -1 : i;
      });
      item.onClickLocked(() => {
        const msgs = {
          Drill: "Dig more to unlock",
          Engine: "Play longer to unlock",
          Tank: "Consume more fuel to unlock",
          Shield: "Crash more to unlock",
          Cargo: "Sell more minerals to unlock",
          Swashplate: "Tilt more to unlock",
          Blade: "Maximum tilt longer to unlock"
        };
        Win8Message.Add(msgs[this.TEXT] || "Locked", Color.fromArgb(128, 255, 255, 255));
      });
      this.ITEM.push(item);
    }
  }

  get ITEM_SCROLL_IDX() { return Math.floor(this.ITEM_SCROLL.BASIS / this.ITEM_RECT.Width); }
  get ITEM_COUNT() { return this.ITEM.length; }

  arrowClick(dirStr) {
    if (this.INDEX !== Upgrade_Plant_Type.SELECTED_TAB) return;
    if (dirStr === "←") this.ITEM_SCROLL.BASIS -= this.ITEM_RECT.Width;
    else if (dirStr === "→") this.ITEM_SCROLL.BASIS += this.ITEM_RECT.Width;
  }

  GetLocation() {
    return super.GetLocation().addY(-Math.round(Upgrade_Plant_Type.TAB_SCROLL.VALUE));
  }

  GetImage() {
    let bmp = this.ITEM[this.ITEM_EQUIPPED].GetImage();
    bmp = bmp.resize(this.GetSize());
    this.DrawLOCKED(bmp);
    return bmp;
  }

  DrawImage(bac) {
    super.DrawImage(bac);
    if (this.INDEX === Upgrade_Plant_Type.SELECTED_TAB) {
      for (const item of this.ITEM) item.DrawImage(bac);
    }
  }

  Process() {
    super.Process();
    this.ITEM_SCROLL.process();
    if (this.INDEX === Upgrade_Plant_Type.SELECTED_TAB) {
      for (const item of this.ITEM) item.Process();
    }
  }
}

class Upgrade_Plant_Type extends Station {
  static SELECTED_TAB = -1;
  static TAB_SCROLL = new Scroll(0, 0.3, 100);

  constructor() {
    super(STATION_LAYOUTS.UpgradePlant);
    this.TAB_REGION = new Rect(25, 25, 100, 300);
    this.TAB = [];
    this.CONTROLS["item↑"] = new MyButton("↑", this, new Rect(450, 275, 50, 50), Color.fromArgb(255, 0, 0));
    this.CONTROLS["item↓"] = new MyButton("↓", this, new Rect(500, 275, 50, 50), Color.fromArgb(255, 0, 0));
    this.CONTROLS["Purchase"] = new MyButton("Purchase", this, new Rect(550, 275, 125, 50), Color.fromArgb(255, 0, 0));
    this.CONTROLS["ProductPicture"] = new MyPicture("ProductPicture", this, new Rect(150, 25, 300, 300), null, new Rect(150, 25, 300, 300));
    this.CONTROLS["ProductName"] = new MyPicture("ProductName", this, new Rect(450, 25, 225, 50), null, new Rect(450, 25, 225, 50));
    this.CONTROLS["ProductDescription"] = new MyPicture("ProductDescription", this, new Rect(450, 75, 225, 200), null, new Rect(450, 75, 225, 200));

    let py = this.TAB_REGION.Y;
    for (let i = 0; i < UpgradeInfo.UPGRADE_LIST.length; i++) {
      const ul = UpgradeInfo.UPGRADE_LIST[i];
      const tab = new TabButton(i, this.IMAGES, ul, this, new Rect(this.TAB_REGION.X, py, 100, 100), this.TAB_REGION);
      tab.onClick(() => {
        Upgrade_Plant_Type.SELECTED_TAB = (tab.INDEX === Upgrade_Plant_Type.SELECTED_TAB) ? -1 : tab.INDEX;
      });
      this.CONTROLS["←"].onClick(() => tab.arrowClick("←"));
      this.CONTROLS["→"].onClick(() => tab.arrowClick("→"));
      this.TAB.push(tab);
      py += 100;
    }

    this.CONTROLS["Exit"].onClick(() => { this.IN_STATION = false; });
    this.CONTROLS["↑"].onClick(() => { Upgrade_Plant_Type.TAB_SCROLL.dec(); });
    this.CONTROLS["↓"].onClick(() => { Upgrade_Plant_Type.TAB_SCROLL.inc(); });
    this.CONTROLS["item↑"].ENABLED = false;
    this.CONTROLS["item↓"].ENABLED = false;
    this._setItemPanelVisible(false);
    this.INSTRUCTION = [
      "Welcome to Upgrade Plant",
      "We found your equipments were out of date",
      "So we provide very convenient upgrade services here",
      "On the left you can browse the equipments you have",
      "Click the equipment you want to upgrade",
      "Then look for the upgrade you want",
      "Click it and press \"Purchase\"",
      "You'll find your Pod has been upgraded",
      "So easy, right?",
      "Remember to come here more often~~~"
    ];
  }

  _setItemPanelVisible(v) {
    for (const k of ["item↑", "item↓", "Purchase", "ProductPicture", "ProductName", "ProductDescription"]) {
      this.CONTROLS[k].VISABLE = v;
    }
  }

  Draw_PANEL_Image(bac) {
    super.Draw_PANEL_Image(bac);
    for (const t of this.TAB) t.DrawImage(bac);
  }

  Process() {
    super.Process();
    if (!this.IN_STATION) return;
    Upgrade_Plant_Type.TAB_SCROLL.process();
    for (const t of this.TAB) t.Process();
  }

  Check_BUTTONS_ENABLED() {
    this.CONTROLS["↑"].ENABLED = Upgrade_Plant_Type.TAB_SCROLL.BASIS > 0;
    this.CONTROLS["↓"].ENABLED = Upgrade_Plant_Type.TAB_SCROLL.BASIS < Upgrade_Plant_Type.TAB_SCROLL.GAP * (this.TAB.length - 1);
    const sel = Upgrade_Plant_Type.SELECTED_TAB;
    const tab = sel === -1 ? null : this.TAB[sel];
    this.CONTROLS["←"].VISABLE = this.CONTROLS["→"].VISABLE = sel !== -1;
    this._setItemPanelVisible(sel !== -1 && tab.ITEM_SELECTED !== -1);
    if (sel !== -1) {
      const idx = tab.ITEM_SCROLL_IDX;
      this.CONTROLS["←"].ENABLED = idx > 0;
      this.CONTROLS["→"].ENABLED = idx < tab.ITEM_COUNT - 1;
    }
  }

  SaveString() {
    return this.TAB.map(t => String(t.ITEM_EQUIPPED)).join("");
  }

  LoadString(s, version) {
    let str = s;
    if (version <= 0) while (str.length < this.TAB.length) str += "0";
    for (let i = 0; i < str.length && i < this.TAB.length; i++) {
      this.TAB[i].ITEM_EQUIPPED = parseInt(str[i], 10);
    }
    for (let i = 0; i < UpgradeInfo.UPGRADE_LIST.length; i++) {
      UpgradeInfo.Get(UpgradeInfo.UPGRADE_LIST[i] + this.TAB[i].ITEM_EQUIPPED).UpgradeAction();
    }
  }
}
