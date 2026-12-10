// HTML shell, with per-plan share-preview tags (Snapchat, iMessage, WhatsApp read these).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// This deploy's version. Asset URLs carry it so phones can't keep running old code.
export const V = String(process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || 'dev').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || 'dev';

export function shell({ title, desc, url, image, meta }) {
  const json = JSON.stringify(meta || null).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en-GB" data-v="${V}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#000000">
<meta name="color-scheme" content="dark">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="FREE?">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="apple-mobile-web-app-title" content="FREE?">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Unbounded:wght@600;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/v/${V}/app.css">
<link rel="modulepreload" href="/v/${V}/app.js">
<script>window.__META=${json}</script>
</head>
<body>
<div id="app"><div class="boot"><div class="logo">FREE<span>?</span></div></div></div>
<script type="module" src="/v/${V}/app.js"></script>
</body>
</html>`;
}
