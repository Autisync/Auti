import { STAGE_NAME, STYLE_NAME } from './pipeline.js';
import { parseCsv, pickListing, readListing, PER_RUN as MAPS_PER_RUN } from './maps.js';

// The dashboard page. One self-contained file: no build step. The only outside request is the brand
// fonts (Poppins, Roboto) from Google Fonts; everything else is served from here.
// Everything from the database or the model is inserted with textContent, never as HTML.
// Look: Auti, in the brand palette: Black and Dark Charcoal surfaces, Gold Flash accents,
// Poppins for titles and Roboto for body text, plain CSS because of the strict CSP and no-build setup.
// Brand fonts: Poppins SemiBold/Medium for titles, Roboto Regular for body. System fonts stand in if they fail to load.
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
  + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600&family=Roboto:wght@400;500;700&display=swap">';
// The Auti mark (brandbook): the A takes the text colour (white on dark), the swoosh is always Gold Flash.
const MARK_SYMBOL = '<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><symbol id="auti-mark" viewBox="50 18 742 430">'
  + '<path fill="currentColor" d="M408.85,26.69l2.79.94,12.99,23.22,9.29,15.78,13.93,24.13,12.99,22.28,13.93,24.13,25.99,44.56,27.86,48.29,6.5,11.14-1.85,1.85-39.92,6.5-30.63,6.5h-1.85l-9.29-15.78-27.86-48.29-13.93-23.22-7.44,12.08-13.93,24.13-12.99,22.28-13.93,24.13-12.99,22.28-8.35,13.93-3.71,2.79-39.92,13.93-30.63,12.08-24.13,10.2-7.44,2.79,1.85-4.64,12.08-21.37,12.99-22.28,13.93-24.13,12.99-22.28,27.86-48.29,12.99-22.28,27.86-48.29,12.99-22.28,13.93-24.13,12.99-22.28,12.08-20.43-.05.02Z"/><path fill="#B98B2F" d="M533.28,192.91l5.58,1.85,83.57,37.15,37.15,16.72,38.07,16.72,37.15,16.72,33.42,14.85,14.85,6.5v.94l-11.14-.94-37.15-3.71-27.86-1.85-21.37-.94h-77.98l-39,1.85-45.5,3.71-52,6.5-41.77,6.5-60.35,12.08-52,12.99-48.29,13.93-39.92,12.99-42.71,15.78-25.99,10.2-30.63,12.99-26.93,12.08-21.37,10.2-20.43,10.2-1.85-.94,13.93-9.29,16.72-10.2,23.22-13.93,23.22-12.99,20.43-11.14,52-25.99,26.93-12.08,25.99-11.14,33.42-12.99,27.86-10.2,38.07-12.99,34.36-10.2,55.7-13.93,44.56-9.29,39.92-6.5,38.07-4.64v-1.85l-11.14-15.78-25.99-35.27-2.79-4.64-.02-.02Z"/><path fill="currentColor" d="M572.28,310.81l3.71.94,12.99,22.28,55.7,96.56,3.71,7.44h-81.71l-7.44-12.08-13.93-24.13-12.99-22.28-27.86-48.29-6.5-11.14v-1.85l22.28-2.79,52-4.64h.05Z"/><path fill="currentColor" d="M293.72,360.04h3.71l-1.85,4.64-10.2,18.58-8.35,13.93-13.93,24.13-9.29,15.78-.94.94h-81.71l6.5-12.99,12.99-22.28,5.58-10.2,35.27-12.99,42.71-13.93,19.49-5.58.02-.02Z"/>'
  + '</symbol></svg>';
