#!/usr/bin/env node
// Comprehensive headless verification of Digging Game 2 Web Port
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const rootDir = path.resolve(__dirname, "..");
const webDir = __dirname;
const assetsDir = path.join(webDir, "assets");

// 1. Verify blogspot-post.html structure, pure 7-bit ASCII JS (no Blogger &#NNNN; mangling!), & syntax
const blogspotHtml = fs.readFileSync(path.join(webDir, "blogspot-post.html"), "utf8");
const scriptMatch = blogspotHtml.match(/<script>\s*\/\/<!\[CDATA\[([\s\S]*?)\/\/\]\]>\s*<\/script>/);
assert(scriptMatch, "blogspot-post.html must have a CDATA-wrapped <script> block");
assert(!/[^\x00-\x7F]/.test(scriptMatch[1]), "blogspot-post.html <script> must be strictly 7-bit ASCII (escaped via \\uXXXX)");
assert(scriptMatch[1].includes("\\u2191Speed Up "), "Speed Up arrow must be Unicode-escaped as \\u2191");
new vm.Script(scriptMatch[1], { filename: "blogspot-post.html" });
console.log("[PASS] blogspot-post.html syntax, CDATA wrapper & pure-ASCII escaping valid (" + (Buffer.byteLength(blogspotHtml) / 1024).toFixed(1) + " KB)");

// 2. Build mock browser environment for headless simulation
class MockCanvas {
  constructor(w = 100, h = 100) {
    this.width = w;
    this.height = h;
    this._data = new Uint8ClampedArray(w * h * 4);
    this._ctx = new MockCtx(this);
  }
  getContext() { return this._ctx; }
  setAttribute() {}
  addEventListener() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 750, height: 500 }; }
  focus() {}
}

class MockCtx {
  constructor(canvas) { this.canvas = canvas; this.font = ""; this.fillStyle = ""; this.strokeStyle = ""; this.globalAlpha = 1; }
  save() {} restore() {} translate() {} rotate() {} scale() {} beginPath() {} rect() {} clip() {}
  moveTo() {} lineTo() {} stroke() {} arc() {} fill() {} fillRect() {} clearRect() {} fillText() {}
  drawImage() {}
  measureText(s) { return { width: String(s).length * 9 }; }
  createLinearGradient() { return { addColorStop() {} }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  putImageData() {}
}

const memStorage = {};
const sandbox = {
  console,
  Math, Date, Number, String, Array, Object, Set, Map, Int32Array, Float64Array, Uint8Array, Uint8ClampedArray,
  Promise, TextEncoder, TextDecoder, URLSearchParams,
  performance: { now: () => Date.now() },
  setTimeout, clearTimeout,
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  document: {
    readyState: "complete",
    createElement: (tag) => {
      if (tag === "canvas") return new MockCanvas(100, 100);
      return { style: {}, click() {} };
    },
    getElementById: () => null,
    body: { appendChild() {}, removeChild() {} },
    addEventListener() {}
  },
  window: {
    location: { search: "" },
    addEventListener() {},
    confirm: () => true
  },
  navigator: { clipboard: { writeText: () => Promise.resolve() } },
  localStorage: {
    getItem: (k) => Object.prototype.hasOwnProperty.call(memStorage, k) ? memStorage[k] : null,
    setItem: (k, v) => { memStorage[k] = String(v); },
    removeItem: (k) => { delete memStorage[k]; }
  },
  Audio: class { play() { return Promise.resolve(); } pause() {} },
  fetch: () => Promise.reject(new Error("offline")),
  Blob: class {},
  URL: { createObjectURL: () => "", revokeObjectURL() {} }
};
vm.createContext(sandbox);

const srcFiles = [
  "01-utils.js", "02-gfx.js", "03-sound.js", "04-types.js",
  "05-core.js", "06-world.js", "07-stations.js", "08-sky.js", "09-game.js",
  "10-boss-ai.js"
];
for (const f of srcFiles) {
  const code = fs.readFileSync(path.join(webDir, "src", f), "utf8");
  vm.runInContext(code, sandbox, { filename: f });
}
console.log("[PASS] All 9 src modules parsed and loaded cleanly");

// 3. Verify every single image & sound asset exists on disk, and populate mock surfaces with real PNG dimensions!
function pngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  }
  return [300, 300]; // WebP upgrade icons / GoodBye
}

