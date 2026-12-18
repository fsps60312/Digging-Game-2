#!/usr/bin/env node
// Builds web/index.html (local/GitHub Pages) and web/blogspot-post.html (Blogger HTML post)
const fs = require("fs");
const path = require("path");

const webDir = __dirname;
const srcDir = path.join(webDir, "src");
const files = [
  "01-utils.js",
  "02-gfx.js",
  "03-sound.js",
  "04-types.js",
  "05-core.js",
  "06-world.js",
  "07-stations.js",
  "08-sky.js",
  "09-game.js",
  "10-boss-ai.js"
];

let combinedJs = files.map(f => {
  const txt = fs.readFileSync(path.join(srcDir, f), "utf8");
  return `\n// --- ${f} ---\n` + txt;
}).join("\n");

// Basic safe minification + ASCII Unicode escaping so Blogspot/Blogger never turns
// non-ASCII characters (like ↑ ↓ ← → ∞ or Chinese text) into HTML entities (&#8593;) inside <script>!
function compactJs(src) {
  return src
    .split(/\r?\n/)
    .map(line => line.trimEnd())
    .filter(line => {
      const t = line.trim();
      return t.length > 0 && !t.startsWith("//");
    })
    .join("\n")
    .replace(/<\/script>/gi, "<\\/script>")
    .replace(/[^\x00-\x7F]/g, ch => "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0"));
}

const css = `
#dg2-root{max-width:760px;margin:12px auto;font-family:"Microsoft JhengHei","微軟正黑體",system-ui,-apple-system,sans-serif;color:#e2e8f0;background:#0f172a;border:1px solid #334155;border-radius:10px;padding:10px;box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#dg2-root *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
#dg2-root .dg2-header{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;font-size:13px;color:#94a3b8;flex-wrap:wrap}
#dg2-root .dg2-status{font-family:Consolas,monospace;color:#38bdf8;font-size:12px}
#dg2-root .dg2-stage{position:relative;width:100%;aspect-ratio:3/2;background:#000;border-radius:6px;overflow:hidden;border:1px solid #475569;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#dg2-root .dg2-stage:fullscreen,#dg2-root .dg2-stage:-webkit-full-screen{width:100vw;height:100vh;aspect-ratio:auto;border:none;border-radius:0;display:flex;align-items:center;justify-content:center;touch-action:none}
#dg2-root .dg2-canvas{display:block;width:100%;height:100%;outline:none;cursor:crosshair;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#dg2-root .dg2-stage:fullscreen .dg2-canvas,#dg2-root .dg2-stage:-webkit-full-screen .dg2-canvas{width:auto;height:auto;max-width:100vw;max-height:100vh;aspect-ratio:3/2;touch-action:none}
#dg2-root .dg2-touch{position:absolute;inset:0;pointer-events:none;display:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#dg2-root .dg2-touch.visible{display:block}
#dg2-root .dg2-pad{position:absolute;bottom:12px;display:flex;gap:10px;pointer-events:none}
#dg2-root .dg2-pad-left{left:12px;flex-direction:row;align-items:flex-end}
#dg2-root .dg2-pad-right{right:12px;flex-direction:column;align-items:flex-end}
#dg2-root .dg2-tbtn{width:clamp(44px,11vw,62px);height:clamp(44px,11vw,62px);border-radius:50%;border:2px solid rgba(255,255,255,0.35);background:rgba(18,24,36,0.55);color:rgba(255,255,255,0.92);font-size:18px;font-weight:700;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:pointer}
#dg2-root .dg2-tbtn small{font-size:9px;font-weight:500;opacity:0.8;margin-top:2px;pointer-events:none}
#dg2-root .dg2-tbtn.active{background:rgba(65,140,255,0.75);border-color:#9ecbff;transform:scale(0.95)}
#dg2-root .dg2-touch-bar{display:none;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
#dg2-root .dg2-touch-bar.visible{display:flex}
#dg2-root .dg2-tbtn-pill{width:auto;height:34px;border-radius:17px;padding:0 11px;font-size:12px;font-weight:600;flex-direction:row;gap:4px}
#dg2-root .dg2-bar{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;align-items:center}
#dg2-root .dg2-btn{background:#1e293b;color:#f1f5f9;border:1px solid #475569;border-radius:5px;padding:5px 10px;font-size:12px;cursor:pointer;font-family:inherit}
#dg2-root .dg2-btn:hover{background:#334155;border-color:#38bdf8}
#dg2-root .dg2-btn.dg2-on{background:#264f78;border-color:#58a6ff;color:#fff}
#dg2-root .dg2-help{display:none;margin-top:8px;padding:10px 12px;background:#1e293b;border:1px solid #334155;border-radius:6px;font-size:12px;line-height:1.6;color:#cbd5e1}
#dg2-root .dg2-help kbd{background:#0f172a;border:1px solid #475569;border-radius:3px;padding:1px 5px;font-family:Consolas,monospace;color:#f8fafc}
#dg2-root .dg2-help h4{margin:0 0 6px;color:#38bdf8;font-size:13px}
#dg2-root .dg2-help ul{margin:4px 0 0 18px;padding:0}
`.trim();