const mark = (cls, label) => '<svg class="mark ' + cls + '" viewBox="50 18 742 430" ' + (label ? 'role="img" aria-label="' + label + '"' : 'aria-hidden="true" focusable="false"') + '><use href="#auti-mark"/></svg>';
export const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#1C1C1C">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Auti">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icons/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
${FONTS}
<title>Auti</title>
<style>
  :root {
    /* Brand palette: Black #1C1C1C, Gold Flash #B98B2F, Cool White #FFFFFF, Dark Charcoal #333333.
       Greys below are tints of those; warning/danger/success are muted and used sparingly. */
    --bg: #1C1C1C; --panel: rgba(51, 51, 51, 0.42); --panel-solid: #262626;
    --ink: #FFFFFF; --muted: #A8A8A8; --dim: #858585; --line: #333333; --line-strong: #474747;
    --gold: #B98B2F; --gold-soft: rgba(185, 139, 47, 0.12); --gold-glow: rgba(185, 139, 47, 0.42);
    --silver: #E6E6E6; --silver-soft: rgba(255, 255, 255, 0.07);
    --amber: #D4874A; --amber-soft: rgba(212, 135, 74, 0.10);
    --green: #7FB38A; --green-soft: rgba(127, 179, 138, 0.12); --red: #D46A5F;
    --display: "Poppins", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    --sans: "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
    --code: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    --r: 16px;
  }
  * { box-sizing: border-box; }
  html { scroll-padding-top: 120px; }
  body {
    margin: 0; min-height: 100vh; min-height: 100dvh; color: var(--ink); font: 400 16px/1.6 var(--sans);
    background:
      radial-gradient(900px 480px at 12% -12%, rgba(185, 139, 47, 0.10), transparent 62%),
      linear-gradient(180deg, #1C1C1C 0%, #171717 100%) fixed,
      var(--bg);
    -webkit-font-smoothing: antialiased;
  }
  h1, h2, h3, h4, .hello, .item-title, .agent-name, .q-title, .alert .headline, .intro b { font-family: var(--display); }
  ::selection { background: rgba(185, 139, 47, 0.35); color: #FFFFFF; }
  :focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
  main { position: relative; z-index: 1; max-width: 860px; margin: 0 auto; padding: 0 max(16px, env(safe-area-inset-right)) calc(130px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
  button { font-family: inherit; }

  /* top bar + tabs */
  .bar { position: sticky; top: 0; z-index: 5; margin: 0 -16px; padding: calc(14px + env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));
         backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
         background: linear-gradient(to bottom, rgba(28, 28, 28, 0.94), rgba(28, 28, 28, 0.7));
         border-bottom: 1px solid var(--line); }
  .bar-in { display: flex; align-items: center; gap: 14px; }
  .mark { display: block; flex: none; }
  .mark .a { fill: currentColor; } .mark .swoosh { fill: #B98B2F; }
  .bar .mark { width: 40px; height: 23px; color: #FFFFFF; }
  .brand { font: 600 17px/1 var(--display); letter-spacing: 0.24em; margin-left: -4px; }
  .status { margin-left: auto; display: flex; align-items: center; gap: 8px; font: 12px/1 var(--display); color: var(--muted);
            border: 1px solid var(--line); border-radius: 999px; padding: 7px 12px; background: var(--panel); min-width: 0; }
  .status .label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--green); flex: none; }
  .status.bad .dot { background: var(--red); }
  .icon-btn { border: 1px solid var(--line); background: var(--panel); color: var(--muted); border-radius: 10px;
              width: 34px; height: 34px; display: grid; place-items: center; cursor: pointer; font-size: 16px; flex: none; }
  .icon-btn:hover { color: var(--gold); border-color: var(--gold-glow); }
  .tabs { display: flex; gap: 2px; margin-top: 12px; overflow-x: auto; scrollbar-width: none; }
  .tabs::-webkit-scrollbar { display: none; }
  .tab { flex: none; background: none; border: 0; border-bottom: 2px solid transparent; color: var(--muted); cursor: pointer;
         font: 500 12px/1 var(--display); letter-spacing: 0.08em; text-transform: uppercase; padding: 12px 12px 13px; }
  .tab:hover { color: var(--ink); }
  .tab[aria-selected="true"] { color: var(--gold); border-bottom-color: var(--gold); }
  .tab .n { margin-left: 6px; color: var(--dim); }
  .tab.hot .n { color: var(--amber); }

  /* common blocks */
  .hello { margin: 30px 0 4px; font-size: 26px; font-weight: 600; letter-spacing: -0.02em; }
  .sub { color: var(--muted); margin: 0; }
  .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 20px; }
  .stat { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px; cursor: pointer; text-align: left; color: inherit; font: inherit; }
  .stat:hover { border-color: var(--gold-glow); }
  .stat b { display: block; font: 600 24px/1.1 var(--display); color: var(--ink); }
  .stat.warn b { color: var(--amber); }
  .stat span { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.06em; }
  section { margin-top: 34px; }
  h2 { display: flex; align-items: center; gap: 10px; font: 500 12px/1 var(--display); text-transform: uppercase;
       letter-spacing: 0.16em; color: var(--muted); margin: 0 0 12px; }
  h2::before { content: ""; width: 14px; height: 2px; background: var(--gold); }
  h2::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, var(--line-strong), transparent); }
  .card { position: relative; background: var(--panel); border: 1px solid var(--line); border-radius: var(--r); padding: 18px 20px;
          backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .card + .card { margin-top: 12px; }
  .alert { border-color: rgba(212, 135, 74, 0.35); background: linear-gradient(135deg, var(--amber-soft), var(--panel) 55%); }
  .kicker { display: block; font: 600 11px/1 var(--display); letter-spacing: 0.16em; text-transform: uppercase; margin-bottom: 10px; }
  .alert .kicker { color: var(--amber); }
  .alert .headline { font-size: 19px; font-weight: 600; line-height: 1.45; margin: 0 0 8px; }
  .alert .why { color: var(--muted); margin: 0; }
  .focus { border-color: var(--gold-glow); background: linear-gradient(135deg, var(--gold-soft), var(--panel) 60%);
           box-shadow: 0 10px 40px -18px rgba(0,0,0,0.8); font: 500 18px/1.5 var(--display); }
  .focus .kicker { color: var(--gold); }
  .list { list-style: none; margin: 0; padding: 0; }
  .list li { display: grid; grid-template-columns: 38px 1fr; gap: 6px; padding: 12px 0; border-top: 1px solid var(--line); }
  .list li:first-child { border-top: 0; padding-top: 0; }
  .list li:last-child { padding-bottom: 0; }
  .idx { font: 600 13px/1.7 var(--display); color: var(--gold); }
  .bullet { width: 6px; height: 6px; margin: 10px 0 0 4px; border-radius: 50%; background: var(--gold); }
  .item-title { font-weight: 600; }
  .tag { display: inline-block; font: 11px/1.6 var(--display); color: var(--muted); border: 1px solid var(--line); border-radius: 6px;
         padding: 0 7px; margin-left: 8px; vertical-align: 2px; font-weight: 400; letter-spacing: 0.02em; }
  .tag.warn { color: var(--amber); border-color: rgba(212,135,74,0.4); }
  .tag.bad { color: var(--red); border-color: rgba(212,106,95,0.4); }
  .tag.ok { color: var(--green); border-color: rgba(127,179,138,0.35); }
  .detail { color: var(--muted); margin-top: 3px; font-size: 15px; }
  .empty { color: var(--muted); margin: 0; }
  .error { color: var(--red); font-size: 14px; }
  .q { font-size: 16px; }
  .more { margin-top: 14px; background: none; border: 1px solid var(--line); color: var(--gold); border-radius: 10px; padding: 9px 14px; cursor: pointer; font: 600 12px/1 var(--display); letter-spacing: 0.08em; text-transform: uppercase; }
  .more:hover { border-color: var(--gold-glow); }

  /* plans */
  .plan h3 { margin: 0 0 6px; font-size: 18px; padding-right: 100px; }
  .plan .label { font: 600 11px/1 var(--display); letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); margin: 18px 0 8px; }
  .plan ol { margin: 0; padding-left: 0; list-style: none; counter-reset: s; }
  .plan ol li { counter-increment: s; position: relative; padding-left: 30px; }
  .plan ol li + li, .plan ul li + li { margin-top: 8px; }
  .plan ol li::before { content: counter(s, decimal-leading-zero); position: absolute; left: 0; font: 600 12px/1.9 var(--display); color: var(--gold); }
  .plan ul { margin: 0; padding-left: 18px; }
  .follow .form { margin-top: 14px; }
  a.act { text-decoration: none; display: inline-block; }
  .pending { position: absolute; top: 18px; right: 20px; font: 600 10px/1 var(--display); letter-spacing: 0.14em; color: var(--amber);
             border: 1px solid rgba(212,135,74,0.4); border-radius: 999px; padding: 5px 8px; }
  .actions { display: flex; gap: 10px; margin-top: 20px; flex-wrap: wrap; align-items: center; }
  button.act, a.act { font: 600 14px/1 var(--display); border-radius: 10px; padding: 11px 18px; cursor: pointer;
               border: 1px solid var(--line); background: transparent; color: var(--ink); transition: all .15s; }
  button.act:hover, a.act:hover { border-color: var(--dim); }
  button.approve { background: var(--gold); border-color: var(--gold); color: #1C1C1C; box-shadow: 0 6px 20px -8px var(--gold-glow); }
  button.approve:hover { filter: brightness(1.08); }
  button.confirm { background: var(--amber); border-color: var(--amber); color: #1C1C1C; }
  button:disabled { opacity: 0.5; cursor: default; }
  .hint { font-size: 13px; color: var(--muted); }
  .done { display: inline-flex; align-items: center; gap: 8px; font: 600 13px/1 var(--display); letter-spacing: 0.06em; border-radius: 10px; padding: 10px 14px; margin-top: 18px; }
  .done.ok { background: var(--green-soft); color: var(--green); }
  .done.drop { background: rgba(166,166,166,0.12); color: var(--muted); }

  /* tables (projects, clients) */
  .rows { display: grid; gap: 10px; }
  .row { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; align-items: start; }
  .row .meta { font: 12px/1.6 var(--display); color: var(--muted); text-align: right; white-space: nowrap; }
  .row .desc { grid-column: 1 / -1; color: var(--muted); font-size: 15px; }
  .filters { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px; }
  .chip { background: var(--panel); border: 1px solid var(--line); color: var(--muted); border-radius: 999px; padding: 6px 12px; cursor: pointer; font: 12px/1 var(--display); }
  .chip[aria-pressed="true"] { color: var(--gold); border-color: var(--gold-glow); }
  .pager { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 14px; flex-wrap: wrap; }
  .pager .more { margin-top: 0; }
  .pager .more:disabled { opacity: 0.35; cursor: default; border-color: var(--line); }
  .pager-text { font: 12px/1 var(--display); color: var(--muted); }

  /* agents */
  .agent { display: grid; gap: 12px; }
  .agent-head { display: flex; align-items: center; gap: 12px; }
  .agent-ico { width: 40px; height: 40px; border-radius: 12px; display: grid; place-items: center; font: 600 15px/1 var(--display); flex: none;
               background: var(--gold-soft); color: var(--gold); border: 1px solid var(--gold-glow); }
  .agent-ico.companion { background: var(--silver-soft); color: var(--silver); border-color: rgba(230,230,230,0.4); }
  .agent-ico.coordinator { background: var(--amber-soft); color: var(--amber); border-color: rgba(212,135,74,0.4); }
  .agent-name { font-weight: 600; font-size: 17px; }
  details.memory { margin-top: 10px; } details.memory summary { cursor: pointer; color: var(--gold); font-size: 13px; } details.memory .detail { white-space: pre-wrap; margin-top: 6px; }
  .agent-state { margin-left: auto; font: 12px/1 var(--display); color: var(--muted); display: flex; gap: 6px; align-items: center; white-space: nowrap; }
  .usage { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .use { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; }
  .use .w { font: 600 10px/1 var(--display); letter-spacing: 0.14em; color: var(--muted); text-transform: uppercase; }
  .use .t { font: 600 18px/1.4 var(--display); color: var(--ink); margin-top: 6px; }
  .use .c { font: 12px/1.4 var(--display); color: var(--muted); }
  .meter { height: 4px; border-radius: 4px; background: var(--line); overflow: hidden; margin-top: 8px; }
  .meter i { display: block; height: 100%; background: linear-gradient(90deg, rgba(185,139,47,0.55), var(--gold)); }
  .total { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 8px; }
  .total b { font: 600 26px/1 var(--display); color: var(--ink); }

  /* journal */
  .entry { display: grid; grid-template-columns: 92px 1fr; gap: 12px; padding: 12px 0; border-top: 1px solid var(--line); }
  .entry:first-child { border-top: 0; padding-top: 0; }
  .card.entry, .card.entry:first-child { border-top: 1px solid var(--line); padding: 14px 18px; }
  .entry .body { white-space: pre-wrap; }
  .entry .when { font: 12px/1.6 var(--display); color: var(--dim); }
  .entry .who { font: 600 11px/1.6 var(--display); letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }

  /* forms (new task, new client, log contact) */
  .form { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }
  .form label { display: grid; gap: 4px; font: 600 10px/1.2 var(--display); letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
  .form label.wide { grid-column: 1 / -1; }
  .form input, .form select, .form textarea { width: 100%; box-sizing: border-box; background: rgba(20,20,20,0.6); color: var(--ink); border: 1px solid var(--line);
    border-radius: 10px; padding: 10px 12px; font: 15px/1.4 var(--sans); letter-spacing: 0; text-transform: none; color-scheme: dark; }
  .form textarea { min-height: 84px; resize: vertical; }
  .form input:focus, .form select:focus, .form textarea:focus { outline: none; border-color: var(--gold-glow); box-shadow: 0 0 0 3px var(--gold-soft); }
  .form .actions { grid-column: 1 / -1; margin-top: 4px; }
  .toolbar { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin: 28px 0 12px; }
  .toolbar + section, .toolbar + .form + section { margin-top: 22px; }
  .toolbar .more { margin-top: 0; }
  .row .acts { grid-column: 1 / -1; display: flex; gap: 8px; flex-wrap: wrap; margin-top: 6px; }
  .list .acts { display: flex; gap: 8px; margin-top: 8px; }
  .mini { background: none; border: 1px solid var(--line); color: var(--muted); border-radius: 8px; padding: 6px 10px; cursor: pointer; font: 600 11px/1 var(--display); letter-spacing: 0.06em; text-transform: uppercase; }
  .mini:hover { color: var(--gold); border-color: var(--gold-glow); }
  .mini.go { color: var(--gold); border-color: var(--gold-glow); }
  .mini.repo { text-transform: none; letter-spacing: 0; }
  .why-row { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .why-row input { min-width: 0; width: 14em; max-width: 100%; box-sizing: border-box; background: rgba(20,20,20,0.6); color: var(--ink);
    border: 1px solid var(--line); border-radius: 8px; padding: 6px 10px; font: 13px/1.4 var(--sans); color-scheme: dark; }
  .why-row input:focus { outline: none; border-color: var(--gold-glow); box-shadow: 0 0 0 3px var(--gold-soft); }
  .lesson-acts { display: flex; gap: 6px; margin-top: 6px; }
  .learned-head { font: 600 11px/1 var(--display); letter-spacing: 0.16em; text-transform: uppercase; color: var(--gold); margin-bottom: 10px; }
  .row.finished { opacity: 0.6; }
  .row > .form { grid-column: 1 / -1; margin-top: 8px; background: rgba(20,20,20,0.35); }
  .contacts { grid-column: 1 / -1; list-style: none; margin: 4px 0 0; padding: 0; font-size: 14px; color: var(--muted); }
  .contacts li { padding: 4px 0; border-top: 1px solid var(--line); }
  .contacts .when { font: 11px/1.6 var(--display); color: var(--dim); margin-right: 8px; }
  .row.finished .item-title { text-decoration: line-through; text-decoration-color: var(--dim); }

  /* projects: progress, the repo picker and the project popup */
  .pbars { display: grid; gap: 6px; margin-top: 10px; }
  .pbar { display: grid; grid-template-columns: 120px 1fr 44px; gap: 10px; align-items: center; font: 12px/1.4 var(--display); color: var(--muted); }
  .pbar .meter { margin-top: 0; }
  .pbar .pv { text-align: right; color: var(--ink); }
  .meter.time i { background: linear-gradient(90deg, rgba(230,230,230,0.35), var(--silver)); }
  .meter.money i { background: linear-gradient(90deg, rgba(127,179,138,0.5), var(--green)); }
  .meter.over i { background: var(--red); }
  .linkish { background: none; border: 0; padding: 0; color: var(--ink); cursor: pointer; text-align: left; font: inherit; font-weight: 600; }
  .linkish:hover { color: var(--gold); }
  .repo-list { display: grid; gap: 8px; margin-top: 12px; max-height: 420px; overflow-y: auto; }
  .repo-item { display: grid; gap: 2px; text-align: left; background: rgba(20,20,20,0.5); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; color: var(--ink); cursor: pointer; font: inherit; }
  .repo-item:hover { border-color: var(--gold-glow); }
  .repo-item .tag { margin-left: 0; justify-self: start; }
  .checkin { border-color: var(--gold-glow); }
  .checkin .kicker { color: var(--gold); }
  .checkin .form { margin-top: 10px; }
  .form label[hidden] { display: none; }
  .checks { display: flex; flex-wrap: wrap; gap: 6px; } .checks .tag { margin-left: 0; }
  body.locked { overflow: hidden; }
  .sheet { position: fixed; inset: 0; z-index: 40; background: rgba(0,0,0,0.62); display: grid; place-items: center; padding: 24px; }
  .sheet[hidden] { display: none; }
  .sheet-in { width: min(860px, 100%); max-height: calc(100vh - 48px); max-height: calc(100dvh - 48px); display: flex; flex-direction: column;
              background: #1F1F1F; border: 1px solid var(--line-strong); border-top: 2px solid var(--gold); border-radius: 20px; overflow: hidden;
              box-shadow: 0 0 60px -20px var(--gold-glow), 0 20px 60px rgba(0,0,0,0.6); }
  .sheet-head { display: flex; align-items: center; gap: 12px; padding: 14px 16px 14px 22px; border-bottom: 1px solid var(--line); }
  .sheet-head h3 { margin: 0; font: 600 19px/1.3 var(--display); flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sheet-body { overflow-y: auto; padding: 16px 22px 28px; }
  .ps { margin-top: 26px; }
  .ps-top { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .ps-top .tag { margin-left: 0; }
  .ps-top a.mini { text-decoration: none; margin-left: auto; }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px 16px; }
  a.gh { color: var(--muted); text-decoration: none; } a.gh:hover { color: var(--gold); }
  .facts .w { display: block; font: 600 10px/1.4 var(--display); letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); }
  .facts b { font: 500 15px/1.4 var(--display); }
  .kicker.sp { margin-top: 16px; }
  .list.ms li { grid-template-columns: 34px 1fr; align-items: start; }
  .tick { width: 24px; height: 24px; border-radius: 7px; border: 1px solid var(--line-strong); background: none; color: #1C1C1C; cursor: pointer; font: 700 14px/1 var(--display); margin-top: 2px; }
  .tick.on { background: var(--gold); border-color: var(--gold); }
  .struck { text-decoration: line-through; text-decoration-color: var(--dim); color: var(--muted); }
  .detail.late { color: var(--amber); }
  @media (max-width: 640px) {
    .sheet { padding: 0; }
    .sheet-in { max-height: none; height: 100%; border-radius: 0; border: 0; padding-top: env(safe-area-inset-top); }
    .pbar { grid-template-columns: 96px 1fr 40px; }
  }

  footer { margin-top: 48px; text-align: center; font: 11px/1.6 var(--display); color: var(--dim); letter-spacing: 0.1em; }

  /* floating dock: the Auti button opens chat, the small mic jumps straight into hands-free companion */
  .dock { position: fixed; right: max(20px, env(safe-area-inset-right)); bottom: calc(20px + env(safe-area-inset-bottom)); z-index: 20;
          display: flex; align-items: center; gap: 10px; }
  .dock[hidden] { display: none; }
  .fab { position: relative; display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 22px 0 8px; border-radius: 999px; cursor: pointer;
         border: 1px solid var(--gold-glow); background: rgba(28, 28, 28, 0.92); color: var(--ink); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
         box-shadow: 0 0 30px -12px var(--gold-glow), 0 14px 34px rgba(0,0,0,0.55); transition: transform .2s, box-shadow .2s, border-color .2s; }
  .fab:hover { transform: translateY(-2px); border-color: var(--gold); box-shadow: 0 0 40px -10px var(--gold-glow), 0 18px 40px rgba(0,0,0,0.6); }
  .fab:active { transform: scale(0.97); }
  .fab-orb { position: relative; width: 44px; height: 44px; border-radius: 50%; flex: none; display: grid; place-items: center;
             background: radial-gradient(circle at 50% 35%, #333333, #1C1C1C 72%); border: 1px solid rgba(185,139,47,0.55); }
  .fab-orb::before, .fab-orb::after { content: ""; position: absolute; inset: -6px; border-radius: 50%; border: 1px solid var(--gold-glow); animation: ripple 3.2s ease-out infinite; }
  .fab-orb::after { animation-delay: 1.6s; }
  .fab-orb .mark { width: 30px; height: 17px; color: #FFFFFF; }
  .fab-text { display: flex; flex-direction: column; align-items: flex-start; line-height: 1.1; }
  .fab-text b { font: 600 15px/1.2 var(--display); }
  .fab-text span { font: 500 10px/1.4 var(--display); color: var(--gold); letter-spacing: 0.14em; }
  .fab-mic { width: 48px; height: 48px; border-radius: 50%; cursor: pointer; display: grid; place-items: center; color: var(--ink);
             border: 1px solid var(--line-strong); background: rgba(28, 28, 28, 0.92); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
             box-shadow: 0 10px 26px rgba(0,0,0,0.5); transition: transform .2s, color .2s, border-color .2s; }
  .fab-mic:hover { transform: translateY(-2px); color: var(--gold); border-color: var(--gold-glow); }
  .fab-mic svg { width: 20px; height: 20px; }
  @keyframes ripple { from { transform: scale(0.92); opacity: 0.8; } to { transform: scale(1.45); opacity: 0; } }
  .chat { position: fixed; z-index: 30; right: 20px; bottom: 20px; width: 410px; height: min(680px, calc(100vh - 40px)); height: min(680px, calc(100dvh - 40px));
          display: flex; flex-direction: column; background: rgba(28, 28, 28, 0.97); border: 1px solid var(--line-strong); border-top: 2px solid var(--gold); border-radius: 20px;
          backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); box-shadow: 0 0 60px -20px var(--gold-glow), 0 20px 60px rgba(0,0,0,0.6); overflow: hidden; }
  .chat[hidden] { display: none; }
  .chat-head { display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 16px; border-bottom: 1px solid var(--line); }
  .seg { display: flex; background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 3px; }
  .seg button { border: 0; background: none; color: var(--muted); padding: 7px 12px; border-radius: 7px; cursor: pointer; font: 600 12px/1 var(--display); letter-spacing: 0.04em; }
  .seg button[aria-pressed="true"] { background: var(--gold-soft); color: var(--gold); }
  .seg button[data-agent="companion"][aria-pressed="true"] { background: var(--silver-soft); color: var(--silver); }
  .chat-head .icon-btn:first-of-type { margin-left: auto; }
  #speaker .on { display: none; } #speaker[aria-pressed="true"] .on { display: block; } #speaker[aria-pressed="true"] .off { display: none; }
  .msgs { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 10px; }
  .msg { max-width: 86%; padding: 10px 14px; border-radius: 14px; white-space: pre-wrap; word-wrap: break-word; font-size: 15px; line-height: 1.5; }
  .msg.user { align-self: flex-end; background: rgba(185,139,47,0.16); border: 1px solid rgba(185,139,47,0.35); border-bottom-right-radius: 4px; }
  .msg.assistant { align-self: flex-start; background: var(--panel); border: 1px solid var(--line); border-bottom-left-radius: 4px; }
  .msg.err { align-self: center; color: var(--red); font-size: 13px; background: none; }
  /* Auti's presence: a living mark beside every reply. It thinks (orbiting sparks, a turning gold halo), then speaks
     (the halo swells with the voice: --lvl is 0..1, set every frame from the audio while a reply is read aloud). */
  .turn { display: flex; align-items: flex-end; gap: 8px; align-self: flex-start; max-width: 94%; }
  .turn .msg { max-width: none; min-width: 0; }
  .aura { --tone: var(--gold); --tone-glow: var(--gold-glow); --lvl: 0; position: relative; flex: none; width: 34px; height: 34px; border-radius: 50%;
          display: grid; place-items: center; margin-bottom: 2px; }
  .aura.companion { --tone: var(--silver); --tone-glow: rgba(230,230,230,0.38); }
  .aura-core { position: relative; z-index: 1; width: 100%; height: 100%; border-radius: 50%; display: grid; place-items: center;
               background: radial-gradient(circle at 50% 32%, #3a3a3a, #1C1C1C 72%); border: 1px solid color-mix(in srgb, var(--tone) 55%, transparent);
               transform: scale(calc(1 + var(--lvl) * 0.12)); box-shadow: 0 0 calc(var(--lvl) * 22px) calc(var(--lvl) * 2px) var(--tone-glow); }
  .aura-core .mark { width: 62%; height: auto; color: #FFFFFF; }
  .aura-halo { position: absolute; inset: -4px; border-radius: 50%; opacity: 0; transition: opacity .35s;
               background: conic-gradient(from 0deg, transparent 0 55%, var(--tone) 78%, transparent 100%);
               -webkit-mask: radial-gradient(circle, transparent 62%, #000 64%); mask: radial-gradient(circle, transparent 62%, #000 64%); }
  .aura-spark { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px; border-radius: 50%; background: var(--tone);
                box-shadow: 0 0 8px 1px var(--tone-glow); opacity: 0; }
  .aura.thinking .aura-halo { opacity: 1; animation: spin 1.6s linear infinite; }
  .aura.thinking .aura-core { animation: breathe 2.4s ease-in-out infinite; }
  .aura.thinking .aura-spark { opacity: 1; animation: orbit 2.2s cubic-bezier(.5,.1,.5,.9) infinite; }
  .aura.thinking .aura-spark:nth-of-type(2) { animation-delay: -.73s; width: 3px; height: 3px; }
  .aura.thinking .aura-spark:nth-of-type(3) { animation-delay: -1.46s; width: 2px; height: 2px; }
  .aura.speaking .aura-halo { opacity: calc(0.35 + var(--lvl)); animation: spin 3.2s linear infinite; transform: scale(calc(1 + var(--lvl) * 0.25)); }
  .aura.arrive .aura-core { animation: arrive .6s cubic-bezier(.2,1.6,.4,1); }
  @keyframes orbit { from { transform: rotate(0deg) translateX(22px) scale(1); } 50% { transform: rotate(180deg) translateX(25px) scale(1.4); } to { transform: rotate(360deg) translateX(22px) scale(1); } }
  @keyframes arrive { 0% { transform: scale(.86); box-shadow: 0 0 0 0 var(--tone-glow); } 60% { box-shadow: 0 0 0 10px transparent; } 100% { transform: scale(1); } }
  /* while Auti works on an answer: a line that says what it is doing, with a gold sheen passing over it */
  .msg.thinking { display: flex; align-items: center; gap: 10px; padding: 10px 14px; min-height: 42px; }
  .think-line { font: 500 13px/1.3 var(--display); letter-spacing: 0.02em; transition: opacity .3s, transform .3s;
                background: linear-gradient(100deg, var(--muted) 0 40%, #FFFFFF 50%, var(--muted) 60% 100%); background-size: 250% 100%;
                -webkit-background-clip: text; background-clip: text; color: transparent; animation: sheen 2.2s linear infinite; }
  .think-line.out { opacity: 0; transform: translateY(-4px); }
  .think-wave { display: inline-flex; gap: 3px; align-items: center; height: 14px; flex: none; }
  .think-wave i { width: 3px; height: 100%; border-radius: 2px; background: var(--gold); animation: wave 1s ease-in-out infinite; transform-origin: center; }
  .companion-turn .think-wave i { background: var(--silver); }
  .think-wave i:nth-child(2) { animation-delay: -.8s; } .think-wave i:nth-child(3) { animation-delay: -.6s; } .think-wave i:nth-child(4) { animation-delay: -.4s; }
  @keyframes wave { 0%, 100% { transform: scaleY(.25); opacity: .5; } 50% { transform: scaleY(1); opacity: 1; } }
  @keyframes sheen { from { background-position: 125% 0; } to { background-position: -125% 0; } }
  /* a new reply writes itself in, word by word, behind a gold caret */
  .msg .w { opacity: 0; filter: blur(3px); animation: word .38s ease forwards; }
  .msg.writing::after { content: ""; display: inline-block; width: 2px; height: 1em; margin-left: 2px; vertical-align: -2px; background: var(--gold); animation: blink .9s steps(2) infinite; }
  @keyframes word { to { opacity: 1; filter: none; } }
  @keyframes blink { 50% { opacity: 0; } }
  .intro { color: var(--muted); font-size: 14px; text-align: center; margin: auto 10px; }
  .intro b { display: block; color: var(--ink); font-size: 16px; margin-bottom: 6px; }
  .compose { display: flex; gap: 8px; padding: 12px; border-top: 1px solid var(--line); align-items: flex-end; }
  .compose textarea { flex: 1; resize: none; max-height: 120px; background: var(--panel); border: 1px solid var(--line); color: var(--ink);
                      border-radius: 12px; padding: 10px 12px; font: 15px/1.4 var(--sans); outline: none; }
  .compose textarea:focus { border-color: var(--gold-glow); }
  .round { width: 42px; height: 42px; border-radius: 50%; border: 1px solid var(--line); background: var(--panel); color: var(--ink); cursor: pointer; display: grid; place-items: center; flex: none; font-size: 17px; }
  .round.send { background: var(--gold); border-color: var(--gold); color: #1C1C1C; }
  .round.live { border-color: var(--red); color: var(--red); box-shadow: 0 0 0 3px rgba(212,106,95,0.25); }
  .drive-toggle { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 0 12px 12px; }
  .drive-toggle button { flex: 1; border: 1px dashed var(--line); background: none; color: var(--muted); border-radius: 12px; padding: 10px; cursor: pointer; font: 600 12px/1 var(--display); letter-spacing: 0.08em; text-transform: uppercase; }
  .drive-toggle button:hover { color: var(--gold); border-color: var(--gold-glow); }
  .drive { position: absolute; inset: 0; z-index: 5; background: radial-gradient(420px 360px at 50% 46%, rgba(185,139,47,0.10), transparent 70%), #1C1C1C;
           display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 26px; padding: 24px; text-align: center; }
  .drive[hidden] { display: none; }
  .big-orb { --size: 170px; --lvl: 0; position: relative; margin: 34px 0; width: var(--size); height: var(--size); border-radius: 50%; cursor: pointer; display: grid; place-items: center; padding: 0;
             background: radial-gradient(circle at 50% 32%, #3a3a3a, #1C1C1C 70%); border: 1px solid rgba(185,139,47,0.55);
             box-shadow: 0 0 0 10px rgba(185,139,47,0.05), 0 0 calc(60px + var(--lvl) * 70px) calc(-14px + var(--lvl) * 16px) var(--gold-glow);
             transform: scale(calc(1 + var(--lvl) * 0.06)); transition: box-shadow .3s, border-color .3s; }
  .big-orb .mark { position: relative; z-index: 1; width: 56%; height: auto; color: #FFFFFF; filter: drop-shadow(0 0 calc(var(--lvl) * 14px) rgba(185,139,47,0.8)); }
  /* the turning halo (thinking) and the ring of voice bars around the orb */
  .big-orb::before { content: ""; position: absolute; inset: -14px; border-radius: 50%; opacity: 0; transition: opacity .3s;
                     background: conic-gradient(from 0deg, transparent 0 60%, rgba(185,139,47,0.25) 75%, var(--gold) 98%, transparent 100%);
                     -webkit-mask: radial-gradient(circle, transparent 66%, #000 67.5%); mask: radial-gradient(circle, transparent 66%, #000 67.5%); }
  .big-orb::after { content: ""; position: absolute; inset: 14%; border-radius: 50%; pointer-events: none;
                    background: radial-gradient(circle, rgba(185,139,47,calc(0.06 + var(--lvl) * 0.3)), transparent 70%); }
  .orb-bars { position: absolute; inset: 0; pointer-events: none; }
  .orb-bars i { position: absolute; left: 50%; bottom: 50%; width: 3px; height: 26px; margin-left: -1.5px; border-radius: 3px; transform-origin: 50% 100%;
                background: linear-gradient(to top, rgba(185,139,47,0.35), var(--gold)); opacity: .55;
                transform: rotate(var(--a)) translateY(calc(var(--size) / -2 - 12px)) scaleY(var(--s, 0.12)); }
  .big-orb.listening { border-color: var(--gold); box-shadow: 0 0 0 12px rgba(185,139,47,0.10), 0 0 80px -6px var(--gold-glow); }
  .big-orb.listening .orb-bars i { opacity: .8; }
  .big-orb.thinking::before { opacity: 1; animation: spin 1.4s linear infinite; }
  .big-orb.thinking .mark { animation: breathe 2.4s ease-in-out infinite; }
  .big-orb.speaking { border-color: var(--gold); }
  .big-orb.speaking .orb-bars i { opacity: 1; }
  .drive-state { font: 500 13px/1 var(--display); letter-spacing: 0.2em; text-transform: uppercase; color: var(--gold); }
  .drive-heard { color: var(--ink); font-size: 18px; min-height: 2.8em; max-width: 320px; }
  /* voice choice for spoken replies */
  .voice-set { display: flex; gap: 8px; align-items: center; padding: 10px 12px; border-bottom: 1px solid var(--line); }
  .voice-set[hidden] { display: none; }
  .voice-set { flex-wrap: wrap; }
  .voice-use { flex-basis: 100%; font-size: 12px; color: var(--muted); }
  .voice-use[hidden] { display: none; }
  .voice-use .meter { margin-top: 6px; }
  .meter.warn i { background: #d9a441; } .meter.full i { background: #d9534f; }
  .voice-set label { font: 500 10px/1 var(--display); letter-spacing: 0.14em; text-transform: uppercase; color: var(--muted); flex: none; }
  .voice-set select { flex: 1; min-width: 0; background: var(--panel-solid); color: var(--ink); border: 1px solid var(--line-strong); border-radius: 10px;
                      padding: 8px 10px; font: 14px/1.2 var(--sans); color-scheme: dark; }
  .voice-set select:focus { outline: none; border-color: var(--gold); }
  .voice-set .mini { flex: none; color: var(--gold); border-color: var(--gold-glow); }
  .moods { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 10px 12px; border-bottom: 1px solid var(--line); }
  .moods::-webkit-scrollbar { display: none; }
  .moods[hidden] { display: none; }
  .mood { flex: none; display: inline-flex; align-items: center; gap: 6px; background: var(--panel); border: 1px solid var(--line); color: var(--muted);
          border-radius: 999px; padding: 7px 12px; cursor: pointer; font: 500 12px/1 var(--display); }
  .mood:hover { color: var(--ink); }
  .mood[aria-pressed="true"] { color: #FFFFFF; background: rgba(185,139,47,0.22); border-color: var(--gold); }
  .drive .moods { position: absolute; top: env(safe-area-inset-top); left: 0; right: 0; border-bottom: 0; padding: 16px; justify-content: safe center; }
  .note { align-self: center; font: 500 11px/1 var(--display); letter-spacing: 0.12em; text-transform: uppercase; color: var(--gold); padding: 4px 0; }
  .drive-exit { background: none; border: 1px solid var(--line); color: var(--muted); border-radius: 999px; padding: 10px 18px; cursor: pointer; font: 600 12px/1 var(--display); letter-spacing: 0.1em; }

  /* motion */
  .rise { opacity: 0; transform: translateY(8px); animation: rise .45s ease forwards; }
  @keyframes rise { to { opacity: 1; transform: none; } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes breathe { 50% { transform: scale(1.07); } }
  .skeleton { height: 92px; border-radius: var(--r); margin-top: 12px; border: 1px solid var(--line);
              background: linear-gradient(90deg, var(--panel) 0%, rgba(185,139,47,0.06) 50%, var(--panel) 100%);
              background-size: 200% 100%; animation: shimmer 1.4s linear infinite; }
  @keyframes shimmer { to { background-position: -200% 0; } }
  /* CRM */
  .stats.six { grid-template-columns: repeat(3, 1fr); margin-top: 8px; }
  .stats.six b { font-size: 19px; }
  .tbl-wrap { overflow-x: auto; background: var(--panel); border: 1px solid var(--line); border-radius: var(--r); }
  table.grid { border-collapse: collapse; width: 100%; font-size: 14px; }
  table.grid th { font: 600 10px/1.4 var(--display); letter-spacing: 0.1em; text-transform: uppercase; color: var(--muted); text-align: left; padding: 10px 14px; border-bottom: 1px solid var(--line); white-space: nowrap; }
  table.grid td { padding: 10px 14px; border-bottom: 1px solid var(--line); vertical-align: top; }
  table.grid tr:last-child td { border-bottom: 0; }
  input.search { width: 100%; box-sizing: border-box; background: rgba(20,20,20,0.6); color: var(--ink); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; font: inherit; margin-bottom: 12px; }
  input.search:focus { outline: none; border-color: var(--gold-glow); }
  ol.steps { margin: 12px 0 0; padding-left: 20px; } ol.steps li + li { margin-top: 6px; }
  .empty.small { font: 12px/1.6 var(--display); color: var(--dim); margin-top: 18px; }
  /* today */
  .today-head .sub { font: 13px/1.6 var(--display); }
  .pulse { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 20px; }
  .kpi { position: relative; display: flex; flex-direction: column; gap: 2px; text-align: left; color: inherit; cursor: pointer;
         background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 12px 14px 13px; font: inherit; min-width: 0; }
  .kpi:hover { border-color: var(--gold-glow); }
  .kpi::before { content: ""; position: absolute; left: 0; top: 14px; bottom: 14px; width: 2px; border-radius: 2px; background: var(--gold); opacity: 0.8; }
  .kpi.warn::before { background: var(--amber); opacity: 1; } .kpi.bad::before { background: var(--red); opacity: 1; }
  .kpi-group { font: 600 10px/1 var(--display); letter-spacing: 0.16em; text-transform: uppercase; color: var(--dim); }
  .kpi b { font: 600 22px/1.25 var(--display); color: var(--ink); margin-top: 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kpi.warn b { color: var(--amber); } .kpi.bad b { color: var(--red); }
  .kpi-label { font-size: 12px; color: var(--ink); }
  .kpi-hint { font-size: 11px; color: var(--muted); }
  .queue { padding: 6px 0; }
  .q-row { display: grid; grid-template-columns: 10px 1fr auto; gap: 12px; align-items: center; padding: 12px 18px; border-top: 1px solid var(--line); }
  .q-row:first-child { border-top: 0; }
  .q-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--gold); }
  .q-row.now .q-dot { background: var(--red); }
  .q-row.soon .q-dot { background: var(--amber); }
  .q-title { font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
  .q-kind { font: 600 10px/1 var(--display); letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted);
            border: 1px solid var(--line); border-radius: 6px; padding: 3px 6px; margin-right: 8px; vertical-align: 2px; }
  .q-why { font-size: 13px; color: var(--muted); margin-top: 2px; overflow-wrap: anywhere; }
  .queue > .more, .queue .pager { margin: 8px 18px 6px; }
  .two-col { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 0 24px; align-items: start; }
  .two-col > .col:only-child { grid-column: 1 / -1; }
  .mini-list { list-style: none; margin: 0; padding: 0; }
  .mini-list li { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-top: 1px solid var(--line); font-size: 14px; }
  .mini-list li:first-child { border-top: 0; padding-top: 0; }
  .mini-list .r { font-family: var(--display); color: var(--muted); white-space: nowrap; }

  /* side menu on wide screens */
  .side { display: none; }
  @media (min-width: 1100px) {
    main { max-width: 1240px; }
    .tabs { display: none; }
    .bar-in { padding-bottom: 14px; }
    .layout { display: grid; grid-template-columns: 188px minmax(0, 1fr); gap: 32px; }
    .side { display: flex; flex-direction: column; gap: 2px; position: sticky; top: 84px; align-self: start; padding-top: 26px; }
    .side-group { font: 600 10px/1 var(--display); letter-spacing: 0.18em; text-transform: uppercase; color: var(--dim); margin: 16px 0 6px 12px; }
    .side-group:first-child { margin-top: 0; }
    .side-tab { display: flex; justify-content: space-between; align-items: center; background: none; border: 1px solid transparent; border-radius: 10px;
                color: var(--muted); cursor: pointer; font: 500 13px/1 var(--display); padding: 10px 12px; text-align: left; }
    .side-tab:hover { color: var(--ink); background: var(--panel); }
    .side-tab[aria-selected="true"] { color: var(--gold); background: var(--gold-soft); border-color: rgba(185,139,47,0.25); }
    .side-tab .n { font: 12px/1 var(--display); color: var(--dim); }
    .side-tab.hot .n { color: var(--amber); }
  }
  @media (max-width: 860px) { .two-col { grid-template-columns: minmax(0, 1fr); } .pulse { grid-template-columns: repeat(2, 1fr); } }
  @media (max-width: 600px) { .q-row { padding: 12px 14px; gap: 10px; } .kpi b { font-size: 19px; } }

  /* leads */
  .lead > * { grid-column: 1 / -1; }
  .lead > .item-title { grid-column: 1; }
  .lead > .meta { grid-column: 2; }
  .lead .services { display: flex; flex-wrap: wrap; gap: 6px; margin: 6px 0; }
  .tag.svc { color: var(--gold); }
  .lead a.tel { color: var(--gold); text-decoration: none; font-weight: 500; }
  .form input[type=file] { padding: 8px 0; border: 0; background: none; color: var(--muted); }
  .lead .links { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 8px; font-size: 13px; }
  .lead .links a { color: var(--muted); text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere; }
  .lead form.card { margin-top: 10px; }
  details.audit { margin-top: 8px; border-left: 2px solid var(--gold); padding-left: 10px; }
  details.audit summary { cursor: pointer; line-height: 1.45; }
  details.audit summary b { color: var(--gold); }
  details.audit .audit-h { margin-top: 10px; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
  details.audit .checks { margin-top: 8px; }
  details.audit .links { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 8px; font-size: 13px; }
  details.audit .links a { color: var(--muted); text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere; }
  /* the lead playbook: where leads stand, and the three ways to say a message */
  .pipeline { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
  .pipe-step { border: 1px solid var(--line); border-radius: 12px; padding: 10px; position: relative; }
  .pipe-step b { display: block; font: 600 20px/1.1 var(--display); color: var(--ink); }
  .pipe-step span { font: 11px/1.3 var(--display); color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
  .pipe-step.hot { border-color: var(--gold-glow); } .pipe-step.hot b { color: var(--gold); }
  .follow .styles { margin: 10px 0 2px; }
  @media (max-width: 760px) { .pipeline { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  @media (max-width: 600px) { .lead > .item-title, .lead > .meta { grid-column: 1 / -1; } .lead > .meta { text-align: left; white-space: normal; } }

  /* documents */
  .doc-row { cursor: pointer; }
  .doc-row:hover, .doc-row:focus-visible { border-color: var(--gold-glow); outline: none; }
  .doc-bar .more { margin-top: 0; }
  .doc-bar .spacer { flex: 1; }
  .doc-paper h1.doc-title { font-size: 22px; line-height: 1.3; margin: 0 0 4px; }
  .doc-paper .doc-meta { font: 12px/1.6 var(--display); color: var(--dim); margin-bottom: 18px; }
  .md { font-size: 15px; line-height: 1.65; overflow-wrap: anywhere; }
  .md h2, .md h3, .md h4, .md h5 { display: block; font: 600 15px/1.4 var(--display); text-transform: none; letter-spacing: 0; color: var(--gold); margin: 22px 0 8px; }
  .md h2 { font-size: 18px; } .md h3 { font-size: 16px; }
  .md > :first-child { margin-top: 0; }
  .md p { margin: 0 0 12px; }
  .md ul, .md ol { margin: 0 0 12px; padding-left: 24px; }
  .md li { margin: 3px 0; }
  .md li > ul, .md li > ol { margin: 4px 0 0; }
  .md ul.checks { list-style: none; padding-left: 4px; }
  .md ul.checks > li { padding-left: 1.6em; text-indent: -1.6em; }
  .md .box { color: var(--gold); display: inline-block; width: 1.6em; text-indent: 0; }
  .md strong { color: var(--ink); }
  .md .tbl { overflow-x: auto; margin: 0 0 14px; }
  .md table { border-collapse: collapse; width: 100%; font-size: 14px; }
  .md th, .md td { border: 1px solid var(--line); padding: 7px 10px; text-align: left; vertical-align: top; }
  .md th { font: 600 11px/1.4 var(--display); letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted); background: rgba(185,139,47,0.04); }
  .md hr { border: 0; border-top: 1px solid var(--line); margin: 18px 0; }
  .doc-edit textarea[name="body"] { min-height: 60vh; font: 13px/1.55 var(--code); }
  .notice { color: var(--green); font: 12px/1.6 var(--display); margin: 0 0 12px; }
  @media print {
    body.printing { background: #fff; color: #000; }
    body.printing::before, body.printing .bar, body.printing .dock, body.printing .chat, body.printing .doc-bar { display: none !important; }
    body.printing main { max-width: none; padding: 0; }
    body.printing .rise { animation: none; opacity: 1; transform: none; }
    body.printing .doc-paper { background: #fff; border: 0; box-shadow: none; padding: 0; color: #000; }
    body.printing .doc-paper .doc-meta { display: none; }
    body.printing .md h2, body.printing .md h3, body.printing .md h4, body.printing .md h5, body.printing .md strong, body.printing .md .box { color: #000; }
    body.printing .md th, body.printing .md td { border-color: #999; color: #000; background: none; }
    body.printing .md table, body.printing .md li { break-inside: avoid; }
  }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } .rise { opacity: 1; transform: none; } }
  @media (max-width: 600px) {
    .stats.six { grid-template-columns: repeat(2, 1fr); }
    .hello { font-size: 22px; }
    .stats { grid-template-columns: repeat(2, 1fr); }
    .stat b { font-size: 20px; }
    .card { padding: 16px; }
    .usage { grid-template-columns: 1fr 1fr 1fr; gap: 6px; }
    .use { padding: 8px; } .use .t { font-size: 15px; }
    .entry { grid-template-columns: 1fr; gap: 2px; }
    .chat { inset: 0; width: auto; height: auto; border-radius: 0; border: 0; padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }
    .fab { padding: 0 8px; } .fab-text { display: none; }
    .msg { max-width: 92%; }
    .big-orb { --size: 150px; }
  }
</style>
</head>
<body>
${MARK_SYMBOL}
<main>
  <div class="bar">
    <div class="bar-in">
      ${mark('', '')}
      <span class="brand">AUTI</span>
      <span class="status" id="status"><span class="dot"></span><span class="label" id="status-text">Connecting…</span></span>
      <button class="icon-btn" id="refresh" title="Refresh" aria-label="Refresh">↻</button>
      <button class="icon-btn" id="logout" title="Sign out" aria-label="Sign out">⏻</button>
    </div>
    <div class="tabs" role="tablist" id="tabs"></div>
  </div>
  <div class="layout">
    <nav class="side" id="side" aria-label="Sections"></nav>
    <div id="root"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
  </div>
  <footer>PLANS, CLIENT MESSAGES AND MONEY WAIT FOR YOUR APPROVAL</footer>
</main>

<div class="dock" id="dock">
  <button class="fab-mic" id="fab-mic" aria-label="Hands-free companion" title="Hands-free companion">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>
  </button>
  <button class="fab" id="fab" aria-label="Ask Auti" title="Ask Auti">
    <span class="fab-orb">${mark('', '')}</span>
    <span class="fab-text"><b>Ask Auti</b><span>TYPE OR TALK</span></span>
  </button>
</div>
<div class="chat" id="chat" hidden role="dialog" aria-label="Chat">
  <div class="chat-head">
    <div class="seg" id="seg">
      <button data-agent="assistant" aria-pressed="true">Auti</button>
      <button data-agent="companion" aria-pressed="false">Companion</button>
    </div>
    <button class="icon-btn" id="speaker" title="Read replies aloud" aria-label="Read replies aloud" aria-pressed="false"><svg class="on" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg><svg class="off" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/></svg></button>
    <button class="icon-btn" id="voice-btn" title="Choose the speaking voice" aria-label="Choose the speaking voice" aria-expanded="false" aria-controls="voice-set"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg></button>
    <button class="icon-btn" id="clear" title="New conversation" aria-label="New conversation">⟲</button>
    <button class="icon-btn" id="close" title="Close" aria-label="Close">✕</button>
  </div>
  <div class="voice-set" id="voice-set" hidden>
    <label for="voice">Voice</label>
    <select id="voice"></select>
    <button type="button" class="mini" id="voice-test">Test</button>
    <div class="voice-use" id="voice-use" hidden></div>
  </div>
  <div class="moods" id="moods" role="group" aria-label="Companion mood" hidden></div>
  <div class="msgs" id="msgs" aria-live="polite"></div>
  <div class="drive-toggle"><button id="drive-on"><svg viewBox="0 0 24 24" width="14" height="14" style="vertical-align:-2px;margin-right:6px" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>Hands-free voice</button></div>
  <form class="compose" id="compose">
    <textarea id="input" rows="1" placeholder="Ask Auti…" aria-label="Message"></textarea>
    <button type="button" class="round" id="mic" title="Speak" aria-label="Speak"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
    <button type="submit" class="round send" title="Send" aria-label="Send">↑</button>
  </form>
  <div class="drive" id="drive" hidden>
    <div class="moods" id="drive-moods" role="group" aria-label="Companion mood"></div>
    <div class="drive-state" id="drive-state">Tap to talk</div>
    <button class="big-orb" id="big-orb" aria-label="Talk">${mark('', '')}</button>
    <div class="drive-heard" id="drive-heard"></div>
    <button class="drive-exit" id="drive-off">EXIT HANDS-FREE</button>
  </div>
</div>

<div class="sheet" id="sheet" hidden role="dialog" aria-modal="true" aria-labelledby="sheet-title">
  <div class="sheet-in">
    <div class="sheet-head"><h3 id="sheet-title">Project</h3><button class="icon-btn" id="sheet-close" title="Close" aria-label="Close">✕</button></div>
    <div class="sheet-body" id="sheet-body"></div>
  </div>
</div>
<script>
const $ = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };
const when = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const ago = (t) => {
  if (!t) return 'never';
  const m = Math.round((Date.now() - new Date(t)) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60); if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24); return d < 30 ? d + ' d ago' : day(t);
};
const fmtTok = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n);
const fmtUsd = (c) => c == null ? 'n/a' : '$' + (c < 0.01 && c > 0 ? c.toFixed(4) : c.toFixed(2));
const human = (s) => String(s || '').replace(/_/g, ' ');
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Working late.' : h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.'; };
const store = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} } };
// Saved chats and settings moved from 'synaut.*' to 'auti.*' with the rename: copy any old value across once, so nothing is lost.
for (const where of ['localStorage', 'sessionStorage']) {
  try {
    const st = window[where];
    const old = [];
    for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k && k.indexOf('synaut.') === 0) old.push(k); }
    for (const k of old) if (st.getItem('auti.' + k.slice(7)) === null) st.setItem('auti.' + k.slice(7), st.getItem(k));
  } catch {}
}
let delay = 0;
const rise = (el) => { el.classList.add('rise'); el.style.animationDelay = (delay += 50) + 'ms'; return el; };
const section = (title, ...children) => { const s = rise($('section')); s.append($('h2', null, title), ...children); return s; };
const card = (...children) => { const c = $('div', 'card'); c.append(...children); return c; };
const emptyCard = (text) => card($('p', 'empty', text));

// Long lists show 12 at a time with a pager underneath; 12 or fewer show no pager. Counts elsewhere stay the full total.
const PAGE_SIZE = 12;
const pages = {};   // remembers each list's page across refreshes
function paged(key, items, build) {
  const box = $('div', 'paged');
  const paint = () => {
    const last = Math.max(0, Math.ceil(items.length / PAGE_SIZE) - 1);
    const page = pages[key] = Math.min(Math.max(0, pages[key] || 0), last);
    const from = page * PAGE_SIZE;
    box.replaceChildren(build(items.slice(from, from + PAGE_SIZE)));
    if (!last) return;
    const nav = $('nav', 'pager'); nav.setAttribute('aria-label', 'Pages');
    const turn = (to) => { pages[key] = to; paint(); if (box.getBoundingClientRect().top < 0) box.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const prev = $('button', 'more', '‹ Previous'); prev.disabled = page === 0; prev.onclick = () => turn(page - 1);
    const next = $('button', 'more', 'Next ›'); next.disabled = page === last; next.onclick = () => turn(page + 1);
    const text = $('span', 'pager-text', (from + 1) + '–' + Math.min(from + PAGE_SIZE, items.length) + ' of ' + items.length + ' · page ' + (page + 1) + ' of ' + (last + 1));
    nav.append(prev, text, next); box.append(nav);
  };
  paint(); return box;
}
const pagedRows = (key, items, row, cls = 'rows') => paged(key, items, (slice) => { const d = $('div', cls); slice.forEach((it) => d.append(row(it))); return d; });
const pagedCards = (key, items, row) => paged(key, items, (slice) => { const d = $('div', 'cards'); slice.forEach((it) => d.append(row(it))); return d; });

/* ---------- tabs ---------- */
// Tabs in the order of a working day, grouped for the side menu on wide screens.
const TABS = [
  ['overview', 'Today', 'Daily'], ['approvals', 'Approvals', 'Daily'],
  ['crm', 'CRM', 'Business'], ['leads', 'Leads', 'Business'], ['clients', 'Clients', 'Business'],
  ['tasks', 'Tasks', 'Delivery'], ['projects', 'Projects', 'Delivery'],
  ['documents', 'Documents', 'Library'], ['journal', 'Journal', 'Library'],
  ['agents', 'Agents', 'Auti'],
];
let data = null;
let current = (location.hash || '#overview').slice(1);
if (!TABS.some(([id]) => id === current)) current = 'overview';

function drawTabs() {
  const el = document.getElementById('tabs'); el.replaceChildren();
  const side = document.getElementById('side'); side.replaceChildren();
  const counts = data ? { approvals: data.approvals.length + (data.followUps?.length || 0) + (data.crmRequests?.length || 0), tasks: data.tasks.filter((t) => !['done', 'cancelled'].includes(t.state)).length, projects: data.projects.length, clients: data.clients.filter((c) => c.status === 'active').length, leads: (data.leads || []).filter((l) => l.status === 'new').length } : {};
  let group = null;
  TABS.forEach(([id, label, g]) => {
    const make = (cls) => {
      const b = $('button', cls + (id === 'approvals' && counts.approvals ? ' hot' : ''), label);
      b.setAttribute('aria-selected', String(id === current));
      if (counts[id] != null) b.append($('span', 'n', String(counts[id])));
      b.onclick = () => go(id); return b;
    };
    const t = make('tab'); t.setAttribute('role', 'tab'); el.append(t);
    if (g !== group) { side.append($('div', 'side-group', g)); group = g; }
    side.append(make('side-tab'));
  });
}
function go(id) {
  current = id; history.replaceState(null, '', '#' + id);
  drawTabs(); draw(); window.scrollTo({ top: 0 });
}

/* ---------- views ---------- */
function stat(n, label, warn, tab) {
  const s = $('button', 'stat' + (warn ? ' warn' : '')); s.append($('b', null, String(n)), $('span', null, label));
  s.onclick = () => go(tab); return s;
}

// Today: the day's decisions first, then the numbers behind them, then Auti's reading of the company.
// CRM figures load on their own, so the page never waits on the CRM.
function kpi(group, value, label, hint, tone, tab, target) {
  const s = $('button', 'kpi' + (tone ? ' ' + tone : ''));
  s.append($('span', 'kpi-group', group), $('b', null, String(value)), $('span', 'kpi-label', label));
  if (hint) s.append($('span', 'kpi-hint', hint));
  s.onclick = () => { go(tab); if (target) setTimeout(() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' }), 80); };
  return s;
}
const SEV = { now: 0, soon: 1, info: 2 };
// Everything waiting on the owner, from every corner of Auti, in one ranked list.
function decisionQueue() {
  const items = [];
  const add = (sev, kind, title, why, label, fn) => items.push({ sev, kind, title, why, label, fn });
  const b = data.latest?.brief;
  (data.crmRequests || []).forEach((r) => add('now', 'CRM change', r.summary, r.reason || 'Proposed by Auti', 'Review', () => go('approvals')));
  (data.approvals || []).forEach((a) => add('soon', 'Plan', a.title, a.objective || 'A plan from the coordinator', 'Review', () => go('approvals')));
  if (data.followUps?.length) add('now', 'Follow-ups', data.followUps.length + ' message draft' + (data.followUps.length > 1 ? 's' : '') + ' ready to send',
    data.followUps.slice(0, 3).map((f) => f.client).join(', ') + (data.followUps.length > 3 ? ' and more' : ''), 'Review', () => go('approvals'));
  const crm = crmData && !crmData.error && crmData.connected ? crmData : null;
  if (crm) {
    crm.overdue_invoices.slice(0, 3).forEach((i) => add('now', 'Overdue invoice', (i.client_name || 'A client') + ' · ' + money(i.total, i.currency),
      'Invoice ' + (i.invoice_number || '') + (i.due_date ? ' was due ' + day(i.due_date) : ''), 'Chase', () => openChat('assistant', 'Help me chase the overdue invoice ' + (i.invoice_number || '') + ' from ' + (i.client_name || 'this client') + ': ')));
    // New clients waiting on us: an onboarding step past its date (from the steps set up on their CRM card).
    (crm.onboarding || []).filter((o) => o.overdue.length).slice(0, 3).forEach((o) => add('now', 'Onboarding', o.client + ': ' + o.overdue[0].step,
      o.overdue[0].days + ' day' + (o.overdue[0].days === 1 ? '' : 's') + ' late' + (o.overdue.length > 1 ? ', ' + (o.overdue.length - 1) + ' more step' + (o.overdue.length > 2 ? 's' : '') + ' late' : ''),
      'Open', () => { go('crm'); setTimeout(() => document.getElementById('crm-onboarding')?.scrollIntoView({ behavior: 'smooth' }), 80); }));
    if (crm.draft_invoices?.late_fees?.count) add('now', 'Late payment fees to check', crm.draft_invoices.late_fees.count + ' late fee' + (crm.draft_invoices.late_fees.count > 1 ? 's' : '') + ' drafted',
      'Invoices still unpaid past the grace days: check each one (a business client, no payment plan agreed) and issue it or delete it in Billing', 'Open', () => go('crm'));
    if (crm.draft_invoices?.count) add('now', 'Invoices to send', crm.draft_invoices.count + ' draft invoice' + (crm.draft_invoices.count > 1 ? 's' : '') + ' not issued yet',
      'Raised from subscriptions or a set-up' + (crm.draft_invoices.oldest_days ? ', oldest ' + crm.draft_invoices.oldest_days + ' days' : '') + ': issue and send them from Billing in the CRM', 'Open', () => go('crm'));
    crm.expiring_subscriptions.filter((s) => !s.end_date || (new Date(s.end_date) - Date.now()) < 14 * 864e5).slice(0, 3)
      .forEach((s) => add('soon', 'Renewal', (s.client_name || 'A client') + ' · ' + (s.service_name || 'service'), 'Ends ' + (s.end_date ? day(s.end_date) : 'soon') + (s.auto_renew ? ', renews automatically' : ', no auto-renew'), 'Open', () => { go('crm'); setTimeout(() => document.getElementById('crm-renewals')?.scrollIntoView({ behavior: 'smooth' }), 80); }));
  }
  const overdueClients = data.clients.filter((c) => c.status === 'active' && c.flag === 'overdue');
  if (overdueClients.length) add('soon', 'Clients', overdueClients.length + ' client' + (overdueClients.length > 1 ? 's' : '') + ' overdue for contact',
    overdueClients.slice(0, 3).map((c) => c.name).join(', '), 'Open', () => go('clients'));
  (b?.questions_for_owner || []).forEach((q) => add('soon', 'Question', q, 'The coordinator needs your answer', 'Answer', () => openChat('assistant', 'About your question: "' + q + '"\\n\\n')));
  const strong = (data.leads || []).filter((l) => l.status === 'new' && l.fit >= 4);
  if (strong.length) add('info', 'Leads', strong.length + ' strong lead' + (strong.length > 1 ? 's' : '') + ' to look at',
    strong.slice(0, 3).map((l) => l.company).join(', '), 'Open', () => go('leads'));
  (data.checkins || []).forEach((c) => add('now', 'Project check-in', c.project + ': no activity for ' + c.quiet_days + ' days', 'How is it going? Ongoing, obstacle, waiting, paused or done', 'Answer', () => openProject(c.project_id)));
  (data.projects || []).filter((p) => p.has_intake === false && p.github_repo).slice(0, 3)
    .forEach((p) => add('soon', 'Project', 'Tell Auti about ' + p.name, 'Goals, specification, budget and timeline, so it can keep the project on course', 'Set goals', () => openProject(p.id, 'intake')));
  (data.projects || []).filter((p) => (p.health?.flags || []).some((f) => ['behind', 'past_target', 'over_budget', 'obstacle'].includes(f))).slice(0, 3)
    .forEach((p) => add('soon', 'Project', p.name + ' is drifting', p.health.flags.filter((f) => f !== 'quiet').map((f) => FLAG_WORDS[f] || human(f)).join(', '), 'Open', () => openProject(p.id)));
  const late = data.tasks.filter((t) => t.overdue);
  if (late.length) add('info', 'Tasks', late.length + ' overdue task' + (late.length > 1 ? 's' : ''), late.slice(0, 2).map((t) => t.title).join(' · '), 'Open', () => go('tasks'));
  return items.sort((x, y) => SEV[x.sev] - SEV[y.sev]);
}

let queueAll = false;
function viewOverview(root) {
  const { latest } = data; const b = latest?.brief;
  if (data.crmOn && crmData === null) loadCrm();
  const crm = crmData && !crmData.error && crmData.connected ? crmData : null;
  const hello = rise($('div', 'today-head'));
  const dateLine = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  hello.append($('h1', 'hello', greeting()),
    $('p', 'sub', dateLine + ' · ' + (b ? 'brief from the ' + (latest.mode === 'standup' ? 'stand-up refresh' : 'overnight run') + ', ' + ago(latest.finished_at) : 'no brief yet; the next scheduled run writes one')));
  root.append(hello);

  // The numbers that drive today's decisions, grouped by what they are about.
  const pulse = rise($('div', 'pulse'));
  const s = crm?.summary || {};
  const crmWait = data.crmOn && !crmData ? '…' : null;
  const crmOff = !data.crmOn ? 'connect' : crmData?.error ? '!' : null;
  const v = (x) => crmOff || crmWait || x;
  const waiting = data.approvals.length + (data.followUps?.length || 0) + (data.crmRequests?.length || 0);
  const overdueInv = crm ? crm.overdue_invoices.length : 0;
  const newLeads = (data.leads || []).filter((l) => l.status === 'new');
  const toContact = data.clients.filter((c) => c.status === 'active' && c.flag && c.flag !== 'ok').length;
  const lateTasks = data.tasks.filter((t) => t.overdue).length;
  const cold = data.projects.filter((p) => p.going_cold).length;
  pulse.append(
    kpi('You', waiting, 'Waiting on you', waiting ? 'plans, drafts and CRM changes' : 'nothing waiting', waiting ? 'warn' : '', 'approvals'),
    kpi('Money', v(money(s.monthlyRecurringRevenue)), 'Recurring / month', crm && s.revenueThisMonth != null ? money(s.revenueThisMonth) + ' billed this month' : '', '', 'crm'),
    kpi('Money', v(s.outstandingInvoices ? money(s.outstandingInvoices.total) : '–'), 'Outstanding', crm ? overdueInv + ' overdue invoice' + (overdueInv === 1 ? '' : 's') : '', overdueInv ? 'bad' : '', 'crm', 'crm-overdue'),
    kpi('Money', v(crm ? crm.expiring_subscriptions.length : '–'), 'Renewals, 45 days', crm && crm.expiring_subscriptions.length ? 'protect these first' : '', crm && crm.expiring_subscriptions.length ? 'warn' : '', 'crm', 'crm-renewals'),
    kpi('Sales', v(crm ? money(crm.pipeline_value) : '–'), 'Open pipeline', crm ? crm.open_opportunities.length + ' opportunit' + (crm.open_opportunities.length === 1 ? 'y' : 'ies') : '', '', 'crm', 'crm-pipeline'),
    kpi('Sales', newLeads.length, 'New leads', newLeads.filter((l) => l.fit >= 4).length + ' strong', '', 'leads'),
    kpi('Clients', toContact, 'To contact', toContact ? 'overdue or no date set' : 'all in rhythm', toContact ? 'warn' : '', 'clients'),
    kpi('Delivery', lateTasks + ' · ' + cold, 'Late tasks · cold projects', '', lateTasks || cold ? 'warn' : '', lateTasks ? 'tasks' : 'projects'),
  );
  root.append(pulse);
  if (crmData?.error) root.append($('p', 'empty small', 'CRM: ' + crmData.error));

  // Decide now.
  const queue = decisionQueue();
  const qs = rise($('section')); qs.append($('h2', null, 'Decide now' + (queue.length ? ' (' + queue.length + ')' : '')));
  if (!queue.length) qs.append(emptyCard('Nothing needs you right now.'));
  else {
    const list = $('div', 'card queue');
    const qRow = (it) => {
      const row = $('div', 'q-row ' + it.sev);
      const body = $('div', 'q-body'); const t = $('div', 'q-title'); t.append($('span', 'q-kind', it.kind), document.createTextNode(it.title));
      body.append(t); if (it.why) body.append($('div', 'q-why', it.why));
      const btn = $('button', 'mini go', it.label); btn.onclick = it.fn;
      row.append($('span', 'q-dot'), body, btn); return row;
    };
    if (queueAll) list.append(pagedRows('overview:queue', queue, qRow, 'q-rows'));
    else queue.slice(0, 8).forEach((it) => list.append(qRow(it)));
    if (queue.length > 8) { const m = $('button', 'more', queueAll ? 'Show fewer' : 'Show all ' + queue.length); m.onclick = () => { queueAll = !queueAll; draw(); }; list.append(m); }
    qs.append(list);
  }
  root.append(qs);

  const grid = $('div', 'two-col'); const left = $('div', 'col'); const right = $('div', 'col');
  grid.append(left, right); root.append(grid);
  if (b) {
    const alert = $('div', 'card alert');
    alert.append($('span', 'kicker', '⚠ Weakest link'), $('p', 'headline', b.weakest_link.headline), $('p', 'why', b.weakest_link.why));
    const focus = $('div', 'card focus');
    focus.append($('span', 'kicker', '◎ One thing today'), document.createTextNode(b.one_thing_today));
    left.append(section('Situation', alert, focus));
    if (b.priorities?.length) {
      const ul = $('ul', 'list');
      b.priorities.forEach((p, i) => {
        const li = $('li'); const body = $('div'); const t = $('div', 'item-title', p.title);
        if (p.project) t.append($('span', 'tag', p.project));
        body.append(t, $('div', 'detail', p.detail));
        li.append($('span', 'idx', String(i + 1).padStart(2, '0')), body); ul.append(li);
      });
      left.append(section('Today, in order', card(ul)));
    }
    if (b.suggestions?.length) {
      const ul = $('ul', 'list');
      b.suggestions.forEach((x) => {
        const li = $('li'); const body = $('div'); const t = $('div', 'item-title', x.title); t.append($('span', 'tag', x.kind));
        body.append(t, $('div', 'detail', x.rationale)); li.append($('span', 'bullet'), body); ul.append(li);
      });
      left.append(section('Suggestions', card(ul)));
    }
  } else left.append(section('Situation', emptyCard('Auti has not written a brief yet. The next scheduled run will.')));

  // The money and sales detail behind the numbers, for the decisions above.
  if (crm) {
    const mini = (rows, cells) => { const ul = $('ul', 'mini-list'); rows.forEach((r) => { const li = $('li'); cells(r).forEach((c, i) => li.append($('span', i ? 'r' : null, c))); ul.append(li); }); return ul; };
    if ((crm.onboarding || []).length) right.append(section('Onboarding', card(mini(crm.onboarding.slice(0, 5), (x) => [x.client + ' · ' + (x.next_step || ''), x.overdue.length ? x.overdue[0].days + 'd late' : (x.next_due ? day(x.next_due) : '')]))));
    if (crm.expiring_subscriptions.length) right.append(section('Renewals next', card(mini(crm.expiring_subscriptions.slice(0, 5), (x) => [(x.client_name || '') + ' · ' + (x.service_name || ''), x.end_date ? day(x.end_date) : '']))));
    if (crm.overdue_invoices.length) right.append(section('Money owed', card(mini(crm.overdue_invoices.slice(0, 5), (x) => [x.client_name || x.invoice_number || '', money(x.total, x.currency)]))));
    if (crm.open_opportunities.length) right.append(section('Pipeline', card(mini([...crm.open_opportunities].sort((x, y) => Number(y.value || 0) - Number(x.value || 0)).slice(0, 5), (x) => [x.name + (x.stage ? ' · ' + x.stage : ''), money(x.value)]))));
  } else if (!data.crmOn) {
    const c = card($('p', 'empty', 'Connect the CRM to see money, renewals and pipeline here.')); const m = $('button', 'more', 'How to connect →'); m.onclick = () => go('crm'); c.append(m);
    right.append(section('Money', c));
  }
  autoSection(right);
  if (!right.children.length) right.remove();
}

const ACTION_LABEL = { add_task: 'task', set_next_contact: 'client', review_suggestion: 'review' };
function autoSection(root) {
  const list = (data.actions || []).slice(0, 8);
  if (!list.length && data.autonomy !== false) return;
  const c = card();
  if (data.autonomy === false) { const off = $('p', 'empty', 'Automatic steps are switched off. Turn them on from the Agents tab.'); off.style.marginBottom = list.length ? '12px' : '0'; c.append(off); }
  if (list.length) {
    const ul = $('ul', 'list');
    list.forEach((a) => {
      const li = $('li'); const body = $('div'); const t = $('div', 'item-title', a.summary);
      t.append($('span', 'tag', ACTION_LABEL[a.kind] || a.kind));
      if (a.undone_at) t.append($('span', 'tag warn', 'undone'));
      body.append(t, $('div', 'detail', [a.reason, ago(a.created_at)].filter(Boolean).join(' · ')));
      if (!a.undone_at) {
        const undo = $('button', 'mini', 'Undo');
        undo.onclick = async () => {
          undo.disabled = true;
          try { await post('/api/autonomy', { undo: a.id }); await load(); }
          catch (e) { undo.disabled = false; body.append($('span', 'error', e.message)); }
        };
        const row = $('div', 'acts'); row.append(undo); body.append(row);
      }
      li.append($('span', 'bullet'), body); ul.append(li);
    });
    c.append(ul);
  }
  root.append(section('Done on its own', c));
}

function planCard(p) {
  const c = $('div', 'card plan');
  c.append($('span', 'pending', 'AWAITING YOU'));
  const h = $('h3', null, p.title);
  if (p.project) h.append($('span', 'tag', p.project));
  c.append(h);
  if (p.objective) c.append($('div', null, p.objective));
  if (p.expected_result) c.append($('div', 'label', 'Expected result'), $('div', 'detail', p.expected_result));
  if (p.plan?.length) {
    c.append($('div', 'label', 'Steps'));
    const ol = $('ol');
    p.plan.forEach((s) => {
      const li = $('li', null, s.action);
      const who = [s.owner, s.due].filter(Boolean).join(' · ');
      if (who) li.append($('span', 'tag', who));
      ol.append(li);
    });
    c.append(ol);
  }
  if (p.risks?.length) {
    c.append($('div', 'label', 'Risks'));
    const ul = $('ul');
    p.risks.forEach((r) => { const li = $('li', null, r.risk); if (r.mitigation) li.append($('div', 'detail', r.mitigation)); ul.append(li); });
    c.append(ul);
  }
  // Two taps for either decision: approving asks to confirm, dropping asks why. Neither can be undone here.
  const actions = $('div', 'actions');
  const yes = $('button', 'act approve', 'Approve plan');
  const no = $('button', 'act', 'Drop');
  const discuss = $('button', 'act', 'Discuss with Auti');
  const hint = $('span', 'hint');
  let armed = false;
  const reset = () => { armed = false; yes.textContent = 'Approve plan'; yes.className = 'act approve'; hint.className = 'hint'; hint.textContent = ''; };
  const buttons = (on) => [...actions.querySelectorAll('button')].forEach((b) => { b.disabled = !on; });
  const send = async (decision, reason) => {
    buttons(false); hint.className = 'hint'; hint.textContent = 'Saving…';
    try {
      const r = await fetch('/api/decide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, decision, reason }) });
      const out = await r.json();
      if (!r.ok) throw new Error(out.error || r.statusText);
      const ok = decision === 'approve';
      c.querySelector('.pending').remove();
      actions.replaceWith($('div', 'done ' + (ok ? 'ok' : 'drop'), ok ? '✓ APPROVED' : 'DROPPED'));
      data.approvals = data.approvals.filter((a) => a.id !== p.id); drawTabs();
    } catch (e) {
      buttons(true); reset(); hint.className = 'error'; hint.textContent = e.message;
    }
  };
  yes.onclick = () => {
    if (armed) return send('approve');
    reset(); armed = true; yes.textContent = 'Confirm approve'; yes.className = 'act confirm'; hint.textContent = 'Click again to confirm.';
  };
  // Dropping asks why first (one tap on a reason drops it).
  no.onclick = () => { reset(); no.replaceWith(dropReasons('plan', (why) => send('drop', why))); };
  discuss.onclick = () => openChat('assistant', 'Should I approve the plan "' + p.title + '"? What would you change?');
  actions.append(yes, no, discuss, hint);
  c.append(actions);
  return c;
}

function followUpCard(f) {
  const c = $('div', 'card plan follow');
  c.append($('span', 'pending', 'DRAFT'));
  const h = $('h3', null, f.client); h.append($('span', 'tag', f.channel), $('span', 'tag', human(f.market)));
  const AGENT_TAG = { outreach: 'Outreach · touch ' + f.step + ' of 5', replies: 'Answer to their reply', collections: 'Overdue invoice', renewals: 'Renewal' };
  if (AGENT_TAG[f.agent]) h.append($('span', 'tag ' + (f.agent === 'collections' ? 'warn' : 'ok'), AGENT_TAG[f.agent]));
  const lead = f.client_status === 'lead';
  if (lead && f.stage && f.agent !== 'outreach') h.append($('span', 'tag', STAGE_NAME[f.stage] || f.stage));
  c.append(h);
  if (f.rationale) c.append($('div', 'detail', f.rationale));
  const form = $('div', 'form');
  const subj = $('label', 'wide', f.channel === 'email' ? 'Subject' : 'Purpose'); const si = $('input'); si.value = f.subject || ''; si.readOnly = f.channel !== 'email'; subj.append(si);
  const msg = $('label', 'wide', f.channel === 'call' ? 'Talking points' : 'Message (edit before sending)'); const ta = $('textarea'); ta.value = f.body; ta.rows = Math.min(12, f.body.split('\\n').length + 2); msg.append(ta);
  // When the next message is due once this one goes: the playbook's rhythm for a lead (worked out by the server).
  const OUTREACH_GAP = { 1: 3, 2: 4, 3: 5, 4: 7, 5: 60 };
  const nx = $('label', null, f.step ? (f.step < 5 ? 'Next touch' : 'Then check in') : 'Next contact'); const ni = $('input'); ni.type = 'date';
  ni.value = inDays(f.next_in_days != null ? f.next_in_days : f.step ? OUTREACH_GAP[f.step] : f.agent === 'collections' ? 7 : (f.contact_every_days || 14)); nx.append(ni);
  // A message to a lead comes three ways. The card opens on the one Auti recommends (★); a tap swaps the text, and
  // what the owner typed in each version is kept while they compare.
  const opts = (f.variants && f.variants.options) || [];
  let chosen = f.style || null;
  if (opts.length > 1) {
    const edits = {};
    const bar = $('div', 'filters styles');
    const paintChips = () => [...bar.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === chosen)));
    opts.forEach((o) => {
      const b = $('button', 'chip', (STYLE_NAME[o.style] || o.style) + (o.style === f.style ? ' ★' : '')); b.type = 'button'; b.dataset.k = o.style;
      b.title = o.style === f.style ? 'Recommended: ' + (f.variants.why || 'the best bet') : 'Use this version';
      b.onclick = () => {
        if (chosen) edits[chosen] = { s: si.value, m: ta.value };
        chosen = o.style;
        const e = edits[chosen];
        si.value = e ? e.s : (o.subject || f.subject || ''); ta.value = e ? e.m : o.message;
        ta.rows = Math.min(12, ta.value.split('\\n').length + 2);
        paintChips();
      };
      bar.append(b);
    });
    paintChips();
    c.append(bar, $('div', 'detail', '★ ' + (STYLE_NAME[f.style] || 'This one') + ': ' + (f.variants.why || 'recommended') + '. Pick the one that sounds most like you; replies are counted per style.'));
  }
  form.append(subj, msg, nx); c.append(form);
  const actions = $('div', 'actions'); const hint = $('span', 'hint');
  const copy = $('button', 'act', 'Copy');
  copy.onclick = async () => {
    const text = (f.channel === 'email' && si.value ? si.value + '\\n\\n' : '') + ta.value;
    try { await navigator.clipboard.writeText(text); hint.className = 'hint'; hint.textContent = 'Copied.'; } catch { ta.select(); hint.textContent = 'Select and copy the text.'; }
  };
  const sent = $('button', 'act approve', f.channel === 'call' ? 'Mark called' : 'Mark sent');
  const drop = $('button', 'act', 'Drop');
  const finish = async (decision, outcome, reason) => {
    [...actions.querySelectorAll('button')].forEach((b) => { b.disabled = true; }); hint.className = 'hint'; hint.textContent = decision === 'send_crm' ? (f.channel === 'whatsapp' ? 'Sending the WhatsApp from the CRM…' : 'Sending from the CRM…') : 'Saving…';
    try {
      await post('/api/follow-up', { id: f.id, decision, body: ta.value, subject: si.value, next_contact_due: decision === 'replied' ? null : ni.value, style: chosen, outcome, reason });
      c.querySelector('.pending').remove();
      if (decision === 'replied') {
        const SAID = { interested: '✓ REPLY LOGGED · MOVED TO REPLIED', not_now: '✓ NOT NOW · CHECKING BACK IN TWO MONTHS', not_interested: '✓ NOT INTERESTED · NO MORE MESSAGES' };
        actions.replaceWith($('div', 'done ok', SAID[outcome] || SAID.interested));
        data.followUps = data.followUps.filter((x) => x.id !== f.id); drawTabs();
        return;
      }
      const DONE = { sent: '✓ LOGGED AS SENT', send_crm: ({ whatsapp: '✓ SENT BY WHATSAPP FROM THE CRM', instagram: '✓ SENT ON INSTAGRAM FROM THE CRM', facebook: '✓ SENT ON FACEBOOK FROM THE CRM' })[f.channel] || '✓ SENT FROM THE CRM', replied: '✓ REPLY LOGGED · SEQUENCE STOPPED', drop: 'DROPPED' };
      actions.replaceWith($('div', 'done ' + (decision === 'drop' ? 'drop' : 'ok'), DONE[decision]));
      data.followUps = data.followUps.filter((x) => x.id !== f.id); drawTabs();
    } catch (e) { [...actions.querySelectorAll('button')].forEach((b) => { b.disabled = false; }); hint.className = 'error'; hint.textContent = e.message; }
  };
  sent.onclick = () => finish('sent');
  // Dropping asks why first (one tap on a reason drops it); Auti learns from the reason.
  drop.onclick = () => drop.replaceWith(dropReasons('draft', (why) => finish('drop', undefined, why)));
  const crmSend = ['email', 'whatsapp', 'instagram', 'facebook'].includes(f.channel) && f.crm_id && data.crmOn;
  if (crmSend) {
    // One tap: emailed to the client's address in the CRM, or sent by WhatsApp through the CRM inbox, and logged here.
    const viaCrm = $('button', 'act approve', ({ whatsapp: 'Send by WhatsApp from the CRM', instagram: 'Send on Instagram from the CRM', facebook: 'Send on Facebook from the CRM' })[f.channel] || 'Send from the CRM'); viaCrm.onclick = () => finish('send_crm'); actions.append(viaCrm);
    sent.className = 'act'; sent.textContent = 'I sent it myself';
  }
  actions.append(sent, copy);
  // They answered before this went out: how they answered moves the lead on (replied, nurture or lost).
  if (f.step || (lead && f.agent !== 'replies')) {
    const rep = $('button', 'act', 'They replied…'); rep.title = 'Stops the sequence and logs the reply';
    rep.onclick = () => {
      const how = $('span', 'hint');
      [['interested', 'Interested'], ['not_now', 'Not now'], ['not_interested', 'Not interested']].forEach(([k, label]) => {
        const b = $('button', 'mini' + (k === 'interested' ? ' go' : ''), label); b.onclick = () => finish('replied', k); how.append(b, document.createTextNode(' '));
      });
      rep.replaceWith(how);
    };
    actions.append(rep);
  }
  // A client in the CRM is messaged through the CRM (so it is filed there); the WhatsApp app link is only for the rest.
  if (f.channel === 'whatsapp' && !crmSend) { const wa = $('a', 'act', 'Open WhatsApp'); wa.href = 'https://wa.me/?text=' + encodeURIComponent(ta.value); wa.target = '_blank'; wa.rel = 'noopener'; wa.onclick = () => { wa.href = 'https://wa.me/?text=' + encodeURIComponent(ta.value); }; actions.append(wa); }
  actions.append(drop, hint); c.append(actions);
  return c;
}

function viewApprovals(root) {
  const fu = data.followUps || [];
  root.append(section('Plans', data.approvals.length ? pagedCards('approvals:plans', data.approvals, planCard) : emptyCard('No plans are waiting for you.')));
  if (data.crmRequests?.length) root.append(section('CRM changes', pagedCards('approvals:crm', data.crmRequests, crmRequestCard)));
  root.append(section('Follow-ups to send', fu.length ? pagedCards('approvals:follow-ups', fu, followUpCard)
    : emptyCard('No drafts. The retention agent writes one when a client is due for contact.')));
}

const picks = {};   // remembers each list's filter across refreshes
function filtered(root, title, items, chips, match, row, start = 'all') {
  let pick = picks[title] ?? start;
  const wrap = rise($('section')); wrap.append($('h2', null, title));
  const bar = $('div', 'filters'); const list = $('div');
  const paint = () => {
    const shown = items.filter((it) => pick === 'all' || match(it, pick));
    list.replaceChildren(shown.length ? pagedRows(title + ':' + pick, shown, row) : emptyCard('Nothing here.'));
    [...bar.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === pick)));
  };
  chips.forEach(([k, label]) => { const b = $('button', 'chip', label); b.dataset.k = k; b.onclick = () => { pick = picks[title] = k; pages[title + ':' + k] = 0; paint(); }; bar.append(b); });
  wrap.append(bar, list); root.append(wrap); paint();
}

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (r.status === 401) { location.reload(); throw new Error('Signed out'); }
  if (!r.ok) throw new Error(out.error || r.statusText);
  return out;
}

// Dropping asks why, in one tap: Auti learns from the reason (src/learning.js). "Just drop" gives none; "Other…"
// takes a few words. The buttons sit in the card's actions, so the card disables and re-enables them with the rest.
const DROP_WHY = {
  draft: ['Wrong tone', 'Wrong facts', 'Too long', 'Bad timing', 'Not needed'],
  plan: ['Not a priority', 'Wrong idea', 'Already handled', 'Too big'],
  crm: ['Not needed', 'Wrong details', 'Already done'],
};
function dropReasons(kind, onPick) {
  const row = $('span', 'why-row'); row.append($('span', 'hint', 'Why drop it?'));
  DROP_WHY[kind].forEach((r) => { const b = $('button', 'mini', r); b.type = 'button'; b.onclick = () => onPick(r); row.append(b); });
  const other = $('button', 'mini', 'Other…'); other.type = 'button';
  other.onclick = () => {
    const i = $('input'); i.placeholder = 'Why, in a few words'; i.maxLength = 200;
    const go = $('button', 'mini go', 'Drop'); go.type = 'button';
    go.onclick = () => { if (!i.value.trim()) return i.focus(); onPick(i.value.trim()); };
    i.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } };
    other.replaceWith(i, go); i.focus();
  };
  const plain = $('button', 'mini', 'Just drop'); plain.type = 'button'; plain.onclick = () => onPick('');
  row.append(other, plain);
  return row;
}

// A small form. fields: [name, label, kind ('text' | 'date' | 'textarea' | 'select'), options?, extra?]
function formCard(fields, submitLabel, onSubmit, onCancel) {
  const f = $('form', 'card form'); f.noValidate = true;
  fields.forEach(([name, label, kind, options, extra = {}]) => {
    const l = $('label', kind === 'textarea' || extra.wide ? 'wide' : null, label);
    let el;
    if (kind === 'select') { el = $('select'); options.forEach(([v, t]) => { const o = $('option', null, t); o.value = v; el.append(o); }); }
    else if (kind === 'textarea') el = $('textarea');
    else { el = $('input'); el.type = kind; }
    el.name = name; if (extra.placeholder) el.placeholder = extra.placeholder; if (extra.value != null) el.value = extra.value;
    if (extra.required) el.required = true;
    l.append(el); f.append(l);
  });
  const actions = $('div', 'actions'); const go = $('button', 'act approve', submitLabel); go.type = 'submit';
  const hint = $('span', 'hint'); actions.append(go);
  if (onCancel) { const x = $('button', 'act', 'Cancel'); x.type = 'button'; x.onclick = onCancel; actions.append(x); }
  actions.append(hint); f.append(actions);
  f.onsubmit = async (e) => {
    e.preventDefault();
    const missing = [...f.elements].find((el) => el.required && !el.value.trim());
    if (missing) { hint.className = 'error'; hint.textContent = 'Fill in ' + missing.parentElement.firstChild.textContent.toLowerCase() + '.'; missing.focus(); return; }
    const values = Object.fromEntries([...f.elements].filter((el) => el.name).map((el) => [el.name, el.value.trim()]));
    go.disabled = true; hint.className = 'hint'; hint.textContent = 'Saving…';
    try { await onSubmit(values); } catch (err) { hint.className = 'error'; hint.textContent = err.message; go.disabled = false; }
  };
  return f;
}

const STATE_LABEL = { todo: 'to do', doing: 'doing', blocked: 'blocked', done: 'done', cancelled: 'cancelled' };
const NEXT_MOVES = {
  todo: [['doing', 'Start'], ['done', 'Done'], ['blocked', 'Blocked']],
  doing: [['done', 'Done'], ['blocked', 'Blocked'], ['todo', 'Back to do']],
  blocked: [['doing', 'Unblock'], ['cancelled', 'Cancel']],
  done: [['todo', 'Reopen']], cancelled: [['todo', 'Reopen']],
};
let addingTask = false;

function viewTasks(root) {
  const bar = rise($('div', 'toolbar'));
  const add = $('button', 'more', addingTask ? 'Close' : '+ New task');
  add.onclick = () => { addingTask = !addingTask; draw(); };
  bar.append(add); root.append(bar);
  if (addingTask) {
    const projects = [['', 'No project'], ...data.projects.map((p) => [p.id, p.name])];
    const people = [['', 'Nobody yet'], ...data.people.map((p) => [p.id, p.name])];
    root.append(rise(formCard([
      ['title', 'Task', 'text', null, { required: true, wide: true, placeholder: 'What needs doing?' }],
      ['project_id', 'Project', 'select', projects], ['owner_id', 'Owner', 'select', people], ['due_date', 'Due', 'date'],
    ], 'Add task', async (v) => { await post('/api/task', v); addingTask = false; await load(); }, () => { addingTask = false; draw(); })));
  }
  const open = (t) => !['done', 'cancelled'].includes(t.state);
  filtered(root, 'Tasks', data.tasks,
    [['open', 'Open'], ['overdue', 'Overdue'], ['doing', 'Doing'], ['blocked', 'Blocked'], ['finished', 'Finished this week'], ['all', 'All']],
    (t, k) => k === 'open' ? open(t) : k === 'overdue' ? t.overdue : k === 'finished' ? !open(t) : t.state === k,
    (t) => {
      const c = $('div', 'card row' + (open(t) ? '' : ' finished'));
      const title = $('div', 'item-title', t.title);
      title.append($('span', 'tag' + (t.state === 'blocked' ? ' bad' : t.state === 'doing' ? ' ok' : ''), STATE_LABEL[t.state]));
      if (t.overdue) title.append($('span', 'tag warn', 'overdue'));
      if (t.by_synaut) title.append($('span', 'tag', 'by Auti'));
      const meta = $('div', 'meta', t.due_date ? 'due ' + day(t.due_date) : 'no due date');
      if (t.owner) meta.append($('div', null, t.owner));
      if (t.completed_at) meta.append($('div', null, 'done ' + ago(t.completed_at)));
      c.append(title, meta);
      const desc = [t.project, t.plan ? 'plan: ' + t.plan : null, t.detail].filter(Boolean).join(' · ');
      if (desc) c.append($('div', 'desc', desc));
      const acts = $('div', 'acts');
      (NEXT_MOVES[t.state] || []).forEach(([state, label]) => {
        const b = $('button', 'mini' + (state === 'done' ? ' go' : ''), label);
        b.onclick = async () => {
          acts.querySelectorAll('button').forEach((x) => (x.disabled = true));
          try { await post('/api/task', { id: t.id, state }); await load(); }
          catch (e) { acts.querySelectorAll('button').forEach((x) => (x.disabled = false)); acts.append($('span', 'error', e.message)); }
        };
        acts.append(b);
      });
      c.append(acts);
      return c;
    }, 'open');
}

let repoForm = null;
let pickingRepo = false, repoList = null, repoErr = null, repoQuery = '';
const STATUS_WORDS = { ongoing: 'On track', obstacle: 'Obstacle', waiting: 'Waiting on someone', paused: 'Paused', done: 'Done' };
const FLAG_WORDS = { behind: 'behind plan', milestone_overdue: 'milestone overdue', past_target: 'past target date', over_budget: 'over budget',
  budget_tight: 'budget tight', quiet: 'quiet', obstacle: 'obstacle', no_intake: 'needs goals' };
const FLAG_TONE = { behind: 'bad', milestone_overdue: 'warn', past_target: 'bad', over_budget: 'bad', budget_tight: 'warn', quiet: 'warn', obstacle: 'bad', no_intake: 'warn' };

// Two bars that tell the story at a glance: time used against milestones done.
function progressBars(h) {
  const box = $('div', 'pbars');
  const bar = (label, pct, cls) => {
    const row = $('div', 'pbar'); row.append($('span', 'pl', label));
    const m = $('div', 'meter ' + (cls || '')); const i = $('i'); i.style.width = Math.min(100, Math.max(0, pct)) + '%'; m.append(i);
    row.append(m, $('span', 'pv', pct + '%')); return row;
  };
  if (h.elapsed_pct != null) box.append(bar('Time used', h.elapsed_pct, 'time'));
  if (h.done_pct != null) box.append(bar('Milestones done', h.done_pct, ''));
  if (h.spent_pct != null) box.append(bar('Budget spent', h.spent_pct, h.spent_pct > 100 ? 'over' : 'money'));
  return box.children.length ? box : null;
}
const flagTags = (h, el) => (h?.flags || []).filter((f) => f !== 'obstacle' && (f !== 'quiet' || (h.quiet_days ?? 0) > 0))
  .forEach((f) => el.append($('span', 'tag ' + (FLAG_TONE[f] || ''), f === 'quiet' ? 'quiet ' + h.quiet_days + 'd' : FLAG_WORDS[f] || human(f))));

function viewProjects(root) {
  const bar = rise($('div', 'toolbar'));
  const add = $('button', 'more', pickingRepo ? 'Close' : '+ Follow a GitHub repo');
  add.onclick = () => { pickingRepo = !pickingRepo; if (pickingRepo && !repoList) loadRepos(); draw(); };
  bar.append(add); root.append(bar);
  if (pickingRepo) root.append(rise(repoPicker()));
  const waiting = data.checkins || [];
  if (waiting.length) {
    const s = section('How is it going?');
    waiting.forEach((c) => s.append(checkinCard(c)));
    root.append(s);
  }
  filtered(root, 'Projects', data.projects,
    [['all', 'All'], ['attention', 'Needs attention'], ['cold', 'Going cold'], ['not_briefed', 'Needs goals'], ['active', 'Moving']],
    (p, k) => k === 'cold' ? p.going_cold : k === 'not_briefed' ? (p.phase === 'not_briefed' || p.has_intake === false)
      : k === 'attention' ? (p.health?.flags || []).some((f) => f !== 'quiet') || p.work_status === 'obstacle' : !p.going_cold,
    (p) => {
      const c = $('div', 'card row project');
      const t = $('button', 'item-title linkish', p.name); t.title = 'Open the project'; t.onclick = () => openProject(p.id);
      const head = $('div'); head.append(t);
      head.append($('span', 'tag', p.work_status && p.work_status !== 'ongoing' ? STATUS_WORDS[p.work_status] : human(p.phase)));
      if (p.going_cold) head.append($('span', 'tag warn', 'going cold'));
      flagTags(p.health, head);
      const meta = $('div', 'meta', 'active ' + ago(p.last_activity_at));
      if (p.open_tasks) meta.append($('div', null, p.open_tasks + ' open tasks'));
      if (p.target_date) meta.append($('div', null, 'due ' + day(p.target_date)));
      c.append(head, meta);
      c.append($('div', 'desc', [p.description || (p.has_intake === false ? 'Tell Auti the goals, budget and timeline.' : 'No brief yet.'),
        p.health?.next_milestone ? 'Next: ' + p.health.next_milestone.title + (p.health.next_milestone.due ? ' (' + day(p.health.next_milestone.due) + ')' : '') : null]
        .filter(Boolean).join(' · ')));
      if (p.health) { const pb = progressBars(p.health); if (pb) { pb.classList.add('desc'); c.append(pb); } }
      const acts = $('div', 'acts');
      const open = $('button', 'mini go', p.has_intake === false ? 'Set goals' : 'Open'); open.onclick = () => openProject(p.id, p.has_intake === false ? 'intake' : null);
      const link = $('button', 'mini' + (p.github_repo ? ' repo' : ''), p.github_repo ? '⎇ ' + p.github_repo : 'Link GitHub repo');
      link.title = p.github_repo ? 'Change the linked repository' : 'Auti reads its latest push to tell if the project is moving';
      link.onclick = () => { repoForm = repoForm === p.id ? null : p.id; draw(); };
      acts.append(open, link); c.append(acts);
      if (repoForm === p.id) {
        c.append(formCard([['github_repo', 'Repository', 'text', null, { value: p.github_repo || '', placeholder: 'owner/repo or a github.com link', wide: true }]],
          'Save', async (v) => { await post('/api/project', { id: p.id, ...v }); repoForm = null; await load(); }, () => { repoForm = null; draw(); }));
      }
      return c;
    });
}

async function loadRepos() {
  repoErr = null;
  try {
    const r = await fetch('/api/projects?repos=1', { cache: 'no-store' });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(out.error || 'Could not load (' + r.status + ')');
    repoList = out;
  } catch (e) { repoErr = e.message; }
  if (current === 'projects') draw();
}

function repoPicker() {
  const c = card();
  c.append($('p', 'detail', 'Pick a repository you are working on. Auti will ask for its goals, specification, budget and timeline, write the brief, and check in when it goes quiet.'));
  if (repoErr) { c.append($('p', 'error', repoErr)); return c; }
  if (!repoList) { c.append($('p', 'empty', 'Loading your repositories…')); return c; }
  if (!repoList.connected) c.append($('p', 'hint', 'No GITHUB_TOKEN is set in Vercel, so only public repositories can be listed.'));
  const f = $('div', 'form'); const l = $('label', 'wide', 'Search'); const q = $('input'); q.placeholder = 'Name of the repository'; q.value = repoQuery; l.append(q); f.append(l); c.append(f);
  const list = $('div', 'repo-list'); c.append(list);
  const paint = () => {
    const shown = (repoList.repos || []).filter((r) => !repoQuery || r.repo.toLowerCase().includes(repoQuery.toLowerCase())).slice(0, 30);
    list.replaceChildren(...(shown.length ? shown.map((r) => {
      const b = $('button', 'repo-item');
      const n = $('b', null, r.repo); b.append(n);
      if (r.private) b.append($('span', 'tag', 'private'));
      b.append($('span', 'hint', (r.description ? r.description + ' · ' : '') + 'pushed ' + ago(r.pushed_at)));
      b.onclick = async () => {
        b.disabled = true;
        try {
          const p = await post('/api/projects', { action: 'create', repo: r.repo, pushed_at: r.pushed_at });
          pickingRepo = false; repoList = null; await load(); openProject(p.id, 'intake');
        } catch (e) { b.disabled = false; b.append($('span', 'error', ' ' + e.message)); }
      };
      return b;
    }) : [$('p', 'empty', repoList.note || 'No other repositories to follow.')]));
  };
  q.oninput = () => { repoQuery = q.value; paint(); };
  paint();
  return c;
}

// The answer to "how is it going?". Also used inside the project popup.
function checkinCard(c, after) {
  const box = card(); box.classList.add('checkin');
  box.append($('span', 'kicker', c.project ? c.project : 'Status'));
  box.append($('p', 'q', c.quiet_days != null ? 'No activity for ' + c.quiet_days + ' day' + (c.quiet_days === 1 ? '' : 's') + '. How is it going?' : 'How is it going?'));
  const f = $('div', 'form'); const nl = $('label', 'wide', 'Note (what is happening, what is in the way)'); const note = $('textarea'); nl.append(note);
  const pl = $('label', null, 'Paused until'); const until = $('input'); until.type = 'date'; pl.append(until); pl.hidden = true;
  f.append(nl, pl); box.append(f);
  const acts = $('div', 'actions'); const hint = $('span', 'hint');
  const send = async (status) => {
    if (status === 'paused' && pl.hidden) { pl.hidden = false; until.focus(); hint.textContent = 'Pick the date, then Paused again.'; return; }
    [...acts.querySelectorAll('button')].forEach((b) => { b.disabled = true; });
    hint.className = 'hint'; hint.textContent = 'Saving…';
    try {
      const out = await post('/api/projects', { action: 'status', id: c.project_id, status, note: note.value.trim(), paused_until: until.value || null });
      hint.textContent = status === 'obstacle' && out.task_id ? 'Saved. A task to clear it is on the Tasks tab.' : 'Saved.';
      if (after) await after(); else await load();
    } catch (e) { hint.className = 'error'; hint.textContent = e.message; [...acts.querySelectorAll('button')].forEach((b) => { b.disabled = false; }); }
  };
  [['ongoing', 'On track', 'approve'], ['obstacle', 'Obstacle'], ['waiting', 'Waiting on someone'], ['paused', 'Paused'], ['done', 'Done']].forEach(([k, label, cls]) => {
    const b = $('button', 'act' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.onclick = () => send(k); acts.append(b);
  });
  acts.append(hint); box.append(acts);
  return box;
}

/* ---------- the project popup ---------- */
let sheetId = null, sheetData = null, sheetMode = null;
const sheet = document.getElementById('sheet'), sheetBody = document.getElementById('sheet-body');
async function openProject(id, mode) {
  sheetId = id; sheetMode = mode || null; sheetData = null;
  sheet.hidden = false; document.body.classList.add('locked');
  sheetBody.replaceChildren($('p', 'empty', 'Opening…'));
  document.getElementById('sheet-title').textContent = (data.projects.find((p) => p.id === id) || {}).name || 'Project';
  await refreshSheet();
}
async function refreshSheet() {
  try {
    const r = await fetch('/api/projects?id=' + encodeURIComponent(sheetId), { cache: 'no-store' });
    const out = await r.json().catch(() => ({}));
    if (r.status === 401) return location.reload();
    if (!r.ok) throw new Error(out.error || 'Could not open (' + r.status + ')');
    sheetData = out;
    if (!out.project.goals && !sheetMode) sheetMode = 'intake';
    paintSheet();
  } catch (e) { sheetBody.replaceChildren($('p', 'error', e.message)); }
}
function closeSheet() { sheet.hidden = true; document.body.classList.remove('locked'); sheetId = null; sheetData = null; load(); }
document.getElementById('sheet-close').onclick = closeSheet;
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

function sheetSection(title, ...children) { const s = $('section', 'ps'); s.append($('h2', null, title), ...children.filter(Boolean)); return s; }

function paintSheet() {
  const { project: p, health: h, milestones, checkin, tasks, repo, history } = sheetData;
  document.getElementById('sheet-title').textContent = p.name;
  const out = [];
  const top = $('div', 'ps-top');
  top.append($('span', 'tag', STATUS_WORDS[p.work_status] || human(p.phase)));
  flagTags(h, top);
  if (p.github_repo) { const a = $('a', 'mini repo', '⎇ ' + p.github_repo); a.href = 'https://github.com/' + p.github_repo; a.target = '_blank'; a.rel = 'noopener'; top.append(a); }
  out.push(top);

  if (sheetMode === 'intake') { out.push(intakeForm(p)); sheetBody.replaceChildren(...out); return; }
  if (checkin) out.push(checkinCard({ project_id: p.id, quiet_days: checkin.quiet_days }, refreshSheet));

  // At a glance
  const glance = card();
  const facts = $('div', 'facts');
  const fact = (k, v) => { if (v == null || v === '') return; const d = $('div'); d.append($('span', 'w', k), $('b', null, v)); facts.append(d); };
  fact('Target', p.target_date ? day(p.target_date) : 'not set');
  fact('Budget', p.budget != null ? money(p.budget, p.budget_currency) : 'not set');
  if (p.budget_spent != null) fact('Spent', money(p.budget_spent, p.budget_currency));
  fact('Last activity', ago(p.last_activity_at));
  if (h.next_milestone) fact('Next milestone', h.next_milestone.title + (h.next_milestone.due ? ' · ' + day(h.next_milestone.due) : ''));
  glance.append(facts);
  const pb = progressBars(h); if (pb) glance.append(pb);
  if (p.status_note) glance.append($('p', 'detail', STATUS_WORDS[p.work_status] + ': ' + p.status_note));
  const gacts = $('div', 'actions');
  const edit = $('button', 'act', 'Edit goals, budget, timeline'); edit.onclick = () => { sheetMode = 'intake'; paintSheet(); };
  const rewrite = $('button', 'act', p.brief_md ? 'Rewrite the brief' : 'Write the brief'); rewrite.onclick = () => writeBrief(rewrite);
  const status = $('button', 'act', 'Update status'); status.onclick = () => { glance.after(checkinCard({ project_id: p.id }, refreshSheet)); status.disabled = true; };
  gacts.append(edit, rewrite, status); glance.append(gacts);
  out.push(sheetSection('At a glance', glance));

  out.push(sheetSection('Brief', p.brief_md ? card(mdRender(p.brief_md)) : emptyCard(p.goals ? 'No brief yet: tap Write the brief.' : 'Give Auti the goals first.')));
  if (p.goals || p.spec) {
    const g = card();
    if (p.goals) { g.append($('span', 'kicker', 'Goals')); g.append(mdRender(p.goals)); }
    if (p.spec) { const d = $('details', 'memory'); d.append($('summary', null, 'Specification')); d.append(mdRender(p.spec)); g.append(d); }
    out.push(sheetSection('In your words', g));
  }
  out.push(sheetSection('Milestones', milestoneList(p, milestones)));

  if (repo) {
    const rc = card();
    if (repo.error) rc.append($('p', 'error', 'GitHub: ' + repo.error));
    else {
      const ul = $('ul', 'contacts');
      (repo.recent_commits || []).slice(0, 8).forEach((x) => { const li = $('li'); li.append($('span', 'when', ago(x.when)), document.createTextNode(x.message + (x.author ? ' · ' + x.author : ''))); ul.append(li); });
      if (ul.children.length) { rc.append($('span', 'kicker', 'Latest commits'), ul); }
      const prs = repo.open_pull_requests || [], iss = repo.open_issues || [];
      const gl = (kind, x) => { const li = $('li'); const a = $('a', 'gh', '#' + x.number + ' ' + x.title + (x.draft ? ' (draft)' : '')); a.href = 'https://github.com/' + p.github_repo + '/' + kind + '/' + x.number; a.target = '_blank'; a.rel = 'noopener'; li.append(a); return li; };
      if (prs.length) { rc.append($('span', 'kicker sp', 'Open pull requests')); const u = $('ul', 'contacts'); prs.forEach((x) => u.append(gl('pull', x))); rc.append(u); }
      if (iss.length) { rc.append($('span', 'kicker sp', 'Open issues')); const u = $('ul', 'contacts'); iss.slice(0, 10).forEach((x) => u.append(gl('issues', x))); rc.append(u); }
      if (repo.readme) { const d = $('details', 'memory'); d.append($('summary', null, 'README preview')); d.append(mdRender(repo.readme)); rc.append(d); }
      if (!rc.children.length) rc.append($('p', 'empty', 'Nothing on GitHub yet.'));
    }
    out.push(sheetSection('Repository', rc));
  }
  const open = (tasks || []).filter((t) => !['done', 'cancelled'].includes(t.state));
  if (open.length) {
    const tc = card(); const ul = $('ul', 'contacts');
    open.forEach((t) => ul.append($('li', null, t.title + ' · ' + STATE_LABEL[t.state] + (t.due_date ? ' · due ' + day(t.due_date) : ''))));
    tc.append(ul); out.push(sheetSection('Open tasks', tc));
  }
  const hc = card();
  (history || []).forEach((x) => {
    const e = $('div', 'entry');
    const left = $('div'); left.append($('div', 'when', when(x.at)), $('div', 'who', x.who === 'coordinator' ? 'Auti' : x.who));
    e.append(left, $('div', 'body', x.text)); hc.append(e);
  });
  if (!hc.children.length) hc.append($('p', 'empty', 'Nothing yet.'));
  out.push(sheetSection('History', hc));
  sheetBody.replaceChildren(...out);
}

async function writeBrief(btn) {
  const was = btn.textContent; btn.disabled = true; btn.textContent = 'Auti is writing…';
  try { await post('/api/projects', { action: 'brief', id: sheetId }); sheetMode = null; await refreshSheet(); }
  catch (e) { btn.disabled = false; btn.textContent = was; btn.after($('span', 'error', ' ' + e.message)); }
}

function intakeForm(p) {
  const wrap = $('div');
  wrap.append(card($('p', 'q', 'Tell Auti about ' + p.name + '.'), $('p', 'detail', 'With this, Auti writes the brief and the milestones, checks in when the repository goes quiet, and tells you when the project drifts from its goals, time or budget.')));
  const CUR = [['GBP', 'GBP £'], ['EUR', 'EUR €'], ['USD', 'USD $'], ['AOA', 'AOA Kz'], ['NAD', 'NAD N$']];
  const f = formCard([
    ['goals', 'Goals: what does done look like?', 'textarea', null, { required: true, value: p.goals || '', placeholder: 'e.g. Clinic can book online and take deposits; 30 bookings a week by March.' }],
    ['spec', 'Specification: scope, features, must-haves', 'textarea', null, { value: p.spec || '', placeholder: 'Pages, features, integrations, who it is for, what is out of scope.' }],
    ['budget', 'Budget', 'number', null, { value: p.budget ?? '' }],
    ['budget_currency', 'Currency', 'select', CUR],
    ['budget_spent', 'Spent so far', 'number', null, { value: p.budget_spent ?? '' }],
    ['start_date', 'Start', 'date', null, { value: p.start_date || isoDay(Date.now()) }],
    ['target_date', 'Target date', 'date', null, { value: p.target_date || '' }],
    ['checkin_after_days', 'Check in after', 'select', [['2', '2 quiet days'], ['3', '3 quiet days'], ['4', '4 quiet days'], ['5', '5 quiet days'], ['7', '7 quiet days']]],
  ], p.brief_md ? 'Save and rewrite the brief' : 'Save and write the brief', async (v) => {
    await post('/api/projects', { action: 'intake', id: p.id, ...v });
    const hint = f.querySelector('.hint'); if (hint) hint.textContent = 'Saved. Auti is writing the brief…';
    try { await post('/api/projects', { action: 'brief', id: p.id }); } catch (e) { sheetMode = null; await refreshSheet(); throw e; }
    sheetMode = null; await refreshSheet();
  }, p.goals ? () => { sheetMode = null; paintSheet(); } : null);
  f.querySelector('select[name=budget_currency]').value = p.budget_currency || 'GBP';
  f.querySelector('select[name=checkin_after_days]').value = String(p.checkin_after_days || 3);
  wrap.append(f);
  return wrap;
}

function milestoneList(p, milestones) {
  const c = card(); const today = isoDay(Date.now());
  const ul = $('ul', 'list ms');
  milestones.forEach((m) => {
    const li = $('li');
    const box = $('button', 'tick' + (m.done_at ? ' on' : ''), m.done_at ? '✓' : ''); box.title = m.done_at ? 'Mark not done' : 'Mark done';
    box.onclick = async () => { box.disabled = true; try { await post('/api/projects', { action: 'milestone', id: m.id, done: !m.done_at }); await refreshSheet(); } catch (e) { box.disabled = false; } };
    const t = $('div'); t.append($('div', 'item-title' + (m.done_at ? ' struck' : ''), m.title));
    const late = !m.done_at && m.due && m.due < today;
    t.append($('div', 'detail' + (late ? ' late' : ''), m.done_at ? 'Done ' + day(m.done_at) : m.due ? (late ? 'Was due ' : 'Due ') + day(m.due) : 'No date'));
    li.append(box, t); ul.append(li);
  });
  if (milestones.length) c.append(ul); else c.append($('p', 'empty', 'No milestones yet. Write the brief, or add one.'));
  let adding = false;
  const add = $('button', 'more', '+ Add a milestone');
  add.onclick = () => {
    if (adding) return; adding = true;
    add.replaceWith(formCard([['title', 'Milestone', 'text', null, { required: true, placeholder: 'A result you can check', wide: true }], ['due', 'Due', 'date']],
      'Add', async (v) => { await post('/api/projects', { action: 'milestone', project_id: p.id, ...v }); await refreshSheet(); }, () => paintSheet()));
  };
  c.append(add);
  return c;
}

const MARKETS = [['uk', 'UK'], ['portugal', 'Portugal'], ['angola', 'Angola'], ['namibia', 'Namibia'], ['other', 'Other']];
const CHANNELS = [['call', 'Call'], ['email', 'Email'], ['meeting', 'Meeting'], ['whatsapp', 'WhatsApp'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['other', 'Other']];
const isoDay = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const inDays = (n) => isoDay(Date.now() + n * 864e5);
const CLIENT_MOVES = {
  lead: [['active', 'Won: make active']], active: [['paused', 'Pause']], paused: [['active', 'Reactivate']], lost: [['lead', 'Back to lead']],
};
let addingClient = false;
let clientForm = null;   // { id, mode: 'contact' | 'lost' }

function viewClients(root) {
  const bar = rise($('div', 'toolbar'));
  const add = $('button', 'more', addingClient ? 'Close' : '+ New client');
  add.onclick = () => { addingClient = !addingClient; draw(); };
  bar.append(add); root.append(bar);
  if (addingClient) {
    root.append(rise(formCard([
      ['name', 'Name', 'text', null, { required: true, placeholder: 'Company or person' }],
      ['market', 'Market', 'select', MARKETS], ['status', 'Status', 'select', [['lead', 'Lead'], ['active', 'Active'], ['paused', 'Paused']]],
      ['sector', 'Sector', 'text', null, { placeholder: 'e.g. energy' }],
      ['contact_every_days', 'Contact every (days)', 'number', null, { value: 14 }],
      ['owner_id', 'Owner', 'select', [['', 'Nobody yet'], ...data.people.map((p) => [p.id, p.name])]],
      ['notes', 'Notes', 'textarea'],
    ], 'Add client', async (v) => { await post('/api/client', v); addingClient = false; await load(); }, () => { addingClient = false; draw(); })));
  }
  // Only active clients live here; prospects and leads are on the Leads tab, and paused or lost clients are kept but not shown.
  const shown = data.clients.filter((c) => c.status === 'active');
  filtered(root, 'Clients', shown,
    [['all', 'All'], ['attention', 'Needs contact']],
    (c, k) => c.flag && c.flag !== 'ok',
    clientCard);
  if (!shown.length) root.append(emptyCard('No active clients yet. They come in from the CRM on each run, or add one here.'));
}

function clientCard(c) {
  const el = $('div', 'card row');
  const t = $('div', 'item-title', c.name);
  t.append($('span', 'tag' + (c.status === 'lost' ? ' bad' : c.status === 'active' ? ' ok' : ''), c.kind || c.status));
  // A lead on its way to becoming a client shows where it is (src/pipeline.js), and moves from here.
  const onWay = c.status === 'lead' || (c.status === 'lost' && c.stage === 'lost');
  if (onWay && c.stage) t.append($('span', 'tag' + (['replied', 'qualified', 'booked', 'proposal'].includes(c.stage) ? ' ok' : c.stage === 'lost' ? ' bad' : ''), STAGE_NAME[c.stage] || c.stage));
  if (onWay && c.outreach_style) t.append($('span', 'tag', STYLE_NAME[c.outreach_style] || c.outreach_style));
  if (c.flag === 'overdue') t.append($('span', 'tag bad', 'overdue'));
  if (c.flag === 'no_next_contact') t.append($('span', 'tag warn', 'no next contact'));
  const meta = $('div', 'meta', 'last contact ' + ago(c.last_contact_at));
  if (c.next_contact_due) meta.append($('div', null, 'next ' + day(c.next_contact_due)));
  if (c.contact_every_days) meta.append($('div', null, 'every ' + c.contact_every_days + ' d'));
  el.append(t, meta, $('div', 'desc', [human(c.market), c.sector, c.owner, c.lost_reason ? 'lost: ' + c.lost_reason : null].filter(Boolean).join(' · ')));
  if (c.audit) { const audit = auditBox(c.audit); if (audit) el.append(audit); }
  if (c.contacts?.length) {
    const ul = $('ul', 'contacts');
    c.contacts.forEach((x) => { const li = $('li'); li.append($('span', 'when', day(x.happened_at) + (x.channel ? ' · ' + x.channel : '')), document.createTextNode(x.summary)); ul.append(li); });
    el.append(ul);
  }
  const acts = $('div', 'acts');
  const open = (mode) => { clientForm = clientForm?.id === c.id && clientForm.mode === mode ? null : { id: c.id, mode }; draw(); };
  if (c.status !== 'lost') { const b = $('button', 'mini go', 'Log contact'); b.onclick = () => open('contact'); acts.append(b); }
  if (onWay) leadStageActs(c, acts);
  else {
    (CLIENT_MOVES[c.status] || []).forEach(([status, label]) => {
      const b = $('button', 'mini', label);
      b.onclick = async () => { b.disabled = true; try { await post('/api/client', { id: c.id, status }); await load(); } catch (e) { b.disabled = false; acts.append($('span', 'error', e.message)); } };
      acts.append(b);
    });
    if (c.status !== 'lost') { const b = $('button', 'mini', 'Lost…'); b.onclick = () => open('lost'); acts.append(b); }
  }
  el.append(acts);
  if (onWay) leadStageForms(c, el, acts);
  const done = async () => { clientForm = null; await load(); };
  const cancel = () => { clientForm = null; draw(); };
  if (clientForm?.id === c.id && clientForm.mode === 'contact') {
    el.append(formCard([
      ['summary', 'What happened', 'textarea', null, { required: true }],
      ['channel', 'How', 'select', CHANNELS],
      ['next_contact_due', 'Next contact', 'date', null, { value: inDays(c.contact_every_days || 14) }],
    ], 'Save contact', async (v) => { await post('/api/client', { client_id: c.id, ...v }); await done(); }, cancel));
  }
  if (clientForm?.id === c.id && clientForm.mode === 'lost') {
    el.append(formCard([['lost_reason', 'Why was it lost?', 'textarea', null, { required: true }]],
      'Mark lost', async (v) => { await post('/api/client', { id: c.id, status: 'lost', ...v }); await done(); }, cancel));
  }
  return el;
}

/* ---------- What Auti has learned ---------- */
// Read when the Agents tab opens (GET /api/learning): each agent's lessons from your decisions on its work and from the
// answers it got (src/learning.js), your own rules first, with the numbers behind them.
let learnData = null, learnLoading = false, learnNotice = '';
async function loadLearning() {
  if (learnLoading) return; learnLoading = true;
  try {
    const r = await fetch('/api/learning', { cache: 'no-store' });
    if (r.status === 401) return location.reload();
    const out = await r.json().catch(() => ({}));
    learnData = r.ok ? out : { error: out.error || 'Could not load what Auti has learned (' + r.status + ')' };
  } catch (e) { learnData = { error: e.message }; }
  finally { learnLoading = false; }
  if (current === 'agents') draw();
}
const LEARN_SCOPES = [['all', 'Every agent'], ['messages', 'Messages to clients and leads'], ['accounts', 'Invoice reminders and renewals'], ['leads', 'Finding leads'], ['coordinator', 'Plans, steps and CRM changes']];
function learnNumbers(scope, n) {
  if (!n) return '';
  const pc = (a, b) => (b ? Math.round(100 * a / b) + '%' : '–');
  if (scope === 'messages' || scope === 'accounts') {
    const parts = [];
    if (n.decided) parts.push(n.decided + ' drafts decided: ' + n.as_written + ' sent as written, ' + n.edited + ' edited, ' + n.other_style + ' another style, ' + n.dropped + ' dropped');
    if (n.auto_sent) parts.push(n.auto_sent + ' sent by themselves');
    if (n.sent) parts.push((scope === 'accounts' ? n.paid + ' paid after the reminder, ' : '') + n.answered + ' answered of ' + n.sent + ' sent (' + pc(n.answered, n.sent) + ')' + (n.said_no ? ', ' + n.said_no + ' said no' : ''));
    const why = Object.entries(n.drop_reasons || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r, k]) => r.toLowerCase() + ' (' + k + ')');
    if (why.length) parts.push('dropped for: ' + why.join(', '));
    return parts.join(' · ');
  }
  if (scope === 'leads') return n.kept + ' kept, ' + n.dismissed + ' dismissed · ' + n.answered + ' answered, ' + n.won + ' became clients';
  return n.plans_approved + ' plans approved, ' + n.plans_dropped + ' dropped · ' + n.steps_kept + ' steps kept, ' + n.steps_undone + ' undone · ' + n.crm_approved + ' CRM changes approved, ' + n.crm_dropped + ' dropped';
}
function lessonRow(l) {
  const li = $('li'); const body = $('div'); const title = $('div', 'item-title', l.body);
  title.append($('span', 'tag' + (l.source === 'owner' || l.status === 'pinned' ? ' ok' : ''), l.source === 'owner' ? 'your rule' : l.status === 'pinned' ? 'pinned' : 'learned ' + day(l.updated_at)));
  body.append(title);
  if (l.because) body.append($('div', 'detail', l.because));
  const acts = $('div', 'lesson-acts');
  const act = (label, payload, tip) => {
    const b = $('button', 'mini', label); b.type = 'button'; b.title = tip;
    b.onclick = async () => { b.disabled = true; try { await post('/api/learning', payload); learnData = null; draw(); } catch (e) { b.disabled = false; b.textContent = e.message; } };
    return b;
  };
  if (l.source !== 'owner') acts.append(l.status === 'pinned'
    ? act('Unpin', { lesson: l.id, action: 'unpin' }, 'The nightly study may revise or retire it again')
    : act('Pin', { lesson: l.id, action: 'pin' }, 'Keep it as it is: the nightly study never changes a pinned lesson'));
  acts.append(act('Remove', { lesson: l.id, action: 'remove' }, l.source === 'owner' ? 'Stop following this rule' : 'Stop following it; it is never learned again'));
  body.append(acts);
  li.append($('span', 'bullet'), body);
  return li;
}
function learningSection() {
  const title = 'What Auti has learned';
  if (learnData === null) { loadLearning(); return section(title, $('div', 'skeleton')); }
  if (learnData.error) return section(title, $('p', 'empty small', learnData.error));
  if (learnData.ready === false) return section(title, $('p', 'empty small', 'Starts after the next scheduled run.'));
  const d = learnData;
  const intro = $('div', 'card');
  intro.append($('div', 'detail', 'Each night Auti studies what happened to its work: drafts you sent as written, edited or dropped (and why), answers from clients and leads, invoices paid after a reminder, plans you approved or dropped, steps you undid, leads you kept or dismissed. It keeps a few short lessons per agent, and every agent follows them, your own rules first. Pin a lesson to keep it as it is; remove one and it is never learned again.'));
  const tog = $('button', 'more', 'Learns from what happens: ' + (d.on ? 'on' : 'off')); tog.setAttribute('aria-pressed', String(!!d.on));
  tog.title = d.on ? 'Tap to stop the nightly study and set the learned lessons aside; your own rules still apply' : 'Tap to let Auti learn again';
  tog.onclick = async () => { tog.disabled = true; try { await post('/api/learning', { enabled: !d.on }); learnData = null; draw(); } catch (e) { tog.disabled = false; tog.textContent = e.message; } };
  intro.append(tog);
  const teach = formCard([
    ['scope', 'For', 'select', LEARN_SCOPES],
    ['body', 'Teach Auti a rule', 'text', null, { wide: true, required: true, placeholder: 'e.g. Never mention prices in a first message' }],
  ], 'Add rule', async (v) => {
    const r = await post('/api/learning', { rule: { scope: v.scope, body: v.body } });
    learnNotice = r.already ? 'Auti already had that rule.' : 'Saved: from now on ' + (v.scope === 'all' ? 'every agent follows it.' : 'that agent follows it.');
    learnData = null; draw();
  });
  if (learnNotice) { teach.append($('div', 'detail', learnNotice)); learnNotice = ''; }
  const cards = [intro, teach];
  if (d.rules.length) { const ul = $('ul', 'list'); d.rules.forEach((l) => ul.append(lessonRow(l))); cards.push(card($('div', 'learned-head', 'Every agent'), ul)); }
  Object.entries(d.scopes).forEach(([scope, s]) => {
    const c = $('div', 'card');
    c.append($('div', 'learned-head', s.name));
    const nums = learnNumbers(scope, s.numbers);
    if (nums) c.append($('div', 'detail', 'Last 90 days: ' + nums));
    const L = s.last;
    c.append($('div', 'detail', L
      ? 'Last studied ' + ago(L.created_at) + ', from ' + L.signals + ' new signal' + (L.signals === 1 ? '' : 's') + ([L.added && L.added + ' new', L.revised && L.revised + ' revised', L.retired && L.retired + ' retired'].filter(Boolean).length ? ': ' + [L.added && L.added + ' new', L.revised && L.revised + ' revised', L.retired && L.retired + ' retired'].filter(Boolean).join(', ') : '') + '.'
      : 'Not studied yet: the first study comes with an overnight run, once there is something to learn from.'));
    if (s.lessons.length) { const ul = $('ul', 'list'); s.lessons.forEach((l) => ul.append(lessonRow(l))); c.append(ul); }
    else c.append($('p', 'empty small', 'No lessons yet.'));
    cards.push(c);
  });
  if (d.removed) cards.push($('p', 'empty small', d.removed + ' lesson' + (d.removed === 1 ? '' : 's') + ' you removed will not be learned again.'));
  return section(title, ...cards);
}

function viewAgents(root) {
  const month = data.agents.reduce((s, a) => s + (a.usage.month.cost || 0), 0);
  const tokens = data.agents.reduce((s, a) => s + a.usage.month.input + a.usage.month.output, 0);
  const tot = $('div', 'card total');
  const left = $('div'); left.append($('span', 'kicker', 'Last 30 days, all agents'), $('b', null, fmtUsd(month)));
  tot.append(left, $('div', 'detail', fmtTok(tokens) + ' tokens · estimate from list prices'));
  root.append(section('Spend', tot));
  const max = Math.max(1, ...data.agents.map((a) => a.usage.month.input + a.usage.month.output));
  if (data.tools?.length) {
    const ul = $('ul', 'list');
    data.tools.forEach((t) => {
      const li = $('li'); const body = $('div'); const title = $('div', 'item-title', t.name);
      title.append($('span', 'tag' + (t.connected ? ' ok' : t.access === 'planned' ? '' : ' warn'), t.connected ? 'connected · ' + t.access : t.access === 'planned' ? 'coming later' : t.access === 'not connected' ? 'not connected' : 'limited'));
      body.append(title, $('div', 'detail', t.detail));
      li.append($('span', 'bullet'), body); ul.append(li);
    });
    root.append(section('Connected tools', card(ul)));
  }
  root.append(learningSection());
  root.append(section('Agents', ...data.agents.map((a) => {
    const c = $('div', 'card agent');
    const head = $('div', 'agent-head');
    head.append($('div', 'agent-ico ' + a.id, a.name[0]));
    const nm = $('div'); nm.append($('div', 'agent-name', a.name), $('div', 'detail', a.schedule)); head.append(nm);
    const st = $('div', 'agent-state'); const d = $('span', 'dot'); if (/failed/.test(a.status)) d.style.cssText = 'background:var(--red);box-shadow:0 0 8px var(--red)';
    else if (a.status === 'not used yet') d.style.cssText = 'background:var(--dim);box-shadow:none';
    st.append(d, document.createTextNode(a.status + ' · ' + ago(a.last_active))); head.append(st);
    const use = $('div', 'usage');
    [['day', '24 h'], ['week', '7 days'], ['month', '30 days']].forEach(([k, label]) => {
      const u = a.usage[k]; const box = $('div', 'use');
      box.append($('div', 'w', label), $('div', 't', fmtTok(u.input + u.output)), $('div', 'c', fmtUsd(u.cost) + ' · ' + u.calls + (a.id === 'coordinator' ? ' runs' : a.id === 'audit' ? ' audits' : ' replies')));
      use.append(box);
    });
    const meter = $('div', 'meter'); const bar = $('i'); bar.style.width = Math.round(100 * (a.usage.month.input + a.usage.month.output) / max) + '%'; meter.append(bar);
    c.append(head, $('div', 'detail', a.role), use, meter);
    if (a.models.length) c.append($('div', 'detail', 'Model: ' + a.models.join(', ')));
    // Which model this agent uses now, learned from what you approve and dismiss.
    const mc = a.model_choice;
    if (mc && mc.choice) {
      const fam = (m) => (m.includes('haiku') ? 'Haiku' : m.includes('opus') ? 'Opus' : m.includes('sonnet') ? 'Sonnet' : m);
      const score = Object.entries(mc.scores || {}).map(([f, x]) => f[0].toUpperCase() + f.slice(1) + ' ' + Math.round(100 * x.rate) + '% accepted of ' + x.decided).join(' · ');
      const box = $('div', 'detail');
      box.append($('strong', '', 'Uses ' + fam(mc.choice.model) + (mc.choice.auto ? ', chosen by results' : ', pinned') + '. '),
        document.createTextNode((mc.choice.reason || '') + (score ? ' ' + score + '.' : ' No decided work yet.')));
      c.append(box);
    }
    if (a.id === 'coordinator' && data.latest && data.latest.brief && data.latest.brief.working_summary) {
      const mem = $('details', 'memory'); mem.append($('summary', '', 'What Auti remembers between runs'), $('div', 'detail', data.latest.brief.working_summary));
      c.append(mem);
    }
    if (a.id === 'companion') { const vb = voiceUseBox(data.voice, 'detail'); if (vb) c.append(vb); }
    // The nightly lead audits; switching them off keeps the audits already made on the leads.
    if (a.id === 'audit') {
      const val = data.leadAudit;
      const b = $('button', 'more', val == null ? 'Audits leads: after the next run' : 'Audits leads: ' + (val ? 'on' : 'off'));
      b.setAttribute('aria-pressed', String(val === true));
      b.title = val == null ? 'The next scheduled run sets this up' : val ? 'Tap to stop the nightly audits; the ones already made stay on the leads' : 'Tap to audit leads each night and add the findings to their CRM notes';
      b.disabled = val == null;
      b.onclick = async () => { b.disabled = true; try { await post('/api/autonomy', { setting: 'lead_audit', enabled: !val }); await load(); } catch (e) { b.disabled = false; b.textContent = e.message; } };
      c.append(b);
    }
    // Only the two chat agents can be talked to; for the others, Auti answers questions about their work.
    if (AGENT_INFO[a.id]) { const t = $('button', 'more', 'Talk to ' + a.name + ' →'); t.onclick = () => openChat(a.id); c.append(t); }
    else if (a.id !== 'coordinator') { const t = $('button', 'more', 'Ask Auti about ' + a.name + ' →'); t.onclick = () => openChat('assistant', 'What has the ' + a.name + ' agent done lately, and what has it learned?'); c.append(t); }
    if (a.id === 'coordinator') {
      const on = data.autonomy === true;
      const t = $('button', 'more', data.autonomy == null ? 'Acts on its own: after the next run' : 'Acts on its own: ' + (on ? 'on' : 'off'));
      t.setAttribute('aria-pressed', String(on));
      t.title = data.autonomy == null ? 'The next scheduled run sets this up' : on ? 'Tap to stop automatic steps; everything then waits for you' : 'Tap to let Auti take small internal steps itself';
      t.disabled = data.autonomy == null;
      t.onclick = async () => { t.disabled = true; try { await post('/api/autonomy', { enabled: !on }); await load(); } catch (e) { t.disabled = false; t.textContent = e.message; } };
      c.append(t);
      // The two outreach switches: leads straight into the CRM, and outreach emails that send themselves.
      [['leads_to_crm', data.leadsToCrm, 'New leads go into the CRM', 'Leads with a business email become CRM prospects and join the outreach queue', 'Leads wait on the Leads tab for you'],
       ['outreach_autosend', data.outreachAutosend, 'Outreach emails send themselves', 'Cold emails to CRM prospects go out by themselves on working days in office hours, up to five a day per new business; a reply stops them, a bounce stops that lead, too many bounces pause it, and answers always wait for you', 'Every outreach touch waits for you to send it']].forEach(([key, val, label, onTip, offTip]) => {
        const b = $('button', 'more', val == null ? label + ': after the next run' : label + ': ' + (val ? 'on' : 'off'));
        b.setAttribute('aria-pressed', String(val === true));
        b.title = val ? onTip + '. Tap to turn off.' : offTip + '. Tap to turn on.';
        b.disabled = val == null;
        b.onclick = async () => { b.disabled = true; try { await post('/api/autonomy', { setting: key, enabled: !val }); await load(); } catch (e) { b.disabled = false; b.textContent = e.message; } };
        c.append(b);
      });
      // Bounces against autosend (src/bounces.js): how many since it was switched on, and why Auti paused it if it did.
      const bs = data.bounces;
      if (bs) {
        const rule = 'Autosend pauses itself at ' + bs.pause_at + ' bounces (and ' + Math.round(bs.pause_rate * 100) + '% of the emails sent), or at once if a bounce says our own mail was held back.';
        c.append($('p', 'detail', bs.paused
          ? 'Paused by Auti on ' + day(bs.paused.at) + (bs.paused.why ? ': ' + bs.paused.why : '') + '. The leads whose emails bounced are out of the queue; switch it back on when you are ready.'
          : 'Bounces: ' + bs.bounced + ' of the ' + bs.sent + ' emails sent since ' + day(bs.since) + (bs.blocked ? ', and ' + bs.blocked + ' saying our own mail was held back' : '') + '. ' + rule));
      }
      // The pace of cold outreach: new businesses a day, each with up to five emails over three weeks.
      if (data.outreachPerDay != null) {
        const pace = $('div', 'filters');
        pace.append($('span', 'detail', 'New businesses a day:'));
        const steps = [1, 2, 3, 5, 8, 10];
        if (!steps.includes(data.outreachPerDay)) { steps.push(data.outreachPerDay); steps.sort((x, y) => x - y); }
        steps.forEach((n) => {
          const b = $('button', 'chip', String(n));
          b.setAttribute('aria-pressed', String(data.outreachPerDay === n));
          b.title = 'Up to ' + (5 * n) + ' cold emails a day once their sequences overlap';
          b.onclick = async () => { b.disabled = true; try { await post('/api/autonomy', { setting: 'outreach_per_day', value: n }); await load(); } catch (e) { b.disabled = false; b.textContent = e.message; } };
          pace.append(b);
        });
        c.append(pace);
      }
    }
    return c;
  })));
}

const JOURNAL_KINDS = [['standup', 'Stand-up'], ['decision', 'Decision'], ['lesson', 'Lesson']];
let dictation = null;

// Dictate into a textarea with the browser's speech recognition; tap again to stop.
function micButton(target) {
  const b = $('button', 'act', '🎙 Dictate'); b.type = 'button';
  if (!SR) { b.disabled = true; b.title = 'This browser has no speech recognition. Try Chrome or Safari.'; return b; }
  b.onclick = () => {
    if (dictation) { dictation.stop(); return; }
    const before = target.value ? target.value.replace(/\\s*$/, ' ') : '';
    const r = new SR(); r.lang = navigator.language || 'en-GB'; r.interimResults = true; r.continuous = true;
    r.onresult = (e) => { let said = ''; for (const x of e.results) said += x[0].transcript; target.value = before + said.trim(); };
    r.onend = () => { dictation = null; b.textContent = '🎙 Dictate'; b.classList.remove('confirm'); };
    r.onerror = (e) => { if (e.error === 'not-allowed') b.title = 'Microphone access was blocked.'; };
    dictation = r; b.textContent = '■ Stop'; b.classList.add('confirm'); r.start();
  };
  return b;
}

function viewJournal(root) {
  const f = formCard([
    ['kind', 'Type', 'select', JOURNAL_KINDS], ['project_id', 'Project', 'select', [['', 'Whole company'], ...data.projects.map((p) => [p.id, p.name])]],
    ['body', 'What happened, what is next, what is in the way?', 'textarea', null, { required: true, placeholder: 'Type, or tap Dictate and talk.' }],
  ], 'Save to journal', async (v) => { dictation?.stop(); await post('/api/journal', v); f.reset(); await load(); });
  f.querySelector('.actions .act').after(micButton(f.elements.body));
  root.append(section('Stand-up', f));
  const chips = [['all', 'All'], ['standup', 'Stand-ups'], ['decision', 'Decisions'], ['suggestion', 'Suggestions'], ['lesson', 'Lessons']];
  filtered(root, 'Journal', data.journal, chips, (j, k) => j.kind === k, (j) => {
    const e = $('div', 'card entry');
    const left = $('div'); left.append($('div', 'when', when(j.created_at)));
    const right = $('div'); const who = $('div', 'who', human(j.kind) + ' · ' + j.author);
    if (j.project) who.append($('span', 'tag', j.project));
    if (j.acted_on === true) who.append($('span', 'tag ok', 'acted on'));
    if (j.acted_on === false) who.append($('span', 'tag warn', 'not acted on'));
    right.append(who, $('div', 'body', j.body)); e.append(left, right); return e;
  });
}

/* ---------- documents ---------- */
// A small Markdown reader for the business documents: headings, paragraphs, **bold**, bullet, numbered and
// checkbox lists (nested by indentation) and | tables |. Everything goes in through textContent, never as HTML.
function mdInline(el, text) {
  String(text).split('**').forEach((part, i) => { if (part) el.append(i % 2 ? $('strong', null, part) : document.createTextNode(part)); });
  return el;
}
function mdListItem(line) {
  const indent = line.length - line.trimStart().length; const t = line.trimStart();
  if (t.startsWith('- [ ] ') || t.startsWith('- [x] ') || t.startsWith('- [X] ')) return { indent, kind: 'check', checked: t[3] !== ' ', text: t.slice(6) };
  if (t.startsWith('- ') || t.startsWith('* ')) return { indent, kind: 'ul', text: t.slice(2) };
  let n = 0; while (t[n] >= '0' && t[n] <= '9') n++;
  if (n && t[n] === '.' && t[n + 1] === ' ') return { indent, kind: 'ol', start: Number(t.slice(0, n)), text: t.slice(n + 2) };
  return null;
}
const mdHeading = (t) => { let n = 0; while (t[n] === '#') n++; return n && n <= 4 && t[n] === ' ' ? n : 0; };
const mdCells = (row) => { let r = row.trim(); if (r.startsWith('|')) r = r.slice(1); if (r.endsWith('|')) r = r.slice(0, -1); return r.split('|').map((c) => c.trim()); };
const mdRule = (cells) => cells.every((c) => c && c.split('').every((ch) => ch === '-' || ch === ':'));
function mdRender(src) {
  const out = $('div', 'md'); const lines = String(src || '').split('\\n'); let i = 0;
  const startsBlock = (line) => { const t = line.trim(); return !t || mdHeading(t) || t.startsWith('|') || t === '---' || mdListItem(line); };
  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) { i++; continue; }
    const h = mdHeading(t);
    if (h) { out.append(mdInline($('h' + (h + 1)), t.slice(h + 1))); i++; continue; }
    if (t === '---') { out.append($('hr')); i++; continue; }
    if (t.startsWith('|')) {
      const rows = []; while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(mdCells(lines[i++]));
      const wrap = $('div', 'tbl'); const table = $('table');
      const head = rows.length > 1 && mdRule(rows[1]);
      rows.forEach((cells, r) => {
        if (head && r === 1) return;
        const tr = $('tr'); cells.forEach((c) => tr.append(mdInline($(head && r === 0 ? 'th' : 'td'), c))); table.append(tr);
      });
      wrap.append(table); out.append(wrap); continue;
    }
    if (mdListItem(lines[i])) {
      const stack = [];
      while (i < lines.length) {
        const m = mdListItem(lines[i]);
        if (!m) {
          // A blank line between items keeps the list going; anything else ends it.
          let j = i; while (j < lines.length && !lines[j].trim()) j++;
          if (j > i && j < lines.length && mdListItem(lines[j])) { i = j; continue; }
          break;
        }
        let top = stack[stack.length - 1];
        while (top && m.indent < top.indent) { stack.pop(); top = stack[stack.length - 1]; }
        if (top && m.indent === top.indent && m.kind !== top.kind) { stack.pop(); top = stack[stack.length - 1]; }
        if (!top || m.indent > top.indent) {
          const list = $(m.kind === 'ol' ? 'ol' : 'ul', m.kind === 'check' ? 'checks' : null);
          if (m.kind === 'ol' && m.start > 1) list.start = m.start;
          (top?.li || out).append(list);
          stack.push(top = { indent: m.indent, kind: m.kind, el: list, li: null });
        }
        const li = $('li');
        if (m.kind === 'check') li.append($('span', 'box', m.checked ? '☑' : '☐'));
        top.el.append(mdInline(li, m.text)); top.li = li; i++;
      }
      continue;
    }
    const para = []; while (i < lines.length && (!para.length || !startsBlock(lines[i]))) para.push(lines[i++].trim());
    out.append(mdInline($('p'), para.join(' ')));
  }
  return out;
}

let docs = null, docsError = null, docOpen = null, docEdit = null, docImport = false, docNotice = '';
async function loadDocs() {
  try {
    const r = await fetch('/api/documents', { cache: 'no-store' });
    if (r.status === 401) return location.reload();
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(out.error || 'Could not load documents (' + r.status + ')');
    docs = out.documents; docsError = null;
  } catch (e) { docs = docs || []; docsError = e.message; }
  if (current === 'documents') draw();
}
const DOC_KINDS = [['all', 'All'], ['contract', 'Contracts'], ['form', 'Forms'], ['checklist', 'Checklists'], ['guide', 'Guides'], ['report', 'Reports']];

function viewDocuments(root) {
  if (docs === null) { root.append($('div', 'skeleton'), $('div', 'skeleton')); loadDocs(); return; }
  if (docEdit) return docEditor(root);
  const open = docOpen && docs.find((d) => d.slug === docOpen);
  if (open) return docReader(root, open);
  const bar = rise($('div', 'toolbar'));
  const add = $('button', 'more', '+ New document'); add.onclick = () => { docEdit = { slug: null, title: '', body: '' }; draw(); };
  bar.append(add);
  if (docs.length) { const imp = $('button', 'more', docImport ? 'Close import' : 'Import pack'); imp.onclick = () => { docImport = !docImport; draw(); }; bar.append(imp); }
  root.append(bar);
  if (docNotice) { root.append($('p', 'notice', docNotice)); docNotice = ''; }
  if (docsError) root.append(rise(card($('p', 'error', docsError))));
  if (docImport || !docs.length) root.append(section(docs.length ? 'Import' : 'Bring in your documents', importCard()));
  if (!docs.length) return;
  filtered(root, 'Documents', docs, DOC_KINDS, (d, k) => d.category === k, (d) => {
    const c = $('div', 'card row doc-row'); c.tabIndex = 0; c.setAttribute('role', 'button');
    const t = $('div', 'item-title', d.title); t.append($('span', 'tag', d.category));
    c.append(t, $('div', 'meta', 'edited ' + ago(d.updated_at)));
    const firstLine = (d.body || '').split('\\n').find((l) => l.trim() && !mdHeading(l.trim()) && !l.trim().startsWith('|')) || '';
    if (firstLine) c.append($('div', 'desc', firstLine.split('**').join('').replace('- ', '').slice(0, 160)));
    c.onclick = () => { docOpen = d.slug; draw(); window.scrollTo({ top: 0 }); };
    c.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.onclick(); } };
    return c;
  });
}

function importCard() {
  const f = $('div', 'card form');
  f.append($('p', 'detail wide', 'Paste a pack written in Markdown, or pick the .md file. Each document starts with a "## Title" line. A document with the same title is replaced; the rest are kept.'));
  f.firstChild.style.gridColumn = '1 / -1'; f.firstChild.style.margin = '0';
  const lf = $('label', 'wide', 'File'); const file = $('input'); file.type = 'file'; file.accept = '.md,.markdown,.txt,text/markdown,text/plain'; lf.append(file);
  const lt = $('label', 'wide', 'Or paste'); const ta = $('textarea'); ta.placeholder = '## 1. Master Services Agreement' + '\\n' + '…'; lt.append(ta);
  file.onchange = async () => { const x = file.files[0]; if (x) ta.value = await x.text(); };
  const actions = $('div', 'actions'); const go = $('button', 'act approve', 'Import'); const hint = $('span', 'hint');
  go.onclick = async () => {
    if (!ta.value.trim()) { hint.className = 'error'; hint.textContent = 'Pick a file or paste the pack first.'; return; }
    go.disabled = true; hint.className = 'hint'; hint.textContent = 'Importing…';
    try {
      const out = await post('/api/documents', { markdown: ta.value });
      docImport = false; docNotice = 'Imported ' + out.total + ' documents: ' + out.added + ' new, ' + out.updated + ' updated.';
      docs = null; draw();
    } catch (e) { hint.className = 'error'; hint.textContent = e.message; go.disabled = false; }
  };
  actions.append(go, hint); f.append(lf, lt, actions);
  return f;
}

function docReader(root, d) {
  const bar = rise($('div', 'toolbar doc-bar'));
  const back = $('button', 'more', '← All documents'); back.onclick = () => { docOpen = null; draw(); };
  const paper = $('div', 'card doc-paper');
  const body = mdRender(d.body);
  paper.append($('h1', 'doc-title', d.title), $('div', 'doc-meta', d.category + ' · edited ' + ago(d.updated_at) + (d.updated_by && d.updated_by !== 'owner' ? ' by ' + d.updated_by : '')), body);
  const hint = $('span', 'hint');
  const copy = $('button', 'mini', 'Copy');
  copy.title = 'Copies with headings and tables, ready to paste into Word, Google Docs or an email';
  copy.onclick = async () => {
    const ser = new XMLSerializer();   // reads our own rendered nodes back out; nothing is inserted as HTML
    const html = ser.serializeToString(paper.querySelector('.doc-title')) + ser.serializeToString(body);
    const text = d.title + '\\n\\n' + body.innerText;
    try {
      if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      else await navigator.clipboard.writeText(text);
      hint.className = 'hint'; hint.textContent = 'Copied.';
    } catch { hint.className = 'error'; hint.textContent = 'This browser blocked copying. Select the text instead.'; }
  };
  const print = $('button', 'mini', 'Print / PDF'); print.title = 'Print it, or choose Save as PDF in the print dialog';
  print.onclick = () => { document.body.classList.add('printing'); window.print(); };
  const edit = $('button', 'mini', 'Edit'); edit.onclick = () => { docEdit = { slug: d.slug, title: d.title, body: d.body }; draw(); };
  const fill = $('button', 'mini go', 'Prepare with Auti');
  fill.title = 'Auti fills in what it knows for a client and lists what only you can fill';
  fill.onclick = () => openChat('assistant', 'Prepare the "' + d.title + '" for ');
  bar.append(back, $('span', 'spacer'), copy, print, edit, fill, hint);
  root.append(bar, rise(paper));
}

function docEditor(root) {
  const e = docEdit;
  root.append(section(e.slug ? 'Edit document' : 'New document', (() => {
    const f = formCard([
      ['title', 'Title', 'text', null, { required: true, wide: true, value: e.title, placeholder: 'e.g. 14. Website Maintenance Schedule' }],
      ['body', 'Text: ## heading, - list, 1. numbered, - [ ] checkbox, | table |, **bold**', 'textarea', null, { required: true, value: e.body }],
    ], 'Save', async (v) => {
      const out = await post('/api/documents', { slug: e.slug, ...v });
      docEdit = null; docOpen = out.slug; docNotice = ''; docs = null; draw();
    }, () => { docEdit = null; draw(); });
    f.classList.add('doc-edit'); return f;
  })()));
}
window.addEventListener('afterprint', () => document.body.classList.remove('printing'));

/* ---------- CRM ---------- */
// Live from the company CRM. Reading is free; every change here is the owner's own tap.
let crmData = null, crmLoading = false, crmForm = null, crmNotice = '', crmSearch = '';
const money = (n, cur) => n == null || n === '' || Number.isNaN(Number(n)) ? 'n/a'
  : Number(n).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + (cur ? ' ' + cur : '');
async function loadCrm() {
  if (crmLoading) return; crmLoading = true;
  try {
    const r = await fetch('/api/crm', { cache: 'no-store' });
    if (r.status === 401) return location.reload();
    const out = await r.json().catch(() => ({}));
    crmData = r.ok ? out : { connected: true, error: out.error || 'Could not reach the CRM (' + r.status + ')' };
  } catch (e) { crmData = { connected: true, error: e.message }; }
  finally { crmLoading = false; }
  if (current === 'crm' || current === 'overview') draw();
}
function crmTable(key, cols, rows) {
  return paged(key, rows, (slice) => {
    const wrap = $('div', 'tbl-wrap'); const t = $('table', 'grid');
    const head = $('tr'); cols.forEach(([, label]) => head.append($('th', null, label))); t.append(head);
    slice.forEach((r) => { const tr = $('tr'); cols.forEach(([k, , fmt]) => tr.append($('td', null, fmt ? fmt(r[k], r) : (r[k] ?? '')))); t.append(tr); });
    wrap.append(t); return wrap;
  });
}
function viewCrm(root) {
  if (crmData === null) { root.append($('div', 'skeleton'), $('div', 'skeleton')); loadCrm(); return; }
  const d = crmData;
  if (!d.connected) {
    root.append(section('Connect your CRM', card(
      $('p', null, 'Auti reads your CRM through its API, signed in as its own CRM user, so its actions are audited under its name and you can cut it off by disabling that user.'),
      (() => { const ol = $('ol', 'steps');
        ['In the CRM, create a user for Auti (for example auti@ your domain) with the Sales role, or a wider role if Auti should do more.',
         'In Vercel, add CRM_API_URL (your CRM API address, ending in /api), CRM_EMAIL and CRM_PASSWORD for that user, then redeploy.',
         'Add the same three as GitHub secrets, so the scheduled runs read the CRM too.'].forEach((s) => ol.append($('li', null, s))); return ol; })(),
    )));
    return;
  }
  const bar = rise($('div', 'toolbar'));
  [['client', '+ Client'], ['opportunity', '+ Opportunity']].forEach(([k, label]) => {
    const b = $('button', 'more', crmForm === k ? 'Close' : label); b.onclick = () => { crmForm = crmForm === k ? null : k; draw(); }; bar.append(b);
  });
  const ask = $('button', 'more', 'Ask Auti about the CRM'); ask.onclick = () => openChat('assistant', 'Looking at the CRM, ');
  const re = $('button', 'more', '↻ Refresh CRM'); re.onclick = () => { crmData = null; draw(); };
  bar.append(ask, re); root.append(bar);
  if (crmNotice) { root.append($('p', 'notice', crmNotice)); crmNotice = ''; }
  if (d.error) { root.append(rise(card($('p', 'error', d.error)))); return; }
  const change = async (kind, payload, done) => {
    const r = await post('/api/crm', { change: kind, payload });
    crmNotice = done; crmForm = null; crmData = null; draw(); return r;
  };
  if (crmForm === 'client') {
    root.append(rise(formCard([
      ['companyName', 'Company', 'text', null, { required: true }], ['contactName', 'Contact', 'text', null, { required: true }],
      ['email', 'Email', 'text', null, { required: true }], ['phone', 'Phone', 'text', null, { required: true }],
      ['country', 'Country', 'text'], ['website', 'Website', 'text'], ['notes', 'Notes', 'textarea'],
    ], 'Add to CRM', (v) => change('create_client', v, 'Added ' + v.companyName + ' to the CRM.'), () => { crmForm = null; draw(); })));
  }
  if (crmForm === 'opportunity') {
    const stages = (d.pipelines || []).flatMap((p) => p.stages.map((s) => [p.id + '|' + s.id, p.name + ' · ' + s.name]));
    const clients = [['', 'No client yet'], ...(d.clients || []).map((c) => [c.id, c.company_name])];
    if (!stages.length) root.append(rise(card($('p', 'empty', 'The CRM has no pipeline Auti can see. Create one in the CRM first.'))));
    else root.append(rise(formCard([
      ['name', 'Opportunity', 'text', null, { required: true, wide: true, placeholder: 'e.g. Email hosting, 12 mailboxes' }],
      ['stage', 'Pipeline stage', 'select', stages], ['contactId', 'Client', 'select', clients], ['value', 'Value', 'text', null, { placeholder: '0' }],
    ], 'Add to pipeline', (v) => { const [pipelineId, stageId] = v.stage.split('|'); return change('create_opportunity', { name: v.name, pipelineId, stageId, contactId: v.contactId || null, value: v.value || null, source: 'synaut' }, 'Added "' + v.name + '" to the pipeline.'); },
    () => { crmForm = null; draw(); })));
  }
  const s = d.summary || {};
  const stats = rise($('div', 'stats six'));
  const st = (n, label, warn, target) => { const x = stat(n, label, warn, 'crm'); if (target) x.onclick = () => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' }); return x; };
  stats.append(
    st(s.activeClients ?? d.clients_total ?? '–', 'Active clients', false, 'crm-clients'),
    st(money(s.monthlyRecurringRevenue), 'MRR', false),
    st(money(s.revenueThisMonth), 'Revenue this month', false),
    st(s.outstandingInvoices ? s.outstandingInvoices.count + ' · ' + money(s.outstandingInvoices.total) : '–', 'Outstanding', (s.outstandingInvoices?.count || 0) > 0, 'crm-overdue'),
    st(d.expiring_subscriptions.length, 'Renewals in 45 days', d.expiring_subscriptions.length > 0, 'crm-renewals'),
    st(d.open_opportunities.length + ' · ' + money(d.pipeline_value), 'Open pipeline', false, 'crm-pipeline'),
  );
  root.append(stats);
  if (d.unavailable?.length) root.append(rise(card($('p', 'empty', 'Not visible to Auti\\'s CRM user: ' + d.unavailable.join('; ')))));
  if (d.alerts.length) {
    const ul = $('ul', 'list');
    d.alerts.forEach((a) => { const li = $('li'); const body = $('div'); const t = $('div', 'item-title', a.title); t.append($('span', 'tag' + (a.severity === 'high' ? ' bad' : a.severity === 'medium' ? ' warn' : ''), a.severity)); body.append(t); if (a.message) body.append($('div', 'detail', a.message)); li.append($('span', 'bullet'), body); ul.append(li); });
    root.append(section('Alerts', card(ul)));
  }
  const renew = section('Renewals coming up', d.expiring_subscriptions.length
    ? crmTable('crm:renewals', [['client_name', 'Client'], ['service_name', 'Service'], ['end_date', 'Ends', (v) => v ? day(v) : ''], ['monthly_cost', 'Monthly', (v) => money(v)], ['auto_renew', 'Auto-renew', (v) => v ? 'yes' : 'no']], d.expiring_subscriptions)
    : emptyCard('Nothing renews in the next 45 days.'));
  renew.id = 'crm-renewals'; root.append(renew);
  // New clients being set up: the onboarding steps on their CRM cards, the next one and any running late.
  const onb = section('Onboarding', (d.onboarding || []).length
    ? crmTable('crm:onboarding', [['client', 'Client'], ['next_step', 'Next step'], ['next_due', 'Due', (v) => v ? day(v) : ''], ['overdue', 'Late', (v) => v.length ? v.length + ' step' + (v.length > 1 ? 's' : '') + ', ' + v[0].days + 'd' : '']], d.onboarding)
    : emptyCard('Nobody is being set up. Accept a proposal in the CRM and press Set it all up to start their onboarding steps.'));
  onb.id = 'crm-onboarding'; root.append(onb);
  if (d.draft_invoices?.count) {
    const dr = section('Draft invoices to send', crmTable('crm:drafts', [['client_name', 'Client'], ['invoice_number', 'Invoice'], ['issue_date', 'Raised', (v) => v ? day(v) : ''], ['total', 'Total', (v, r) => money(v, r.currency)]], d.draft_invoices.invoices));
    dr.id = 'crm-drafts'; root.append(dr);
  }
  if (d.draft_invoices?.late_fees?.count) {
    const lf = section('Late payment fees to check', crmTable('crm:latefees', [['client_name', 'Client'], ['invoice_number', 'Draft'], ['issue_date', 'Raised', (v) => v ? day(v) : ''], ['total', 'Fee', (v, r) => money(v, r.currency)]], d.draft_invoices.late_fees.invoices));
    lf.id = 'crm-latefees'; root.append(lf);
  }
  const overdue = section('Overdue invoices', d.overdue_invoices.length
    ? crmTable('crm:overdue', [['client_name', 'Client'], ['invoice_number', 'Invoice'], ['due_date', 'Due', (v) => v ? day(v) : ''], ['total', 'Total', (v, r) => money(v, r.currency)], ['amount_paid', 'Paid', (v, r) => money(v, r.currency)]], d.overdue_invoices)
    : emptyCard('No overdue invoices.'));
  overdue.id = 'crm-overdue'; root.append(overdue);
  const pipe = section('Pipeline', d.open_opportunities.length
    ? crmTable('crm:pipeline', [['name', 'Opportunity'], ['stage', 'Stage', (v, r) => [r.pipeline, v].filter(Boolean).join(' · ')], ['value', 'Value', (v) => money(v)], ['updated_at', 'Last change', (v) => v ? ago(v) : '']], d.open_opportunities)
    : emptyCard('No open opportunities.'));
  pipe.id = 'crm-pipeline'; root.append(pipe);
  const STATUS_NEXT = { prospect: [['active', 'Won']], active: [['inactive', 'Pause'], ['churned', 'Churned']], inactive: [['active', 'Reactivate']], churned: [['active', 'Reactivate']] };
  const list = (d.clients || []).filter((c) => !crmSearch || [c.company_name, c.contact_name, c.email].join(' ').toLowerCase().includes(crmSearch.toLowerCase()));
  const sec = rise($('section')); sec.id = 'crm-clients';
  sec.append($('h2', null, 'Clients' + (d.clients_total != null ? ' (' + d.clients_total + ')' : '')));
  const search = $('input', 'search'); search.placeholder = 'Filter by name, contact or email'; search.value = crmSearch;
  search.oninput = () => { crmSearch = search.value; pages['crm:clients'] = 0; const pos = search.selectionStart; draw(); const n = document.querySelector('input.search'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } };
  sec.append(search);
  const crmClientRow = (c) => {
    const el = $('div', 'card row'); const t = $('div', 'item-title', c.company_name || c.contact_name);
    t.append($('span', 'tag' + (c.status === 'active' ? ' ok' : c.status === 'churned' ? ' bad' : ''), c.status || 'unknown'));
    if (Number(c.outstanding_invoices) > 0) t.append($('span', 'tag warn', c.outstanding_invoices + ' unpaid'));
    const meta = $('div', 'meta', Number(c.active_subscriptions || 0) + ' services');
    if (c.country) meta.append($('div', null, c.country));
    el.append(t, meta, $('div', 'desc', [c.contact_name, c.email, c.phone].filter(Boolean).join(' · ')));
    const acts = $('div', 'acts');
    (STATUS_NEXT[c.status] || []).forEach(([status, label]) => {
      const b = $('button', 'mini', label);
      b.onclick = async () => { b.disabled = true; try { await change('update_client_status', { clientId: c.id, clientName: c.company_name, status }, c.company_name + ' is now ' + status + ' in the CRM.'); } catch (e) { b.disabled = false; acts.append($('span', 'error', e.message)); } };
      acts.append(b);
    });
    const a = $('button', 'mini go', 'Ask Auti'); a.onclick = () => openChat('assistant', 'About ' + (c.company_name || c.contact_name) + ' in the CRM: ');
    acts.append(a); el.append(acts); return el;
  };
  sec.append(list.length ? pagedRows('crm:clients', list, crmClientRow) : emptyCard('No clients match.'));
  root.append(sec);
  root.append($('p', 'empty small', 'Read from the CRM ' + ago(d.fetched_at) + '.'));
}

// Businesses the leads agent found. Nothing here contacts anyone: tracking adds a lead to Auti's clients
// (so the retention agent drafts an introduction for the owner to send), and Add to CRM creates the client there.
const MARKET_NAME = { angola: 'Angola', uk: 'UK', portugal: 'Portugal', namibia: 'Namibia' };
// The lead playbook's names, from src/pipeline.js.
const STAGE_NAME = ${JSON.stringify(STAGE_NAME)};
const STYLE_NAME = ${JSON.stringify(STYLE_NAME)};
const SERVICE_NAME = { crm: 'CRM', domain: 'Domain', email: 'Business email', hosting: 'Hosting', software: 'Software', website: 'Website', missed_calls: 'Missed calls' };
let leadForm = {};   // lead id -> 'crm' | 'dismiss' | 'called'
// Reading a Google Maps list here, in the browser, with the server's own code (src/maps.js): only the few fields a
// lead needs ever leave this device.
${parseCsv.toString()}
${pickListing.toString()}
${readListing.toString()}
let listForm = false;     // the upload form on the Leads tab
let listResult = null;    // what the last upload did
// A lead for the call list: still new, with a phone and no email (one with an email goes to the CRM and the sequence).
const toCall = (l) => !l.client && l.status === 'new' && Boolean(l.phone) && !/@/.test(l.contact_route || '');
function listingForm() {
  const f = $('form', 'card form'); f.noValidate = true;
  const field = (label, el, wide) => { const l = $('label', wide ? 'wide' : null, label); l.append(el); f.append(l); return el; };
  const market = field('Market', $('select'));
  Object.keys(MARKET_NAME).forEach((k) => { const o = $('option', null, MARKET_NAME[k]); o.value = k; market.append(o); });
  market.value = 'uk';
  const label = field('What you searched for', $('input')); label.type = 'text'; label.maxLength = 120; label.placeholder = 'e.g. plumbers in Bolton';
  const file = field('The list (CSV or JSON)', $('input'), true); file.type = 'file'; file.accept = '.csv,.json,.txt,text/csv,application/json';
  const actions = $('div', 'actions'); const go = $('button', 'act approve', 'Upload'); go.type = 'submit';
  const x = $('button', 'act', 'Cancel'); x.type = 'button'; x.onclick = () => { listForm = false; draw(); };
  const hint = $('span', 'hint', 'Only the name, category, address, phone, website, rating and number of reviews of each business are sent.');
  actions.append(go, x, hint); f.append(actions);
  const say = (cls, t) => { hint.className = cls; hint.textContent = t; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const picked = file.files && file.files[0];
    if (!label.value.trim()) { say('error', 'Say what you searched for.'); label.focus(); return; }
    if (!picked) { say('error', 'Choose the file.'); return; }
    if (picked.size > 40e6) { say('error', 'That file is too large to read here. Use: npm run import:maps'); return; }
    go.disabled = true;
    try {
      say('hint', 'Reading the file…');
      const rows = readListing(await picked.text());
      if (!rows.length) throw new Error('No businesses found in that file. It needs a column with each name (title or name).');
      const total = { rows: 0, kept: 0, strong: 0, duplicates: 0, skipped: 0, reasons: {} };
      let upload_id;
      for (let i = 0; i < rows.length; i += 200) {
        say('hint', 'Sending ' + Math.min(i + 200, rows.length) + ' of ' + rows.length + '…');
        const out = await post('/api/leads', { listing: { market: market.value, label: label.value.trim(), filename: picked.name, rows: rows.slice(i, i + 200), upload_id } });
        upload_id = out.upload_id;
        ['rows', 'kept', 'strong', 'duplicates', 'skipped'].forEach((k) => { total[k] += out[k] || 0; });
        Object.keys(out.reasons || {}).forEach((k) => { total.reasons[k] = (total.reasons[k] || 0) + out.reasons[k]; });
      }
      say('hint', 'Checking the strongest…');
      let first;
      try { first = await post('/api/leads', { promote_listings: true }); } catch (err) { first = { error: err.message }; }
      listResult = Object.assign({ label: label.value.trim(), first }, total);
      listForm = false;
      await load();
    } catch (err) { say('error', err.message); go.disabled = false; }
  };
  return f;
}
function listResultCard(r) {
  const c = $('div', 'card');
  c.append($('div', 'item-title', 'List uploaded: ' + r.label));
  const why = Object.keys(r.reasons).map((k) => r.reasons[k] + ' ' + k).join(', ');
  c.append($('div', 'desc', r.rows + ' businesses in the file: ' + r.kept + ' wait as prospects (' + r.strong + ' strong), ' + r.duplicates + ' already known, '
    + r.skipped + ' not prospects' + (why ? ' (' + why + ')' : '') + '.'));
  const f = r.first || {};
  c.append($('div', 'detail', f.error ? 'The first check did not finish (' + f.error + '). The next scheduled run takes it up.'
    : f.skipped ? 'None joined the leads yet: ' + f.skipped + '.'
    : (f.promoted || 0) + ' joined the leads just now: ' + (f.to_call || 0) + ' for your call list, ' + (f.with_email || 0) + ' with an email.'
      + (r.kept > (f.promoted || 0) + (f.dropped || 0) + (f.duplicates || 0) ? ' The rest follow, strongest first, ' + ${MAPS_PER_RUN} + ' each run.' : '')));
  const acts = $('div', 'acts'); const x = $('button', 'mini', 'Close'); x.onclick = () => { listResult = null; draw(); }; acts.append(x); c.append(acts);
  return c;
}
function viewLeads(root) {
  const leads = data.leads || [];
  const bar = rise($('div', 'toolbar'));
  const on = data.leadsOn === true;
  const t = $('button', 'more', data.leadsOn == null ? 'Leads agent: after the next run' : 'Leads agent: ' + (on ? 'on' : 'off'));
  t.title = data.leadsOn == null ? 'The next scheduled run sets this up' : on ? 'Tap to stop the daily search' : 'Tap to search for new leads every day';
  t.disabled = data.leadsOn == null;
  t.onclick = async () => { t.disabled = true; try { await post('/api/leads', { enabled: !on }); await load(); } catch (e) { t.disabled = false; t.textContent = e.message; } };
  const ask = $('button', 'more', 'Ask Auti about leads'); ask.onclick = () => openChat('assistant', 'Looking at the leads the leads agent found, ');
  const up = $('button', 'more', listForm ? 'Close' : 'Upload a Maps list');
  up.title = 'A list of businesses from Google Maps (CSV or JSON). Auti scores each one and the strongest become leads.';
  up.disabled = data.listings == null;
  up.onclick = () => { listForm = !listForm; draw(); };
  bar.append(t, up, ask); root.append(bar);
  if (listForm) root.append(rise(listingForm()));
  if (listResult) root.append(rise(listResultCard(listResult)));
  const ls = data.listings;
  if (ls && ls.waiting) {
    root.append($('p', 'empty small', ls.waiting + ' businesses from your Maps lists wait (' + ls.strong + ' strong). '
      + (ls.calls >= ls.call_list_max ? 'None join while ' + ls.calls + ' wait on your call list.' : 'The strongest ' + ls.per_run + ' join the leads each run.')));
  }

  // On the call list, the ones not rung yet come first.
  leads.sort((a, b) => Number(Boolean(a.called_at)) - Number(Boolean(b.called_at)));
  const fresh = leads.filter((l) => l.status === 'new');
  const calls = leads.filter((l) => toCall(l) && !l.called_at).length;
  const stats = rise($('div', 'stats six'));
  const count = (f) => leads.filter(f).length;
  stats.append(
    stat(fresh.length, 'New leads', fresh.length > 0, 'leads'),
    stat(calls, 'To call', calls > 0, 'leads'),
    stat(count((l) => l.status === 'new' && l.fit >= 4), 'Strong (4-5)', false, 'leads'),
    stat(count((l) => l.status === 'new' && l.market === 'angola'), 'Angola', false, 'leads'),
    stat(count((l) => l.status === 'new' && l.market === 'portugal'), 'Portugal', false, 'leads'),
    stat(count((l) => l.status === 'new' && l.market === 'uk'), 'UK', false, 'leads'),
    stat(count((l) => l.status === 'new' && l.market === 'namibia'), 'Namibia', false, 'leads'),
    stat(count((l) => l.status === 'new' && (l.checks?.confirmed || []).length > 0), 'Checked: need confirmed', false, 'leads'),
    stat(count((l) => l.status === 'tracking' || l.status === 'in_crm'), 'Taken on (30 days)', false, 'leads'),
  );
  root.append(stats);
  if (data.pipeline && (data.pipeline.entered || Object.keys(data.pipeline.now || {}).length)) root.append(pipelineSection(data.pipeline));
  // Every client record that is not active (prospects, leads, paused, lost) sits under "In CRM" with the leads already added there.
  // Making one active moves it to the Clients tab.
  const others = (data.clients || []).filter((c) => c.status !== 'active').map((c) => ({ ...c, client: true }));
  if (!leads.length && !others.length) {
    root.append(section('Leads', emptyCard(data.leadsOn == null
      ? 'The leads agent starts after the next overnight run. It searches one market and angle a day, so every market comes up within two weeks.'
      : 'No leads yet. The agent searches once a day, after the overnight run.')));
    return;
  }
  filtered(root, 'Leads', [...leads, ...others],
    [['new', 'New'], ['calls', 'Call list (' + calls + ')'], ['angola', 'Angola'], ['portugal', 'Portugal'], ['uk', 'UK'], ['namibia', 'Namibia'], ['tracking', 'Tracking'], ['in_crm', 'In CRM (' + (others.length + count((l) => l.status === 'in_crm')) + ')'], ['dismissed', 'Dismissed'], ['all', 'All']],
    (l, k) => k === 'calls' ? toCall(l) : l.client ? k === 'in_crm' : MARKET_NAME[k] ? l.status === 'new' && l.market === k : l.status === k,
    (l) => l.client ? clientCard(l) : leadCard(l), 'new');
}
// The lead playbook at a glance: where every lead stands, how far the last 90 days' leads got, and which way of
// writing gets answers. The owner can make one style lead every message, or leave it to the replies.
function pipelineSection(p) {
  const rate = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
  const flow = $('div', 'pipeline');
  ['new', 'contacted', 'replied', 'qualified', 'booked', 'proposal', 'won'].forEach((k) => {
    const n = (p.now && p.now[k]) || 0;
    const st = $('div', 'pipe-step' + (n && ['replied', 'qualified', 'booked', 'proposal'].includes(k) ? ' hot' : ''));
    st.append($('b', null, String(n)), $('span', null, STAGE_NAME[k]));
    flow.append(st);
  });
  const now = card(flow,
    $('div', 'detail', 'On the side: ' + ((p.now && p.now.nurture) || 0) + ' in nurture (a useful note every two months) · ' + ((p.now && p.now.lost) || 0) + ' lost.'),
    $('div', 'detail', 'Last ' + p.days + ' days: ' + p.entered + ' new leads, ' + p.contacted + ' contacted, ' + p.replied + ' in conversation (' + rate(p.replied, p.contacted) + '), '
      + p.booked + ' calls booked, ' + p.won + ' won.'));
  const styles = $('div', 'usage');
  ['observation', 'helpful', 'direct'].forEach((k) => {
    const x = (p.styles && p.styles[k]) || { sent: 0, replied: 0 };
    const box = $('div', 'use');
    box.append($('div', 'w', STYLE_NAME[k]), $('div', 't', x.sent ? rate(x.replied, x.sent) : '–'),
      $('div', 'c', x.replied + ' answered of ' + x.sent + ' sent' + (x.said_no ? ' · ' + x.said_no + ' said no' : '')));
    styles.append(box);
  });
  const pick = $('div', 'filters');
  [['auto', 'Auto: most replies'], ['observation', STYLE_NAME.observation], ['helpful', STYLE_NAME.helpful], ['direct', STYLE_NAME.direct]].forEach(([k, label]) => {
    const b = $('button', 'chip', label); b.setAttribute('aria-pressed', String((data.outreachStyle || 'auto') === k));
    b.onclick = async () => { b.disabled = true; try { await post('/api/leads', { style: k }); await load(); } catch (e) { b.disabled = false; b.textContent = e.message; } };
    pick.append(b);
  });
  const works = card($('span', 'kicker', 'What gets answers'), styles,
    $('div', 'detail', 'Last 120 days. A no is counted apart, so a style only wins on answers that keep the door open.'),
    $('div', 'detail', 'Messages to leads lead with:'), pick);
  if (p.touches && p.touches.length) works.append($('div', 'detail', 'Answers per touch of the cold sequence: ' + p.touches.map((t) => t.step + ': ' + rate(t.replied, t.sent)).join(' · ') + '.'));
  const best = (p.angles || []).filter((a) => a.replied).slice(0, 3);
  if (best.length) works.append($('div', 'detail', 'Angles that got answers: ' + best.map((a) => (MARKET_NAME[a.market] || a.market) + ', ' + a.angle.split(':')[0] + ' (' + a.replied + ' of ' + a.contacted + ')').join(' · ') + '.'));
  return section('Pipeline', now, works);
}

// Where a lead can go from its card. Not now and Lost ask for a date or a reason.
const STAGE_MOVES = {
  new: [['booked', 'Call booked'], ['proposal', 'Proposal sent'], ['won', 'Won']],
  contacted: [['booked', 'Call booked'], ['proposal', 'Proposal sent'], ['won', 'Won']],
  replied: [['booked', 'Call booked'], ['proposal', 'Proposal sent'], ['won', 'Won']],
  qualified: [['booked', 'Call booked'], ['proposal', 'Proposal sent'], ['won', 'Won']],
  booked: [['proposal', 'Proposal sent'], ['won', 'Won']],
  proposal: [['won', 'Won']],
  nurture: [['replied', 'They are interested'], ['booked', 'Call booked'], ['won', 'Won']],
  lost: [['replied', 'They came back']],
};
const leadMove = (c, acts, body, b) => async () => {
  if (b) b.disabled = true;
  try {
    const out = await post('/api/leads', { client_id: c.id, ...body }); clientForm = null;
    if (out.crm_error) { acts.append($('span', 'error', out.crm_error)); setTimeout(load, 4000); } else await load();
  } catch (e) { if (b) b.disabled = false; acts.append($('span', 'error', e.message)); }
};
function leadStageActs(c, acts) {
  const stage = c.stage || 'new';
  (STAGE_MOVES[stage] || []).forEach(([to, label]) => { const b = $('button', 'mini' + (to === 'won' ? ' go' : ''), label); b.onclick = leadMove(c, acts, { stage: to }, b); acts.append(b); });
  const open = (mode) => { clientForm = clientForm?.id === c.id && clientForm.mode === mode ? null : { id: c.id, mode }; draw(); };
  if (!['nurture', 'lost', 'won'].includes(stage)) { const b = $('button', 'mini', 'Not now…'); b.onclick = () => open('nurture'); acts.append(b); }
  if (stage !== 'lost' && stage !== 'won') { const b = $('button', 'mini', 'Lost…'); b.onclick = () => open('lead-lost'); acts.append(b); }
}
function leadStageForms(c, el, acts) {
  const move = (body) => leadMove(c, acts, body);
  const cancel = () => { clientForm = null; draw(); };
  if (clientForm?.id === c.id && clientForm.mode === 'nurture') {
    el.append(formCard([['until', 'Check back on', 'date', null, { value: inDays(60) }], ['reason', 'What they said (optional)', 'text', null, { wide: true }]],
      'Not now', (v) => move({ stage: 'nurture', until: v.until || undefined, reason: v.reason || undefined })(), cancel));
  }
  if (clientForm?.id === c.id && clientForm.mode === 'lead-lost') {
    el.append(formCard([['reason', 'Why not? (Auti stops writing to them)', 'text', null, { wide: true, required: true, placeholder: 'e.g. went with someone else, too expensive, no budget this year' }]],
      'Mark lost', (v) => move({ stage: 'lost', reason: v.reason })(), cancel));
  }
}

function leadCard(l) {
  const el = $('div', 'card row lead');
  const t = $('div', 'item-title', l.company);
  t.append($('span', 'tag', MARKET_NAME[l.market] || l.market), $('span', 'tag' + (l.fit >= 4 ? ' ok' : ''), 'fit ' + l.fit + '/5'));
  if (l.status !== 'new') t.append($('span', 'tag' + (l.status === 'dismissed' ? ' bad' : ' ok'), l.status === 'in_crm' ? 'in CRM' : l.status));
  if (l.source === 'maps') t.append($('span', 'tag', 'Maps list'));
  if (l.called_at) t.append($('span', 'tag ok', 'called'));
  el.append(t);
  const meta = $('div', 'meta', [l.sector, l.city].filter(Boolean).join(' · ') || ' ');
  meta.append($('div', null, 'found ' + ago(l.found_at)));
  el.append(meta);
  const chips = $('div', 'services'); (l.services || []).forEach((s) => chips.append($('span', 'tag svc', SERVICE_NAME[s] || s))); el.append(chips);
  el.append($('div', 'desc', l.signals));
  if (l.listing) {
    // What its Google Maps listing showed when the list was made (src/maps.js).
    const g = $('div', 'detail checks'); const m = l.listing;
    if (m.reviews != null) g.append($('span', 'tag', m.reviews + ' Google review' + (m.reviews === 1 ? '' : 's') + (m.rating ? ', rated ' + m.rating : '')));
    if (m.site === 'none') g.append($('span', 'tag bad', 'no website on Maps'));
    if (m.site === 'social' && m.page) g.append($('span', 'tag bad', 'links to ' + m.page));
    if (m.mobile_only) g.append($('span', 'tag', 'mobile number'));
    if (g.children.length) el.append(g);
  }
  if (l.phone) {
    const d = $('div', 'detail'); d.append($('b', null, 'Call: '));
    const a = $('a', 'tel', l.phone); a.href = 'tel:' + l.phone.replace(/[^+\\d]/g, ''); d.append(a);
    if (l.listing && l.listing.address) d.append(document.createTextNode(' · ' + l.listing.address));
    el.append(d);
  }
  if (l.called_at) el.append($('div', 'detail', 'Called ' + ago(l.called_at) + (l.call_note ? ': ' + l.call_note : '')));
  if (l.checks) {
    // What Auti checked on the business's own site, email and DNS before showing it.
    const ck = $('div', 'detail checks');
    (l.checks.confirmed || []).forEach((x) => ck.append($('span', 'tag ok', '✓ ' + x)));
    (l.checks.contradicted || []).forEach((x) => ck.append($('span', 'tag bad', '✗ ' + x)));
    // Auti looked for an email on their own site and found none: it stays here for you, but no longer holds up the search.
    const es = l.checks.email_search;
    if (es && !es.email && es.reason === 'no address on the site' && !/@/.test(l.contact_route || '')) ck.append($('span', 'tag', 'no email on their website'));
    if (ck.children.length) el.append(ck);
  }
  const audit = auditBox(l.audit); if (audit) el.append(audit);
  if (l.pitch) { const p = $('div', 'detail'); p.append($('b', null, 'Opening: '), document.createTextNode(l.pitch)); el.append(p); }
  if (l.contact_route) el.append($('div', 'detail', 'Public contact: ' + l.contact_route));
  if (l.dismiss_reason) el.append($('div', 'detail', 'Dismissed: ' + l.dismiss_reason));
  const links = $('div', 'links');
  const link = (href, label) => { const a = $('a', null, label); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; links.append(a); };
  if (l.website) link(l.website, l.listing && l.listing.site === 'social' ? (l.listing.page || 'Their page') + ' ↗' : 'Website ↗');
  (l.sources || []).forEach((s, i) => { let host = s; try { host = new URL(s).hostname.replace(/^www\\./, ''); } catch (e) {} link(s, 'Source ' + (i + 1) + ': ' + host); });
  el.append(links);

  const acts = $('div', 'acts');
  const act = (label, cls, fn) => { const b = $('button', 'mini' + (cls ? ' ' + cls : ''), label); b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { b.disabled = false; acts.append($('span', 'error', e.message)); } }; acts.append(b); };
  const decide = async (body) => { await post('/api/leads', { id: l.id, ...body }); delete leadForm[l.id]; await load(); };
  const toggle = (k) => async () => { leadForm[l.id] = leadForm[l.id] === k ? null : k; draw(); };
  if (l.status === 'new') act('Track as lead', 'go', () => decide({ action: 'track' }));
  if (data.crmOn && (l.status === 'new' || l.status === 'tracking')) act(leadForm[l.id] === 'crm' ? 'Close' : 'Add to CRM', null, toggle('crm'));
  if (l.status === 'new' && l.phone) act(leadForm[l.id] === 'called' ? 'Close' : l.called_at ? 'Called again' : 'Called', null, toggle('called'));
  if (l.status === 'new') act(leadForm[l.id] === 'dismiss' ? 'Close' : 'Dismiss', null, toggle('dismiss'));
  if (l.status === 'dismissed') act('Reopen', null, () => decide({ action: 'reopen' }));
  act('Ask Auti', null, async () => openChat('assistant', 'About the lead ' + l.company + ' (' + (MARKET_NAME[l.market] || l.market) + ', needs ' + (l.services || []).join(', ') + '): '));
  el.append(acts);
  if (leadForm[l.id] === 'crm') {
    el.append($('p', 'empty small', 'The CRM needs a business email. Use a contact you found or were given; Auti never contacts them.'));
    const found = String(l.contact_route || '').match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    el.append(formCard([['email', 'Email', 'text', null, { required: true, value: found ? found[0] : '' }], ['contactName', 'Contact name', 'text'], ['phone', 'Phone', 'text']],
      'Add to CRM', (v) => decide({ action: 'crm', ...v }), () => { leadForm[l.id] = null; draw(); }));
  }
  if (leadForm[l.id] === 'called') {
    el.append(formCard([['note', 'What was said, or when to ring again', 'text', null, { wide: true, placeholder: 'e.g. no answer, try after 5 · wants a quote for a website' }]],
      'Save the call', (v) => decide({ action: 'called', note: v.note }), () => { leadForm[l.id] = null; draw(); }));
    if (l.called_at) { const u = $('button', 'mini', 'Not called after all'); u.onclick = () => decide({ action: 'called', undo: true }); el.append(u); }
  }
  if (leadForm[l.id] === 'dismiss') {
    el.append(formCard([['reason', 'Why not? (the agent learns from it)', 'text', null, { wide: true, placeholder: 'e.g. too big, already a competitor\\'s client, wrong sector' }]],
      'Dismiss', (v) => decide({ action: 'dismiss', reason: v.reason }), () => { leadForm[l.id] = null; draw(); }));
  }
  return el;
}

// What Auti found when it audited the business online (src/audit.js): the summary, a few measured facts, then (opened)
// what they use now, the gaps and what we can offer, the line to open with, and the pages it used.
const AUDIT_NOW = [['website', 'Website'], ['booking_crm', 'Booking and CRM'], ['enquiries_calls', 'Enquiries and calls'], ['social', 'Social media'], ['google_business', 'Google profile and reviews']];
function auditBox(a) {
  if (!a) return null;
  if (a.status === 'unidentified') return $('div', 'detail', 'Online audit ' + ago(a.created_at) + ': Auti could not be sure it found this business online, so nothing was noted.');
  const box = $('details', 'audit');
  const head = $('summary'); head.append($('b', null, 'Online audit: '), document.createTextNode(a.summary || '')); box.append(head);
  const f = a.facts || {};
  const tags = $('div', 'detail checks');
  const tag = (txt, cls) => tags.append($('span', 'tag' + (cls ? ' ' + cls : ''), txt));
  if (f.own_site === false) tag(f.social_page ? 'only a ' + f.social_page + ' page' : 'no website', 'bad');
  if (f.site && f.site !== 'up') tag('website ' + f.site, 'bad');
  if (f.platform) tag(f.platform);
  const ps = f.pagespeed || {};
  if (ps.performance != null) tag('speed ' + ps.performance + '/100 on phones', ps.performance < 50 ? 'bad' : ps.performance >= 90 ? 'ok' : '');
  else if (f.answered_s != null) tag('answered in ' + f.answered_s + ' s', f.answered_s > 3 ? 'bad' : '');
  if (ps.seo != null) tag('SEO ' + ps.seo + '/100', ps.seo < 70 ? 'bad' : ps.seo >= 90 ? 'ok' : '');
  if (f.mobile === false) tag('not built for phones', 'bad');
  if (f.https === false && f.site === 'up') tag('no HTTPS', 'bad');
  if (f.rating && f.rating.value) tag('rated ' + f.rating.value + (f.rating.count ? ' from ' + f.rating.count : '') + ' on their site');
  if (tags.children.length) box.append(tags);
  const au = a.audit || {};
  const line = (label, txt) => { const d = $('div', 'detail'); if (label) d.append($('b', null, label + ': ')); d.append(document.createTextNode(txt || '')); return d; };
  const part = (title, rows) => { if (rows.length) { box.append($('div', 'audit-h', title)); rows.forEach((r) => box.append(r)); } };
  part('What they use now', AUDIT_NOW.filter(([k]) => au.current && au.current[k]).map(([k, label]) => line(label, au.current[k])));
  part('Gaps', (au.gaps || []).map((g) => line(g.gap, [g.impact, g.evidence ? '(' + g.evidence + ')' : null].filter(Boolean).join(' '))));
  part('What we can offer', (au.offers || []).map((o) => line(SERVICE_NAME[o.service] || o.service, o.benefit)));
  if (a.opener) { box.append($('div', 'audit-h', 'Open with')); box.append(line(null, a.opener)); }
  box.append($('div', 'detail', ['Audited ' + ago(a.created_at), a.crm_noted_at ? 'noted in the CRM ' + ago(a.crm_noted_at) : null].filter(Boolean).join(' · ')));
  if ((a.sources || []).length) {
    const links = $('div', 'links');
    a.sources.forEach((s, i) => { let host = s; try { host = new URL(s).hostname.replace(/^www\\./, ''); } catch (e) {} const x = $('a', null, 'Page ' + (i + 1) + ': ' + host); x.href = s; x.target = '_blank'; x.rel = 'noopener noreferrer'; links.append(x); });
    box.append(links);
  }
  return box;
}

// A change in the CRM that Auti proposed. Approving runs it in the CRM straight away.
function crmRequestCard(r) {
  const c = $('div', 'card plan');
  c.append($('span', 'pending', 'CRM CHANGE'), $('h3', null, r.summary));
  if (r.reason) c.append($('div', 'detail', r.reason));
  c.append($('div', 'detail', 'Proposed by ' + (r.proposed_by === 'assistant' ? 'Auti chat' : r.proposed_by) + ' · ' + ago(r.created_at)));
  if (r.error) c.append($('div', 'error', 'Last try failed: ' + r.error));
  const actions = $('div', 'actions'); const yes = $('button', 'act approve', 'Approve and do it'); const no = $('button', 'act', 'Drop'); const hint = $('span', 'hint');
  const buttons = (on) => [...actions.querySelectorAll('button')].forEach((b) => { b.disabled = !on; });
  const go = async (decision, reason) => {
    buttons(false); hint.className = 'hint'; hint.textContent = decision === 'approve' ? 'Doing it in the CRM…' : 'Dropping…';
    try { await post('/api/crm', { request: r.id, decision, reason }); crmData = null; await load(); }
    catch (e) { hint.className = 'error'; hint.textContent = e.message; buttons(true); }
  };
  yes.onclick = () => go('approve');
  // Dropping asks why first (one tap on a reason drops it); Auti learns from the reason.
  no.onclick = () => no.replaceWith(dropReasons('crm', (why) => go('drop', why)));
  actions.append(yes, no, hint); c.append(actions); return c;
}

const VIEWS = { overview: viewOverview, approvals: viewApprovals, tasks: viewTasks, projects: viewProjects, clients: viewClients, agents: viewAgents, journal: viewJournal, documents: viewDocuments, crm: viewCrm, leads: viewLeads };
function draw() {
  if (!data) return;
  delay = 0;
  const root = document.getElementById('root'); root.replaceChildren();
  VIEWS[current](root);
}

async function load() {
  const btn = document.getElementById('refresh'); btn.disabled = true;
  const status = document.getElementById('status'); const statusText = document.getElementById('status-text');
  try {
    const r = await fetch('/api/dashboard', { cache: 'no-store' });
    if (r.status === 401) return location.reload();
    if (!r.ok) throw new Error('Could not load (' + r.status + ')');
    data = await r.json();
    const { latest, lastRun } = data;
    if (lastRun?.failed) { status.className = 'status bad'; statusText.textContent = 'Last run failed · ' + ago(lastRun.started_at); }
    else { status.className = 'status'; statusText.textContent = latest ? 'Online · brief ' + ago(latest.finished_at) : 'Online · no brief yet'; }
    drawTabs(); draw();
  } catch (e) { status.className = 'status bad'; statusText.textContent = e.message; }
  finally { btn.disabled = false; }
}
document.getElementById('refresh').onclick = () => { if (current === 'documents' && !docEdit) docs = null; if (current === 'crm' || current === 'overview') crmData = null; if (current === 'agents') learnData = null; load(); };
setInterval(() => { if (!document.hidden && !document.querySelector('button.confirm, form.form')) load(); }, 5 * 60 * 1000);

/* ---------- chat ---------- */
const AGENT_INFO = {
  assistant: { name: 'Auti', placeholder: 'Ask Auti about the company…', intro: 'Your coordinator, with the full picture of the company. Ask what to focus on, test a decision, or think out loud.' },
  companion: { name: 'Companion', placeholder: 'Say anything…', intro: 'Company for the road. Pick a mood above, then ask about the news, a big idea, a bit of history, or just talk. Replies are read aloud; Hands-free voice lets you switch moods by saying, for example, "storyteller mode".' },
};
let agent = store.get('auti.agent') || 'assistant';
const convos = store.get('auti.convos') || { assistant: [], companion: [] };
let busy = false, voiceTurn = false;
const msgs = document.getElementById('msgs'); const input = document.getElementById('input');

const MOODS = [
  ['witty', 'Witty', '😏'], ['unhinged', 'Unhinged', '🤪'], ['storyteller', 'Storyteller', '📖'], ['genius', 'Genius', '🧠'],
  ['debate', 'Argumentative', '⚔️'], ['motivation', 'Motivation', '🔥'], ['therapist', 'Unlicensed therapist', '🛋️'],
  ['conspiracy', 'Conspiracy', '🛸'], ['quiz', 'Quiz master', '🎯'], ['saint', 'Latter-day Saint', '🕊️'], ['calm', 'Meditation', '🌙'],
];
let mood = (() => { try { const m = localStorage.getItem('auti.mood'); return MOODS.some(([k]) => k === m) ? m : 'witty'; } catch { return 'witty'; } })();
let moodVoice = { rate: 0.96, pitch: 0.98 };
function paintMoods() {
  for (const id of ['moods', 'drive-moods']) {
    const row = document.getElementById(id); row.replaceChildren();
    if (id === 'moods') row.hidden = agent !== 'companion';
    MOODS.forEach(([k, label, icon]) => {
      const b = $('button', 'mood'); b.type = 'button'; b.append($('span', null, icon), document.createTextNode(label));
      b.setAttribute('aria-pressed', String(k === mood));
      b.onclick = () => setMood(k);
      row.append(b);
    });
    row.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
}
function setMood(k, spoken) {
  if (k === mood) return;
  mood = k; try { localStorage.setItem('auti.mood', k); } catch {}
  paintMoods();
  const label = MOODS.find(([m]) => m === k)[1];
  if (agent === 'companion') { msgs.append($('div', 'note', 'Mood · ' + label)); msgs.scrollTop = msgs.scrollHeight; }
  if (spoken && drive.on) speak(label + ' mode.');
}

/* ---------- Auti's presence: the living mark beside replies ---------- */
const CALM = matchMedia('(prefers-reduced-motion: reduce)');
function aura(who, state) {
  const a = $('div', 'aura ' + who + (state ? ' ' + state : ''));
  a.setAttribute('aria-hidden', 'true');
  const core = $('span', 'aura-core');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'mark'); svg.setAttribute('viewBox', '50 18 742 430');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use'); use.setAttribute('href', '#auti-mark'); svg.append(use); core.append(svg);
  a.append($('span', 'aura-halo'), core, $('i', 'aura-spark'), $('i', 'aura-spark'), $('i', 'aura-spark'));
  return a;
}
function assistantTurn(who, bubble, state) {
  const row = $('div', 'turn ' + who + '-turn'); row.append(aura(who, state), bubble); return row;
}
// What Auti says it is doing while it works, picked from the question so it feels like it is on your problem.
const THINK_TOPICS = [
  [/lead|prospect|outreach/i, ['Going through your leads', 'Checking who is worth a call', 'Lining up the warmest prospects']],
  [/client|customer|retention|churn/i, ['Looking over your clients', 'Checking who needs a nudge', 'Reading the last conversations']],
  [/invoice|pay|money|cash|revenue|price|bill/i, ['Checking the numbers', 'Looking at invoices and payments', 'Adding it up']],
  [/project|milestone|deadline|deliver/i, ['Reviewing your projects', 'Checking milestones', 'Seeing what is at risk']],
  [/task|todo|today|focus|priorit|plan|week/i, ['Weighing what matters today', 'Sorting priorities', 'Shaping a plan']],
  [/github|repo|code|commit|pull request|deploy/i, ['Reading the repositories', 'Checking recent commits', 'Looking at the code']],
  [/email|whatsapp|message|reply|write|draft/i, ['Finding the right words', 'Drafting it in your voice', 'Polishing the wording']],
];
const MOOD_LINES = {
  witty: ['Sharpening a comeback', 'Choosing the cheekiest angle'], unhinged: ['Losing the plot on purpose', 'Unhinging carefully'],
  storyteller: ['Finding the right story', 'Setting the scene'], genius: ['Connecting the dots', 'Thinking three moves ahead'],
  debate: ['Building the counter-argument', 'Picking a fight, politely'], motivation: ['Warming up the pep talk', 'Finding your fire'],
  therapist: ['Listening between the lines', 'Considering how that made you feel'], conspiracy: ['Following the red string', 'Checking the files'],
  quiz: ['Picking a good question', 'Shuffling the cards'], saint: ['Reflecting quietly', 'Finding a gentle thought'], calm: ['Slowing down', 'Taking a breath with you'],
};
function thinkLines(who, text) {
  if (who === 'companion') return (MOOD_LINES[mood] || []).concat(['Thinking it over', 'Almost there']);
  const hit = THINK_TOPICS.find(([re]) => re.test(text));
  return (hit ? hit[1] : ['Reading the company picture', 'Thinking it through', 'Weighing what matters']).concat(['Putting it together', 'Almost there']);
}
function thinkingTurn(who, text) {
  const lines = thinkLines(who, text);
  const bubble = $('div', 'msg assistant thinking');
  const wave = $('span', 'think-wave'); for (let i = 0; i < 4; i++) wave.append($('i'));
  const line = $('span', 'think-line', lines[0] + '…');
  bubble.append(wave, line); bubble.setAttribute('aria-label', 'Auti is thinking');
  const row = assistantTurn(who, bubble, 'thinking');
  let n = 0;
  row.timer = setInterval(() => {
    n++; const next = lines[Math.min(n, lines.length - 1)] + '…';
    if (drive.on) document.getElementById('drive-state').textContent = next.replace('…', '');
    if (n >= lines.length) return;
    line.classList.add('out');
    setTimeout(() => { line.textContent = next; line.classList.remove('out'); }, 300);
  }, 2400);
  return row;
}
// The reply writes itself in, word by word, in under two seconds however long it is. It is fully there for screen readers at once.
function writeIn(bubble, text) {
  bubble.textContent = '';
  if (CALM.matches) { bubble.textContent = text; return; }
  const parts = text.split(/(\\s+)/);
  const words = parts.filter((p) => p.trim()).length || 1;
  const step = Math.max(8, Math.min(45, 1600 / words));
  let w = 0;
  bubble.classList.add('writing');
  for (const p of parts) {
    if (!p.trim()) { bubble.append(document.createTextNode(p)); continue; }
    const s = $('span', 'w', p); s.style.animationDelay = Math.round(w++ * step) + 'ms'; bubble.append(s);
  }
  setTimeout(() => { bubble.classList.remove('writing'); bubble.textContent = text; }, w * step + 400);
}

/* Voice level: how loud Auti is right now, 0..1, so the mark moves with the voice.
   Natural voice: each MP3 is decoded off to the side (never routed through Web Audio, so playback is untouched)
   into a loudness curve, read against the audio's playing position. Device voice: word boundaries give a pulse,
   with a syllable rhythm when the browser sends none. */
const level = { env: null, step: 0.04, kick: 0, lastKick: 0, value: 0, raf: 0, since: 0 };
async function loudness(blob) {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Off) return null;
  const ctx = new Off(1, 44100, 44100);
  const raw = await blob.arrayBuffer();
  const buf = await new Promise((ok, bad) => { const p = ctx.decodeAudioData(raw, ok, bad); if (p && p.catch) p.catch(bad); });
  const data = buf.getChannelData(0), win = Math.round(buf.sampleRate * level.step), out = new Float32Array(Math.ceil(data.length / win));
  for (let i = 0; i < out.length; i++) {
    let sum = 0; const end = Math.min(data.length, (i + 1) * win);
    for (let j = i * win; j < end; j += 4) sum += data[j] * data[j];
    out[i] = Math.sqrt(sum / ((end - i * win) / 4 || 1));
  }
  const peak = [...out].sort((a, b) => a - b)[Math.floor(out.length * 0.95)] || 1;
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / peak);
  return out;
}
const voiceKick = () => { level.kick = 1; level.lastKick = performance.now(); };
let orbBars = [];
function voiceTarget() { const t = msgs.querySelectorAll('.turn'); return t.length ? t[t.length - 1].querySelector('.aura') : null; }
function levelLoop(t) {
  let target = 0;
  const speaking = isSpeaking() || t - level.since < 700;
  if (speaking) {
    if (cloudPlaying && level.env && !player.paused) target = level.env[Math.floor(player.currentTime / level.step)] || 0;
    else if (cloudPlaying) target = 0.25 + 0.2 * Math.sin(t / 90);
    else {
      level.kick *= 0.9;
      const rhythm = t - level.lastKick > 450 ? 0.3 + 0.3 * Math.abs(Math.sin(t / 110) * Math.sin(t / 47)) : 0;
      target = Math.max(level.kick * 0.9, rhythm);
    }
  }
  level.value += (target - level.value) * (target > level.value ? 0.45 : 0.18);
  const v = level.value.toFixed(3);
  const av = !drive.on && voiceTarget();
  if (av) { av.classList.toggle('speaking', speaking); av.style.setProperty('--lvl', v); }
  const orb = document.getElementById('big-orb');
  if (drive.on) {
    orb.style.setProperty('--lvl', orb.classList.contains('speaking') ? v : 0);
    const state = orb.classList.contains('speaking') ? 's' : orb.classList.contains('thinking') ? 't' : orb.classList.contains('listening') ? 'l' : '';
    orbBars.forEach((b, i) => {
      let s = 0.12;
      if (state === 's') s = 0.15 + level.value * (0.45 + 0.55 * Math.abs(Math.sin(t / (140 + i * 7) + i * 1.7)));
      else if (state === 't') { const d = ((t / 900 * orbBars.length) - i) % orbBars.length; s = 0.12 + 0.6 * Math.max(0, 1 - (d < 0 ? d + orbBars.length : d) / 5); }
      else if (state === 'l') s = 0.18 + 0.16 * (0.5 + 0.5 * Math.sin(t / 380 + i * 0.6));
      b.style.setProperty('--s', s.toFixed(3));
    });
  }
  if (drive.on || speaking || level.value > 0.01) level.raf = requestAnimationFrame(levelLoop);
  else { level.raf = 0; if (av) { av.classList.remove('speaking'); av.style.removeProperty('--lvl'); } }
}
function wakeLevel() {
  level.since = performance.now();
  if (!level.raf && !CALM.matches) level.raf = requestAnimationFrame(levelLoop);
}
(() => {
  const ring = $('span', 'orb-bars');
  for (let i = 0; i < 36; i++) { const b = $('i'); b.style.setProperty('--a', (i * 10) + 'deg'); ring.append(b); orbBars.push(b); }
  document.getElementById('big-orb').prepend(ring);
})();

function paintChat() {
  [...document.querySelectorAll('#seg button')].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.agent === agent)));
  input.placeholder = AGENT_INFO[agent].placeholder;
  paintSpeaker();
  paintMoods();
  msgs.replaceChildren();
  if (!convos[agent].length) { const i = $('div', 'intro'); i.append($('b', null, AGENT_INFO[agent].name), document.createTextNode(AGENT_INFO[agent].intro)); msgs.append(i); }
  convos[agent].forEach((m) => { const b = $('div', 'msg ' + m.role, m.content); msgs.append(m.role === 'assistant' ? assistantTurn(agent, b) : b); });
  msgs.scrollTop = msgs.scrollHeight;
}
function openChat(which, draft) {
  if (which) agent = which;
  store.set('auti.agent', agent);
  document.getElementById('chat').hidden = false; document.getElementById('dock').hidden = true;
  paintChat();
  if (draft) { input.value = draft; }
  if (!drive.on) input.focus();
}
function closeChat() { stopDrive(); document.getElementById('chat').hidden = true; document.getElementById('dock').hidden = false; }
document.getElementById('fab').onclick = () => { unlockSpeech(); openChat(); };
document.getElementById('fab-mic').onclick = () => { openChat('companion'); startDrive(); };
document.getElementById('close').onclick = closeChat;
document.getElementById('clear').onclick = () => { convos[agent] = []; store.set('auti.convos', convos); paintChat(); };
document.querySelectorAll('#seg button').forEach((b) => b.onclick = () => { agent = b.dataset.agent; store.set('auti.agent', agent); paintChat(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.getElementById('chat').hidden) closeChat(); });

async function ask(text) {
  text = text.trim(); if (!text || busy) return;
  busy = true;
  const who = agent;
  convos[who].push({ role: 'user', content: text }); store.set('auti.convos', convos); paintChat();
  const thinking = thinkingTurn(who, text); msgs.append(thinking); msgs.scrollTop = msgs.scrollHeight;
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agent: who, messages: convos[who], voice: voiceTurn || drive.on, mood }) });
    const out = await r.json();
    if (!r.ok) throw new Error(out.error || 'Something went wrong');
    convos[who].push({ role: 'assistant', content: out.reply }); store.set('auti.convos', convos);
    if (agent === who) {
      // the thinking row becomes the reply: the mark lands, and the words write themselves in
      paintChat();
      const turns = msgs.querySelectorAll('.turn'), last = turns[turns.length - 1];
      if (last) { last.querySelector('.aura').classList.add('arrive'); writeIn(last.querySelector('.msg'), out.reply); }
      msgs.scrollTop = msgs.scrollHeight;
    }
    moodVoice = out.voice || { rate: 0.96, pitch: 0.98 };
    if (voiceTurn || drive.on || speakerOn(who)) speak(out.reply);
    else afterSpeak();
  } catch (e) {
    convos[who].pop(); store.set('auti.convos', convos); input.value = text;
    if (agent === who) { paintChat(); msgs.append($('div', 'msg err', e.message)); }
    if (drive.on) { setDrive('error', e.message); speak(e.message); }
  } finally { clearInterval(thinking.timer); thinking.remove(); busy = false; voiceTurn = false; }
}
document.getElementById('compose').onsubmit = (e) => { e.preventDefault(); unlockSpeech(); const v = input.value; input.value = ''; ask(v); };
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); document.getElementById('compose').requestSubmit(); } });
input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(120, input.scrollHeight) + 'px'; });

/* ---------- voice ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const synth = window.speechSynthesis;
let rec = null;
const drive = { on: false };
let srBroken = SR ? '' : 'missing';     // the error code once the browser refuses speech recognition, e.g. some installed iPhone apps
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const EDGE = /Edg\\\//.test(navigator.userAgent);
const DICTATE = /Mac/.test(navigator.userAgent) && !/iPhone|iPad/.test(navigator.userAgent) && navigator.maxTouchPoints < 2
  ? 'press the fn (Globe) key twice' : /Windows/.test(navigator.userAgent) ? 'press Windows + H' : 'tap the microphone on your keyboard';
// Plain words for why voice failed, and what to do instead.
function voiceProblem(code) {
  if (code === 'not-allowed') return 'Microphone access is blocked for Auti. Allow the microphone for this site in your browser settings, then try again.';
  if (code === 'missing' && !STANDALONE) return 'This browser has no voice recognition. Use Chrome or Safari, or tap the microphone on your keyboard to dictate.';
  if (code === 'service-not-allowed' || code === 'unsupported' || code === 'missing') return STANDALONE
    ? 'Voice recognition is not available inside the installed app on this device. Open Auti in Safari or Chrome for voice, or tap the microphone on your keyboard to dictate here.'
    : 'Voice recognition is turned off on this device. On iPhone, turn on Siri or Dictation in Settings, or tap the microphone on your keyboard to dictate.';
  if (code === 'network' && navigator.onLine === false) return 'Voice recognition needs an internet connection. Check your signal and try again.';
  if (code === 'network' && EDGE) return 'Microsoft Edge could not reach its voice service, which often fails in Edge. For voice, open Auti in Chrome or Safari. To speak here instead, ' + DICTATE + ' and talk into the box.';
  if (code === 'network') return 'The browser\u2019s voice service did not answer. Try again, or ' + DICTATE + ' and talk into the box.';
  if (code === 'audio-capture') return 'No microphone was found. Check that one is connected and not used by another app.';
  return 'Voice stopped working (' + code + '). Try again, or type instead.';
}
function showVoiceProblem(code) {
  // These don't recover by retrying, so the mic button switches to keyboard dictation for this visit.
  if (code === 'service-not-allowed' || code === 'unsupported' || (code === 'network' && EDGE && navigator.onLine !== false)) srBroken = code;
  const text = voiceProblem(code);
  if (drive.on) { setDrive('error', text); return; }
  msgs.append($('div', 'msg err', text)); msgs.scrollTop = msgs.scrollHeight;
  if (srBroken) input.focus();
}

// Voices, best first: neural/natural/premium voices before plain ones, then en-GB before other English.
// With nothing chosen, Auti speaks with a calm British voice, a touch slower than default.
const VOICE_QUALITY = /Natural|Neural|Premium|Enhanced|Siri|Google UK English/i;
const GB_FAVOURITES = [/Sonia/i, /Libby/i, /Ryan/i, /Serena/i, /Daniel/i, /Kate/i, /Arthur/i, /Martha/i, /Google UK English Female/i, /Google UK English Male/i, /Stephanie/i];
const NOVELTY = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Junior|Ralph|Fred|Kathy|Eloquence|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Flo/i;
function voiceScore(v) {
  let s = 0;
  if (VOICE_QUALITY.test(v.name)) s += 100;
  if (/en[-_]GB/i.test(v.lang)) s += 40; else if (/^en/i.test(v.lang)) s += 10;
  const fav = GB_FAVOURITES.findIndex((re) => re.test(v.name));
  if (fav >= 0 && /en[-_]GB/i.test(v.lang)) s += 20 - fav;
  if (/compact/i.test(v.name) || NOVELTY.test(v.name)) s -= 80;
  return s;
}
let voices = [];
const loadVoices = () => { voices = synth ? synth.getVoices() : []; paintVoices(); };
const englishVoices = () => voices.filter((v) => /^en/i.test(v.lang)).sort((a, b) => voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
const savedVoice = () => { try { return localStorage.getItem('auti.voice') || ''; } catch { return ''; } };
// Natural voices from a cloud provider (Google, Microsoft or ElevenLabs) through /api/voice, once its key is set on Vercel.
// Saved choices start with "cloud:"; with nothing chosen and the natural voice set up, the first natural voice speaks.
let cloud = { enabled: false, voices: [] };
let cloudDown = false;          // set after a failure, so the rest of this visit uses the device voice
fetch('/api/voice').then((r) => (r.ok ? r.json() : null)).then((v) => { if (v && v.enabled) { cloud = v; paintVoices(); paintVoiceUse(); } }).catch(() => {});
// The monthly character counter, shown in the voice settings and on the Agents tab.
function voiceUseView(u) {
  if (!u || u.used == null) return null;
  const n = (x) => Number(x).toLocaleString('en-GB');
  const resets = new Date(u.resets + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  if (u.cap == null) return { text: u.provider + ' voice this month: ' + n(u.used) + ' characters.', pct: 0, level: '' };
  const pct = u.cap ? Math.min(100, Math.round((100 * u.used) / u.cap)) : 100;
  const full = u.used >= u.cap;
  const text = full
    ? u.provider + ' voice: this month\u2019s ' + n(u.cap) + ' free characters are used up, so the device voice speaks until ' + resets + '.'
    : u.provider + ' voice this month: ' + n(u.used) + ' of ' + n(u.cap) + ' free characters (' + pct + '%). Resets on ' + resets + '.';
  return { text, pct, level: full ? 'full' : pct >= 80 ? 'warn' : '' };
}
function voiceUseBox(u, cls) {
  const v = voiceUseView(u); if (!v) return null;
  const box = $('div', cls, v.text);
  if (u.cap != null) { const meter = $('div', 'meter' + (v.level ? ' ' + v.level : '')); const bar = $('i'); bar.style.width = v.pct + '%'; meter.append(bar); box.append(meter); }
  return box;
}
function paintVoiceUse() {
  const el = document.getElementById('voice-use'); if (!el) return;
  const box = voiceUseBox(cloud.usage, 'x');
  el.replaceChildren(...(box ? box.childNodes : []));
  el.hidden = !box;
}
// Each spoken piece reports the new total, so the counter stays current while Auti talks.
function noteVoiceUse(r) {
  if (!cloud.usage) return;
  const used = r.headers.get('X-Voice-Used');
  if (used !== null) cloud.usage.used = Number(used);
  else if (r.status === 429 && cloud.usage.cap != null) cloud.usage.used = cloud.usage.cap;
  else return;
  paintVoiceUse();
}
function cloudVoice() {
  if (!cloud.enabled || cloudDown) return null;
  const want = savedVoice();
  if (want.startsWith('cloud:')) { const id = want.slice(6); return cloud.voices.some((v) => v.id === id) ? id : cloud.voices[0].id; }
  return want ? null : cloud.voices[0].id;
}
function pickVoice() {
  const want = savedVoice();
  const chosen = want && voices.find((v) => v.voiceURI === want || v.name === want);
  return chosen || englishVoices()[0] || null;
}
function paintVoices() {
  const sel = document.getElementById('voice'); if (!sel) return;
  const list = englishVoices(); const want = savedVoice();
  sel.replaceChildren();
  const first = cloud.enabled ? cloud.voices[0].name + ', natural' : list.length ? list[0].name : '';
  const auto = $('option', null, first ? 'Automatic (' + first + ')' : 'Automatic'); auto.value = ''; sel.append(auto);
  const values = [];
  const group = (label, items) => {
    if (!items.length) return;
    const g = document.createElement('optgroup'); g.label = label;
    items.forEach(([value, text]) => { const o = $('option', null, text); o.value = value; g.append(o); values.push(value); });
    sel.append(g);
  };
  group('Natural (' + (cloud.provider || 'online') + ')', cloud.enabled ? cloud.voices.map((v) => ['cloud:' + v.id, v.name + ' · ' + v.note]) : []);
  group(cloud.enabled ? 'On this device' : 'Voices', list.map((v) => [v.voiceURI || v.name, v.name + ' · ' + v.lang.replace('_', '-')]));
  sel.value = values.includes(want) ? want : '';
  sel.disabled = !synth && !cloud.enabled;
}

// iOS and some browsers only allow speech that starts from a tap; call this inside every tap that may lead to a spoken reply.
let unlocked = false;
const player = new Audio();     // one element, unlocked in a tap, reused for every natural-voice reply (iOS needs this)
const SILENCE = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
function unlockSpeech() {
  if (unlocked) return;
  unlocked = true;
  if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); }
  if (!player.src || player.src === SILENCE) { player.src = SILENCE; player.play().catch(() => {}); }
}
// Text as it should be heard: no links, markdown or emoji, and symbols that read badly spelled out.
function speakable(text) {
  return String(text)
    .replace(/\\x60{3}[\\s\\S]*?\\x60{3}/g, ' ')
    .replace(/\\[([^\\]]+)\\]\\([^)]*\\)/g, '$1')
    .replace(/\\b(?:https?:\\/\\/|www\\.)\\S+/gi, '')
    .replace(/\\p{Extended_Pictographic}|️|‍/gu, '')
    .replace(/^\\s*(?:[-*•]|\\d+[.)])\\s+/gm, '')
    .replace(/[*_#\\x60>|]+/g, ' ')
    .replace(/([^.!?:;,\\s])[ \\t]*\\n+/g, '$1.\\n')
    .replace(/\\be\\.g\\.,?/gi, 'for example,')
    .replace(/\\bi\\.e\\.,?/gi, 'that is,')
    .replace(/\\betc\\.(?=\\s*$|\\s+[A-Z])/g, 'and so on.')
    .replace(/,?\\s*\\betc\\./gi, ', and so on')
    .replace(/\\bvs\\.?(?=\\s)/gi, 'versus')
    .replace(/\\s*&\\s*/g, ' and ')
    .replace(/(\\d)\\s*%/g, '$1 percent').replace(/%/g, ' percent')
    .replace(/\\band\\/or\\b/gi, 'and or')
    .replace(/\\b([A-Za-z]+)\\/([A-Za-z]+)\\b/g, '$1 or $2')
    .replace(/(\\d)\\/(\\d)/g, '$1\\u2044$2').replace(/\\s*\\/\\s*/g, ' ').replace(/\\u2044/g, '/')
    .replace(/\\s+[—–-]\\s+/g, ', ')
    .replace(/\\s*(?:->|→)\\s*/g, ' to ')
    .replace(/\\s+/g, ' ').replace(/\\s+([.,!?;:])/g, '$1').trim();
}
// Natural phrases: short sentences are merged, long ones are split at commas or semicolons, so each
// utterance stays well under Chrome's ~15 second cut-off without sounding chopped up.
const PHRASE_MAX = 180, PHRASE_MIN = 40;
function phrases(text) {
  const clean = speakable(text).replace(/(\\d)\\.(\\d)/g, '$1․$2');           // keep decimals out of sentence splits
  const sentences = (clean.match(/[^.!?]+[.!?]+["'’”)\\]]*|[^.!?]+$/g) || [clean]).map((p) => p.trim()).filter(Boolean);
  const pieces = [];
  for (let s of sentences) {
    while (s.length > PHRASE_MAX) {
      const head = s.slice(0, PHRASE_MAX);
      let at = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': '));
      if (at < PHRASE_MIN) at = head.lastIndexOf(' ');
      if (at < PHRASE_MIN) at = PHRASE_MAX - 1;
      pieces.push(s.slice(0, at + 1).trim()); s = s.slice(at + 1).trim();
    }
    if (s) pieces.push(s);
  }
  const out = [];
  for (const p of pieces) {
    const last = out[out.length - 1];
    if (last && (last.length < PHRASE_MIN || p.length < 20) && last.length + p.length < PHRASE_MAX) out[out.length - 1] = last + ' ' + p;
    else out.push(p);
  }
  return out.map((p) => p.replace(/․/g, '.'));
}
const wobble = (base, spread) => base * (1 + (Math.random() * 2 - 1) * spread);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
// Each phrase gets a tiny rate/pitch variation around the mood's voice, so it doesn't sound robotic.
let speakRun = 0;
let cloudPlaying = false;
const isSpeaking = () => cloudPlaying || Boolean(synth?.speaking);
function stopSpeech() { speakRun++; cloudPlaying = false; player.pause(); synth?.cancel(); }

// Natural voice: the first phrase is fetched on its own so speech starts quickly; the rest follows in larger pieces,
// fetched while the first one plays. Any failure hands the unspoken part to the device voice.
function cloudPieces(parts) {
  const out = parts.length ? [parts[0]] : [];
  for (const p of parts.slice(1)) {
    const last = out.length > 1 ? out[out.length - 1] : null;
    if (last !== null && last.length + p.length < 600) out[out.length - 1] = last + ' ' + p; else out.push(p);
  }
  return out;
}
async function speakCloud(text, voice, opts, run) {
  const pieces = cloudPieces(phrases(text));
  if (!pieces.length) return opts.test ? undefined : afterSpeak();
  if (drive.on && !opts.test) setDrive('speaking', text);
  const speed = Math.min(1.15, Math.max(0.8, moodVoice.rate || 1));
  const audio = pieces.map((p, i) => fetch('/api/voice', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: p, voice, speed, previous: pieces[i - 1] || '', next: pieces[i + 1] || '' }),
  }).then((r) => { noteVoiceUse(r); return r.ok ? r.blob() : Promise.reject(new Error('voice ' + r.status)); }));
  audio.forEach((a) => a.catch(() => {}));
  cloudPlaying = true;
  for (let i = 0; i < pieces.length; i++) {
    let url;
    try {
      const blob = await audio[i];
      url = URL.createObjectURL(blob);
      if (run !== speakRun) return;
      level.env = null;
      const mine = url;
      loudness(blob).then((env) => { if (player.src === mine) level.env = env; }).catch(() => {});
      player.src = url;
      await player.play();
      wakeLevel();
      await new Promise((done, failed) => { player.onended = done; player.onerror = failed; player.onpause = () => { if (!player.ended) done(); }; });
    } catch (err) {
      if (run !== speakRun) return;
      cloudPlaying = false; cloudDown = true;
      return speak(pieces.slice(i).join(' '), opts);          // device voice for the rest
    } finally {
      player.onended = player.onerror = player.onpause = null;
      if (url) URL.revokeObjectURL(url);
    }
    if (run !== speakRun) return;
  }
  cloudPlaying = false;
  if (!opts.test) afterSpeak();
}

