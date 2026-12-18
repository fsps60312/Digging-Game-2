// ============================================================================
// 09-game.js: Game_Saver (localStorage + Windows Save.sav import/export),
//             Game Main Loop, GoodBye Easter Egg, DOM Wiring
// ============================================================================

const GOODBYE_INFO =
  "Hello, Hope You Like this Game\r\n" +
  "I'm the Creator, Thanks for Playing :)\r\n" +
  "Name : 余柏序(Burney)\r\n" +
  "Email : fsps60312@yahoo.com.tw\r\n" +
  "Cellphone : 0919508359\r\n" +
  "Facebook : https://www.facebook.com/fsps60312\r\n" +
  "Description : Student on Information Section of Science Class 324 in Kaohsiung Senior High School\r\n" +
  "Please Visit Our Fans Page at : https://www.facebook.com/KSHS105.Mobius\r\n" +
  "Don't Worry, Information has Copied to Clipboard\r\n" +
  "***All Rights Reserved***";

// ---- Game_Saver (100% compatible with original Windows Save.sav!) ----
const Game_Saver = {
  STORAGE_KEY: "digging_game_2_save_v3",

  get CAN_SAVE() {
    if (Block.DiggingInfo.IS_DIGGING) return false;
    if (Pod.POS.Y < Sky.SPACE_LOW_BOUND) return false;
    if (Game.GAME_OVERED !== null) return false;
    return true;
  },

  BuildSaveString() {
    return [
      "3",
      "Upgrade", Station.UpgradePlant.SaveString(),
      "Money", Money.SaveString(),
      "GasGauge", GasGauge.SaveString(),
      "Health", Health.SaveString(),
      "Grocery", Station.GroceryStore.SaveString(),
      "Statistics", Statistics.SaveString(),
      "Pod", Pod.SaveString(),
      "Block", Block.SaveString(),
      "OreStorage", OreStorage.SaveString(),
      "Station", Station.SaveString(),
      "Sky", Sky.SaveString(),
      "UpgradeUnlockRequired", UpgradeInfo.DataBase.SaveString()
    ].join(CONST.FILLMARK0);
  },

  LoadFromString(s) {
    const data = s.split(CONST.FILLMARK0);
    let version = parseInt(data[0], 10);
    if (Number.isNaN(version)) version = -1;
    const getAfter = (label) => {
      const idx = data.indexOf(label);
      return idx >= 0 && idx + 1 < data.length ? data[idx + 1] : null;
    };
    const upg = getAfter("Upgrade"); if (upg !== null) Station.UpgradePlant.LoadString(upg, version);
    const mon = getAfter("Money"); if (mon !== null) Money.LoadString(mon);
    const gas = getAfter("GasGauge"); if (gas !== null) GasGauge.LoadString(gas);
    const hp = getAfter("Health"); if (hp !== null) Health.LoadString(hp);
    const gro = getAfter("Grocery"); if (gro !== null) Station.GroceryStore.LoadString(gro, version);
    const stat = getAfter("Statistics"); if (stat !== null) Statistics.LoadString(stat, version);
    const pod = getAfter("Pod"); if (pod !== null) Pod.LoadString(pod);
    const blk = getAfter("Block"); if (blk !== null) Block.LoadString(blk, version);
    const ore = getAfter("OreStorage"); if (ore !== null) OreStorage.LoadString(ore);
    if (version < 0) return;
    const st = getAfter("Station"); if (st !== null) Station.LoadString(st);
    const sky = getAfter("Sky"); if (sky !== null) Sky.LoadString(sky);
    const ulk = getAfter("UpgradeUnlockRequired"); if (ulk !== null) UpgradeInfo.DataBase.LoadString(ulk, version);
  },

  Save() {
    try {
      const s = Game_Saver.BuildSaveString();
      localStorage.setItem(Game_Saver.STORAGE_KEY, s);
      return true;
    } catch (err) {
      console.error("Save failed:", err);
      Win8Message.Add("Save Failed (Storage Quota)", Color.fromArgb(128, 255, 0, 0));
      return false;
    }
  },

  Load() {
    try {
      const s = localStorage.getItem(Game_Saver.STORAGE_KEY);
      if (s) {
        Game_Saver.LoadFromString(s);
        return true;
      }
    } catch (err) {
      console.warn("Saved data damaged, starting new game:", err);
      Win8Message.Add("Data Damaged, Now Start A New Game", Color.fromArgb(128, 255, 0, 0));
    }
    return false;
  },

  ExportSavFile() {
    const s = Game_Saver.BuildSaveString();
    const raw = new TextEncoder().encode(s);
    const encoded = Encoder.encodeBytes(raw);
    const blob = new Blob([encoded], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Save.sav";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  ImportSavBuffer(arrayBuffer) {
    const encoded = new Uint8Array(arrayBuffer);
    const decoded = Encoder.decodeBytes(encoded);
    const text = new TextDecoder("utf-8").decode(decoded);
    Game.ResetWorld(false);
    Game_Saver.LoadFromString(text);
    Game_Saver.Save();
    Win8Message.Add("Save.sav Imported!", Color.fromArgb(128, 0, 128, 255));
  }
};

// ---- Game ----
const Game = {
  FORM_CLOSING: false,
  FORM_CLOSING_TIME: 0.0,
  FORM_CLOSING_PERIOD: 3.0,
  FORM_CLOSING_MERGE_PERIOD: 2.0,
  GAME_OVER_PERIOD: 3.0,
  GAME_OVER_EXPLODE_PERIOD: 2.0,
  GAME_OVERED: null,
  GAME_OVER_STATE: 0.0,
  TIME: 0.0,
  EARTHQUAKE: 0.0,
  BACKUP_BACKPOS: new PointD(0, 0),
  FLUENCY: 1.0,
  _running: false,
  _rafId: 0,
  _canvas: null,
  _surface: null,
  _statusEl: null,
  _framedTimes: [],
  _showedTimes: [],

  get GAME_OVERING() { return Game.GAME_OVERED !== null && Game.GAME_OVER_STATE > 0.0; },

  Game_Over(reason) {
    if (Game.GAME_OVERED !== null) return;
    Background.CAN_PAUSE = false;
    Sound.StopAll();
    Sound.Begin("Airflow");
    Sound.Begin("Beep");
    Game.GAME_OVERED = reason;
    Game.GAME_OVER_STATE = Game.GAME_OVER_EXPLODE_PERIOD;
    Win8Message.Add("Game Over : " + Game.GAME_OVERED, Color.fromArgb(128, 128, 128, 128), 10.0);
  },

  TriggerGoodBye() {
    if (Game.FORM_CLOSING) return;
    Game.FORM_CLOSING = true;
    Game.FORM_CLOSING_TIME = 0.0;
    Game.FORM_CLOSING_PERIOD = 3.0;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(GOODBYE_INFO).catch(() => {});
    }
  },

  ResetWorld(loadSave = true) {
    Game.FORM_CLOSING = false;
    Game.FORM_CLOSING_TIME = 0.0;
    Game.FORM_CLOSING_PERIOD = 3.0;
    Game.GAME_OVERED = "";
    Game.GAME_OVER_STATE = 0.0;
    Game.EARTHQUAKE = 0.0;
    Game.TIME = 0.0;
    AI_Controler.ACTIVATED = false;
    AI_Controler.BOOSTED = false;
    DelayAction.PENDING = [];
    PodMessage.MSGS = [];
    Win8Message.Reset();
    Money.Reset(500);
    OreStorage.Reset();
    Sound.InitialComponents();
    PublicVariables.InitialComponents();
    Statistics.InitialComponents();
    Station.InitialComponents();
    Background.InitialComponents();
    Block.InitialComponents(true);
    Pod.InitialComponents();
    GasGauge.InitialComponents();
    Health.InitialComponents();
    Altimeter.InitialComponents();
    Clod.InitialComponents();
    Explode.InitialComponents();
    Sky.InitialComponents();
    if (loadSave) Game_Saver.Load();
    PublicVariables.ProcessTime = performance.now();
    Game.GAME_OVERED = null;
  },

  _getGoodByeImage() {
    const bac = Assets.get("Picture/GoodBye.webp").clone();
    bac.merge(Color.fromArgb(255, 255, 255), 0.5);
    bac.pasteText("Good Bye~~~", new Point(bac.Width - 6, bac.Height - 10), Color.fromArgb(255, 64, 0), 44, true, StringAlign.Right, StringRowAlign.Down);
    const info = GOODBYE_INFO + "\nClose in " + Math.max(0, Game.FORM_CLOSING_PERIOD - Game.FORM_CLOSING_TIME).toFixed(2) + " Secs";
    const textBmp = TextGfx.wrapToWidth(info, bac.Width, 18, Color.fromArgb(128, 0, 128), true, StringAlign.Right);
    bac.paste(textBmp, new Point(bac.Width - textBmp.Width, 0), ImagePasteMode.Transparent);
    return bac;
  },

  ProcessStep() {
    if (Game.GAME_OVERED !== null) {
      Game.GAME_OVER_STATE -= 1.0 / CONST.UpdateFrequency;
    }
    Game.TIME += 1.0 / CONST.UpdateFrequency;
    PublicVariables.Process();
    if (typeof DG2Agent !== "undefined") DG2Agent.Process();

    if (Game.EARTHQUAKE === 0.0) Game.BACKUP_BACKPOS = Background.POS.clone();
    if (Game.EARTHQUAKE > 0.0) {
      Background.POS = Game.BACKUP_BACKPOS.add(RANDOM.nextPointD(new PointD(0.2, 0.2)));
      if (Block.NullPtr === Block.Width * Block.Height) {
        Game.EARTHQUAKE = M.approach(Game.EARTHQUAKE, 1.0, 0.2 / CONST.UpdateFrequency);
      } else {
        Game.EARTHQUAKE = M.approach(Game.EARTHQUAKE, 0.0, 0.2 / CONST.UpdateFrequency);
        if (Game.EARTHQUAKE === 0.0) {
          Background.POS = Game.BACKUP_BACKPOS.clone();
          Sound.Stop("Earthquake");
          Pod.PAUSED = false;
          Win8Message.Add("After Trememdous Pressure and Crustal Uplift, large amounts of DIAMONDs have been produced. CONGRATULATE ! Now enjoy your achievement ~~~", Color.fromArgb(128, 255, 255, 255), 60.0);
          Block.NullPtr = Block.Width;
          PublicVariables.OnEarthQuakeCompleted();
        }
      }
    } else if (Game.FORM_CLOSING) {
      Game.FORM_CLOSING_TIME += 1.0 / CONST.UpdateFrequency;
      const e = PublicVariables.ONGOING_LBUTTONVENT;
      if (e && e.Location && (!e.IsKeyDown || e.FastClick)) {
        Game.FORM_CLOSING_PERIOD -= 0.5;
      }
      if (Game.FORM_CLOSING_TIME >= Game.FORM_CLOSING_PERIOD) {
        Game.FORM_CLOSING = false;
        Game.ResetWorld(true);
        return;
      }
    } else if (PublicVariables.KeyDownNow[Keys.Back]) {
      if (!Game_Saver.CAN_SAVE) {
        Win8Message.Add("You Can't Save Game Now", Color.fromArgb(128, 255, 0, 0));
      } else if (Game_Saver.Save()) {
        Win8Message.Add("Game Saved!", Color.fromArgb(128, 0, 0, 255));
      }
    }

    Pod.Process(1.0);
    Background.Process();
    Block.Process();
    Sky.Process();
    Sound.Process();
  },

  RenderFrame() {
    const bac = Game._surface;
    Background.RenderTo(bac);
    const ctx = bac.ctx;
    if (Game.EARTHQUAKE > 0.0) {
      Pod.PAUSED = true;
      ctx.save();
      ctx.fillStyle = `rgba(0,0,0,${M.confine(Game.EARTHQUAKE, 0, 1).toFixed(4)})`;
      ctx.fillRect(0, 0, bac.Width, bac.Height);
      ctx.globalAlpha = M.confine(Game.EARTHQUAKE, 0, 1);
      bac.pasteText("EARTHQUAKE!!!", bac.half(), Color.fromArgb(255, 255, 255), 52, true, StringAlign.Middle, StringRowAlign.Middle);
      ctx.restore();
    } else if (Game.FORM_CLOSING) {
      const gb = Game._getGoodByeImage();
      ctx.save();
      if (Game.FORM_CLOSING_TIME >= Game.FORM_CLOSING_MERGE_PERIOD) {
        ctx.drawImage(gb.canvas, 0, 0);
      } else {
        const ratio = M.confine(Game.FORM_CLOSING_TIME / Game.FORM_CLOSING_MERGE_PERIOD, 0, 1);
        ctx.globalAlpha = ratio;
        ctx.drawImage(gb.canvas, 0, 0);
      }
      ctx.restore();
    }
    if (typeof DG2Agent !== "undefined") DG2Agent.DrawOverlay(bac);
  },

  _loop(now) {
    if (!Game._running) return;
    Game._rafId = requestAnimationFrame(Game._loop);

    const stepMs = PublicVariables.BoostPressed ? (1000.0 / CONST.UpdateFrequency / 5.0) : (1000.0 / CONST.UpdateFrequency);
    // Avoid spiral of death if tab was backgrounded
    if (now - PublicVariables.ProcessTime > 500) {
      PublicVariables.ProcessTime = now - stepMs;
    }

    let steps = 0;
    const maxSteps = (AI_Controler.ACTIVATED && AI_Controler.BOOSTED) ? 12 : (PublicVariables.BoostPressed ? 6 : 3);
    while (PublicVariables.ProcessTime <= now && steps < maxSteps) {
      PublicVariables.ProcessTime += stepMs;
      Game.ProcessStep();
      Game._framedTimes.push(now);
      steps++;
      if (AI_Controler.ACTIVATED && AI_Controler.BOOSTED) {
        PublicVariables.ProcessTime = now;
      }
    }

    Game.RenderFrame();
    Game._showedTimes.push(now);

    while (Game._framedTimes.length > 0 && now - Game._framedTimes[0] > 500) Game._framedTimes.shift();
    while (Game._showedTimes.length > 0 && now - Game._showedTimes[0] > 500) Game._showedTimes.shift();
    Game.FLUENCY = Game._framedTimes.length > 0 ? Math.min(1.0, Game._showedTimes.length / Game._framedTimes.length) : 1.0;

    if (Game._syncTouchUi) Game._syncTouchUi();

    if (Game._statusEl) {
      const hz = (Game._showedTimes.length * 2.0).toFixed(1);
      let s = `Digging Game 2.2.16 | ${(Game.FLUENCY * 100).toFixed(1)}% (${hz} Hz)`;
      if (AI_Controler.ACTIVATED) {
        const dNames = ["Up", "Down", "Left", "Right"];
        s += ` | AI: ${dNames[AI_Controler.DIRECTION_DATA]} ${AI_Controler.LENGTH_DATA}`;
      }
      if (typeof DG2Agent !== "undefined" && DG2Agent.isActive()) {
        const b = Sky.PLANETS.length > 0 ? Sky.PLANETS[0] : null;
        if (DG2Agent._bossAIActive) {
          s += b ? ` | BossAI[${BossAI.phase}]: ${b.TEXT} ${Math.max(0, b.BLOOD).toFixed(0)}/${b.MAX_BLOOD}` : ` | BossAI: ALL CLEAR!`;
        } else {
          s += ` | Agent: ${DG2Agent._agentName}`;
        }
      }
      if (PublicVariables.MonitorVisible) {
        s += ` | Pos:(${Pod.POS.X.toFixed(1)}, ${Pod.POS.Y.toFixed(1)}) Depth:${Math.floor(Pod.POS.Y)} Objects:${Block.OBJECTS.size + Background.OBJECTS.size}`;
      }
      Game._statusEl.textContent = s;
    }
  },

  Boot(rootEl, assetBaseUrl) {
    const stage = rootEl.querySelector(".dg2-stage");
    const canvas = rootEl.querySelector(".dg2-canvas");
    const statusEl = rootEl.querySelector(".dg2-status");
    const fileInput = rootEl.querySelector(".dg2-file-import");
    const helpBox = rootEl.querySelector(".dg2-help");
    const touchLayer = rootEl.querySelector(".dg2-touch");
    const touchBar = rootEl.querySelector(".dg2-touch-bar");
    const touchToggleBtn = rootEl.querySelector(".dg2-btn-touch");
    Game._canvas = canvas;
    Game._surface = new Surface(750, 500, canvas);
    Game._statusEl = statusEl;

    const drawLoading = (done, total, rel) => {
      const ctx = Game._surface.ctx;
      ctx.fillStyle = "#0b1220";
      ctx.fillRect(0, 0, 750, 500);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = `bold 24px ${FONT_FAMILY}`;
      ctx.textAlign = "center";
      ctx.fillText("Digging Game 2 (鑽礦遊戲2 v2.2.16)", 375, 195);
      ctx.font = `16px ${FONT_FAMILY}`;
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(`Loading Assets... ${done} / ${total}`, 375, 235);
      const bw = 420, bh = 18, bx = 165, by = 258;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(bx, by, Math.round(bw * (total > 0 ? done / total : 0)), bh);
      if (rel) {
        ctx.font = `12px monospace`;
        ctx.fillStyle = "#64748b";
        ctx.fillText(rel, 375, 300);
      }
    };

    const canvasCoords = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = Math.round((e.clientX - r.left) * (750 / r.width));
      const y = Math.round((e.clientY - r.top) * (500 / r.height));
      return new Point(M.confine(x, 0, 749), M.confine(y, 0, 499));
    };

    // Multi-touch virtual controls (modeled after CSRT mobile controls)
    const activeTouchPointers = new Map(); // pointerId -> { key, btn }
    const touchKeyCounts = {};
    let touchVisible = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
    let ctrlToggleOn = false;
    let lastStationOpen = false;
    const ctrlToggleBtn = rootEl.querySelector(".dg2-tbtn-ctrl");

    const pressTouchKey = (k) => {
      if (!k) return;
      touchKeyCounts[k] = (touchKeyCounts[k] || 0) + 1;
      if (touchKeyCounts[k] === 1) PublicVariables.EnqueueKey(k, true);
    };
    const releaseTouchKey = (k) => {
      if (!k) return;
      if (!touchKeyCounts[k]) return;
      touchKeyCounts[k]--;
      if (touchKeyCounts[k] <= 0) {
        touchKeyCounts[k] = 0;
        PublicVariables.EnqueueKey(k, false);
      }
    };
    const clearAllTouchKeys = () => {
      activeTouchPointers.clear();
      for (const k of Object.keys(touchKeyCounts)) {
        if (touchKeyCounts[k] > 0) {
          touchKeyCounts[k] = 0;
          PublicVariables.EnqueueKey(k, false);
        }
      }
      if (ctrlToggleOn) {
        ctrlToggleOn = false;
        if (ctrlToggleBtn) ctrlToggleBtn.classList.remove("active");
        PublicVariables.EnqueueKey(Keys.ControlKey, false);
      }
      for (const btn of rootEl.querySelectorAll(".dg2-tbtn")) btn.classList.remove("active");
    };

    const applyTouchVisibility = () => {
      const stationOpen = Station.STATIONS.length > 0 && Station.AnyOpen();
      if (touchLayer) touchLayer.classList.toggle("visible", touchVisible && !stationOpen);
      if (touchBar) touchBar.classList.toggle("visible", touchVisible);
      if (touchToggleBtn) touchToggleBtn.classList.toggle("dg2-on", touchVisible);
      if (!touchVisible || stationOpen) {
        if (activeTouchPointers.size > 0) clearAllTouchKeys();
      }
      lastStationOpen = stationOpen;
    };

    Game._syncTouchUi = () => {
      const stationOpen = Station.STATIONS.length > 0 && Station.AnyOpen();
      if (stationOpen !== lastStationOpen) applyTouchVisibility();
    };

    const setTouchVisible = (v) => {
      touchVisible = v;
      if (!v) clearAllTouchKeys();
      applyTouchVisibility();
    };
    setTouchVisible(touchVisible);

    // Bind hold-style touch buttons (D-pad + 5x Boost)
    for (const btn of rootEl.querySelectorAll(".dg2-tbtn[data-key]")) {
      const keyName = Keys[btn.getAttribute("data-key")];
      const isTapOnly = btn.getAttribute("data-tap") === "1";
      const release = (e) => {
        const entry = activeTouchPointers.get(e.pointerId);
        if (!entry) return;
        activeTouchPointers.delete(e.pointerId);
        releaseTouchKey(entry.key);
        entry.btn.classList.remove("active");
      };
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        Sound.unlock();
        if (activeTouchPointers.has(e.pointerId)) return;
        try { btn.setPointerCapture(e.pointerId); } catch (_) {}
        activeTouchPointers.set(e.pointerId, { key: keyName, btn });
        pressTouchKey(keyName);
        btn.classList.add("active");
        if (isTapOnly) {
          setTimeout(() => {
            const cur = activeTouchPointers.get(e.pointerId);
            if (cur && cur.btn === btn) {
              activeTouchPointers.delete(e.pointerId);
              releaseTouchKey(cur.key);
              btn.classList.remove("active");
            }
          }, 120);
        }
      });
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
      btn.addEventListener("lostpointercapture", release);
      btn.addEventListener("touchstart", (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
      btn.addEventListener("touchmove", (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
      btn.addEventListener("selectstart", (e) => e.preventDefault());
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    // Bind 1-block dig (Ctrl) toggle button in touch bar
    if (ctrlToggleBtn) {
      ctrlToggleBtn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        Sound.unlock();
        ctrlToggleOn = !ctrlToggleOn;
        ctrlToggleBtn.classList.toggle("active", ctrlToggleOn);
        PublicVariables.EnqueueKey(Keys.ControlKey, ctrlToggleOn);
      });
      ctrlToggleBtn.addEventListener("touchstart", (e) => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
      ctrlToggleBtn.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    if (stage) {
      stage.addEventListener("selectstart", (e) => e.preventDefault());
      stage.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    let activeCanvasPointerId = null;
    canvas.setAttribute("tabindex", "0");
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointermove", (e) => {
      if (activeTouchPointers.has(e.pointerId)) return;
      PublicVariables.CURSOR_CLIENT = canvasCoords(e);
    });
    canvas.addEventListener("pointerdown", (e) => {
      if (activeTouchPointers.has(e.pointerId)) return;
      canvas.focus();
      Sound.unlock();
      activeCanvasPointerId = e.pointerId;
      const p = canvasCoords(e);
      PublicVariables.CURSOR_CLIENT = p;
      PublicVariables.EnqueueMouse(e.button, p, true);
    });
    const endCanvasPointer = (e) => {
      if (!Game._running) return;
      if (activeTouchPointers.has(e.pointerId)) return;
      if (activeCanvasPointerId !== null && e.pointerId !== activeCanvasPointerId) return;
      activeCanvasPointerId = null;
      const p = canvasCoords(e);
      PublicVariables.EnqueueMouse(e.button, p, false);
    };
    window.addEventListener("pointerup", endCanvasPointer);
    window.addEventListener("pointercancel", endCanvasPointer);

    const preventKeys = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Backspace"]);
    canvas.addEventListener("keydown", (e) => {
      Sound.unlock();
      if (preventKeys.has(e.code)) e.preventDefault();
      if (e.repeat) return;
      const k = mapDomKey(e);
      if (k) PublicVariables.EnqueueKey(k, true);
    });
    window.addEventListener("keyup", (e) => {
      if (!Game._running) return;
      const k = mapDomKey(e);
      if (k) PublicVariables.EnqueueKey(k, false);
    });
    canvas.addEventListener("blur", () => {
      if (!touchVisible) PublicVariables.Reset_KeyPressed(false);
    });

    // Toolbar buttons
    const bindBtn = (sel, fn) => {
      const el = rootEl.querySelector(sel);
      if (el) el.addEventListener("click", () => { Sound.unlock(); fn(); canvas.focus(); });
    };
    if (touchToggleBtn) {
      touchToggleBtn.addEventListener("click", () => { Sound.unlock(); setTouchVisible(!touchVisible); });
    }
    const bossAiBtn = rootEl.querySelector(".dg2-btn-bossai");
    if (bossAiBtn && typeof DG2Agent !== "undefined") {
      DG2Agent._onStatusChange = () => {
        bossAiBtn.classList.toggle("dg2-on", DG2Agent._bossAIActive);
      };
      bossAiBtn.addEventListener("click", () => {
        Sound.unlock();
        DG2Agent.toggleBossAI();
        canvas.focus();
      });
    }
    bindBtn(".dg2-btn-save", () => {
      if (!Game_Saver.CAN_SAVE) Win8Message.Add("You Can't Save Game Now", Color.fromArgb(128, 255, 0, 0));
      else if (Game_Saver.Save()) Win8Message.Add("Game Saved!", Color.fromArgb(128, 0, 0, 255));
    });
    bindBtn(".dg2-btn-export", () => Game_Saver.ExportSavFile());
    bindBtn(".dg2-btn-import", () => { if (fileInput) fileInput.click(); });
    if (fileInput) {
      fileInput.addEventListener("change", () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        f.arrayBuffer().then(buf => {
          try { Game_Saver.ImportSavBuffer(buf); }
          catch (err) { Win8Message.Add("Invalid Save.sav File", Color.fromArgb(128, 255, 0, 0)); }
          fileInput.value = "";
        });
      });
    }
    bindBtn(".dg2-btn-new", () => {
      if (window.confirm("Start a brand new game? (Unsaved progress will be lost)")) {
        try { localStorage.removeItem(Game_Saver.STORAGE_KEY); } catch (_) {}
        Game.ResetWorld(false);
        Win8Message.Add("New Game Started!", Color.fromArgb(128, 0, 128, 255));
      }
    });
    bindBtn(".dg2-btn-pause", () => Background.TogglePause());
    bindBtn(".dg2-btn-mute", () => Sound.Toggle());
    bindBtn(".dg2-btn-goodbye", () => {
      if (Game.GAME_OVERED !== null) Game.TriggerGoodBye();
      else Game.ResetWorld(true);
    });
    bindBtn(".dg2-btn-help", () => {
      if (helpBox) helpBox.style.display = helpBox.style.display === "none" ? "block" : "none";
    });
    bindBtn(".dg2-btn-fs", () => {
      const target = stage || rootEl;
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        const req = target.requestFullscreen || target.webkitRequestFullscreen;
        if (req) Promise.resolve(req.call(target)).catch(() => {});
      } else {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) Promise.resolve(exit.call(document)).catch(() => {});
      }
    });

    drawLoading(0, 123, "");
    Assets.loadAll(assetBaseUrl, drawLoading).then(() => {
      Game.ResetWorld(true);
      Game._running = true;
      canvas.focus();
      Game._rafId = requestAnimationFrame(Game._loop);
    });
  }
};
