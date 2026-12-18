# Digging Game 2 (`web/`) — AI & Developer Reference Notes

This directory contains a **faithful 1:1 standalone HTML5 web front-end port** of the C# WinForms game `鑽礦遊戲2` (v2.2.16), packaged for both standalone hosting (`index.html`) and direct pasting into a **blogspot.com (Blogger) HTML post** (`blogspot-post.html`).

---

## 1. Workflow & Commands

**Never hand-edit `web/index.html` or `web/blogspot-post.html`.** They are generated artifacts.

1. Edit source modules under `web/src/` (or the bundler in `web/build.js`).
2. Rebuild both HTML bundles:
   ```bash
   node web/build.js
   ```
3. Run the headless verification suite (syntax, 7-bit ASCII check, asset presence/dimensions, full gameplay simulation, and binary import of all 3 original Windows `.sav` files):
   ```bash
   node web/test_verify.js
   ```
4. Preview locally:
   ```bash
   python3 -m http.server 8000 --directory web
   # Open http://localhost:8000
   ```

---

## 2. Source Module Map (`web/src/` -> Original C#)

Files are concatenated in strict numeric order inside a single IIFE by `web/build.js`:

| Web Source | Original C# Equivalents | Responsibility |
| :--- | :--- | :--- |
| `01-utils.js` | `CONST.cs`, `Types/Enums.cs`, `Game Frame/Things.cs`, `Types/PointD.cs`, `Types/Normal Distribute.cs`, `Types/Scroll.cs`, `Encoder.cs`, `Static Methods/*.cs` | Constants, enums, DOM-to-C# `Keys` map, math/angle/point/color/random helpers, Gaussian ore distribution, XOR save encoder, `Scroll` |
| `02-gfx.js` | `Static Methods/BITMAP.cs`, `Static Methods/STRING.cs`, `MyGraphics.cs`, `MyFont.cs` | `Surface` (Canvas2D + `ImageData` pixel ops matching C# `BITMAP`), `TextGfx` wrapping/fitting, `Assets` loader with multi-host probe, concurrency cap, and retry backoff |
| `03-sound.js` | `Sound.cs` | Web Audio API SFX pool + streaming `<audio>` BGM with 3s crossfades, DirectSound dB-to-gain mapping, browser autoplay unlock, throttled SFX preloader |
| `04-types.js` | `Types/{Objects,Effect,Clod,Explode,Fume,ImpactEffect,DelayAction,Pod Message,Win8Message,MyPicture,MyButton}.cs`, `Game Frame/Arrow.cs` | Drawable base classes, particle effects, floating & Win8 notifications, UI controls |
| `05-core.js` | `Game Frame/{Statistics,Money,OreStorage,Gas Gauge,Health}.cs`, `Altimeter.cs`, `Public Variables.cs`, `AI_Controler.cs` | HUD gauges, input event queues, `N`/`B`/`O` toggles, A* auto-miner `AI_Controler` |
| `06-world.js` | `Game Frame/{Block,Background}.cs`, `Game Frame/Pod Frame/{Drill,Propel,Pod}.cs`, `Picture/Block/The Map.txt` | Terrain generation, 16 blocks, digging & speed-up, Natural Gas, lava, Earthquake `余柏序BURNEY` diamond refill, Pod physics/folding/crash impulse, camera & overlays |
| `07-stations.js` | `Types/{Station,UpgradeInfo}.cs`, `Game Frame/Station Frame/*.cs`, `Picture/Station/*/Layout Settings.txt` | All 7x9 upgrades & unlock requirements, embedded layout configs, all 5 surface stations (`Gas Station`, `Ore Processing Zone`, `Maintenance Plant`, `Grocery Store`, `Upgrade Plant`) |
| `08-sky.js` | `Types/Planet.cs`, `Game Frame/Sky Frame/*.cs`, `Game Frame/Sky Frame/Weapon Frame/*.cs` | Sun/Moon day-night orbit, all 9 boss planets (`Mercury`–`Pluto`), all weapon & bullet/missile/flame classes |
| `09-game.js` | `Game Frame/{Game,Game Saver}.cs`, `MyForm.cs`, `Resources/GoodByeInformation.txt` | Fixed 60 Hz `requestAnimationFrame` loop, `localStorage` + Windows `Save.sav` import/export, GoodBye screen & clipboard easter egg, DOM/toolbar wiring |

---

## 3. Critical Blogspot (`blogspot.com`) Pitfalls

1. **Pure 7-bit ASCII inside `<script>` is mandatory.**
   - Blogger's HTML serializer converts raw non-ASCII characters (such as `↑`, `↓`, `←`, `→`, `∞`, `微軟正黑體`, `余柏序`, `鑽礦遊戲2`) into HTML numeric entities (`&#8593;`) even inside `<script>` tags.
   - `web/build.js` (`compactJs`) converts all characters `> 0x7F` to `\uXXXX` JS Unicode escapes.
   - `web/test_verify.js` asserts `!/[^\x00-\x7F]/.test(script)` on `web/blogspot-post.html`. **Never remove this escape step or test.**
2. **Keep the `//<![CDATA[ ... //]]>` wrapper** around `<script>` in `web/blogspot-post.html` so Blogger's XML/HTML parser never corrupts `<`, `>`, or `&`.
3. **Keep `web/blogspot-post.html` well under 1 MB** (currently ~236 KB). Do not base64-inline `web/assets/` into the post HTML.
4. **Scope all CSS under `#dg2-root`** so it never breaks Blogspot themes.
5. **Publishing reminder**: In Blogger, paste into **HTML view** and do **not** switch back to Compose view (Compose view reformats inline scripts).

---

## 4. Asset Hosting & Optimization Constraints (`web/assets/`)

- **Do NOT default to jsDelivr (`cdn.jsdelivr.net/gh/...`).**
  - The repository root contains ~490 MB of split `.7z` videos (`鑽礦遊戲影片們.7z.001`–`.019`) and ~186 MB of `.wav` files, exceeding jsDelivr's **50 MB repo size cap** (returns `403 Forbidden`).
- **Configured asset host fallback order** (`web/blogspot-post.html`):
  1. `https://fsps60312.github.io/Digging-Game-2/web/assets/` (GitHub Pages / Fastly CDN — CORS-enabled, no 50 MB cap, no burst 403s)
  2. `https://raw.githubusercontent.com/fsps60312/Digging-Game-2/master/web/assets/` (automatic fallback if GitHub Pages is not enabled)
  - Can also be overridden at runtime via `?assets=https://.../` or `window.DG2_ASSET_BASE_URL`.
- **Concurrency throttling & retries**:
  - `02-gfx.js`: Max **6** concurrent image requests, up to **4** exponential-backoff retries (`300/700/1500/3000ms`), cycling alternate base URLs on later retries.
  - `03-sound.js`: Max **4** concurrent SFX `fetch()` requests, up to **3** retries (`400/1000/2200ms`); failed entries clear `Sound.loading[name]` so later playback can retry.
  - **Do not revert to unbounded `Promise.all(list.map(...))`** — firing 153 requests simultaneously causes GitHub `403 Forbidden` rate limiting.
- **Image format & exact-dimension invariants**:
  - Keep the **77 gameplay/UI/HUD/block/planet/station-panel sprites as lossless PNG**. Several routines rely on exact pixel colors, binary alpha, or dimensions:
    - `Panel/Gas Guage/Fuel.png` & `Top.png`: exact white `(255,255,255)` color-keying (`transparentize`)
    - `Effects/Clod/0..5.png` & `Maintenance Plant/Gear/Outline.png`: binary alpha masks
    - `Block/*.png`: `50x50`
    - `Pod/Machine.png`: width divisible by `30`, height `30`
    - `Pod/Drill.png`: width divisible by `15`, height `30`
    - `Gas Station/Number Monitor/Numbers.png`: width divisible by `10`
    - `Grocery Store/Items/*.png`: `100x100`
    - `Station/*/Panel.png` & `Exterior.png`: match hardcoded pixel coordinates in `STATION_LAYOUTS` (`07-stations.js`)
  - Only `GoodBye.webp` (`750x500`) and the 45 `Station/Upgrade Plant/{Engine,Drill,Tank,Shield,Cargo}/LV{0..8}.webp` icons (`300x300`) are lossy WebP (q=85).
- **Audio (`web/assets/Sound/*.mp3`)**:
  - 7 BGM tracks (`Background0`–`Background6`, 96 kbps MP3) stream via `<audio>` to avoid huge PCM decode RAM/startup latency.
  - 23 SFX clips (128 kbps MP3) decode into Web Audio `AudioBuffer`s for overlapping zero-latency playback and per-sound dB volume control (e.g., `Propel` volume scales with RPM).

---

## 5. Gameplay & Save Compatibility Invariants

- **Virtual resolution**: Always `750x500` (`Background.Size`). CSS handles responsive scaling (`aspect-ratio: 3/2`) and `canvasCoords()` maps pointer events back to `0..749 x 0..499`.
- **Binary `.sav` compatibility**: `Game_Saver` (`09-game.js`) + `Encoder.encodeBytes`/`decodeBytes` (`01-utils.js`) match the original Windows `Save.sav` format (UTF-8 version-3 string delimited by `CONST.FILLMARK0..3`, XOR-chained bytes). Keep `web/test_verify.js` passing against `鑽礦遊戲2/bin/Debug/{Save,SaveEarthquake,SaveMoney}.sav`.
- **Surface station X positions**: Gas Station `20`, Ore Processing Zone `35`, Maintenance Plant `50`, Upgrade Plant `65`, Grocery Store `80`.
- **No double-processing station controls**: `GroceryItem` instances are added to `this.CONTROLS` so `Station.Process()` already calls `.Process()` on them; do not loop `this.ITEMS` to call `.Process()` again in `Grocery_Store_Type.Process()`.
- **Earthquake Easter egg**: When `Block.NullPtr === Block.Width * Block.Height` and the player enters any station, `Game.EARTHQUAKE` ramps to `1.0`, `Block.Height` increases by `100`, and `Block.MAP` regenerates diamonds in the `THE_MAP_LINES` (`余柏序BURNEY`) pattern.

---

## 6. Mobile Touch Controls & Embedding UX (Modeled after `../CSRT/web`)

- **Auto-detect + manual toggle**: Touch controls auto-enable when `("ontouchstart" in window) || (navigator.maxTouchPoints > 0)` and can be toggled anytime via `.dg2-btn-touch` (`Touch`).
- **On-canvas multi-touch overlay (`.dg2-touch`)**:
  - Bottom-left: `◀` (`Left`) and `▶` (`Right`) side-by-side.
  - Bottom-right: `▲` (`Up` / `FLY`) stacked above `▼` (`Down` / `DIG`).
  - **Auto-hides while any Station is open** (`Station.AnyOpen()`) so station buttons are completely unobstructed on mobile screens.
- **Quick-action touch bar (`.dg2-touch-bar`)**: Shown directly beneath `.dg2-stage` when Touch mode is on, providing mobile access to Grocery items (`1`–`5`), `1-Dig` (`Ctrl` toggle), and `5x` (`ShiftKey` hold).
- **Mobile browser UX gotchas (do not regress)**:
  - Keep `-webkit-tap-highlight-color: transparent`, `user-select: none`, `-webkit-user-select: none`, and `-webkit-touch-callout: none` on `#dg2-root *`, `.dg2-stage`, `.dg2-canvas`, `.dg2-touch`, and `.dg2-tbtn`.
  - Keep `touchstart` & `touchmove` with `{ passive: false }` + `e.preventDefault()` and `contextmenu` suppression on `.dg2-tbtn` to prevent Android long-press vibration/menus.
  - Keep `touch-action: pan-y` on inline `.dg2-stage` / `.dg2-canvas` so mobile readers can scroll past the embedded Blogspot post, switching to `touch-action: none` only inside `:fullscreen` / `:-webkit-full-screen`. Touch buttons always keep `touch-action: none`.
  - Always fullscreen `.dg2-stage` (not just `<canvas>`) so `.dg2-touch` remains visible in fullscreen, and keep the fullscreen canvas sized at exact `aspect-ratio: 3/2` so `canvasCoords()` tap coordinates remain pixel-accurate.