function speak(text, opts = {}) {
  stopSpeech();
  const run = speakRun;
  const cv = cloudVoice();
  if (cv) return speakCloud(text, cv, opts, run);
  if (!synth) return opts.test ? undefined : afterSpeak();
  const parts = phrases(text);
  if (!parts.length) return opts.test ? undefined : afterSpeak();
  const v = pickVoice();
  if (drive.on && !opts.test) setDrive('speaking', text);
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-GB';
    const last = i === parts.length - 1;
    u.rate = clamp(wobble(moodVoice.rate, 0.025) * (last && parts.length > 1 ? 0.97 : 1), 0.5, 2);
    u.pitch = clamp(wobble(moodVoice.pitch, 0.02), 0, 2);
    u.onstart = () => { voiceKick(); wakeLevel(); };
    u.onboundary = voiceKick;
    if (last) u.onend = () => { if (run === speakRun && !opts.test) afterSpeak(); };
    u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled' && run === speakRun && !opts.test) afterSpeak(); };
    synth.speak(u);
  });
}
if (synth) { loadVoices(); synth.addEventListener?.('voiceschanged', loadVoices); }
document.getElementById('voice').onchange = (e) => {
  try { if (e.target.value) localStorage.setItem('auti.voice', e.target.value); else localStorage.removeItem('auti.voice'); } catch {}
  if (e.target.value.startsWith('cloud:') || !e.target.value) cloudDown = false;      // picking a natural voice tries it again
};
document.getElementById('voice-test').onclick = () => {
  unlockSpeech();
  if (!synth && !cloud.enabled) return;
  if (synth && !voices.length) loadVoices();
  speak('Hello, I’m Auti. This is how I’ll sound on the road: calm, clear, and to the point, so you can keep your eyes where they belong.', { test: true });
};
document.getElementById('voice-btn').onclick = () => {
  const set = document.getElementById('voice-set'); set.hidden = !set.hidden;
  document.getElementById('voice-btn').setAttribute('aria-expanded', String(!set.hidden));
  if (!set.hidden) { if (!voices.length) loadVoices(); else paintVoices(); }
};
const prefs = { get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v ? '1' : '0'); } catch {} } };
const speakerOn = (who) => prefs.get('auti.speak.' + who, who === 'companion');
function paintSpeaker() {
  const b = document.getElementById('speaker'); const on = speakerOn(agent);
  b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Replies are read aloud' : 'Read replies aloud';
  b.style.color = on ? 'var(--gold)' : '';
}
document.getElementById('speaker').onclick = () => { unlockSpeech(); const on = !speakerOn(agent); prefs.set('auti.speak.' + agent, on); if (!on) stopSpeech(); paintSpeaker(); };
function afterSpeak() { if (drive.on) listen(); }

