// ============================================================================
// 10-boss-ai.js: Software Agent Bridge (DG2Agent) + Autonomous Boss-Slaying AI
// ============================================================================

const DG2Agent = {
  _agentFn: null,
  _agentName: null,
  _held: { Up: false, Down: false, Left: false, Right: false, ShiftKey: false, ControlKey: false },
  _tapPulse: {},
  _bossAIActive: false,
  _onStatusChange: null,

  // ---- Structured Observation Interface ----
  getState() {
    const nextPlanet = Sky.PLANETS.length > 0 ? Sky.PLANETS[0] : null;
    let boss = null;
    if (nextPlanet) {
      const bullets = [];
      for (const w of nextPlanet.WEAPON) {
        if (!w.BULLET) continue;
        for (const b of w.BULLET) {
          if (b.DISPOSED) continue;
          const loc = b.GetLOC();
          const spd = b.GetSpeed(1.0).mul(CONST.UpdateFrequency);
          bullets.push({
            x: loc.X,
            y: loc.Y,
            vx: spd.X,
            vy: spd.Y,
            damage: b.PARENT ? b.PARENT.DAMAGE : 20,
            type: b.PARENT ? b.PARENT.WEAPON_TYPE : WeaponType.Gun,
            endurance: b.ENDURANCE
          });
        }
      }
      const bloc = nextPlanet.Reveal_GetLOC();
      boss = {
        name: nextPlanet.TEXT,
        x: bloc.X,
        y: bloc.Y,
        targetX: nextPlanet.TARGET_LOC.X,
        targetY: nextPlanet.TARGET_LOC.Y,
        radius: nextPlanet.RADIUS,
        hp: nextPlanet.BLOOD,
        maxHp: nextPlanet.MAX_BLOOD,
        dead: nextPlanet.DEAD,
        area: {
          x: nextPlanet.AREA.X,
          y: nextPlanet.AREA.Y,
          w: nextPlanet.AREA.Width,
          h: nextPlanet.AREA.Height
        },
        inArea: Pod.POS.atRangeRect(nextPlanet.AREA),
        bullets
      };
    }

    const items = {};
    if (Station.GroceryStore && Station.GroceryStore.ITEMS) {
      for (const it of Station.GroceryStore.ITEMS) items[it.TEXT] = it.OWNED;
    }

    return {
      time: Game.TIME,
      gameOver: Game.GAME_OVERED,
      paused: Background.PAUSED,
      inStation: Station.STATIONS.length > 0 && Station.AnyOpen(),
      money: Money.VALUE,
      fuel: GasGauge.VALUE,
      maxFuel: GasGauge.MAXIMUM,
      hp: Health.VALUE,
      maxHp: Health.MAXIMUM,
      pod: {
        x: Pod.POS.X,
        y: Pod.POS.Y,
        vx: Pod.SPEED.X,
        vy: Pod.SPEED.Y,
        speed: Pod.SPEED.hypot(),
        tilt: Pod.GetTilt(),
        tiltLimit: Pod.TILT_LIMIT,
        tiltSpeed: Pod.TILT_SPEED,
        rpm: Propel.RPM,
        onGround: Pod.ON_GROUND,
        isDigging: Block.DiggingInfo.IS_DIGGING,
        power: Pod.POWER
      },
      items: {
        smallDyn: items["Small Dynamic"] || 0,
        bigDyn: items["Big Dynamic"] || 0,
        barrel: items["Barrel"] || 0,
        firstAid: items["First Aid"] || 0,
        anyDoor: items["Any Door"] || 0
      },
      sky: {
        planetsDefeated: Sky.PLANET_DEFEAT,
        planetsRemaining: Sky.PLANETS.length,
        maxHeight: Sky.MaxHeight
      },
      boss,
      stations: Station.STATIONS.length >= 5 ? {
        gas: Station.GasStation.LOCATION,
        ore: Station.OreProcessingZone.LOCATION,
        upgrade: Station.UpgradePlant.LOCATION,
        grocery: Station.GroceryStore.LOCATION,
        maintenance: Station.MaintenancePlant.LOCATION
      } : null,
      world: { width: Block.Width, height: Block.Height }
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
    DG2Agent._bossAIActive = true;
    DG2Agent.attach((state, api) => BossAI.step(state, api), "BossAI");
    Win8Message.Add("Boss AI Activated", Color.fromArgb(128, 0, 180, 255));
  },

  stopBossAI() {
    if (!DG2Agent._bossAIActive) return;
    DG2Agent.detach();
    Win8Message.Add("Boss AI Deactivated", Color.fromArgb(128, 128, 128, 128));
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
// Autonomous Boss-Slaying AI (built strictly on top of DG2Agent bridge!)
// Strategy: Pre-Spooled High-RPM Elastic Piledriver + Autonomous Surface Resupply
//  1. Before entering a boss's AREA, orbit/spool Propel.RPM to ~420+ so the
//     opening vertical charge slams dead-center for 200-260 HP before the boss
//     can even build a bullet curtain!
//  2. NEVER brake RPM to 0 in combat! On impact, keep RPM pegged high (460-500)
//     and aggressively cancel lateral drift so elastic bounces slingshot straight
//     back into the boss center (2-4 hits = boss dead in ~3-8 seconds!).
//  3. If a weak/glancing hit occurs, kick sideways at full RPM for 0.45s (never
//     hovering near turrets!) to set up another high-speed ram.
//  4. Between bosses, if First Aids drop low (< 25) and Any Door is owned,
//     warp to surface, repair at Maintenance Plant, restock First Aids at
//     Grocery Store, and launch back up!
// ============================================================================
const BossAI = {
  phase: "IDLE",
  rams: 0,
  firstAidsUsed: 0,
  barrelsUsed: 0,
  resupplies: 0,
  lastBossHp: -1,
  lastBossName: null,
  breakoutTicks: 0,
  breakoutDir: 1,
  resupplyStage: null, // null | "WARP" | "REPAIR" | "SHOP"
  shopCooldown: 0,
  victoryShown: false,

  reset() {
    BossAI.phase = "CLIMB";
    BossAI.rams = 0;
    BossAI.firstAidsUsed = 0;
    BossAI.barrelsUsed = 0;
    BossAI.resupplies = 0;
    BossAI.lastBossHp = -1;
    BossAI.lastBossName = null;
    BossAI.breakoutTicks = 0;
    BossAI.breakoutDir = 1;
    BossAI.resupplyStage = null;
    BossAI.shopCooldown = 0;
    BossAI.victoryShown = false;
  },

  _shortestAngleDiff(current, target) {
    return M.mod(target - current + Math.PI, 2.0 * Math.PI) - Math.PI;
  },

  _ctrl(pod, targetTilt, targetRpm) {
    let desired = targetTilt;
    if (pod.tiltLimit < Math.PI) {
      desired = M.confine(desired, -pod.tiltLimit, pod.tiltLimit);
    }
    const diff = BossAI._shortestAngleDiff(pod.tilt, desired);
    const deadzone = pod.tiltSpeed * 0.55;
    let left = false, right = false;
    if (diff < -deadzone) left = true;
    else if (diff > deadzone) right = true;

    let up = false, down = false;
    if (pod.rpm < targetRpm - 3) up = true;
    else if (pod.rpm > targetRpm + 3) down = true;
    return { up, down, left, right };
  },

  _flyToSurfaceX(state, api, targetX) {
    const pod = state.pod;
    const dx = targetX - pod.x;
    if (Math.abs(dx) < 0.35 && pod.onGround) {
      api.setControl({ up: false, down: false, left: false, right: false });
      return true;
    }
    // Low hover hop ~3 blocks above surface, settle gently onto target station lawn
    const wantY = Math.abs(dx) > 1.5 ? -3.5 : -0.25;
    const maxVx = Math.abs(dx) > 12 ? 22 : 12;
    const desVx = M.confine(dx * 1.4, -maxVx, maxVx);
    const desVy = M.confine((wantY - pod.y) * 2.5, -8, 6);
    const tilt = M.confine((desVx - pod.vx) * 0.045, -0.45, 0.45);
    const needUp = desVy < pod.vy - 0.5;
    const rpm = Math.abs(dx) < 0.8 ? 0 : (needUp ? 120 : 30);
    api.setControl(BossAI._ctrl(pod, tilt, rpm));
    return false;
  },

  _stepResupply(state, api) {
    BossAI.phase = "RESUPPLY:" + BossAI.resupplyStage;
    if (BossAI.shopCooldown > 0) BossAI.shopCooldown--;

    if (BossAI.resupplyStage === "WARP") {
      if (state.pod.y > -20) {
        BossAI.resupplyStage = state.hp < state.maxHp * 0.9 ? "REPAIR" : "SHOP";
        return;
      }
      if (state.items.anyDoor > 0) {
        // Brake before warping: Any Door preserves Pod.SPEED when teleporting to (0.5, -0.5)!
        if (state.pod.speed > 10.0 && state.hp > 250) {
          api.setControl(BossAI._ctrl(state.pod, 0, 0));
          return;
        }
        api.releaseAll();
        api.useAnyDoor();
      } else {
        BossAI.resupplyStage = null;
      }
      return;
    }

    if (BossAI.resupplyStage === "REPAIR") {
      const mp = Station.MaintenancePlant;
      if (mp.GetInStation()) {
        if (state.hp < state.maxHp - 1 && BossAI.shopCooldown === 0) {
          api.clickStationControl(mp, "Full\r\nRepair");
          BossAI.shopCooldown = 8;
        } else if (BossAI.shopCooldown === 0) {
          api.exitStation();
          BossAI.resupplyStage = "SHOP";
        }
        return;
      }
      if (state.inStation) { api.exitStation(); return; }
      BossAI._flyToSurfaceX(state, api, mp.LOCATION + 0.5);
      return;
    }

    if (BossAI.resupplyStage === "SHOP") {
      const gs = Station.GroceryStore;
      if (gs.GetInStation()) {
        const firstAidItem = gs.ITEMS[3];
        // Scroll Grocery Store down to First Aid (index 3) so AvailableClickPoint is in LAYOUT_RECT
        if (Grocery_Store_Type.SCROLL_BASIS < 200 && BossAI.shopCooldown === 0) {
          api.clickStationControl(gs, "Page Down");
          BossAI.shopCooldown = 12;
          return;
        }
        const buyTarget = (state.boss && state.boss.name === "Pluto") ? 90 : 75;
        if (state.items.firstAid < buyTarget && state.money >= firstAidItem.PRICE && BossAI.shopCooldown === 0) {
          api.clickStationControl(gs, "First Aid");
          BossAI.shopCooldown = 4;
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
      BossAI._flyToSurfaceX(state, api, gs.LOCATION + 0.5);
    }
  },

  step(state, api) {
    if (state.paused) return;

    if (BossAI.resupplyStage) {
      BossAI._stepResupply(state, api);
      return;
    }

    if (state.inStation) {
      api.exitStation();
      return;
    }

    const pod = state.pod;
    const boss = state.boss;

    if (!boss) {
      BossAI.phase = "VICTORY";
      if (!BossAI.victoryShown) {
        BossAI.victoryShown = true;
        Win8Message.Add(
          `Boss AI Defeated All 9 Planets! Rams:${BossAI.rams} 1stAid:${BossAI.firstAidsUsed} Resupply:${BossAI.resupplies}`,
          Color.fromArgb(160, 0, 200, 120),
          15.0
        );
      }
      const hoverRpm = pod.vy > 0 ? 75 : 35;
      api.setControl(BossAI._ctrl(pod, 0, hoverRpm));
      return;
    }

    // Track rams & detect low-speed glancing hits
    if (BossAI.lastBossName !== boss.name) {
      BossAI.lastBossName = boss.name;
      BossAI.lastBossHp = boss.hp;
      BossAI.breakoutTicks = 0;
    } else if (boss.hp < BossAI.lastBossHp - 0.5) {
      const dmg = BossAI.lastBossHp - boss.hp;
      BossAI.rams++;
      BossAI.lastBossHp = boss.hp;
      // Only break out sideways if we got stuck in a slow glancing hit (< 45 HP)
      if (dmg < 45 && boss.hp > 50) {
        BossAI.breakoutTicks = 28;
        BossAI.breakoutDir = pod.x > 50 ? -1 : 1;
      }
    }

    // Survival healing: keep HP high enough for recoil (~280 HP) + Pluto missile burst (~250 HP)
    const healAt = boss.inArea ? Math.min(state.maxHp - 50, 820) : Math.min(state.maxHp - 50, 750);
    if (state.hp <= healAt && state.items.firstAid > 0) {
      if (api.useFirstAid()) BossAI.firstAidsUsed++;
    }
    if (state.fuel < Math.min(state.maxFuel - 50, 350) && state.items.barrel > 0) {
      if (api.useBarrel()) BossAI.barrelsUsed++;
    }

    const areaTop = boss.area.y;
    const areaBot = boss.area.y + boss.area.h;
    const W = state.world.width;

    // Emergency mid-fight bailout if out of First Aids and HP dropping dangerously low
    if (boss.inArea && state.items.firstAid <= 2 && state.hp < 420 && state.items.anyDoor > 0 && state.money >= 500000) {
      BossAI.resupplyStage = "WARP";
      return;
    }

    // Between bosses: trigger autonomous surface resupply if low on First Aids
    const minNeeded = boss.name === "Pluto" ? 80 : 40;
    if (!boss.inArea && state.items.firstAid < minNeeded && state.items.anyDoor > 0 && state.money >= 500000) {
      BossAI.resupplyStage = "WARP";
      return;
    }

    // Wait while boss explodes (keep RPM spooled high for the next boss!)
    if (boss.dead || boss.hp <= 0) {
      BossAI.phase = "LOOT";
      const rpm = pod.y > areaBot - 15 ? 240 : 180;
      api.setControl(BossAI._ctrl(pod, 0, rpm));
      return;
    }

    // 1. Pre-entry CLIMB: Align directly under boss.x & keep RPM cranked high (~460-500)
    //    so we blast into boss.AREA at 45-60 blk/s for a 200-260 HP opening hit!
    if (!boss.inArea) {
      BossAI.phase = "CLIMB";
      const targetX = M.confine(boss.x, 12, W - 12);
      const dx = targetX - pod.x;
      const distBelow = pod.y - areaBot;
      const desVx = M.confine(dx * 1.1, -30, 30);
      const tilt = M.confine((desVx - pod.vx) * 0.045, -0.55, 0.55);
      // Full spool! Only ease slightly if we're right below areaBot and far off in X
      const targetRpm = (distBelow < 25 && Math.abs(dx) > 16) ? 160 : 500;
      api.setControl(BossAI._ctrl(pod, tilt, targetRpm));
      return;
    }

    // 2. Predictive Wall / Ceiling / Floor Safety Envelope
    const lookT = 0.6;
    const predX = pod.x + pod.vx * lookT;
    const predY = pod.y + pod.vy * lookT;

    // Never fall out of boss.area bottom (resets boss HP!)
    if (predY > areaBot - 6 || pod.y > areaBot - 7) {
      BossAI.phase = "GUARD_BOT";
      const tilt = M.confine((boss.x - pod.x) * 0.025, -0.35, 0.35);
      api.setControl(BossAI._ctrl(pod, tilt, 480));
      return;
    }

    // Avoid slamming into ceiling at lethal speed
    if ((predY < areaTop + 10 || pod.y < areaTop + 7) && pod.vy < -10) {
      BossAI.phase = "GUARD_TOP";
      const awayTilt = pod.tiltLimit >= Math.PI ? Math.PI : 0;
      const alignedDown = Math.abs(BossAI._shortestAngleDiff(pod.tilt, Math.PI)) < 0.8;
      api.setControl(BossAI._ctrl(pod, awayTilt, alignedDown ? 360 : 140));
      return;
    }

    // Avoid slamming into side walls at lethal speed
    if ((predX < 7 && pod.vx < -10) || (predX > W - 7 && pod.vx > 10)) {
      BossAI.phase = "GUARD_WALL";
      const awayTilt = predX < 7 ? (0.45 * Math.PI) : (-0.45 * Math.PI);
      const alignedAway = Math.abs(BossAI._shortestAngleDiff(pod.tilt, awayTilt)) < 0.8;
      api.setControl(BossAI._ctrl(pod, awayTilt, alignedAway ? 360 : 140));
      return;
    }

    // 3. Fast lateral breakout if stuck in a slow glancing skim (keeps RPM HIGH!)
    const dx = boss.x - pod.x;
    const dy = boss.y - pod.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    if (BossAI.breakoutTicks > 0) {
      BossAI.breakoutTicks--;
      if (dist < 22) {
        BossAI.phase = "BREAKOUT";
        // Fly briskly sideways-and-away while keeping RPM high (never stall near turrets!)
        const perpX = -uy * BossAI.breakoutDir - ux * 0.5;
        const perpY = ux * BossAI.breakoutDir - uy * 0.5;
        const outTilt = new PointD(perpX, perpY).angle();
        api.setControl(BossAI._ctrl(pod, outTilt, 420));
        return;
      }
      BossAI.breakoutTicks = 0;
    }

    // 4. Dead-Center High-RPM Elastic Piledriver Guidance
    const vRad = pod.vx * ux + pod.vy * uy;
    const vPerpX = pod.vx - vRad * ux;
    const vPerpY = pod.vy - vRad * uy;

    const wantSpeed = 62.0;
    const aRad = Math.max(30.0, (wantSpeed - vRad) * 2.6);
    const kPerp = 4.2;
    const ax = ux * aRad - vPerpX * kPerp;
    const ay = uy * aRad - vPerpY * kPerp - 5.88;

    const targetTilt = new PointD(ax, ay).angle();
    const angleErr = Math.abs(BossAI._shortestAngleDiff(pod.tilt, targetTilt));

    // NEVER brake RPM to 0 inside combat! Keep RPM hot (>= 240 even while turning, 500 when aimed!)
    let targetRpm;
    if (angleErr > 1.15) {
      BossAI.phase = "TURN";
      targetRpm = 200;
    } else if (angleErr > 0.5) {
      BossAI.phase = "ALIGN";
      targetRpm = 340;
    } else {
      BossAI.phase = "PILEDRIVE";
      targetRpm = 500;
    }

    // Soften RPM only if rushing straight into a border right behind the boss
    if ((pod.x < 12 && pod.vx < -22) || (pod.x > W - 12 && pod.vx > 22) || (pod.y < areaTop + 14 && pod.vy < -22)) {
      targetRpm = Math.min(targetRpm, 180);
    }

    api.setControl(BossAI._ctrl(pod, targetTilt, targetRpm));
  }
};

if (typeof window !== "undefined") {
  window.DG2Agent = DG2Agent;
  window.DG2BossAI = BossAI;
}