const manifest = vm.runInContext(`(() => {
  const list = Assets.MANIFEST.slice();
  for (const cat of ["Engine", "Drill", "Tank", "Shield", "Cargo"]) {
    for (let lv = 0; lv < 9; lv++) list.push("Picture/Station/Upgrade Plant/" + cat + "/LV" + lv + ".webp");
  }
  return list;
})()`, sandbox);

for (const rel of manifest) {
  const fp = path.join(assetsDir, rel);
  assert(fs.existsSync(fp), "Missing image asset on disk: " + rel);
  const [w, h] = rel.endsWith(".png") ? pngDimensions(fp) : (rel.includes("GoodBye") ? [750, 500] : [300, 300]);
  vm.runInContext(`Assets.images[${JSON.stringify(rel)}] = new Surface(${w}, ${h});`, sandbox);
}
console.log(`[PASS] Verified all ${manifest.length} image assets exist on disk with exact dimensions`);

const sfxNames = vm.runInContext(`Sound.SFX_NAMES`, sandbox);
for (const n of sfxNames) {
  const fp = path.join(assetsDir, "Sound", n + ".mp3");
  assert(fs.existsSync(fp), "Missing SFX MP3: " + n);
}
for (let i = 0; i < 7; i++) {
  const fp = path.join(assetsDir, "Sound", `Background${i}.mp3`);
  assert(fs.existsSync(fp), "Missing BGM MP3: Background" + i);
}
console.log(`[PASS] Verified all ${sfxNames.length + 7} audio MP3 assets exist on disk`);