function listen() {
  if (busy) return;
  if (srBroken) return showVoiceProblem(srBroken);
  try { rec?.abort(); } catch {}
  rec = new SR();
  rec.lang = navigator.language || 'en-GB'; rec.interimResults = true; rec.continuous = false;
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (const r of e.results) { if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript; }
    const shown = (finalText + ' ' + interim).trim();
    if (drive.on) setDrive('listening', shown); else input.value = shown;
  };
  rec.onend = () => {
    document.getElementById('mic').classList.remove('live');
    const said = finalText.trim();
    if (said) {
      if (drive.on && /^(stop|exit|goodbye|bye)[.!]?$/i.test(said)) return stopDrive();
      const asked = agent === 'companion' && /\\b(mode|mood|switch to|be)\\b/i.test(said) && said.split(' ').length <= 6
        && MOODS.find(([k, label]) => new RegExp('\\\\b(' + k + '|' + label.split(' ').pop() + ')\\\\b', 'i').test(said));
      if (asked) { setMood(asked[0], true); return; }
      voiceTurn = true; input.value = '';
      if (drive.on) setDrive('thinking', said);
      ask(said);
    } else if (drive.on) setDrive('idle');
  };
  rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') showVoiceProblem(e.error); };
  if (drive.on) setDrive('listening', ''); else document.getElementById('mic').classList.add('live');
  try { rec.start(); } catch (err) { document.getElementById('mic').classList.remove('live'); showVoiceProblem(err.name === 'NotAllowedError' ? 'not-allowed' : 'unsupported'); }
}
document.getElementById('mic').onclick = () => {
  unlockSpeech();
  if (document.getElementById('mic').classList.contains('live')) { rec?.stop(); return; }
  stopSpeech(); listen();
};

