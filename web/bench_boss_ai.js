#!/usr/bin/env node
// Headless live physics benchmark: runs BossAI through DG2Agent against all 9 planets from SaveBoss.sav!
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const webDir = __dirname;
class MockCanvas {
  constructor(w = 100, h = 100) { this.width = w; this.height = h; this._ctx = new MockCtx(this); }
  getContext() { return this._ctx; }
}
class MockCtx {
  constructor(c) { this.canvas = c; }
  save(){} restore(){} translate(){} rotate(){} scale(){} beginPath(){} rect(){} clip(){}
  moveTo(){} lineTo(){} stroke(){} arc(){} fill(){} fillRect(){} clearRect(){} fillText(){} drawImage(){}
  measureText(s) { return { width: String(s).length * 9 }; }
  createLinearGradient() { return { addColorStop(){} }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  putImageData(){}
}

function runTrial(seedLabel) {
  const sandbox = {
    console, Math, Date, Number, String, Array, Object, Set, Map,
    Int32Array, Float64Array, Uint8Array, Uint8ClampedArray,
    Promise, TextEncoder, TextDecoder, URLSearchParams,
    performance: { now: () => 0 }, setTimeout, clearTimeout,
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    document: { readyState: "complete", createElement: () => new MockCanvas(), getElementById: () => null, body: { appendChild(){}, removeChild(){} }, addEventListener(){} },
    window: { location: { search: "" }, addEventListener(){}, confirm: () => true },
    navigator: { clipboard: { writeText: () => Promise.resolve() } },
    localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
    Audio: class { play(){ return Promise.resolve(); } pause(){} },
    fetch: () => Promise.reject(new Error("offline")),
    Blob: class {}, URL: { createObjectURL: () => "", revokeObjectURL(){} }
  };
  vm.createContext(sandbox);

  const srcFiles = [
    "01-utils.js", "02-gfx.js", "03-sound.js", "04-types.js",
    "05-core.js", "06-world.js", "07-stations.js", "08-sky.js",
    "09-game.js", "10-boss-ai.js"
  ];
  for (const f of srcFiles) {
    vm.runInContext(fs.readFileSync(path.join(webDir, "src", f), "utf8"), sandbox, { filename: f });
  }
  const manifest = vm.runInContext(`(() => {
    const list = Assets.MANIFEST.slice();
    for (const cat of ["Engine","Drill","Tank","Shield","Cargo"])
      for (let lv = 0; lv < 9; lv++) list.push("Picture/Station/Upgrade Plant/" + cat + "/LV" + lv + ".webp");
    return list;
  })()`, sandbox);
  for (const rel of manifest) {
    const [w, h] = rel.includes("Numbers") ? [200, 50] : rel.includes("Panel.png") ? [700, 450] : rel.includes("Block/") ? [50, 50] : [100, 100];
    vm.runInContext(`Assets.images[${JSON.stringify(rel)}] = new Surface(${w}, ${h});`, sandbox);
  }

  const savBuf = fs.readFileSync(path.join(webDir, "SaveBoss.sav"));
  sandbox.__sav = savBuf.buffer.slice(savBuf.byteOffset, savBuf.byteOffset + savBuf.byteLength);

  return vm.runInContext(`(() => {
    Game._surface = new Surface(750, 500);
    Game_Saver.ImportSavBuffer(__sav);
    DG2Agent.startBossAI();

    const maxTicks = 60 * 600; // up to 10 min simulated time
    let prevDefeated = 0;
    let lastKillTick = 0;
    let minHp = Health.VALUE;
    const log = [];

    for (let tick = 1; tick <= maxTicks; tick++) {
      PublicVariables.ProcessTime = tick * (1000 / 60);
      Game.ProcessStep();
      if (Health.VALUE < minHp) minHp = Health.VALUE;

      if (Sky.PLANET_DEFEAT > prevDefeated) {
        const names = ["Mercury","Venus","Earth","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"];
        const name = names[Sky.PLANET_DEFEAT - 1] || ("Planet#" + Sky.PLANET_DEFEAT);
        log.push({
          boss: name,
          sec: +((tick - lastKillTick) / 60).toFixed(1),
          totalSec: +(tick / 60).toFixed(1),
          rams: BossAI.rams,
          firstAids: BossAI.firstAidsUsed,
          barrels: BossAI.barrelsUsed,
          hp: +Health.VALUE.toFixed(0),
          minHp: +minHp.toFixed(0),
          fuel: +GasGauge.VALUE.toFixed(0)
        });
        prevDefeated = Sky.PLANET_DEFEAT;
        lastKillTick = tick;
        minHp = Health.VALUE;
      }

      if (Game.GAME_OVERED !== null) {
        return {
          won: false,
          reason: Game.GAME_OVERED,
          atTick: tick,
          bossNow: Sky.PLANETS[0] ? Sky.PLANETS[0].TEXT + " (" + Sky.PLANETS[0].BLOOD.toFixed(0) + "/" + Sky.PLANETS[0].MAX_BLOOD + ")" : "none",
          podPos: Pod.POS.toSaveString(),
          firstAidsLeft: Station.GroceryStore.ITEMS[3].OWNED,
          barrelsLeft: Station.GroceryStore.ITEMS[2].OWNED,
          log
        };
      }
      if (Sky.PLANETS.length === 0) {
        return {
          won: true,
          totalSec: +(tick / 60).toFixed(1),
          rams: BossAI.rams,
          firstAidsUsed: BossAI.firstAidsUsed,
          barrelsUsed: BossAI.barrelsUsed,
          money: Money.VALUE,
          log
        };
      }
    }
    return {
      won: false,
      reason: "TIMEOUT",
      bossNow: Sky.PLANETS[0] ? Sky.PLANETS[0].TEXT + " (" + Sky.PLANETS[0].BLOOD.toFixed(0) + "/" + Sky.PLANETS[0].MAX_BLOOD + ")" : "none",
      podPos: Pod.POS.toSaveString(),
      phase: BossAI.phase,
      log
    };
  })()`, sandbox);
}

const trials = parseInt(process.argv[2] || "3", 10);
let wins = 0;
for (let t = 1; t <= trials; t++) {
  const res = runTrial(t);
  if (res.won) wins++;
  console.log(`\n=== Trial ${t}: ${res.won ? "VICTORY!" : "FAILED (" + res.reason + ")"} ===`);
  for (const row of res.log) {
    console.log(`  ${row.boss.padEnd(8)} | +${String(row.sec).padStart(5)}s (t=${String(row.totalSec).padStart(5)}s) | rams=${String(row.rams).padStart(2)} | 1stAid=${String(row.firstAids).padStart(2)} | Barrel=${row.barrels} | HP=${row.hp} (min ${row.minHp}) | Fuel=${row.fuel}`);
  }
  if (!res.won) {
    console.log("  Stopped at:", res.bossNow, "pos:", res.podPos, "phase:", res.phase || "", "1stAidLeft:", res.firstAidsLeft, "barrelsLeft:", res.barrelsLeft);
  } else {
    console.log(`  ALL 9 BOSSES DEFEATED in ${res.totalSec}s! Total rams=${res.rams}, FirstAids=${res.firstAidsUsed}, Barrels=${res.barrelsUsed}, Money=$${res.money.toLocaleString()}`);
  }
}
console.log(`\nSummary: ${wins}/${trials} full 9-boss victories`);
process.exit(wins === trials ? 0 : 1);