const widgetHtml = `
<div id="dg2-root">
  <div class="dg2-header">
    <strong>Digging Game 2 (鑽礦遊戲2 v2.2.16)</strong>
    <span class="dg2-status">Loading...</span>
  </div>
  <div class="dg2-stage">
    <canvas class="dg2-canvas" width="750" height="500"></canvas>
    <div class="dg2-touch" aria-label="Touch controls">
      <div class="dg2-pad dg2-pad-left">
        <div class="dg2-tbtn" data-key="Left">&#9664;<small>A</small></div>
        <div class="dg2-tbtn" data-key="Right">&#9654;<small>D</small></div>
      </div>
      <div class="dg2-pad dg2-pad-right">
        <div class="dg2-tbtn" data-key="Up">&#9650;<small>FLY</small></div>
        <div class="dg2-tbtn" data-key="Down">&#9660;<small>DIG</small></div>
      </div>
    </div>
  </div>
  <div class="dg2-touch-bar" aria-label="Touch quick items">
    <div class="dg2-tbtn dg2-tbtn-pill" data-key="D1" data-tap="1">1 Sm.Dyn</div>
    <div class="dg2-tbtn dg2-tbtn-pill" data-key="D2" data-tap="1">2 Bg.Dyn</div>
    <div class="dg2-tbtn dg2-tbtn-pill" data-key="D3" data-tap="1">3 Fuel</div>
    <div class="dg2-tbtn dg2-tbtn-pill" data-key="D4" data-tap="1">4 Aid</div>
    <div class="dg2-tbtn dg2-tbtn-pill" data-key="D5" data-tap="1">5 Door</div>
    <div class="dg2-tbtn dg2-tbtn-pill dg2-tbtn-ctrl">1-Dig</div>
    <div class="dg2-tbtn dg2-tbtn-pill" data-key="ShiftKey">5x</div>
    <div class="dg2-tbtn dg2-tbtn-pill" data-key="Escape" data-tap="1">Esc</div>
  </div>
  <div class="dg2-bar">
    <button type="button" class="dg2-btn dg2-btn-touch">Touch</button>
    <button type="button" class="dg2-btn dg2-btn-bossai">Boss AI (K)</button>
    <button type="button" class="dg2-btn dg2-btn-save">Save (Backspace)</button>
    <button type="button" class="dg2-btn dg2-btn-export">Export Save.sav</button>
    <button type="button" class="dg2-btn dg2-btn-import">Import Save.sav</button>
    <input type="file" class="dg2-file-import" accept=".sav" style="display:none" />
    <button type="button" class="dg2-btn dg2-btn-pause">Pause (P)</button>
    <button type="button" class="dg2-btn dg2-btn-mute">Sound (M)</button>
    <button type="button" class="dg2-btn dg2-btn-goodbye">Restart / GoodBye</button>
    <button type="button" class="dg2-btn dg2-btn-new">New Game</button>
    <button type="button" class="dg2-btn dg2-btn-fs">Fullscreen</button>
    <button type="button" class="dg2-btn dg2-btn-help">Controls &amp; Tips</button>
  </div>
  <div class="dg2-help">
    <h4>Controls (Click or tap the game screen first to focus &amp; enable audio)</h4>
    <ul>
      <li><kbd>↑</kbd>/<kbd>W</kbd>: Propel Up &nbsp;|&nbsp; <kbd>↓</kbd>/<kbd>S</kbd>: Slow Down (air) / Dig Down (ground) &nbsp;|&nbsp; <kbd>←</kbd><kbd>→</kbd> or <kbd>A</kbd><kbd>D</kbd>: Tilt / Drive / Dig Left &amp; Right</li>
      <li><strong>Mobile / Touch:</strong> Auto-enabled on touch screens (or click <strong>Touch</strong>). Left thumb: <strong>&#9664;/&#9654;</strong>; Right thumb: <strong>&#9650; FLY / &#9660; DIG</strong> (multi-touch supported). Touch overlay auto-hides inside Stations so you can tap station buttons freely.</li>
      <li><kbd>Right-Click Hold</kbd>: Mouse flight control &nbsp;|&nbsp; <kbd>Left-Click / Tap</kbd>: Station buttons</li>
      <li><kbd>Ctrl</kbd>: Dig one block at a time &nbsp;|&nbsp; <kbd>Shift</kbd> or <kbd>Q</kbd>: 5x Speed-up &nbsp;|&nbsp; <kbd>P</kbd>: Pause &nbsp;|&nbsp; <kbd>M</kbd>: Mute &nbsp;|&nbsp; <kbd>Backspace</kbd>: Save &nbsp;|&nbsp; <kbd>Esc</kbd>: Exit Station</li>
      <li><kbd>1</kbd> Small Dynamite &nbsp;|&nbsp; <kbd>2</kbd> Big Dynamite &nbsp;|&nbsp; <kbd>3</kbd> Barrel (+50 Fuel) &nbsp;|&nbsp; <kbd>4</kbd> First Aid (+50 HP) &nbsp;|&nbsp; <kbd>5</kbd> Any Door (Teleport to surface)</li>
      <li><kbd>N</kbd>: Toggle Auto-Miner AI &nbsp;|&nbsp; <kbd>B</kbd>: Toggle AI-Boost &nbsp;|&nbsp; <kbd>O</kbd>: Toggle Debug Monitor</li>
      <li><strong>Surface Stations (park on the green lawn):</strong> Gas Station (x=20), Ore Processing Zone (x=35), Maintenance Plant (x=50), Upgrade Plant (x=65), Grocery Store (x=80).</li>
      <li><strong>Tip:</strong> Save files are 100% compatible with the original Windows <code>Save.sav</code>! You can import/export <code>.sav</code> files directly.</li>
    </ul>
  </div>
</div>
`.trim();