function setDrive(state, text) {
  const orb = document.getElementById('big-orb'); orb.className = 'big-orb ' + (['listening', 'thinking', 'speaking'].includes(state) ? state : '');
  document.getElementById('drive-state').textContent = { idle: 'Tap to talk', listening: 'Listening', thinking: 'Thinking', speaking: AGENT_INFO[agent].name + ' speaking · tap to interrupt', error: 'Tap to try again' }[state];
  wakeLevel();
  document.getElementById('drive-heard').textContent = text || (state === 'idle' ? (agent === 'companion' ? 'Pick a mood up top, or say "unhinged mode". Say "stop" to end.' : 'Say "stop" any time to end.') : '');
}
function startDrive() {
  if (srBroken) { showVoiceProblem(srBroken); return; }
  unlockSpeech();
  drive.on = true; document.getElementById('drive').hidden = false;
  listen();
}
document.getElementById('drive-on').onclick = startDrive;
document.getElementById('big-orb').onclick = () => {
  unlockSpeech();
  if (isSpeaking()) { stopSpeech(); afterSpeak(); return; }       // interrupt and listen again
  if (busy) return;
  listen();
};
function stopDrive() {
  drive.on = false; document.getElementById('drive').hidden = true;
  try { rec?.abort(); } catch {} stopSpeech(); paintChat();
}
document.getElementById('drive-off').onclick = stopDrive;

