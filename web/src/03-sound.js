// ============================================================================
// 03-sound.js: Faithful Web Audio + Streaming BGM port of Sound.cs
// ============================================================================

const Sound = {
  PlaySound: true,
  unlocked: false,
  ctx: null,
  buffers: {},       // name -> AudioBuffer (for SFX)
  loading: {},       // name -> Promise
  loops: {},         // name -> { source, gain, looping, volumeDb }
  bgmAudios: {},     // name -> HTMLAudioElement
  volumes: {},       // name -> DirectSound hundredths-of-dB (-10000..0)
  BackgroundLength: [220, 52, 61, 53, 226, 219, 184],
  TimeRemain: 0.0,
  TransPeriod: 3.0,
  BackgroundPlayNow: -1,
  BackgroundToPlay: 0,

  SFX_NAMES: [
    "Airflow", "Beep", "Button", "Drill Folded", "Drill Folding", "Drill",
    "Earthquake", "Error", "Explode", "Fuel Critical", "Fuel Low",
    "Health Critical", "Health Low", "Large Crash", "Lava Alarm",
    "Medium Crash", "Money", "PodMessage", "Propel Folded", "Propel Folding",
    "Propel", "Small Crash", "Win8Message"
  ],

  _dbToGain(dsVol) {
    if (dsVol <= -4000) return 0.0;
    if (dsVol >= 0) return 1.0;
    return Math.pow(10.0, dsVol / 2000.0);
  },

  _soundUrl(name) {
    return Assets.baseUrl + Assets.encodeUrlPath("Sound/" + name + ".mp3");
  },

  _ensureCtx() {
    if (!Sound.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) Sound.ctx = new AC();
    }
    return Sound.ctx;
  },

  unlock() {
    const ctx = Sound._ensureCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (!Sound.unlocked) {
      Sound.unlocked = true;
      if (Sound.PlaySound && Sound.BackgroundPlayNow >= 0 && Game.GAME_OVERED === null) {
        Sound._startBgm("Background" + Sound.BackgroundPlayNow, 0);
      }
      // Restart any active looping SFX that were begun before unlock (e.g., Propel)
      for (const name of Object.keys(Sound.loops)) {
        const entry = Sound.loops[name];
        if (entry && entry.wanted && !entry.source && Sound.buffers[name]) {
          Sound._startSfxLoop(name, entry.looping);
        }
      }
    }
  },

  async _fetchAudioWithRetry(name, maxRetries = 3) {
    const encoded = Assets.encodeUrlPath("Sound/" + name + ".mp3");
    const bases = Assets.baseUrls && Assets.baseUrls.length > 0 ? Assets.baseUrls : [Assets.baseUrl];
    const startIdx = Math.max(0, bases.indexOf(Assets.baseUrl));
    const delays = [400, 1000, 2200];
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const base = bases[(startIdx + (attempt >= 2 ? attempt - 1 : 0)) % bases.length];
      try {
        const r = await fetch(base + encoded);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return await r.arrayBuffer();
      } catch (_) {
        if (attempt < maxRetries) {
          await new Promise(res => setTimeout(res, delays[attempt] || 2000));
        }
      }
    }
    return null;
  },

  _loadBuffer(name) {
    if (Sound.buffers[name]) return Promise.resolve(Sound.buffers[name]);
    if (Sound.loading[name]) return Sound.loading[name];
    const p = Sound._fetchAudioWithRetry(name, 3)
      .then(ab => {
        if (!ab) return null;
        const ctx = Sound._ensureCtx();
        if (!ctx) return null;
        return ctx.decodeAudioData(ab);
      })
      .then(buf => {
        if (buf) {
          Sound.buffers[name] = buf;
          const entry = Sound.loops[name];
          if (entry && entry.wanted && !entry.source && Sound.PlaySound && Sound.unlocked) {
            Sound._startSfxLoop(name, entry.looping);
          }
        } else {
          delete Sound.loading[name];
        }
        return buf;
      })
      .catch(() => {
        delete Sound.loading[name];
        return null;
      });
    Sound.loading[name] = p;
    return p;
  },

  _preloadAllSfxThrottled() {
    const queue = Sound.SFX_NAMES.slice();
    const CONCURRENCY = 4;
    const worker = async () => {
      while (queue.length > 0) {
        const name = queue.shift();
        await Sound._loadBuffer(name);
      }
    };
    for (let i = 0; i < CONCURRENCY; i++) worker();
  },

  _startBgm(name, volumeDb) {
    let audio = Sound.bgmAudios[name];
    if (!audio) {
      audio = new Audio();
      audio.crossOrigin = "anonymous";
      audio.preload = "auto";
      audio.src = Sound._soundUrl(name);
      Sound.bgmAudios[name] = audio;
    }
    Sound.volumes[name] = volumeDb;
    audio.volume = M.confine(Sound._dbToGain(volumeDb), 0, 1);
    audio.currentTime = 0;
    if (Sound.unlocked && Sound.PlaySound) {
      audio.play().catch(() => {});
    }
  },

  _startSfxLoop(name, looping) {
    const ctx = Sound._ensureCtx();
    const buf = Sound.buffers[name];
    if (!ctx || !buf) return;
    const prev = Sound.loops[name];
    if (prev && prev.source) {
      try { prev.source.stop(); } catch (_) {}
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = looping;
    const gain = ctx.createGain();
    const db = Sound.volumes[name] !== undefined ? Sound.volumes[name] : 0;
    gain.gain.value = Sound._dbToGain(db);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
    Sound.loops[name] = { source: src, gain, looping, wanted: true };
    if (!looping) {
      src.onended = () => {
        if (Sound.loops[name] && Sound.loops[name].source === src) {
          Sound.loops[name].source = null;
          Sound.loops[name].wanted = false;
        }
      };
    }
  },

  InitialComponents() {
    Sound.PlaySound = true;
    Sound.StopAll();
    // Preload all 23 small SFX with concurrency throttling to avoid 403 rate limits
    Sound._preloadAllSfxThrottled();
    Sound.BackgroundPlayNow = RANDOM.next(0, Sound.BackgroundLength.length - 1);
    Sound.BackgroundToPlay = Sound.BackgroundPlayNow;
    Sound.TimeRemain = Sound.BackgroundLength[Sound.BackgroundPlayNow];
    Sound.Begin("Background" + Sound.BackgroundPlayNow, false);
  },

  Begin(name, looping = true) {
    if (!Sound.PlaySound) return;
    if (name.startsWith("Background")) {
      Sound._startBgm(name, Sound.volumes[name] !== undefined ? Sound.volumes[name] : 0);
      return;
    }
    Sound.loops[name] = { source: null, gain: null, looping, wanted: true };
    if (Sound.buffers[name] && Sound.unlocked) {
      Sound._startSfxLoop(name, looping);
    } else {
      Sound._loadBuffer(name);
    }
  },

  SetVolumn(name, value) {
    Sound.volumes[name] = value;
    if (!Sound.PlaySound) return;
    const g = M.confine(Sound._dbToGain(value), 0, 1);
    if (name.startsWith("Background")) {
      const a = Sound.bgmAudios[name];
      if (a) a.volume = g;
      return;
    }
    const entry = Sound.loops[name];
    if (entry && entry.gain) {
      entry.gain.gain.value = g;
    }
  },

  Stop(name) {
    if (name.startsWith("Background")) {
      const a = Sound.bgmAudios[name];
      if (a) { a.pause(); try { a.currentTime = 0; } catch (_) {} }
      return;
    }
    const entry = Sound.loops[name];
    if (entry) {
      entry.wanted = false;
      if (entry.source) {
        try { entry.source.stop(); } catch (_) {}
        entry.source = null;
      }
    }
  },

  Play(name) {
    if (!Sound.PlaySound || !Sound.unlocked) return;
    const ctx = Sound._ensureCtx();
    const buf = Sound.buffers[name];
    if (!ctx || !buf) {
      Sound._loadBuffer(name);
      return;
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch (_) {}
  },

  StopAll() {
    for (const k of Object.keys(Sound.bgmAudios)) {
      try { Sound.bgmAudios[k].pause(); } catch (_) {}
    }
    for (const k of Object.keys(Sound.loops)) {
      const entry = Sound.loops[k];
      if (entry) {
        entry.wanted = false;
        if (entry.source) {
          try { entry.source.stop(); } catch (_) {}
          entry.source = null;
        }
      }
    }
  },

  Toggle() {
    Sound.PlaySound = !Sound.PlaySound;
    Win8Message.Add("Sound " + (Sound.PlaySound ? "On" : "Off"), Color.fromArgb(128, 0, 0, 255));
    if (!Sound.PlaySound) {
      Sound.StopAll();
    } else {
      Sound.TimeRemain = Sound.BackgroundLength[Sound.BackgroundPlayNow];
      Sound.volumes["Background" + Sound.BackgroundPlayNow] = 0;
      Sound.Begin("Background" + Sound.BackgroundPlayNow, false);
      Sound.SetVolumn("Background" + Sound.BackgroundToPlay, -4000);
      Sound.Begin("Propel", true);
    }
  },

  Process() {
    if (PublicVariables.KeyDownNow[Keys.M]) {
      Sound.Toggle();
    }
    if (!Sound.PlaySound || Game.GAME_OVERED !== null) return;
    const first = Sound.TimeRemain > Sound.TransPeriod;
    if (PublicVariables.BoostPressed) Sound.TimeRemain -= 0.2 / CONST.UpdateFrequency;
    else Sound.TimeRemain -= 1.0 / CONST.UpdateFrequency;
    if (Sound.TimeRemain <= 0.0) {
      Sound.Stop("Background" + Sound.BackgroundPlayNow);
      Sound.BackgroundPlayNow = Sound.BackgroundToPlay;
      Sound.TimeRemain += Sound.BackgroundLength[Sound.BackgroundPlayNow] - Sound.TransPeriod;
    } else if (Sound.TimeRemain <= Sound.TransPeriod) {
      if (first) {
        do {
          Sound.BackgroundToPlay = RANDOM.next(0, Sound.BackgroundLength.length - 1);
        } while (Sound.BackgroundToPlay === Sound.BackgroundPlayNow);
        Sound.volumes["Background" + Sound.BackgroundToPlay] = -4000;
        Sound.Begin("Background" + Sound.BackgroundToPlay, false);
        Sound.SetVolumn("Background" + Sound.BackgroundToPlay, -4000);
      } else {
        const ratio = (Sound.TransPeriod - Sound.TimeRemain) / Sound.TransPeriod;
        Sound.SetVolumn("Background" + Sound.BackgroundToPlay, M.round(-4000 + 4000.0 * ratio));
        Sound.SetVolumn("Background" + Sound.BackgroundPlayNow, M.round(-4000.0 * ratio));
      }
    }
  }
};