const bootSnippet = (defaultBases) => `
(function() {
  "use strict";
  // Configure where Picture/ and Sound/ assets are hosted (ordered fallback list):
  var DEFAULT_ASSET_BASES = ${JSON.stringify(defaultBases)};
  var params = new URLSearchParams(window.location.search);
  var customBase = params.get("assets") || window.DG2_ASSET_BASE_URL;
  var ASSET_BASE_URLS = customBase ? [customBase] : DEFAULT_ASSET_BASES;
${compactJs(combinedJs)}
  function start() {
    var root = document.getElementById("dg2-root");
    if (root && !root.dataset.dg2Booted) {
      root.dataset.dg2Booted = "1";
      Game.Boot(root, ASSET_BASE_URLS);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
`;

// 1. Standalone local / GitHub Pages HTML
const indexHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Digging Game 2 (鑽礦遊戲2 v2.2.16)</title>
<style>
body{margin:0;padding:12px;background:#020617;min-height:100vh;box-sizing:border-box}
${css}
</style>
</head>
<body>
${widgetHtml}
<script>
${bootSnippet(["./assets/"])}
</script>
</body>
</html>
`;

// 2. Blogspot (Blogger) HTML Post Snippet (Hybrid of B)
// Uses CDATA wrapper + pure 7-bit ASCII \uXXXX escapes inside <script> so Blogger never mangles
// <, >, &, or Unicode arrows (↑ ↓ ← →) into HTML entities like &#8593;.
// Prefers GitHub Pages (Fastly CDN, no 50 MB jsDelivr repo cap, no 403 rate limits) and falls
// back to raw.githubusercontent.com with concurrency throttling + automatic retry backoff.
const BLOGSPOT_ASSET_BASES = [
  "https://fsps60312.github.io/Digging-Game-2/web/assets/",
  "https://raw.githubusercontent.com/fsps60312/Digging-Game-2/master/web/assets/"
];
const blogspotHtml = `<!--
  Digging Game 2 (鑽礦遊戲2 v2.2.16) - Blogspot HTML Post Snippet
  How to publish on blogspot.com:
    1. Push web/assets/ to your GitHub repo (fsps60312/Digging-Game-2) and enable
       GitHub Pages (Settings -> Pages -> Deploy from branch: master / root) so assets
       serve via Fastly CDN with zero 403 rate-limit issues.
       (If GitHub Pages is not enabled yet, it automatically falls back to raw.githubusercontent.com
       with throttled concurrency + exponential retry backoff.)
    2. In Blogger, create a New Post, switch to "HTML view" (do NOT switch back to Compose view),
       and paste everything below.
-->
<style>
${css}
</style>
${widgetHtml}
<script>
//<![CDATA[
${bootSnippet(BLOGSPOT_ASSET_BASES)}
//]]>
</script>
`;

fs.writeFileSync(path.join(webDir, "index.html"), indexHtml, "utf8");
fs.writeFileSync(path.join(webDir, "blogspot-post.html"), blogspotHtml, "utf8");

console.log(`Built web/index.html (${(Buffer.byteLength(indexHtml) / 1024).toFixed(1)} KB)`);
console.log(`Built web/blogspot-post.html (${(Buffer.byteLength(blogspotHtml) / 1024).toFixed(1)} KB)`);