document.getElementById('logout').onclick = async () => { await fetch('/api/login', { method: 'DELETE' }); location.reload(); };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const talk = new URLSearchParams(location.search).get('talk');
if (talk === 'companion' || talk === 'assistant') { openChat(talk); if (talk === 'companion' && !srBroken) { drive.on = true; document.getElementById('drive').hidden = false; setDrive('idle'); } }
drawTabs();
load();
</script>
</body>
</html>
`;

// The sign-in screen, shown to anyone without a session. It has no company data in it.
export const LOGIN = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#1C1C1C">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Auti">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icons/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
${FONTS}
<title>Auti</title>
<style>
  :root { --bg: #1C1C1C; --ink: #FFFFFF; --muted: #A8A8A8; --line: #333333; --gold: #B98B2F; --glow: rgba(185, 139, 47, 0.42); --red: #D46A5F; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px; color: var(--ink);
         font: 400 16px/1.5 "Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
         background: radial-gradient(640px 420px at 50% 22%, rgba(185, 139, 47, 0.12), transparent 65%), var(--bg); }
  form { width: 100%; max-width: 340px; text-align: center; }
  .mark { display: block; width: 132px; height: 77px; margin: 0 auto 28px; color: #FFFFFF; }
  h1 { font: 600 22px/1 "Poppins", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; letter-spacing: 0.32em; margin: 0 0 10px; padding-left: 0.32em; }
  p { color: var(--muted); margin: 0 0 28px; font-size: 15px; }
  input { width: 100%; font: inherit; color: var(--ink); background: #262626; border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; outline: none; }
  input:focus { border-color: var(--gold); box-shadow: 0 0 0 3px rgba(185, 139, 47, 0.18); }
  button { width: 100%; margin-top: 12px; font: 600 15px/1 "Poppins", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; color: #1C1C1C; background: var(--gold);
           border: 0; border-radius: 12px; padding: 15px; cursor: pointer; box-shadow: 0 8px 24px -10px var(--glow); }
  button:hover { filter: brightness(1.08); }
  button:focus-visible { outline: 2px solid #FFFFFF; outline-offset: 2px; }
  button:disabled { opacity: 0.6; }
  .err { color: var(--red); font-size: 14px; min-height: 1.5em; margin-top: 12px; }
  .tag { margin-top: 28px; font: 500 11px/1.6 "Poppins", system-ui, sans-serif; letter-spacing: 0.14em; text-transform: uppercase; color: #858585; }
</style>
</head>
<body>
${MARK_SYMBOL}
<form id="f">
  ${mark('', 'Auti')}
  <h1>AUTI</h1>
  <p>Sign in to your coordinator.</p>
  <input id="pw" type="password" autocomplete="current-password" placeholder="Password" aria-label="Password" required autofocus>
  <button id="go" type="submit">Sign in</button>
  <div class="err" id="err" role="alert"></div>
  <div class="tag">We don\u2019t sell leads. We build systems.</div>
</form>
<script>
document.getElementById('f').onsubmit = async (e) => {
  e.preventDefault();
  const go = document.getElementById('go'), err = document.getElementById('err');
  go.disabled = true; err.textContent = '';
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: document.getElementById('pw').value }) });
    if (r.ok) return location.reload();
    err.textContent = (await r.json().catch(() => ({}))).error || 'Could not sign in.';
  } catch { err.textContent = 'No connection.'; }
  go.disabled = false;
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
</script>
</body>
</html>
`;
