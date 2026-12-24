/* OMC 官网 Service Worker：
   1) /dl/ 下载代理：浏览器原生下载、正确文件名与 MIME
   2) 页面壳缓存：首页/历史页/图标离线可用，再次打开秒开（1.8.3 手机端 PWA 适配） */
var SHELL = 'omc-shell-191';
var SHELL_FILES = ['./', './index.html', './update-history.html', './manifest.webmanifest',
                   './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', function(e){
  e.waitUntil(caches.open(SHELL).then(function(c){
    return Promise.all(SHELL_FILES.map(function(u){
      return c.add(new Request(u, {cache: 'reload'})).catch(function(){});
    }));
  }).catch(function(){}));
  self.skipWaiting();
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.filter(function(k){ return k.indexOf('omc-shell-') === 0 && k !== SHELL; })
      .map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('fetch', function(event){
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/dl/') !== -1) {
    event.respondWith(proxyDownload(url));
    return;
  }
  // 清单/公告等动态小文件走网络，保证版本信息最新
  if (/\.(json|txt)$/i.test(url.pathname)) return;
  // 页面与图标：缓存优先 + 后台更新（stale-while-revalidate）
  event.respondWith(caches.match(event.request, {ignoreSearch: true}).then(function(hit){
    var net = fetch(event.request).then(function(res){
      if (res && res.ok) {
        var cl = res.clone();
        caches.open(SHELL).then(function(c){ c.put(event.request, cl); }).catch(function(){});
      }
      return res;
    }).catch(function(){ return hit || Response.error(); });
    return hit || net;
  }));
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