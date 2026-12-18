// ============================================================================
// 10-boss-ai.js: Fair Partial-Observability Agent Bridge (DG2Agent)
//                + Fair Human-Vision Boss-Slaying AI (BossAI)
//
// Fairness Contract enforced inside DG2Agent.getState():
//  - Boss position & weapon angles: ONLY exposed when on screen (750x500),
//    and only as screen/relative offsets (no hidden world coords or target).
//  - Off-screen boss direction: ONLY via the red arrow (redArrowAngle) when
//    the planet's Arrow is actually active and visible.
//  - Bullets: ONLY bullets currently inside the 750x500 viewport.
//  - Pod tilt: ONLY exposed when the Pod is inside the 750x500 viewport.
//  - Pod position in the sky: ONLY height (y, from the Altimeter) is always
//    known; horizontal x is NULL unless the left/right border is on screen
//    (camera clamped at border) or ground/surface landmarks are on screen.
//  - Ground-truth vx, vy, rpm, boss.area, off-screen HP are NOT exposed.
// ============================================================================

const DG2Agent = {
  _agentFn: null,
  _agentName: null,
  _held: { Up: false, Down: false, Left: false, Right: false, ShiftKey: false, ControlKey: false },
  _tapPulse: {},
  _bossAIActive: false,
  _onStatusChange: null,

  // ---- Screen-Space Visibility Helpers ----
  _toScreen(worldX, worldY) {
    const sx = Background.Size.Width * 0.5 + (worldX - Background.POS.X) * Block.Size.Width;
    const sy = Background.Size.Height * 0.5 + (worldY - Background.POS.Y) * Block.Size.Height;
    return { x: sx, y: sy };
  },

  _isOnScreen(worldX, worldY, marginPx = 0) {
    const p = DG2Agent._toScreen(worldX, worldY);
    return p.x >= -marginPx && p.x <= Background.Size.Width + marginPx &&
           p.y >= -marginPx && p.y <= Background.Size.Height + marginPx;
  },

  // ---- Strict Fair Partial-Observability State ----
  getState() {
    const W = Background.Size.Width;
    const H = Background.Size.Height;
    const halfWBlk = (W * 0.5) / Block.Size.Width;   // 7.5 blocks
    const halfHBlk = (H * 0.5) / Block.Size.Height;  // 5.0 blocks
    const camX = Background.POS.X;
    const camY = Background.POS.Y;

    const podScreen = DG2Agent._toScreen(Pod.POS.X, Pod.POS.Y);
    const podOnScreen = podScreen.x >= -20 && podScreen.x <= W + 20 &&
                        podScreen.y >= -20 && podScreen.y <= H + 20;

    // Border is visible when camera is clamped at left (7.5) or right (Width - 7.5) edge
    const xRange = Background.X_Range;
    let borderVisible = null;
    if (camX <= xRange.X + 1e-4) borderVisible = "left";
    else if (camX >= xRange.Y - 1e-4) borderVisible = "right";

    // Surface/underground terrain is visible when y=0 (or below) is in viewport
    const groundVisible = (camY + halfHBlk) >= -0.5;

    // Horizontal x is ONLY observable when near ground/blocks OR when border is in screen (and pod is in screen)
    const canKnowX = podOnScreen && (groundVisible || borderVisible !== null);

    // Gray sky ceiling is visible if top of viewport reaches Sky.MaxHeight
    const ceilingVisible = (camY - halfHBlk) <= Sky.MaxHeight;
    const ceilingScreenY = ceilingVisible ? DG2Agent._toScreen(camX, Sky.MaxHeight).y : null;
    const ceilingRelY = (ceilingVisible && podOnScreen) ? (Sky.MaxHeight - Pod.POS.Y) : null;

    // Red arrow + on-screen boss/weapons/bullets (strictly what is rendered on screen!)
    let redArrowAngle = null;
    let visibleBoss = null;
    const visibleBullets = [];

    for (const planet of Sky.PLANETS) {
      if (planet.ARROW && planet.ARROW._ACTIVE) {
        const aloc = Pod.POS.add(planet.ARROW.GetLOC());
        if (DG2Agent._isOnScreen(aloc.X, aloc.Y, 20)) {
          redArrowAngle = planet.ARROW.ANGLE;
        }
      }
      const bloc = planet.Reveal_GetLOC();
      const bossMarginPx = planet.RADIUS * Block.Size.Width;
      if (DG2Agent._isOnScreen(bloc.X, bloc.Y, bossMarginPx)) {
        const bscr = DG2Agent._toScreen(bloc.X, bloc.Y);
        const visibleWeapons = [];
        for (const w of planet.WEAPON) {
          const wloc = w.Reveal_GetLOC();
          if (DG2Agent._isOnScreen(wloc.X, wloc.Y, 15)) {
            const wscr = DG2Agent._toScreen(wloc.X, wloc.Y);
            visibleWeapons.push({
              dx: podOnScreen ? (wscr.x - podScreen.x) / Block.Size.Width : null,
              dy: podOnScreen ? (wscr.y - podScreen.y) / Block.Size.Height : null,
              screenX: wscr.x,
              screenY: wscr.y,
              angle: w.ANGLE,
              type: w.WEAPON_TYPE
            });
          }
        }
        // Health bar is only visible on screen while BLOOD_TIME > 0 && BLOOD > 0
        const hpBarVisible = planet.BLOOD_TIME > 0.0 && planet.BLOOD > 0.0;
        visibleBoss = {
          name: planet.TEXT,
          dx: podOnScreen ? (bscr.x - podScreen.x) / Block.Size.Width : null,
          dy: podOnScreen ? (bscr.y - podScreen.y) / Block.Size.Height : null,
          screenX: bscr.x,
          screenY: bscr.y,
          radius: planet.RADIUS,
          hp: hpBarVisible ? planet.BLOOD : null,
          maxHp: hpBarVisible ? planet.MAX_BLOOD : null,
          dead: planet.DEAD,
          weapons: visibleWeapons
        };
      }

      // Only bullets currently inside the 750x500 screen!
      for (const w of planet.WEAPON) {
        if (!w.BULLET) continue;
        for (const b of w.BULLET) {
          if (b.DISPOSED) continue;
          const loc = b.GetLOC();
          if (!DG2Agent._isOnScreen(loc.X, loc.Y, 10)) continue;
          const scr = DG2Agent._toScreen(loc.X, loc.Y);
          visibleBullets.push({
            dx: podOnScreen ? (scr.x - podScreen.x) / Block.Size.Width : null,
            dy: podOnScreen ? (scr.y - podScreen.y) / Block.Size.Height : null,
            screenX: scr.x,
            screenY: scr.y,
            angle: b.GetSpeed(1.0).angle(),
            type: b.PARENT ? b.PARENT.WEAPON_TYPE : WeaponType.Gun
          });
        }
      }
    }

    // Visible smoke puffs (Fume) currently inside the 750x500 screen (fair optical-flow cue!)
    const visibleSmoke = [];
    if (Block.OBJECTS) {
      for (const obj of Block.OBJECTS) {
        if (obj.DISPOSED || !(obj instanceof Fume) || obj.GRADIENT <= 0.05) continue;
        if (!DG2Agent._isOnScreen(obj.LOC.X, obj.LOC.Y, obj.RADIUS)) continue;
        const scr = DG2Agent._toScreen(obj.LOC.X, obj.LOC.Y);
        visibleSmoke.push({
          dx: podOnScreen ? (scr.x - podScreen.x) / Block.Size.Width : null,
          dy: podOnScreen ? (scr.y - podScreen.y) / Block.Size.Height : null,
          screenX: scr.x,
          screenY: scr.y,
          radius: obj.RADIUS,
          alpha: obj.GRADIENT
        });
      }
    }

    // Visible surface stations (only when their exterior is on screen)
    const visibleStations = [];
    if (groundVisible) {
      for (const s of Station.STATIONS) {
        if (DG2Agent._isOnScreen(s.LOCATION + 2, -1, 180)) {
          visibleStations.push({ x: s.LOCATION, inStation: s.GetInStation() });
        }
      }
    }

    // Currently open station UI (only what is visible on screen when inside a station)
    let openStation = null;
    if (Station.MaintenancePlant && Station.MaintenancePlant.GetInStation()) {
      openStation = { name: "MaintenancePlant" };
    } else if (Station.GroceryStore && Station.GroceryStore.GetInStation()) {
      openStation = {
        name: "GroceryStore",
        scrollBasis: Grocery_Store_Type.SCROLL_BASIS,
        firstAidPrice: Station.GroceryStore.ITEMS[3].PRICE
      };
    } else if (Station.STATIONS.length > 0 && Station.AnyOpen()) {
      openStation = { name: "Other" };
    }

    const items = {};
    if (Station.GroceryStore && Station.GroceryStore.ITEMS) {
      for (const it of Station.GroceryStore.ITEMS) items[it.TEXT] = it.OWNED;
    }

    return {
      time: Game.TIME,
      gameOver: Game.GAME_OVERED,
      paused: Background.PAUSED,
      inStation: openStation !== null,
      openStation,
      money: Money.VALUE,
      fuel: GasGauge.VALUE,
      maxFuel: GasGauge.MAXIMUM,
      hp: Health.VALUE,
      maxHp: Health.MAXIMUM,
      pod: {
        y: Pod.POS.Y,                              // Always known via Altimeter HUD
        x: canKnowX ? Pod.POS.X : null,            // ONLY known near ground or when border is in screen!
        onScreen: podOnScreen,
        screenX: podOnScreen ? podScreen.x : null,
        screenY: podOnScreen ? podScreen.y : null,
        tilt: podOnScreen ? Pod.GetTilt() : null,  // ONLY known when Pod is on screen!
        onGround: Pod.ON_GROUND,
        isDigging: Block.DiggingInfo.IS_DIGGING
      },
      borderVisible,
      groundVisible,
      ceilingVisible,
      ceilingScreenY,
      ceilingRelY,
      redArrowAngle,
      visibleBoss,
      visibleBullets,
      visibleSmoke,
      visibleStations,
      items: {
        smallDyn: items["Small Dynamic"] || 0,
        bigDyn: items["Big Dynamic"] || 0,
        barrel: items["Barrel"] || 0,
        firstAid: items["First Aid"] || 0,
        anyDoor: items["Any Door"] || 0
      },
      sky: {
        planetsDefeated: Sky.PLANET_DEFEAT
      }
    };
  },

  // ---- Control Bridge Interface ----
  _injectKey(key, pressed) {
    PublicVariables.KEYEVENT.push({
      KeyCode: key,
      IsKeyDown: !!pressed,
      Time: PublicVariables.ProcessTime - 1
    });
  },

  setControl(ctrl) {
    const map = [
      ["up", Keys.Up],
      ["down", Keys.Down],
      ["left", Keys.Left],
      ["right", Keys.Right],
      ["shift", Keys.ShiftKey],
      ["ctrl", Keys.ControlKey]
    ];
    for (const [prop, key] of map) {
      if (ctrl[prop] === undefined) continue;
      const want = !!ctrl[prop];
      if (DG2Agent._held[key] !== want) {
        DG2Agent._held[key] = want;
        DG2Agent._injectKey(key, want);
      }
    }
  },

  tapKey(key) {
    if (DG2Agent._tapPulse[key] > 0) return false;
    DG2Agent._injectKey(key, true);
    DG2Agent._tapPulse[key] = 1;
    return true;
  },

  useFirstAid() { return DG2Agent.tapKey(Keys.D4); },
  useBarrel() { return DG2Agent.tapKey(Keys.D3); },
  useAnyDoor() { return DG2Agent.tapKey(Keys.D5); },
  exitStation() { return DG2Agent.tapKey(Keys.Escape); },

  clickStationControl(stationObj, controlName) {
    if (!stationObj || !stationObj.CONTROLS[controlName]) return false;
    const pt = stationObj.CONTROLS[controlName].AvailableClickPoint();
    PublicVariables.SendMouseClick(pt);
    return true;
  },

  clickOpenStationButton(controlName) {
    for (const s of Station.STATIONS) {
      if (s.GetInStation()) return DG2Agent.clickStationControl(s, controlName);
    }
    return false;
  },

  releaseAll() {
    for (const k of Object.keys(DG2Agent._held)) {
      if (DG2Agent._held[k]) {
        DG2Agent._held[k] = false;
        DG2Agent._injectKey(k, false);
      }
    }
    for (const k of Object.keys(DG2Agent._tapPulse)) {
      if (DG2Agent._tapPulse[k] > 0) {
        DG2Agent._tapPulse[k] = 0;
        DG2Agent._injectKey(k, false);
      }
    }
  },

  // ---- Agent Lifecycle ----
  attach(agentFn, name = "CustomAgent") {
    DG2Agent.detach();
    DG2Agent._agentFn = agentFn;
    DG2Agent._agentName = name;
    if (DG2Agent._onStatusChange) DG2Agent._onStatusChange();
  },

  detach() {
    DG2Agent.releaseAll();
    DG2Agent._agentFn = null;
    DG2Agent._agentName = null;
    DG2Agent._bossAIActive = false;
    if (DG2Agent._onStatusChange) DG2Agent._onStatusChange();
  },

  isActive() { return DG2Agent._agentFn !== null; },

  startBossAI() {
    BossAI.reset();
    DG2Agent.attach((state, api) => BossAI.step(state, api), "BossAI");
    DG2Agent._bossAIActive = true;
    if (DG2Agent._onStatusChange) DG2Agent._onStatusChange();
    Win8Message.Add("Fair Boss AI Activated", Color.fromArgb(128, 0, 180, 255));
  },

  stopBossAI() {
    if (!DG2Agent._bossAIActive) return;
    DG2Agent.detach();
    Win8Message.Add("Fair Boss AI Deactivated", Color.fromArgb(128, 128, 128, 128));
  },

  toggleBossAI() {
    if (DG2Agent._bossAIActive) DG2Agent.stopBossAI();
    else DG2Agent.startBossAI();
  },

  Process() {
    if (PublicVariables.KeyDownNow[Keys.K]) {
      DG2Agent.toggleBossAI();
    }
    for (const k of Object.keys(DG2Agent._tapPulse)) {
      if (DG2Agent._tapPulse[k] > 0) {
        DG2Agent._tapPulse[k]--;
        if (DG2Agent._tapPulse[k] === 0) DG2Agent._injectKey(k, false);
      }
    }
    if (!DG2Agent._agentFn) return;
    if (Game.GAME_OVERED !== null) {
      DG2Agent.releaseAll();
      return;
    }
    const state = DG2Agent.getState();
    DG2Agent._agentFn(state, DG2Agent);
    PublicVariables.Preprocess_KeyMouseEvents();
  }
};

