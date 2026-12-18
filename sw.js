/* OMC 下载代理 Service Worker：浏览器原生下载、正确文件名、同源 github.io */
self.addEventListener('install', function(e){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function(event){
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  if (url.origin === self.location.origin && url.pathname.indexOf('/dl/') !== -1) {
    event.respondWith(proxyDownload(url));
  }
});
async function proxyDownload(url){
  var parts = url.pathname.split('/dl/');
  var rawName = parts.length > 1 ? parts[1] : '';
  var name = '';
  try { name = decodeURIComponent(rawName); } catch(e){ name = rawName; }
  var src = url.searchParams.get('src') || '';
  if (!/^https:\/\/aka\.doubaocdn\.com\/s\//.test(src) || !/\.(exe|zip|apk)$/i.test(name)) {
    return new Response('Bad download request', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  var upstream;
  try {
    upstream = await fetch(src, { cache: 'no-store' });
  } catch(e) {
    return new Response('Download failed', { status: 502 });
  }
  if (!upstream.ok || !upstream.body) {
    return new Response('Download failed: ' + upstream.status, { status: 502 });
  }
  var headers = new Headers();
  var ct = 'application/octet-stream';
  if (/\.zip$/i.test(name)) { ct = 'application/zip'; }
  else if (/\.exe$/i.test(name)) { ct = 'application/vnd.microsoft.portable-executable'; }
  else if (/\.apk$/i.test(name)) { ct = 'application/vnd.android.package-archive'; }
  headers.set('Content-Type', ct);
  var ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
  headers.set('Content-Disposition', 'attachment; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(name));
  var len = upstream.headers.get('Content-Length') || upstream.headers.get('X-Length');
  if (len) { headers.set('Content-Length', len); }
  headers.set('Cache-Control', 'no-store');
  return new Response(upstream.body, { status: 200, headers: headers });
}