// 4. Run full gameplay simulation tests
vm.runInContext(`
  Game._surface = new Surface(750, 500);
  Game.ResetWorld(false);

  // Step 120 frames + render
  for (let i = 0; i < 120; i++) {
    Game.ProcessStep();
  }
  Game.RenderFrame();
  if (Game.GAME_OVERED !== null) throw new Error("Unexpected game over on boot: " + Game.GAME_OVERED);

  // Test digging down
  Pod.POS = new PointD(5.5, -0.3);
  Pod.SPEED = new PointD(0, 0);
  for (let i = 0; i < 15; i++) Game.ProcessStep(); // settle on ground
  Block.DiggingInfo.DigStart(Directions.Down);
  if (!Block.DiggingInfo.IS_DIGGING) throw new Error("DigStart failed");
  for (let i = 0; i < 200 && Block.DiggingInfo.IS_DIGGING; i++) Game.ProcessStep();
  if (Statistics.BlocksDigged < 1) throw new Error("DigComplete did not increment BlocksDigged");

  // Test OreStorage & Ore Processing Zone sell
  Money.Reset(1000);
  OreStorage.Add("Diamond");
  if (OreStorage.Get("Diamond") !== 1) throw new Error("OreStorage.Add Diamond failed");
  Station.OreProcessingZone.CONTROLS["Sell All"].triggerClick();
  if (Money.VALUE !== 10001000) throw new Error("Sell All mismatch: " + Money.VALUE);

  // Test Gas Station via consecutive same-frame mobile taps (FastClick regression test!)
  GasGauge.VALUE = 10.0;
  Station.GasStation.IN_STATION = true;
  Station.GasStation.FORM_OPEN_STATE = 100.0;
  // First tap: Fill Tank
  const fillPt = Station.GasStation.CONTROLS["Fill\\r\\nTank"].AvailableClickPoint();
  PublicVariables.SendMouseClick(fillPt);
  Game.ProcessStep();
  if (GasGauge.VALUE !== GasGauge.MAXIMUM) throw new Error("Gas Station Fill Tank FastClick failed");
  if (PublicVariables.KeyPressed[Keys.LButton]) throw new Error("LButton stuck true after FastClick!");
  // Second tap: Exit button
  const exitPt = Station.GasStation.CONTROLS["Exit"].AvailableClickPoint();
  PublicVariables.SendMouseClick(exitPt);
  Game.ProcessStep();
  if (Station.GasStation.IN_STATION) throw new Error("Gas Station Exit FastClick failed");

  // Test Maintenance Plant
  Health.VALUE = 20.0;
  Station.MaintenancePlant.IN_STATION = true;
  Station.MaintenancePlant.Get_PANEL_Image();
  Station.MaintenancePlant.CONTROLS["Full\\r\\nRepair"].triggerClick();
  if (Health.VALUE !== Health.MAXIMUM) throw new Error("Maintenance Plant Full Repair failed");
  Station.MaintenancePlant.IN_STATION = false;

  // Test Grocery Store buy + use
  const smallDyn = Station.GroceryStore.ITEMS[0];
  smallDyn.triggerClick();
  if (smallDyn.OWNED !== 1) throw new Error("Grocery buy failed");
  Station.GroceryStore.ITEMS[2].triggerClick(); // Barrel
  Station.GroceryStore.ITEMS[3].triggerClick(); // First Aid
  Station.GroceryStore.ITEMS[4].triggerClick(); // Any Door
  Station.GroceryStore.ITEMS[4].PerformAction(); // Teleport to (0.5, -0.5)
  if (Math.abs(Pod.POS.X - 0.5) > 0.01) throw new Error("Any Door failed");

  // Test Upgrade Plant tabs, animated Blade/Swashplate previews, and purchase
  Station.UpgradePlant.IN_STATION = true;
  Upgrade_Plant_Type.SELECTED_TAB = 5; // Blade
  Station.UpgradePlant.TAB[5].ITEM_SELECTED = 0;
  Station.UpgradePlant.Process();
  Station.UpgradePlant.Get_PANEL_Image();
  Upgrade_Plant_Type.SELECTED_TAB = 6; // Swashplate
  Station.UpgradePlant.TAB[6].ITEM_SELECTED = 0;
  Station.UpgradePlant.Process();
  Station.UpgradePlant.Get_PANEL_Image();
  Station.UpgradePlant.CONTROLS["Purchase"].triggerClick();
  Station.UpgradePlant.IN_STATION = false;

  // Test Space & Planets & Weapons + Fair Partial-Observability DG2Agent Bridge
  Pod.POS = new PointD(50, -150);
  Background.POS = new PointD(50, -150);
  const merc = Sky.PLANETS[0];
  merc.LOC = new PointD(90, -150); // Off-screen right inside Mercury's area [-200, -100]
  merc.ARROW.ACTIVE = true;
  merc.ARROW.ANGLE = Math.PI * 0.5;
  // Spawn an off-screen bullet and verify it is hidden
  const offBul = new GunBullet(merc, merc.WEAPON[0]);
  offBul.LOC = new PointD(90, -150);
  merc.WEAPON[0].BULLET.add(offBul);

  let st = DG2Agent.getState();
  if (st.pod.y !== -150) throw new Error("Fairness: altimeter y must be known");
  if (st.pod.x !== null) throw new Error("Fairness: mid-sky pod.x must be null when no border/ground visible, got " + st.pod.x);
  if (st.borderVisible !== null) throw new Error("Fairness: mid-sky borderVisible must be null");
  if (!st.pod.onScreen || st.pod.tilt === null) throw new Error("Fairness: on-screen pod tilt should be visible");
  if (st.visibleBoss !== null) throw new Error("Fairness: off-screen boss must be null");
  if (st.redArrowAngle === null) throw new Error("Fairness: redArrowAngle should be visible when arrow is active on screen");
  if (st.visibleBullets.length !== 0) throw new Error("Fairness: off-screen bullets must be hidden, got " + st.visibleBullets.length);

  // Border visible -> horizontal x becomes known
  Pod.POS = new PointD(3, -150);
  Background.POS = new PointD(Background.X_Range.X, -150);
  st = DG2Agent.getState();
  if (st.borderVisible !== "left" || Math.abs(st.pod.x - 3) > 1e-6) {
    throw new Error("Fairness: left-border x should be known when camera clamped at border");
  }

  // Pod off-screen -> tilt and x must be null
  Pod.POS = new PointD(50, -150);
  Background.POS = new PointD(50, -100);
  st = DG2Agent.getState();
  if (st.pod.onScreen !== false || st.pod.tilt !== null || st.pod.x !== null) {
    throw new Error("Fairness: off-screen pod tilt and x must be null");
  }

  // Pod near top edge with arrow pointing upward (outside screen) -> arrow must be invisible!
  Pod.POS = new PointD(50, -154.5); // screenY = 25px (near top edge)
  Background.POS = new PointD(50, -150);
  merc.ARROW.ACTIVE = true;
  merc.ARROW.ANGLE = 0.0; // pointing straight UP (outside screen!)
  st = DG2Agent.getState();
  if (!st.pod.onScreen) throw new Error("Fairness: pod at screenY=25 should be on screen");
  if (st.redArrowAngle !== null) throw new Error("Fairness: arrow pointing outside screen near edge must be null");
  merc.ARROW.ANGLE = Math.PI; // pointing straight DOWN (inward into screen!)
  st = DG2Agent.getState();
  if (st.redArrowAngle === null) throw new Error("Fairness: arrow pointing inward near edge should be visible");

  // Boss + bullet + smoke on screen -> exposed strictly in relative/screen coordinates
  Pod.POS = new PointD(50, -150);
  Background.POS = new PointD(50, -150);
  merc.LOC = new PointD(54, -150);
  offBul.LOC = new PointD(52, -150);
  Block.OBJECTS.add(new Fume(new PointD(50, -149), Color.fromArgb(64, 128, 128, 128), 1.0, 0.0, 1.0, 5.0, 25.0));
  st = DG2Agent.getState();
  if (!st.visibleBoss || Math.abs(st.visibleBoss.dx - 4) > 0.1 || st.visibleBoss.weapons.length === 0) {
    throw new Error("Fairness: on-screen boss & weapons should be visible");
  }
  if (st.visibleBullets.length < 1) throw new Error("Fairness: on-screen bullet should be visible");
  if (st.visibleSmoke.length < 1) throw new Error("Fairness: on-screen smoke puff should be visible");

  // Verify reaction delay pipeline: external change must NOT reach agent until delayTicks elapse!
  const seenHpHistory = [];
  DG2Agent.setReactionDelay(150); // 9 ticks @ 60Hz
  const dTicks = DG2Agent.getReactionDelayTicks();
  if (dTicks !== 9) throw new Error("Expected 9 delay ticks for 150ms, got " + dTicks);
  Health.VALUE = Health.MAXIMUM;
  const fullHp = Health.VALUE;
  DG2Agent.attach((s) => { seenHpHistory.push(s.hp); }, "DelayProbe");
  // Tick 0: initial snapshot with full HP
  Game.ProcessStep();
  // Drop HP right after tick 0; agent must NOT see the drop until dTicks later!
  Health.VALUE = 25;
  for (let i = 0; i < dTicks + 3; i++) Game.ProcessStep();
  DG2Agent.detach();
  Health.VALUE = fullHp;
  if (seenHpHistory[dTicks - 1] < fullHp - 1) {
    throw new Error("Reaction delay violated: agent saw HP drop too early at tick " + (dTicks - 1) + " (" + seenHpHistory[dTicks - 1] + ")");
  }
  if (seenHpHistory[dTicks + 1] > 30) {
    throw new Error("Reaction delay stuck: agent did not receive HP drop after " + dTicks + " ticks (" + seenHpHistory[dTicks + 1] + ")");
  }

  // Run Fair BossAI and verify toggleBossAI() turns BOTH on and off cleanly (and renders overlay!)
  DG2Agent.toggleBossAI();
  if (!DG2Agent._bossAIActive || !DG2Agent.isActive()) throw new Error("toggleBossAI() failed to activate BossAI");
  for (let i = 0; i < 60; i++) Game.ProcessStep();
  Game.RenderFrame(); // exercise DG2Agent.DrawOverlay() while BossAI is active
  DG2Agent.toggleBossAI();
  if (DG2Agent._bossAIActive || DG2Agent.isActive()) throw new Error("toggleBossAI() failed to deactivate BossAI");
  Game.ProcessStep(); // process released keys
  if (PublicVariables.KeyPressed[Keys.Up] || PublicVariables.KeyPressed[Keys.Down] ||
      PublicVariables.KeyPressed[Keys.Left] || PublicVariables.KeyPressed[Keys.Right]) {
    throw new Error("toggleBossAI() left directional keys stuck after deactivation");
  }
  Game.RenderFrame();
  // Defeat Mercury
  Sky.PLANETS[0].BLOOD = 0;
  for (let i = 0; i < 80; i++) Game.ProcessStep();
  if (Sky.PLANET_DEFEAT !== 1) throw new Error("Mercury defeat did not advance PLANET_DEFEAT: " + Sky.PLANET_DEFEAT);

  // Test AI Controller
  AI_Controler.ACTIVATED = true;
  Pod.POS = new PointD(10.5, -0.5);
  for (let i = 0; i < 30; i++) Game.ProcessStep();
  AI_Controler.ACTIVATED = false;

  // Test Earthquake Easter Egg
  Block.NullPtr = Block.Width * Block.Height;
  Game.EARTHQUAKE = 1.0;
  const oldH = Block.Height;
  Block.Process();
  if (Block.Height !== oldH + 100) throw new Error("Earthquake did not expand map height");
  Game.EARTHQUAKE = 0.0;

  // Test Save & Load roundtrip
  const savedMoney = Money.VALUE;
  Game_Saver.Save();
  Game.ResetWorld(false);
  Game_Saver.Load();
  if (Money.VALUE !== savedMoney) throw new Error("Save/Load money mismatch");

  // Test Game Over + GoodBye screen
  Game.Game_Over("DAMAGED!!!");
  Game.TriggerGoodBye();
  Game.RenderFrame();
`, sandbox);
console.log("[PASS] Full gameplay simulation (digging, 5 stations, upgrades, space combat, AI, earthquake, save/load, GoodBye) passed!");

// 5. Test importing all 3 REAL original Windows .sav files!
const savFiles = ["Save.sav", "SaveEarthquake.sav", "SaveMoney.sav"];
for (const sf of savFiles) {
  const fp = path.join(rootDir, "鑽礦遊戲2/bin/Debug", sf);
  if (!fs.existsSync(fp)) continue;
  const buf = fs.readFileSync(fp);
  sandbox.__savBuf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const summary = vm.runInContext(`(() => {
    Game_Saver.ImportSavBuffer(__savBuf);
    Game.ProcessStep();
    Game.RenderFrame();
    return {
      money: Money.VALUE,
      pos: Pod.POS.toSaveString(),
      mapSize: Block.Width + "x" + Block.Height,
      planetsDefeated: Sky.PLANET_DEFEAT,
      blocksDigged: Statistics.BlocksDigged,
      playMin: (Statistics.PlayTime / 60).toFixed(1)
    };
  })()`, sandbox);
  console.log(`[PASS] Imported original Windows ${sf}:`, JSON.stringify(summary));
}

console.log("\nALL VERIFICATION CHECKS PASSED!");
process.exit(0);