// ============================================================================
// Fair Human-Vision Boss-Slaying AI (uses ONLY DG2Agent.getState()!)
// Never reads Pod.POS.X, Pod.SPEED, Propel.RPM, or Sky.PLANETS directly!
// Instead, it runs an internal state estimator (observer) purely from:
//  - Altimeter y -> exact estVy
//  - Own throttle/steering history -> estRpm, estTilt (snapped to state.pod.tilt
//    whenever pod is on screen!), estVx (snapped via border/ground x or boss
//    optical flow whenever visible!)
//  - Red Arrow appearance -> infers estAreaBot; Gray ceiling -> infers estAreaTop
//  - On-screen boss (dx, dy) & visible bullets -> guided dead-center piledriver!
// ============================================================================
const BossAI = {
  phase: "IDLE",
  rams: 0,
  firstAidsUsed: 0,
  barrelsUsed: 0,
  resupplies: 0,

  // Internal state estimator (pure dead-reckoning + fair observations)
  prevY: null,
  prevX: null,
  prevVy: 0.0,
  prevBossDx: null,
  prevBossDy: null,
  offZoneOnScreenTicks: 0,
  offScreenTicks: 0,
  estVx: 0.0,
  estVy: 0.0,
  estTilt: 0.0,
  estRpm: 0.0,
  lastCmd: { up: false, down: false, left: false, right: false },

  // Inferred boss arena & combat memory
  inZoneMemory: false,
  lastArrowAngle: null,
  estAreaBot: null,
  estAreaTop: null,
  maxClearedY: 0.0,
  lastDefeatedCount: 0,
  lastSeenBossHp: null,
  lastSeenBossName: null,
  sawBossDeadTicks: 0,
  breakoutTicks: 0,
  breakoutDir: 1,
  climbZigTimer: 0,
  climbZigDir: 1,
  resupplyStage: null, // null | "WARP" | "REPAIR" | "SHOP"
  shopCooldown: 0,
  victoryShown: false,

  reset() {
    BossAI.phase = "CLIMB";
    BossAI.rams = 0;
    BossAI.firstAidsUsed = 0;
    BossAI.barrelsUsed = 0;
    BossAI.resupplies = 0;
    BossAI.prevY = null;
    BossAI.prevX = null;
    BossAI.prevVy = 0.0;
    BossAI.prevBossDx = null;
    BossAI.prevBossDy = null;
    BossAI.offZoneOnScreenTicks = 0;
    BossAI.offScreenTicks = 0;
    BossAI.estVx = 0.0;
    BossAI.estVy = 0.0;
    BossAI.estTilt = 0.0;
    BossAI.estRpm = 0.0;
    BossAI.lastCmd = { up: false, down: false, left: false, right: false };
    BossAI.inZoneMemory = false;
    BossAI.lastArrowAngle = null;
    BossAI.estAreaBot = null;
    BossAI.estAreaTop = null;
    BossAI.maxClearedY = 0.0;
    BossAI.lastDefeatedCount = 0;
    BossAI.lastSeenBossHp = null;
    BossAI.lastSeenBossName = null;
    BossAI.sawBossDeadTicks = 0;
    BossAI.breakoutTicks = 0;
    BossAI.breakoutDir = 1;
    BossAI.climbZigTimer = 0;
    BossAI.climbZigDir = 1;
    BossAI.resupplyStage = null;
    BossAI.shopCooldown = 0;
    BossAI.victoryShown = false;
  },

  _shortestAngleDiff(current, target) {
    return M.mod(target - current + Math.PI, 2.0 * Math.PI) - Math.PI;
  },

  // Fair smoke-trail optical flow: very fresh on-screen Fume puffs (0.03s..0.12s old)
  // drift nearly straight up (~1 blk/s), so -dx / ageSec gives instantaneous horizontal velocity!
  _estimateSmokeVx(state) {
    if (!state.visibleSmoke || state.visibleSmoke.length === 0) return null;
    const samples = [];
    for (const puff of state.visibleSmoke) {
      if (puff.dx === null) continue;
      // GasGauge smoke: radius 5 -> 25 over 1.0s (alpha 1 -> 0); use very fresh puffs (2..7 ticks old)
      const ageSec = 1.0 - puff.alpha;
      if (ageSec < 0.03 || ageSec > 0.13) continue;
      const expectedR = 5.0 + 20.0 * ageSec;
      if (Math.abs(puff.radius - expectedR) > 2.5) continue;
      samples.push(-puff.dx / ageSec);
    }
    if (samples.length < 1) return null;
    samples.sort((a, b) => a - b);
    return samples[samples.length >> 1];
  },

  _updateEstimator(state) {
    const pod = state.pod;
    const HZ = CONST.UpdateFrequency;
    const MASS = 11000.0;
    const TILT_STEP = Math.PI / (2.0 * HZ); // Swashplate LV8 estimate

    if (pod.onScreen) BossAI.offScreenTicks = 0;
    else BossAI.offScreenTicks++;

    // While inside a station, Pod physics are paused -> don't decay/integrate estimator!
    if (state.inStation) {
      BossAI.prevY = pod.y;
      BossAI.prevX = pod.x;
      return;
    }

    // Detect teleport (Any Door) via sudden jump in Altimeter y
    const teleported = BossAI.prevY !== null && Math.abs(pod.y - BossAI.prevY) > 15.0;

    // 1. Exact vertical velocity from Altimeter (always visible!)
    BossAI.prevVy = BossAI.estVy;
    if (teleported) {
      BossAI.estVy = 0.0;
      BossAI.estVx = 0.0;
      BossAI.prevVy = 0.0;
      BossAI.prevX = pod.x;
      BossAI.prevBossDx = null;
      BossAI.prevBossDy = null;
      BossAI.inZoneMemory = false;
      BossAI.lastArrowAngle = null;
    } else if (BossAI.prevY !== null) {
      BossAI.estVy = (pod.y - BossAI.prevY) * HZ;
    }
    BossAI.prevY = pod.y;

    // 2. Tilt: snap to ground-truth when pod is on screen; otherwise integrate own left/right inputs
    if (pod.tilt !== null) {
      BossAI.estTilt = pod.tilt;
    } else {
      if (BossAI.lastCmd.left && !BossAI.lastCmd.right) BossAI.estTilt -= TILT_STEP;
      else if (BossAI.lastCmd.right && !BossAI.lastCmd.left) BossAI.estTilt += TILT_STEP;
      else BossAI.estTilt = M.approach(BossAI.estTilt, 0.0, TILT_STEP);
      if (BossAI.estTilt > Math.PI) BossAI.estTilt -= 2.0 * Math.PI;
      if (BossAI.estTilt < -Math.PI) BossAI.estTilt += 2.0 * Math.PI;
    }

    // 3. RPM estimator from own throttle history + Altimeter vertical acceleration correction!
    const fric = Math.max(0.2, BossAI.estRpm * 0.2 / 500.0);
    let rotF = 0.0;
    const adjRot = BossAI.estRpm === 0 ? 2000.0 : Math.min(2000.0, 10000.0 / BossAI.estRpm);
    if (BossAI.lastCmd.up && !BossAI.lastCmd.down) rotF = adjRot;
    else if (BossAI.lastCmd.down && !BossAI.lastCmd.up && !pod.onGround) rotF = -adjRot;
    BossAI.estRpm = Math.max(0.0, M.approach(BossAI.estRpm, 0.0, fric) + rotF / 100.0);

    // Altimeter-derived RPM sanity correction (100% fair: purely from pod.y derivative!)
    const ayTick = BossAI.estVy - BossAI.prevVy; // change in blk/s per tick
    const cosT = Math.cos(BossAI.estTilt);
    if (!teleported && !pod.onGround && Math.abs(cosT) > 0.45 && Math.abs(ayTick) < 3.0) {
      const vUp = BossAI.estVx * Math.sin(BossAI.estTilt) - BossAI.prevVy * cosT;
      const liftNeeded = (0.098 - 0.01 * BossAI.prevVy - ayTick) * MASS / cosT;
      const obsRpm = M.confine((liftNeeded / 200.0 + vUp) / 0.2, 0.0, 520.0);
      BossAI.estRpm = BossAI.estRpm * 0.88 + obsRpm * 0.12;
    }

    // 4. Horizontal velocity estimator (ZERO access to hidden pod.x when in open sky!)
    if (!teleported) {
      if (pod.x !== null && BossAI.prevX !== null) {
        // Exact when near ground or border is visible on screen
        BossAI.estVx = (pod.x - BossAI.prevX) * HZ;
      } else if (state.visibleBoss && state.visibleBoss.dx !== null && BossAI.prevBossDx !== null) {
        // Optical flow from on-screen boss! (boss drifts <= 1 blk/s)
        const optVx = -(state.visibleBoss.dx - BossAI.prevBossDx) * HZ;
        const alpha = Math.abs(optVx - BossAI.estVx) > 6.0 ? 0.9 : 0.75;
        BossAI.estVx = BossAI.estVx * (1.0 - alpha) + optVx * alpha;
      } else {
        // Open-sky dead reckoning from estimated tilt & RPM
        const vUp = BossAI.estVx * Math.sin(BossAI.estTilt) - BossAI.estVy * Math.cos(BossAI.estTilt);
        const lift = (BossAI.estRpm * 0.2 - vUp) * 200.0;
        const fx = Math.sin(BossAI.estTilt) * lift - BossAI.estVx * 0.01 * MASS;
        BossAI.estVx += fx / MASS;
        // Fuse fair smoke-trail optical flow when dead reckoning diverges (e.g. after unseen bounce!)
        const smokeVx = BossAI._estimateSmokeVx(state);
        if (smokeVx !== null) {
          const err = Math.abs(smokeVx - BossAI.estVx);
          if (err > 10.0) {
            BossAI.estVx = BossAI.estVx * 0.5 + smokeVx * 0.5;
          }
        }
      }
    }
    BossAI.prevX = pod.x;

    // 5. Infer arena bounds strictly from fair cues (Red Arrow & Gray Ceiling!)
    if (state.sky.planetsDefeated > BossAI.lastDefeatedCount) {
      BossAI.lastDefeatedCount = state.sky.planetsDefeated;
      // Record highest altitude cleared so resupply climbs can rocket fast up to here!
      BossAI.maxClearedY = Math.min(BossAI.maxClearedY, pod.y);
      BossAI.inZoneMemory = false;
      BossAI.lastArrowAngle = null;
      BossAI.estAreaBot = null;
      BossAI.estAreaTop = null;
      BossAI.offZoneOnScreenTicks = 0;
      BossAI.lastSeenBossHp = null;
      BossAI.lastSeenBossName = null;
      BossAI.breakoutTicks = 0;
      BossAI.sawBossDeadTicks = 0;
    }

    if (state.ceilingVisible && state.ceilingRelY !== null) {
      BossAI.estAreaTop = pod.y + state.ceilingRelY;
      // Sanity check: discard estAreaBot if it was ever too close to ceiling
      if (BossAI.estAreaBot !== null && BossAI.estAreaBot < BossAI.estAreaTop + 30.0) {
        BossAI.estAreaBot = null;
      }
    }

    // Only confirm we are outside boss zone when Pod is well inside the 750x500 viewport
    // (at least 75px from all edges so a 1-block=50px Red Arrow in ANY direction would be visible!)
    const podWellInside = pod.onScreen &&
      pod.screenX >= 75 && pod.screenX <= 675 &&
      pod.screenY >= 75 && pod.screenY <= 425;

    // Track arena floor strictly from fair Red Arrow transitions:
    // - Record estAreaBot ONLY on a clean crossing from >=3 consecutive on-screen off-zone ticks!
    // - Self-correct estAreaBot downward anytime we observe Red Arrow still active below it!
    if (state.redArrowAngle !== null) {
      BossAI.inZoneMemory = true;
      BossAI.lastArrowAngle = state.redArrowAngle;
      if (BossAI.offZoneOnScreenTicks >= 3 && pod.onScreen && !state.ceilingVisible && BossAI.estVy < 0.0) {
        const candidate = Math.ceil(pod.y);
        if (BossAI.estAreaTop === null || candidate >= BossAI.estAreaTop + 40.0) {
          BossAI.estAreaBot = candidate;
          BossAI.maxClearedY = Math.min(BossAI.maxClearedY, candidate);
        }
      } else if (BossAI.estAreaBot !== null && pod.y > BossAI.estAreaBot) {
        // Arrow is still active below our estimate -> lower the floor estimate!
        BossAI.estAreaBot = pod.y;
      }
      BossAI.offZoneOnScreenTicks = 0;
    } else if (state.visibleBoss && !state.visibleBoss.dead) {
      BossAI.inZoneMemory = true;
      BossAI.offZoneOnScreenTicks = 0;
    } else if (podWellInside || state.groundVisible) {
      // Confirmed well inside viewport (or near ground): not in boss zone
      BossAI.inZoneMemory = false;
      BossAI.offZoneOnScreenTicks++;
    } else if (!pod.onScreen) {
      // Pod went off-screen -> do NOT treat the next on-screen arrow sight as the exact arena floor!
      BossAI.offZoneOnScreenTicks = 0;
    }

    // Track rams strictly from visible boss HP bar (or dead state)
    if (state.visibleBoss) {
      const vb = state.visibleBoss;
      if (vb.name !== BossAI.lastSeenBossName) {
        BossAI.lastSeenBossName = vb.name;
        BossAI.lastSeenBossHp = vb.hp;
      } else if (vb.hp !== null && BossAI.lastSeenBossHp !== null && vb.hp < BossAI.lastSeenBossHp - 0.5) {
        const dmg = BossAI.lastSeenBossHp - vb.hp;
        BossAI.rams++;
        BossAI.lastSeenBossHp = vb.hp;
        if (dmg < 45 && vb.hp > 50) {
          // Weak glancing skim -> brief breakout to reset radial approach!
          BossAI.breakoutTicks = 24;
          BossAI.breakoutDir = (BossAI.estVx >= 0) ? 1 : -1;
        }
      } else if (vb.hp !== null && BossAI.lastSeenBossHp === null) {
        // First time blood bar appeared -> we just landed the opening hit!
        BossAI.rams++;
        BossAI.lastSeenBossHp = vb.hp;
      }
      if (vb.dead) BossAI.sawBossDeadTicks++;
      BossAI.prevBossDx = vb.dx;
      BossAI.prevBossDy = vb.dy;
    } else {
      BossAI.prevBossDx = null;
      BossAI.prevBossDy = null;
    }
  },

  _emitCtrl(api, targetTilt, targetRpm, forceBrake = false, allowDown = true) {
    const diff = BossAI._shortestAngleDiff(BossAI.estTilt, targetTilt);
    const deadzone = 0.015;
    let left = false, right = false;
    if (diff < -deadzone) left = true;
    else if (diff > deadzone) right = true;

    let up = false, down = false;
    if (forceBrake || (allowDown && targetRpm <= 1.0 && (BossAI.estRpm > 0.5 || BossAI.estVy < -0.2))) {
      down = true;
    } else if (BossAI.estRpm < targetRpm - 3) {
      up = true;
    } else if (allowDown && BossAI.estRpm > targetRpm + 3) {
      down = true;
    }
    const cmd = { up, down, left, right };
    BossAI.lastCmd = cmd;
    api.setControl(cmd);
  },

  _flyToSurfaceX(state, api, targetX) {
    const pod = state.pod;
    // Wait/descend safely if camera hasn't caught up to surface yet (pod.x === null)
    if (pod.x === null) {
      const safeRpm = BossAI.estVy > 6.0 ? 25 : 0;
      BossAI._emitCtrl(api, 0, safeRpm, safeRpm === 0 && !pod.onGround);
      return false;
    }
    const dx = targetX - pod.x;
    if (Math.abs(dx) < 0.35 && pod.onGround) {
      BossAI.lastCmd = { up: false, down: false, left: false, right: false };
      api.setControl(BossAI.lastCmd);
      return true;
    }
    const wantY = Math.abs(dx) > 1.5 ? -2.8 : -0.25;
    const maxVx = Math.abs(dx) > 12 ? 32 : 14;
    const maxTilt = Math.abs(dx) > 6 ? 0.95 : 0.45;
    const desVx = M.confine(dx * 2.0, -maxVx, maxVx);
    const desVy = M.confine((wantY - pod.y) * 2.5, -8, 8);
    const tilt = M.confine((desVx - BossAI.estVx) * 0.08, -maxTilt, maxTilt);
    // Compensate for BOTH 1/cos(tilt) AND propeller inflow vUp = vx*sin(tilt) - vy*cos(tilt)!
    const cosT = Math.max(0.4, Math.cos(BossAI.estTilt));
    const vUpNow = BossAI.estVx * Math.sin(BossAI.estTilt) - BossAI.estVy * cosT;
    const hoverRpm = (27.0 / cosT) + Math.max(0.0, vUpNow / 0.2);
    const rpm = (Math.abs(dx) < 0.8 && pod.y > -1.0)
      ? 0
      : M.confine(hoverRpm + (BossAI.estVy - desVy) * 14.0, 0, 260);
    BossAI._emitCtrl(api, tilt, rpm, rpm === 0 && !pod.onGround);
    return false;
  },

  _stepResupply(state, api) {
    BossAI.phase = "RESUPPLY:" + BossAI.resupplyStage;
    if (BossAI.shopCooldown > 0) BossAI.shopCooldown--;

    // Fixed world surface station locations (Maintenance Plant at x=50, Grocery Store at x=80)
    const REPAIR_X = 50.5;
    const SHOP_X = 80.5;

    if (BossAI.resupplyStage === "WARP") {
      if (state.pod.y > -20) {
        // Skip MaintenancePlant detour unless HP is very low (we have billions of $ for First Aids!)
        BossAI.resupplyStage = state.hp < 450 ? "REPAIR" : "SHOP";
        return;
      }
      if (state.items.anyDoor > 0) {
        const estSpd = Math.hypot(BossAI.estVx, BossAI.estVy);
        if ((estSpd > 11.0 || BossAI.estRpm > 90.0) && state.hp > 250) {
          BossAI._emitCtrl(api, 0, 0, true);
          return;
        }
        BossAI.lastCmd = { up: false, down: false, left: false, right: false };
        api.releaseAll();
        api.useAnyDoor();
      } else {
        BossAI.resupplyStage = null;
      }
      return;
    }

    if (BossAI.resupplyStage === "REPAIR") {
      if (state.openStation && state.openStation.name === "MaintenancePlant") {
        if (state.hp < state.maxHp - 1 && BossAI.shopCooldown === 0) {
          api.clickOpenStationButton("Full\r\nRepair");
          BossAI.shopCooldown = 8;
        } else if (BossAI.shopCooldown === 0) {
          api.exitStation();
          BossAI.resupplyStage = "SHOP";
        }
        return;
      }
      if (state.inStation) { api.exitStation(); return; }
      BossAI._flyToSurfaceX(state, api, REPAIR_X);
      return;
    }

    if (BossAI.resupplyStage === "SHOP") {
      if (state.openStation && state.openStation.name === "GroceryStore") {
        if (state.openStation.scrollBasis < 200 && BossAI.shopCooldown === 0) {
          api.clickOpenStationButton("Page Down");
          BossAI.shopCooldown = 12;
          return;
        }
        // Stock up generously when wealthy to minimize resupply trips!
        const buyTarget = state.sky.planetsDefeated >= 8 ? 115 : (state.sky.planetsDefeated >= 5 ? 105 : 95);
        if (state.items.firstAid < buyTarget && state.money >= state.openStation.firstAidPrice && BossAI.shopCooldown === 0) {
          api.clickOpenStationButton("First Aid");
          BossAI.shopCooldown = 2;
          return;
        }
        if (BossAI.shopCooldown === 0) {
          api.exitStation();
          BossAI.resupplyStage = null;
          BossAI.resupplies++;
        }
        return;
      }
      if (state.inStation) { api.exitStation(); return; }
      BossAI._flyToSurfaceX(state, api, SHOP_X);
    }
  },

  step(state, api) {
    if (state.paused) return;
    BossAI._updateEstimator(state);

    const pod = state.pod;
    const inBossZone = state.redArrowAngle !== null ||
                       (state.visibleBoss !== null && !state.visibleBoss.dead) ||
                       BossAI.inZoneMemory;

    // 1. Always keep survival healing & refueling active (even while braking for WARP!)
    // Note: First Aid heals +50 HP, so healing at maxHp - 50 wastes zero HP!
    if (!state.inStation) {
      const hardBoss = state.sky.planetsDefeated >= 6; // Uranus, Neptune, Pluto (heavy missile bursts)
      const healAt = inBossZone
        ? (hardBoss ? state.maxHp - 25 : state.maxHp - 50)
        : Math.min(state.maxHp - 50, 800);
      if (state.hp <= healAt && state.items.firstAid > 0) {
        if (api.useFirstAid()) BossAI.firstAidsUsed++;
      }
      if (state.fuel < Math.min(state.maxFuel - 50, 350) && state.items.barrel > 0) {
        if (api.useBarrel()) BossAI.barrelsUsed++;
      }
    }

    if (BossAI.resupplyStage) {
      BossAI._stepResupply(state, api);
      return;
    }
    if (state.inStation) {
      api.exitStation();
      return;
    }

    // 2. Victory (all 9 planets defeated!)
    if (state.sky.planetsDefeated >= 9) {
      BossAI.phase = "VICTORY";
      if (!BossAI.victoryShown) {
        BossAI.victoryShown = true;
        Win8Message.Add(
          `Fair Boss AI Defeated All 9 Planets! Rams:${BossAI.rams} 1stAid:${BossAI.firstAidsUsed} Resupply:${BossAI.resupplies}`,
          Color.fromArgb(160, 0, 200, 120),
          15.0
        );
      }
      BossAI._emitCtrl(api, 0, BossAI.estVy > 0 ? 75 : 25);
      return;
    }

    // Emergency mid-fight bailout if running dangerously low on First Aids
    if (inBossZone && state.items.firstAid <= 5 && state.hp < 580 && state.items.anyDoor > 0 && state.money >= 500000) {
      BossAI.resupplyStage = "WARP";
      return;
    }

    // Between bosses: resupply before next boss if First Aids are low (never while inside an arena!)
    const minNeeded = state.sky.planetsDefeated >= 8 ? 92 : (state.sky.planetsDefeated >= 6 ? 50 : 35);
    const clearlyOutsideArena = !inBossZone && !state.visibleBoss &&
      (BossAI.estAreaBot === null || pod.y > BossAI.estAreaBot + 2.0);
    if (clearlyOutsideArena && state.items.firstAid < minNeeded && state.items.anyDoor > 0 && state.money >= 500000) {
      BossAI.resupplyStage = "WARP";
      return;
    }

    // 3. Boss visibly exploding -> hover calmly until death completes
    if (state.visibleBoss && state.visibleBoss.dead) {
      BossAI.phase = "LOOT";
      const rpm = BossAI.estVy > 0 ? 220 : 180;
      BossAI._emitCtrl(api, 0, rpm);
      return;
    }

    // 4. CLIMB PHASE: Neither Red Arrow nor Boss is visible yet!
    //    Rocket at full RPM through already-cleared empty sky (below maxClearedY),
    //    then cruise at ~22 blk/s near the new frontier so Pod stays 100% ON SCREEN
    //    and catches the Red Arrow on the exact tick we enter the next boss arena!
    if (!inBossZone) {
      BossAI.phase = "CLIMB";
      let tilt = 0.0;
      if (pod.x !== null) {
        const dx = 50.0 - pod.x;
        const desVx = M.confine(dx * 0.6, -18, 18);
        tilt = M.confine((desVx - BossAI.estVx) * 0.04, -0.4, 0.4);
      } else {
        tilt = M.confine(-BossAI.estVx * 0.03, -0.35, 0.35);
      }
      // If gray ceiling becomes visible while no arrow, brake cleanly below it
      if (state.ceilingVisible && state.ceilingRelY !== null && state.ceilingRelY > -10 && BossAI.estVy < -2) {
        BossAI._emitCtrl(api, 0, 0, true);
        return;
      }
      let climbRpm;
      if (pod.y > BossAI.maxClearedY) {
        // Already-cleared empty sky below previous bosses -> rocket straight up at max RPM!
        climbRpm = 500;
      } else {
        // Approaching unexplored boss frontier -> stay on-screen to catch Red Arrow!
        if (!pod.onScreen || BossAI.estVy < -24.0) climbRpm = 160;
        else if (BossAI.estVy > -18.0) climbRpm = 280;
        else climbRpm = 225;
      }
      BossAI._emitCtrl(api, tilt, climbRpm);
      return;
    }

    // 5. FAIR BOUNDARY GUARDS (strictly from Altimeter, visible gray ceiling, and visible side border!)
    const hasExactBoss = state.visibleBoss && state.visibleBoss.dx !== null;
    const predY = pod.y + BossAI.estVy * 0.65;
    const knownTop = (state.ceilingVisible && state.ceilingRelY !== null)
      ? (pod.y + state.ceilingRelY)
      : BossAI.estAreaTop;

    // Ceiling guard (HIGHEST priority): prevent slamming or scraping the gray ceiling!
    if (knownTop !== null) {
      if (pod.y < knownTop + 5.0 && BossAI.estVy < 4.0) {
        BossAI.phase = "GUARD_TOP";
        const pointingDown = Math.abs(BossAI._shortestAngleDiff(BossAI.estTilt, Math.PI)) < 0.7;
        BossAI._emitCtrl(api, Math.PI, pointingDown ? 300 : 0, !pointingDown);
        return;
      }
      if ((predY < knownTop + 11.0 || pod.y < knownTop + 8.0) && BossAI.estVy < -8.0) {
        BossAI.phase = "GUARD_TOP";
        const alignedDown = Math.abs(BossAI._shortestAngleDiff(BossAI.estTilt, Math.PI)) < 0.8;
        BossAI._emitCtrl(api, Math.PI, alignedDown ? 380 : 120);
        return;
      }
    }

    // Floor guard: NEVER fall below the altitude where Red Arrow appeared (resets boss HP to 500!)
    const botMargin = (hasExactBoss && state.visibleBoss.dy > 0) ? 3.5 : 6.0;
    if (BossAI.estAreaBot !== null &&
        ((BossAI.estVy > 0.0 && predY > BossAI.estAreaBot - botMargin) || pod.y > BossAI.estAreaBot - 5.0)) {
      BossAI.phase = "GUARD_BOT";
      const a = state.redArrowAngle !== null ? state.redArrowAngle : BossAI.lastArrowAngle;
      const tilt = a !== null ? M.confine(Math.sin(a) * 0.35, -0.35, 0.35) : 0.0;
      BossAI._emitCtrl(api, tilt, 480);
      return;
    }

    // Side border guard: ONLY when border is ACTUALLY visible on screen (camera hit border!)
    if (state.borderVisible === "left" && BossAI.estVx < -10.0) {
      BossAI.phase = "GUARD_L";
      const awayTilt = 0.45 * Math.PI;
      const aligned = Math.abs(BossAI._shortestAngleDiff(BossAI.estTilt, awayTilt)) < 0.8;
      BossAI._emitCtrl(api, awayTilt, aligned ? 380 : 140);
      return;
    }
    if (state.borderVisible === "right" && BossAI.estVx > 10.0) {
      BossAI.phase = "GUARD_R";
      const awayTilt = -0.45 * Math.PI;
      const aligned = Math.abs(BossAI._shortestAngleDiff(BossAI.estTilt, awayTilt)) < 0.8;
      BossAI._emitCtrl(api, awayTilt, aligned ? 380 : 140);
      return;
    }

    // 6. Compute fair unit direction (ux, uy) toward boss:
    //    - From on-screen boss (dx, dy) if both boss & pod are on screen
    //    - Otherwise STRICTLY from the Red Arrow angle (or last observed arrow during brief off-screen dash)!
    let ux, uy, dist = 30.0;
    if (hasExactBoss) {
      dist = Math.hypot(state.visibleBoss.dx, state.visibleBoss.dy) || 1.0;
      ux = state.visibleBoss.dx / dist;
      uy = state.visibleBoss.dy / dist;
    } else {
      const a = state.redArrowAngle !== null ? state.redArrowAngle : BossAI.lastArrowAngle;
      if (a === null) {
        BossAI._emitCtrl(api, 0, 140);
        return;
      }
      ux = Math.sin(a);
      uy = -Math.cos(a);
    }

    // Fair visible-missile-cloud burst guard: if slow (<20 blk/s) near a dense on-screen
    // missile/bullet cluster, break out at full RPM strictly AWAY from the missile centroid!
    const estSpdNow = Math.hypot(BossAI.estVx, BossAI.estVy);
    if (BossAI.breakoutTicks === 0 && estSpdNow < 20.0 && state.visibleBullets.length >= 4) {
      let closeDanger = 0;
      let mx = 0.0, my = 0.0, mw = 0.0;
      for (const b of state.visibleBullets) {
        if (b.dx === null) continue;
        const bd = Math.hypot(b.dx, b.dy);
        if (bd < 5.5) {
          const isM = b.type === WeaponType.Missile;
          closeDanger += isM ? 2 : 1;
          if (isM) {
            const w = 1.0 / (bd + 0.5);
            mx += b.dx * w;
            my += b.dy * w;
            mw += w;
          }
        }
      }
      if (closeDanger >= 8) {
        BossAI.breakoutTicks = 36;
        if (mw > 0) {
          const dotPos = (-uy) * mx + (ux) * my;
          BossAI.breakoutDir = dotPos > 0 ? -1 : 1;
        } else {
          BossAI.breakoutDir = (BossAI.estVx >= 0) ? 1 : -1;
        }
      }
    }

    // Fast lateral breakout if bounce decayed or missile cloud is closing in
    // Never break out downward toward estAreaBot (would risk resetting boss HP!)
    if (BossAI.breakoutTicks > 0) {
      BossAI.breakoutTicks--;
      if (!hasExactBoss || dist < 17) {
        BossAI.phase = "BREAKOUT";
        let perpX = -uy * BossAI.breakoutDir - ux * 0.55;
        let perpY = ux * BossAI.breakoutDir - uy * 0.55;
        if (BossAI.estAreaBot !== null && pod.y > BossAI.estAreaBot - 28.0 && perpY > 0.0) {
          perpY = -Math.abs(perpY) - 0.4;
        }
        const outTilt = new PointD(perpX, perpY).angle();
        BossAI._emitCtrl(api, outTilt, 500);
        return;
      }
      BossAI.breakoutTicks = 0;
    }

    // 7. Fair Dead-Center Elastic Piledriver Intercept!
    const vRad = BossAI.estVx * ux + BossAI.estVy * uy;
    const vPerpX = BossAI.estVx - vRad * ux;
    const vPerpY = BossAI.estVy - vRad * uy;

    const wantSpeed = hasExactBoss ? 60.0 : 40.0;
    const aRad = Math.max(28.0, (wantSpeed - vRad) * 2.5);
    const kPerp = hasExactBoss ? 4.4 : 3.2;
    const ax = ux * aRad - vPerpX * kPerp;
    const ay = uy * aRad - vPerpY * kPerp - 5.88;

    const targetTilt = new PointD(ax, ay).angle();
    const angleErr = Math.abs(BossAI._shortestAngleDiff(BossAI.estTilt, targetTilt));

    let targetRpm;
    if (angleErr > 1.15) {
      BossAI.phase = "TURN";
      targetRpm = 180;
    } else if (angleErr > 0.5) {
      BossAI.phase = "ALIGN";
      targetRpm = hasExactBoss ? 360 : 320;
    } else if (hasExactBoss) {
      BossAI.phase = "PILEDRIVE";
      targetRpm = 500;
    } else {
      BossAI.phase = "CHASE_ARROW";
      // Dash along Red Arrow; briefly dip RPM if Pod goes off-screen >0.3s so camera catches up!
      targetRpm = BossAI.offScreenTicks > 18 ? 180 : 400;
    }

    // Soften RPM if border or ceiling is visible and moving fast toward it
    if ((state.borderVisible === "left" && BossAI.estVx < -14) ||
        (state.borderVisible === "right" && BossAI.estVx > 14) ||
        (state.ceilingVisible && BossAI.estVy < -14)) {
      targetRpm = Math.min(targetRpm, 140);
    }

    BossAI._emitCtrl(api, targetTilt, targetRpm);
  }
};

if (typeof window !== "undefined") {
  window.DG2Agent = DG2Agent;
  window.DG2BossAI = BossAI;
}
