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
  _showOverlay: true,
  _reactionDelayMs: 150, // Human-like visual reaction delay (150ms = 9 ticks @ 60Hz)
  _obsQueue: [],
  _lastState: null,
  _actionFlash: { aid: 0, barrel: 0, door: 0, esc: 0, click: 0 },
  _lastActionText: "",
  _lastActionTimer: 0,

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
    const podOnScreen = podScreen.x >= -10 && podScreen.x <= W + 10 &&
                        podScreen.y >= -10 && podScreen.y <= H + 10;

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
        // Arrow center must be strictly inside [0, W] x [0, H] (invisible when Pod is near an edge and arrow points outside!)
        if (DG2Agent._isOnScreen(aloc.X, aloc.Y, 0)) {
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

  _recordAction(kind, label) {
    if (kind && DG2Agent._actionFlash[kind] !== undefined) {
      DG2Agent._actionFlash[kind] = 28;
    }
    DG2Agent._lastActionText = label;
    DG2Agent._lastActionTimer = 90;
  },

  useFirstAid() {
    const ok = DG2Agent.tapKey(Keys.D4);
    if (ok) DG2Agent._recordAction("aid", "Tap [4] First Aid");
    return ok;
  },
  useBarrel() {
    const ok = DG2Agent.tapKey(Keys.D3);
    if (ok) DG2Agent._recordAction("barrel", "Tap [3] Fuel Barrel");
    return ok;
  },
  useAnyDoor() {
    const ok = DG2Agent.tapKey(Keys.D5);
    if (ok) DG2Agent._recordAction("door", "Tap [5] Any Door");
    return ok;
  },
  exitStation() {
    const ok = DG2Agent.tapKey(Keys.Escape);
    if (ok) DG2Agent._recordAction("esc", "Tap [Esc] Exit Station");
    return ok;
  },

  clickStationControl(stationObj, controlName) {
    if (!stationObj || !stationObj.CONTROLS[controlName]) return false;
    const pt = stationObj.CONTROLS[controlName].AvailableClickPoint();
    PublicVariables.SendMouseClick(pt);
    DG2Agent._recordAction("click", "Click \"" + String(controlName).replace(/\r?\n/g, " ") + "\"");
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
    DG2Agent._obsQueue = [];
    DG2Agent._lastState = null;
    DG2Agent._lastActionText = "";
    DG2Agent._lastActionTimer = 0;
    if (DG2Agent._onStatusChange) DG2Agent._onStatusChange();
  },

  setOverlay(enabled) { DG2Agent._showOverlay = !!enabled; },

  setReactionDelay(ms) {
    DG2Agent._reactionDelayMs = Math.max(0, Math.round(Number(ms) || 0));
    DG2Agent._obsQueue = [];
  },

  getReactionDelay() { return DG2Agent._reactionDelayMs; },
  getReactionDelayTicks() {
    return Math.round((DG2Agent._reactionDelayMs / 1000.0) * CONST.UpdateFrequency);
  },
  getDelayedState() { return DG2Agent._lastState; },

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
    for (const k of Object.keys(DG2Agent._actionFlash)) {
      if (DG2Agent._actionFlash[k] > 0) DG2Agent._actionFlash[k]--;
    }
    if (DG2Agent._lastActionTimer > 0) DG2Agent._lastActionTimer--;
    if (!DG2Agent._agentFn) return;
    if (Game.GAME_OVERED !== null) {
      DG2Agent.releaseAll();
      return;
    }
    // Enqueue fresh fair observation and deliver strictly delayed state (human reaction latency!)
    const freshState = DG2Agent.getState();
    const delayTicks = DG2Agent.getReactionDelayTicks();
    let deliveredState;
    if (delayTicks <= 0) {
      DG2Agent._obsQueue = [];
      deliveredState = freshState;
    } else {
      DG2Agent._obsQueue.push(freshState);
      if (DG2Agent._obsQueue.length > delayTicks) {
        deliveredState = DG2Agent._obsQueue.shift();
      } else {
        // Warmup window: AI only sees the initial frozen snapshot until reaction delay elapses
        deliveredState = DG2Agent._obsQueue[0];
      }
    }
    DG2Agent._lastState = deliveredState;
    DG2Agent._agentFn(deliveredState, DG2Agent);
    PublicVariables.Preprocess_KeyMouseEvents();
  },

  // ---- On-Canvas Fair AI Action Overlay ----
  DrawOverlay(bac) {
    if (!DG2Agent._showOverlay || !DG2Agent.isActive()) return;
    const ctx = bac.ctx;
    const st = DG2Agent._lastState;
    const isBossAI = DG2Agent._bossAIActive;
    const H = bac.Height;

    ctx.save();

    // 1. Subtle on-canvas tactical vectors (strictly from fair state + BossAI estimator!)
    if (st && isBossAI && !st.inStation) {
      // Target reticle around visible on-screen boss
      if (st.visibleBoss && !st.visibleBoss.dead) {
        const vb = st.visibleBoss;
        const rPx = vb.radius * Block.Size.Width + 6;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 190, 40, 0.85)";
        ctx.lineWidth = 2;
        if (ctx.setLineDash) ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(vb.screenX, vb.screenY, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Highlight close visible missiles that the burst-guard monitors
      if (st.visibleBullets && st.visibleBullets.length > 0) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 95, 60, 0.75)";
        ctx.lineWidth = 1.5;
        for (const b of st.visibleBullets) {
          if (b.type === WeaponType.Missile && b.dx !== null && Math.hypot(b.dx, b.dy) < 5.5) {
            ctx.beginPath();
            ctx.arc(b.screenX, b.screenY, 10, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Target tilt vector (cyan) & estimated velocity vector (lime) anchored on visible Pod
      if (st.pod.onScreen && st.pod.screenX !== null) {
        const px = st.pod.screenX;
        const py = st.pod.screenY;

        // Estimated velocity vector (lime)
        const evx = BossAI.estVx;
        const evy = BossAI.estVy;
        const evMag = Math.hypot(evx, evy);
        if (evMag > 1.5) {
          const scale = Math.min(62, evMag * 1.4) / evMag;
          ctx.save();
          ctx.strokeStyle = "rgba(80, 255, 140, 0.85)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + evx * scale, py + evy * scale);
          ctx.stroke();
          ctx.restore();
        }

        // Target steering tilt vector (cyan dashed)
        if (BossAI.lastTargetTilt !== null) {
          const tx = Math.sin(BossAI.lastTargetTilt) * 44;
          const ty = -Math.cos(BossAI.lastTargetTilt) * 44;
          ctx.save();
          ctx.strokeStyle = "rgba(0, 225, 255, 0.9)";
          ctx.lineWidth = 2;
          if (ctx.setLineDash) ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + tx, py + ty);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // 2. Flat bottom HUD strip with transparent background & shadowed text (no big rectangle!)
    const W = bac.Width;
    ctx.globalAlpha = 1.0;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";

    const drawShadowText = (text, x, y, color, font = "bold 11px monospace", align = "left") => {
      ctx.font = font;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(0, 0, 0, 0.85)";
      ctx.fillText(text, x + 1, y + 1);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };

    const drawMiniKey = (x, y, w, h, label, active, activeBg = "#22d3ee", activeFg = "#04121c") => {
      if (active) {
        ctx.fillStyle = activeBg;
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeStyle = active ? activeBg : "rgba(210, 230, 250, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.stroke();
      const midX = x + w * 0.5;
      const midY = y + h * 0.5 + 0.5;
      if (active) {
        ctx.font = "bold 10px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = activeFg;
        ctx.fillText(label, midX, midY);
      } else {
        drawShadowText(label, midX, midY, "rgba(220, 235, 250, 0.78)", "bold 10px monospace", "center");
      }
    };

    const phase = isBossAI ? (BossAI.phase || "IDLE") : "ACTIVE";
    let phaseColor = "#7ce8ff";
    if (phase === "PILEDRIVE") phaseColor = "#ff6b6b";
    else if (phase === "CHASE_ARROW") phaseColor = "#ffd166";
    else if (phase === "BREAKOUT") phaseColor = "#e879f9";
    else if (phase.startsWith("GUARD")) phaseColor = "#fb923c";
    else if (phase.startsWith("RESUPPLY")) phaseColor = "#4ade80";
    else if (phase === "VICTORY") phaseColor = "#34d399";

    // Two slim rows neatly inside [H - 36, H - 4]:
    // Row 1 (center y = H - 27): Phase | Inline Keys [L][U][D][R] | Action flashes | Right-aligned action/stats
    // Row 2 (center y = H - 10): Fair estimator & perception telemetry
    const row1Y = H - 27;
    const row2Y = H - 10;
    let cx = 10;

    const phaseLabel = "AI:" + phase;
    ctx.font = "bold 12px monospace";
    drawShadowText(phaseLabel, cx, row1Y, phaseColor, "bold 12px monospace", "left");
    const phaseW = ctx.measureText(phaseLabel).width;
    cx += Math.max(122, Math.ceil(phaseW) + 12);

    // Flat inline directional keys
    const keyH = 14;
    const keyY = Math.round(row1Y - keyH * 0.5);
    drawMiniKey(cx,      keyY, 16, keyH, "L", DG2Agent._held[Keys.Left],  "#22d3ee");
    drawMiniKey(cx + 18, keyY, 16, keyH, "U", DG2Agent._held[Keys.Up],    "#22d3ee");
    drawMiniKey(cx + 36, keyY, 16, keyH, "D", DG2Agent._held[Keys.Down],  "#f59e0b");
    drawMiniKey(cx + 54, keyY, 16, keyH, "R", DG2Agent._held[Keys.Right], "#22d3ee");
    cx += 78;

    // Inline discrete action flash chips
    drawMiniKey(cx,       keyY, 30, keyH, "AID",  DG2Agent._actionFlash.aid > 0,    "#22c55e");
    drawMiniKey(cx + 33,  keyY, 34, keyH, "FUEL", DG2Agent._actionFlash.barrel > 0, "#eab308");
    drawMiniKey(cx + 70,  keyY, 34, keyH, "DOOR", DG2Agent._actionFlash.door > 0,   "#c084fc", "#0b0414");
    drawMiniKey(cx + 107, keyY, 28, keyH, "ESC",  DG2Agent._actionFlash.esc > 0,    "#f97316");
    drawMiniKey(cx + 138, keyY, 30, keyH, "CLK",  DG2Agent._actionFlash.click > 0,  "#38bdf8");
    cx += 176;

    const actStr = DG2Agent._lastActionTimer > 0
      ? DG2Agent._lastActionText
      : (isBossAI ? `Rams:${BossAI.rams} Aid:${BossAI.firstAidsUsed} Resup:${BossAI.resupplies}` : "Press K to stop");
    ctx.font = "bold 11px monospace";
    // Right-align at W - 10 if it doesn't collide with chips, else place right after chips
    const actW = ctx.measureText(actStr).width;
    const actX = Math.max(cx, W - 10 - actW);
    drawShadowText(actStr, Math.min(W - 10, actX + actW), row1Y, DG2Agent._lastActionTimer > 0 ? "#fde047" : "#cbd5e1", "bold 11px monospace", "right");

    // Row 2: Single flat line of fair estimator & perception telemetry
    if (isBossAI && st) {
      const xTxt = st.pod.x !== null ? st.pod.x.toFixed(1) : "?";
      const tgtRpmTxt = BossAI.lastTargetRpm !== null ? Math.round(BossAI.lastTargetRpm) : "-";
      const seen = [];
      if (st.visibleBoss) seen.push("BOSS");
      else if (st.redArrowAngle !== null) seen.push("ARROW");
      if (st.borderVisible) seen.push("EDGE:" + (st.borderVisible === "left" ? "L" : "R"));
      if (st.ceilingVisible) seen.push("CEIL");
      if (st.visibleSmoke && st.visibleSmoke.length > 0) seen.push("SMK:" + st.visibleSmoke.length);
      if (st.visibleBullets && st.visibleBullets.length > 0) seen.push("BUL:" + st.visibleBullets.length);
      if (!st.pod.onScreen) seen.push("OFFSCR");
      const line2 =
        `estV:(${BossAI.estVx.toFixed(0)},${BossAI.estVy.toFixed(0)})  ` +
        `RPM:${Math.round(BossAI.estRpm)}->${tgtRpmTxt}  ` +
        `Dly:${DG2Agent._reactionDelayMs}ms  ` +
        `X:${xTxt}  See:${seen.length ? seen.join(" ") : "SKY"}`;
      drawShadowText(line2, 10, row2Y, "#a7f3d0", "bold 11px monospace", "left");
    }

    ctx.restore();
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

  // Internal state estimator (pure dead-reckoning + fair delayed observations + own-input forward model)
  prevObsTime: null,
  prevY: null,
  prevX: null,
  prevVy: 0.0,
  prevBossDx: null,
  prevBossDy: null,
  offZoneOnScreenTicks: 0,
  offScreenTicks: 0,
  blindArrowTicks: 0,
  obsVx: 0.0,
  obsVy: 0.0,
  obsTilt: 0.0,
  obsRpm: 0.0,
  estVx: 0.0,
  estVy: 0.0,
  estTilt: 0.0,
  estRpm: 0.0,
  estY: 0.0,
  predDeltaX: 0.0,
  predDeltaY: 0.0,
  lastTargetTilt: null,
  lastTargetRpm: null,
  lastCmd: { up: false, down: false, left: false, right: false },
  cmdHistory: [],
  pendingAids: [],
  pendingBarrels: [],
  pendingBuys: [],
  warpCooldown: 0,
  exitCooldown: 0,

  // Inferred boss arena & combat memory
  inZoneMemory: false,
  lastArrowAngle: null,
  prevObsArrowAngle: null,
  arrowOmega: 0.0,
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
    BossAI.prevObsTime = null;
    BossAI.prevY = null;
    BossAI.prevX = null;
    BossAI.prevVy = 0.0;
    BossAI.prevBossDx = null;
    BossAI.prevBossDy = null;
    BossAI.offZoneOnScreenTicks = 0;
    BossAI.offScreenTicks = 0;
    BossAI.blindArrowTicks = 0;
    BossAI.obsVx = 0.0;
    BossAI.obsVy = 0.0;
    BossAI.obsTilt = 0.0;
    BossAI.obsRpm = 0.0;
    BossAI.estVx = 0.0;
    BossAI.estVy = 0.0;
    BossAI.estTilt = 0.0;
    BossAI.estRpm = 0.0;
    BossAI.estY = 0.0;
    BossAI.predDeltaX = 0.0;
    BossAI.predDeltaY = 0.0;
    BossAI.lastTargetTilt = null;
    BossAI.lastTargetRpm = null;
    BossAI.lastCmd = { up: false, down: false, left: false, right: false };
    BossAI.cmdHistory = [];
    BossAI.pendingAids = [];
    BossAI.pendingBarrels = [];
    BossAI.pendingBuys = [];
    BossAI.warpCooldown = 0;
    BossAI.exitCooldown = 0;
    BossAI.inZoneMemory = false;
    BossAI.lastArrowAngle = null;
    BossAI.prevObsArrowAngle = null;
    BossAI.arrowOmega = 0.0;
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

  _stepOwnPhysics(st, cmd, onGround) {
    const HZ = CONST.UpdateFrequency;
    const MASS = 11000.0;
    const TILT_STEP = Math.PI / (2.0 * HZ);

    // Tilt update
    if (onGround) {
      st.tilt = M.approach(st.tilt, 0.0, 3.0 * TILT_STEP);
    } else {
      if (cmd.left && !cmd.right) st.tilt -= TILT_STEP;
      else if (cmd.right && !cmd.left) st.tilt += TILT_STEP;
      else st.tilt = M.approach(st.tilt, 0.0, TILT_STEP);
      if (st.tilt > Math.PI) st.tilt -= 2.0 * Math.PI;
      if (st.tilt < -Math.PI) st.tilt += 2.0 * Math.PI;
    }

    // RPM update
    const fric = Math.max(0.2, st.rpm * 0.2 / 500.0);
    let rotF = 0.0;
    const adjRot = st.rpm === 0 ? 2000.0 : Math.min(2000.0, 10000.0 / st.rpm);
    if (cmd.up && !cmd.down) rotF = adjRot;
    else if (cmd.down && !cmd.up && !onGround) rotF = -adjRot;
    st.rpm = Math.max(0.0, M.approach(st.rpm, 0.0, fric) + rotF / 100.0);

    // Velocity & altitude free-flight step
    const vUp = st.vx * Math.sin(st.tilt) - st.vy * Math.cos(st.tilt);
    const lift = (st.rpm * 0.2 - vUp) * 200.0;
    const fx = Math.sin(st.tilt) * lift - st.vx * 0.01 * MASS;
    const fy = -Math.cos(st.tilt) * lift + 0.098 * MASS - st.vy * 0.01 * MASS;
    st.vx += fx / MASS;
    st.vy += fy / MASS;
    if (onGround && st.vy > 0) st.vy = 0.0;
    st.x += st.vx / HZ;
    st.y += st.vy / HZ;
  },

  _updateEstimator(state, api) {
    const pod = state.pod;
    const HZ = CONST.UpdateFrequency;
    const MASS = 11000.0;
    const delayTicks = api && api.getReactionDelayTicks ? api.getReactionDelayTicks() : 0;

    // Decrement in-flight action timers (prevents spamming during visual delay!)
    const decayQueue = (q) => {
      for (let i = q.length - 1; i >= 0; i--) {
        q[i]--;
        if (q[i] <= 0) q.splice(i, 1);
      }
    };
    decayQueue(BossAI.pendingAids);
    decayQueue(BossAI.pendingBarrels);
    decayQueue(BossAI.pendingBuys);
    if (BossAI.warpCooldown > 0) BossAI.warpCooldown--;
    if (BossAI.exitCooldown > 0) BossAI.exitCooldown--;

    if (pod.onScreen) BossAI.offScreenTicks = 0;
    else BossAI.offScreenTicks++;

    if (state.redArrowAngle !== null || state.visibleBoss) BossAI.blindArrowTicks = 0;
    else BossAI.blindArrowTicks++;

    // Detect whether this is a repeated warmup frame (same state.time during initial delay fill)
    const isFreshObs = BossAI.prevObsTime === null || state.time > BossAI.prevObsTime + 1e-6;
    BossAI.prevObsTime = state.time;

    // While inside a station, Pod physics are paused -> don't decay/integrate estimator!
    if (state.inStation) {
      BossAI.prevY = pod.y;
      BossAI.prevX = pod.x;
      BossAI.estY = pod.y;
      return;
    }

    // Command that was executing at the delayed observation's timestamp (t - delayTicks - 1)
    const obsCmd = (delayTicks > 0 && BossAI.cmdHistory.length > delayTicks)
      ? BossAI.cmdHistory[BossAI.cmdHistory.length - delayTicks - 1]
      : BossAI.lastCmd;

    // Detect teleport (Any Door) via sudden jump in Altimeter y
    const teleported = isFreshObs && BossAI.prevY !== null && Math.abs(pod.y - BossAI.prevY) > 15.0;

    if (isFreshObs) {
      // 1. Exact delayed vertical velocity from Altimeter (always visible!)
      BossAI.prevVy = BossAI.obsVy;
      if (teleported) {
        BossAI.obsVy = 0.0;
        BossAI.obsVx = 0.0;
        BossAI.prevVy = 0.0;
        BossAI.prevX = pod.x;
        BossAI.prevBossDx = null;
        BossAI.prevBossDy = null;
        BossAI.inZoneMemory = false;
        BossAI.lastArrowAngle = null;
      } else if (BossAI.prevY !== null) {
        BossAI.obsVy = (pod.y - BossAI.prevY) * HZ;
      }
      BossAI.prevY = pod.y;

      // 2 & 3. Advance delayed tilt & RPM using the command that was active at (t - delayTicks - 1)
      const tmp = { tilt: BossAI.obsTilt, rpm: BossAI.obsRpm, vx: BossAI.obsVx, vy: BossAI.obsVy, x: 0.0, y: pod.y };
      BossAI._stepOwnPhysics(tmp, obsCmd, pod.onGround);
      BossAI.obsTilt = pod.tilt !== null ? pod.tilt : tmp.tilt;
      BossAI.obsRpm = tmp.rpm;

      // Altimeter-derived RPM sanity correction at (t - delayTicks) (100% fair: purely from pod.y derivative!)
      const ayTick = BossAI.obsVy - BossAI.prevVy;
      const cosT = Math.cos(BossAI.obsTilt);
      if (!teleported && !pod.onGround && Math.abs(cosT) > 0.45 && Math.abs(ayTick) < 3.0) {
        const vUp = BossAI.obsVx * Math.sin(BossAI.obsTilt) - BossAI.prevVy * cosT;
        const liftNeeded = (0.098 - 0.01 * BossAI.prevVy - ayTick) * MASS / cosT;
        const obsRpm = M.confine((liftNeeded / 200.0 + vUp) / 0.2, 0.0, 520.0);
        BossAI.obsRpm = BossAI.obsRpm * 0.88 + obsRpm * 0.12;
      }

      // 4. Delayed horizontal velocity estimator (ZERO access to hidden pod.x when in open sky!)
      if (!teleported) {
        if (pod.x !== null && BossAI.prevX !== null) {
          BossAI.obsVx = (pod.x - BossAI.prevX) * HZ;
        } else if (state.visibleBoss && state.visibleBoss.dx !== null && BossAI.prevBossDx !== null) {
          const optVx = -(state.visibleBoss.dx - BossAI.prevBossDx) * HZ;
          const alpha = Math.abs(optVx - BossAI.obsVx) > 6.0 ? 0.9 : 0.75;
          BossAI.obsVx = BossAI.obsVx * (1.0 - alpha) + optVx * alpha;
        } else {
          BossAI.obsVx = tmp.vx;
          const smokeVx = BossAI._estimateSmokeVx(state);
          if (smokeVx !== null) {
            const err = Math.abs(smokeVx - BossAI.obsVx);
            if (err > 10.0) {
              BossAI.obsVx = BossAI.obsVx * 0.5 + smokeVx * 0.5;
            }
          }
        }
      }
      BossAI.prevX = pod.x;
    }

    // 4b. Fair Motor Forward Prediction (Efference Copy):
    //     Forward-simulate our OWN finger inputs from the last delayTicks ticks starting from
    //     the delayed observation (t - delayTicks) -> prevents 150ms self-steering oscillation!
    //     (Has ZERO access to external world events until they arrive after the reaction delay.)
    const pred = {
      tilt: BossAI.obsTilt,
      rpm: BossAI.obsRpm,
      vx: BossAI.obsVx,
      vy: BossAI.obsVy,
      x: 0.0,
      y: pod.y
    };
    const stepsToPredict = Math.min(delayTicks, BossAI.cmdHistory.length);
    const startIdx = BossAI.cmdHistory.length - stepsToPredict;
    for (let i = startIdx; i < BossAI.cmdHistory.length; i++) {
      BossAI._stepOwnPhysics(pred, BossAI.cmdHistory[i], pod.onGround && pred.y >= -0.4);
    }
    BossAI.estTilt = pred.tilt;
    BossAI.estRpm = pred.rpm;
    BossAI.estVx = pred.vx;
    BossAI.estVy = pred.vy;
    BossAI.estY = pred.y;
    BossAI.predDeltaX = pred.x;
    BossAI.predDeltaY = pred.y - pod.y;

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
      if (isFreshObs && BossAI.prevObsArrowAngle !== null) {
        const dAng = BossAI._shortestAngleDiff(BossAI.prevObsArrowAngle, state.redArrowAngle);
        BossAI.arrowOmega = BossAI.arrowOmega * 0.55 + (dAng * HZ) * 0.45;
      } else if (isFreshObs) {
        BossAI.arrowOmega = 0.0;
      }
      if (isFreshObs) BossAI.prevObsArrowAngle = state.redArrowAngle;
      BossAI.lastArrowAngle = state.redArrowAngle;
      if (BossAI.offZoneOnScreenTicks >= 3 && pod.onScreen && !state.ceilingVisible && BossAI.obsVy < 0.0) {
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
      if (isFreshObs) { BossAI.prevObsArrowAngle = null; BossAI.arrowOmega *= 0.8; }
    } else if (podWellInside || state.groundVisible) {
      // Confirmed well inside viewport (or near ground): not in boss zone
      BossAI.inZoneMemory = false;
      BossAI.offZoneOnScreenTicks++;
      if (isFreshObs) { BossAI.prevObsArrowAngle = null; BossAI.arrowOmega = 0.0; }
    } else if (!pod.onScreen) {
      // Pod went off-screen -> do NOT treat the next on-screen arrow sight as the exact arena floor!
      BossAI.offZoneOnScreenTicks = 0;
      if (isFreshObs) BossAI.arrowOmega *= 0.9;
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
    BossAI.lastTargetTilt = targetTilt;
    BossAI.lastTargetRpm = targetRpm;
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
    BossAI.cmdHistory.push(cmd);
    if (BossAI.cmdHistory.length > 40) BossAI.cmdHistory.shift();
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
    const estX = pod.x + BossAI.predDeltaX;
    const estY = BossAI.estY;
    const dx = targetX - estX;
    if (Math.abs(dx) < 0.35 && pod.onGround) {
      const idle = { up: false, down: false, left: false, right: false };
      BossAI.lastCmd = idle;
      BossAI.cmdHistory.push(idle);
      api.setControl(idle);
      return true;
    }
    const wantY = Math.abs(dx) > 1.5 ? -2.8 : -0.25;
    const maxVx = Math.abs(dx) > 12 ? 32 : 14;
    const maxTilt = Math.abs(dx) > 6 ? 0.95 : 0.45;
    const desVx = M.confine(dx * 2.0, -maxVx, maxVx);
    const desVy = M.confine((wantY - estY) * 2.5, -8, 8);
    const tilt = M.confine((desVx - BossAI.estVx) * 0.08, -maxTilt, maxTilt);
    // Compensate for BOTH 1/cos(tilt) AND propeller inflow vUp = vx*sin(tilt) - vy*cos(tilt)!
    const cosT = Math.max(0.4, Math.cos(BossAI.estTilt));
    const vUpNow = BossAI.estVx * Math.sin(BossAI.estTilt) - BossAI.estVy * cosT;
    const hoverRpm = (27.0 / cosT) + Math.max(0.0, vUpNow / 0.2);
    const rpm = (Math.abs(dx) < 0.8 && estY > -1.0)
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

    const delayTicks = api && api.getReactionDelayTicks ? api.getReactionDelayTicks() : 0;

    if (BossAI.resupplyStage === "WARP") {
      if (state.pod.y > -20) {
        // Skip MaintenancePlant detour unless HP is very low (we have billions of $ for First Aids!)
        BossAI.resupplyStage = state.hp < 450 ? "REPAIR" : "SHOP";
        return;
      }
      if (BossAI.warpCooldown > 0) {
        BossAI._emitCtrl(api, 0, 0, true);
        return;
      }
      if (state.items.anyDoor > 0) {
        const estSpd = Math.hypot(BossAI.estVx, BossAI.estVy);
        if ((estSpd > 11.0 || BossAI.estRpm > 90.0) && state.hp > 250) {
          BossAI._emitCtrl(api, 0, 0, true);
          return;
        }
        const idle = { up: false, down: false, left: false, right: false };
        BossAI.lastCmd = idle;
        BossAI.cmdHistory.push(idle);
        api.releaseAll();
        if (api.useAnyDoor()) BossAI.warpCooldown = delayTicks + 15;
      } else {
        BossAI.resupplyStage = null;
      }
      return;
    }

    if (BossAI.resupplyStage === "REPAIR") {
      if (state.openStation && state.openStation.name === "MaintenancePlant") {
        if (state.hp < state.maxHp - 1 && BossAI.shopCooldown === 0) {
          api.clickOpenStationButton("Full\r\nRepair");
          BossAI.shopCooldown = delayTicks + 8;
        } else if (BossAI.shopCooldown === 0 && BossAI.exitCooldown === 0) {
          api.exitStation();
          BossAI.exitCooldown = delayTicks + 6;
          BossAI.resupplyStage = "SHOP";
        }
        return;
      }
      if (state.inStation) {
        if (BossAI.exitCooldown === 0) { api.exitStation(); BossAI.exitCooldown = delayTicks + 6; }
        return;
      }
      BossAI._flyToSurfaceX(state, api, REPAIR_X);
      return;
    }

    if (BossAI.resupplyStage === "SHOP") {
      if (state.openStation && state.openStation.name === "GroceryStore") {
        if (state.openStation.scrollBasis < 200 && BossAI.shopCooldown === 0) {
          api.clickOpenStationButton("Page Down");
          BossAI.shopCooldown = delayTicks + 12;
          return;
        }
        // Stock up generously when wealthy to minimize resupply trips (account for in-flight buys!)
        const buyTarget = state.sky.planetsDefeated >= 8 ? 115 : (state.sky.planetsDefeated >= 5 ? 105 : 95);
        const expectedAids = state.items.firstAid + BossAI.pendingBuys.length;
        if (expectedAids < buyTarget && state.money >= state.openStation.firstAidPrice && BossAI.shopCooldown === 0) {
          if (api.clickOpenStationButton("First Aid")) {
            BossAI.pendingBuys.push(delayTicks + 2);
            BossAI.shopCooldown = 2;
          }
          return;
        }
        if (BossAI.shopCooldown === 0 && BossAI.pendingBuys.length === 0 && BossAI.exitCooldown === 0) {
          api.exitStation();
          BossAI.exitCooldown = delayTicks + 6;
          BossAI.resupplyStage = null;
          BossAI.resupplies++;
        }
        return;
      }
      if (state.inStation) {
        if (BossAI.exitCooldown === 0) { api.exitStation(); BossAI.exitCooldown = delayTicks + 6; }
        return;
      }
      BossAI._flyToSurfaceX(state, api, SHOP_X);
    }
  },

  step(state, api) {
    if (state.paused) return;
    BossAI._updateEstimator(state, api);
    const delayTicks = api && api.getReactionDelayTicks ? api.getReactionDelayTicks() : 0;

    const pod = state.pod;
    const inBossZone = state.redArrowAngle !== null ||
                       (state.visibleBoss !== null && !state.visibleBoss.dead) ||
                       BossAI.inZoneMemory;

    // 1. Always keep survival healing & refueling active (account for in-flight heals during reaction delay!)
    // Note: First Aid heals +50 HP, so healing at maxHp - 50 wastes zero HP!
    if (!state.inStation) {
      const hardBoss = state.sky.planetsDefeated >= 6; // Uranus, Neptune, Pluto (heavy missile bursts)
      const healAt = inBossZone
        ? (hardBoss ? state.maxHp - 25 : state.maxHp - 50)
        : Math.min(state.maxHp - 50, 800);
      const expectedHp = state.hp + BossAI.pendingAids.length * 50.0;
      const expectedAidsLeft = state.items.firstAid - BossAI.pendingAids.length;
      if (expectedHp <= healAt && expectedAidsLeft > 0) {
        if (api.useFirstAid()) {
          BossAI.firstAidsUsed++;
          BossAI.pendingAids.push(delayTicks + 2);
        }
      }
      const expectedFuel = state.fuel + BossAI.pendingBarrels.length * 50.0;
      const expectedBarrelsLeft = state.items.barrel - BossAI.pendingBarrels.length;
      if (expectedFuel < Math.min(state.maxFuel - 50, 350) && expectedBarrelsLeft > 0) {
        if (api.useBarrel()) {
          BossAI.barrelsUsed++;
          BossAI.pendingBarrels.push(delayTicks + 2);
        }
      }
    }

    if (BossAI.resupplyStage) {
      BossAI._stepResupply(state, api);
      return;
    }
    if (state.inStation) {
      if (BossAI.exitCooldown === 0) { api.exitStation(); BossAI.exitCooldown = delayTicks + 6; }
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
        // Approaching unexplored boss frontier -> keep vy ~ -19 blk/s (screenY ~ 60px)
        // so even a straight-up Red Arrow (50px above Pod) is strictly inside the viewport!
        if (!pod.onScreen || BossAI.estVy < -20.0) climbRpm = 165;
        else if (BossAI.estVy > -16.0) climbRpm = 270;
        else climbRpm = 215;
      }
      BossAI._emitCtrl(api, tilt, climbRpm);
      return;
    }

    // 5. FAIR BOUNDARY GUARDS (strictly from Altimeter, visible gray ceiling, and visible side border!)
    const hasExactBoss = state.visibleBoss && state.visibleBoss.dx !== null;
    const curY = BossAI.estY;
    const predY = curY + BossAI.estVy * 0.65;
    const knownTop = (state.ceilingVisible && state.ceilingRelY !== null)
      ? (pod.y + state.ceilingRelY)
      : BossAI.estAreaTop;

    // Ceiling guard (HIGHEST priority): prevent slamming or scraping the gray ceiling!
    if (knownTop !== null) {
      if (curY < knownTop + 5.0 && BossAI.estVy < 4.0) {
        BossAI.phase = "GUARD_TOP";
        const pointingDown = Math.abs(BossAI._shortestAngleDiff(BossAI.estTilt, Math.PI)) < 0.7;
        BossAI._emitCtrl(api, Math.PI, pointingDown ? 300 : 0, !pointingDown);
        return;
      }
      if ((predY < knownTop + 11.0 || curY < knownTop + 8.0) && BossAI.estVy < -8.0) {
        BossAI.phase = "GUARD_TOP";
        const alignedDown = Math.abs(BossAI._shortestAngleDiff(BossAI.estTilt, Math.PI)) < 0.8;
        BossAI._emitCtrl(api, Math.PI, alignedDown ? 380 : 120);
        return;
      }
    }

    // Floor guard: NEVER fall below the altitude where Red Arrow appeared (resets boss HP to 500!)
    const botMargin = (hasExactBoss && state.visibleBoss.dy > 0) ? 3.5 : 6.0;
    if (BossAI.estAreaBot !== null &&
        ((BossAI.estVy > 0.0 && predY > BossAI.estAreaBot - botMargin) || curY > BossAI.estAreaBot - 5.0)) {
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
    //    - From on-screen boss (dx, dy) compensated for our OWN forward displacement over delayTicks
    //      (clamped so forward-projection never flips 180 deg backward just before impact!)
    //    - Otherwise STRICTLY from the Red Arrow angle (or last observed arrow during brief blind dash)!
    let ux, uy, dist = 30.0;
    if (hasExactBoss) {
      const rawDx = state.visibleBoss.dx;
      const rawDy = state.visibleBoss.dy;
      const rawDist = Math.hypot(rawDx, rawDy) || 1.0;
      const adjDx = rawDx - BossAI.predDeltaX;
      const adjDy = rawDy - BossAI.predDeltaY;
      const adjDist = Math.hypot(adjDx, adjDy);
      if (adjDx * rawDx + adjDy * rawDy > 0.0 && adjDist > 1.5) {
        dist = adjDist;
        ux = adjDx / adjDist;
        uy = adjDy / adjDist;
      } else {
        dist = rawDist;
        ux = rawDx / rawDist;
        uy = rawDy / rawDist;
      }
    } else {
      const a = state.redArrowAngle !== null ? state.redArrowAngle : BossAI.lastArrowAngle;
      if (a === null) {
        BossAI._emitCtrl(api, 0, 140);
        return;
      }
      // Fair angular-rate lead: project delayed Red Arrow forward by arrowOmega * delaySec
      const delaySec = delayTicks / CONST.UpdateFrequency;
      const lead = M.confine(BossAI.arrowOmega * delaySec, -0.45, 0.45);
      const aPred = a + lead;
      ux = Math.sin(aPred);
      uy = -Math.cos(aPred);
    }

    // Fair visible-missile-cloud burst guard: if slow (<22 blk/s) near a dense on-screen
    // missile/bullet cluster, break out at full RPM strictly AWAY from the missile centroid!
    const estSpdNow = Math.hypot(BossAI.estVx, BossAI.estVy);
    if (BossAI.breakoutTicks === 0 && estSpdNow < 22.0 && state.visibleBullets.length >= 4) {
      let closeDanger = 0, closeMissiles = 0;
      let mx = 0.0, my = 0.0, mw = 0.0;
      for (const b of state.visibleBullets) {
        if (b.dx === null) continue;
        const bd = Math.hypot(b.dx, b.dy);
        if (bd < 5.5) {
          const isM = b.type === WeaponType.Missile;
          closeDanger += isM ? 2 : 1;
          if (isM) {
            closeMissiles++;
            const w = 1.0 / (bd + 0.5);
            mx += b.dx * w;
            my += b.dy * w;
            mw += w;
          }
        }
      }
      if (closeMissiles >= 4 || closeDanger >= 8) {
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
      // Dash along Red Arrow; if outward-pointing arrow stays off-screen >0.6s, briefly dip RPM so camera catches up!
      targetRpm = (BossAI.offScreenTicks > 18 || BossAI.blindArrowTicks > 36) ? 190 : 420;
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
