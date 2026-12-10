/* 낮저밤이 · NOTBAM — 홈 화면 설치(PWA) 안내 (notbam.kr 용)
 *
 * index.html 에 아래 한 줄만 넣으면 동작한다.
 *   <script defer src="/pwa-install.js"></script>
 *
 * · Android Chrome / 삼성 인터넷: beforeinstallprompt 를 잡아 원클릭 설치 버튼
 * · iOS Safari: 공유 → 홈 화면에 추가 3단계 안내
 * · 카카오톡·X·인스타 등 인앱 브라우저: 브라우저로 열기 안내
 * · '다시 보지 않기' → localStorage('notbam.install.hide') 에 저장, 이후 뜨지 않음
 * · 다른 곳에서 열고 싶을 때: window.notbamInstall.open()
 */
(function () {
  'use strict';
  if (window.__notbamPwa) return;
  window.__notbamPwa = true;

  var HIDE_KEY = 'notbam.install.hide';
  var SESSION_KEY = 'notbam.install.shown';

  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/.test(ua);
  var inApp = /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|Line\/|NAVER\(inapp|DaumApps|Twitter/i.test(ua);
  var standalone = false;
  try {
    standalone =
      (window.matchMedia &&
        (window.matchMedia('(display-mode: standalone)').matches ||
          window.matchMedia('(display-mode: fullscreen)').matches)) ||
      navigator.standalone === true;
  } catch (e) {}

  // 1) 서비스 워커 등록 (캐시 없음 · 네트워크 그대로 통과)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  }

  // 이미 홈 화면에서 열린 앱이면 안내할 것이 없다
  if (standalone) return;

  var bip = null;
  var root = null;
  var body = null;
  var sub = null;

  function read(key, store) {
    try { return (store || localStorage).getItem(key); } catch (e) { return null; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  var CSS =
    '.nb-pwa-backdrop{position:fixed;inset:0;z-index:2147483000;background:rgba(17,17,17,.55);' +
    '-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);display:none;align-items:flex-end;justify-content:center}' +
    '.nb-pwa-backdrop.is-open{display:flex}' +
    '@media(min-width:640px){.nb-pwa-backdrop{align-items:center;padding:24px}}' +
    '.nb-pwa-card{position:relative;width:100%;max-width:420px;background:#fff;color:#111;' +
    "font-family:'Pretendard','Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif;" +
    'border-radius:0;padding:26px 22px calc(20px + env(safe-area-inset-bottom));text-align:center;' +
    'box-shadow:0 -8px 40px rgba(0,0,0,.18)}' +
    '@media(min-width:640px){.nb-pwa-card{border-radius:2px;padding:28px 26px 22px}}' +
    '.nb-pwa-x{position:absolute;top:10px;right:10px;width:34px;height:34px;border:0;background:transparent;' +
    'color:#8a8a86;font-size:16px;line-height:1;cursor:pointer}' +
    '.nb-pwa-icon{display:block;width:64px;height:64px;margin:0 auto 14px;border-radius:14px;' +
    'box-shadow:0 6px 16px rgba(0,0,0,.12)}' +
    '.nb-pwa-kicker{font-size:10px;letter-spacing:.22em;color:#8a8a86;margin-bottom:8px}' +
    ".nb-pwa-title{font-family:'Noto Serif KR','Times New Roman',serif;font-weight:400;font-size:19px;letter-spacing:-.01em}" +
    '.nb-pwa-sub{font-size:13px;font-weight:300;color:#4a4a4a;line-height:1.6;margin-top:8px}' +
    '.nb-pwa-go{width:100%;margin-top:18px;padding:14px 18px;border:1px solid #111;background:#111;color:#fff;' +
    'font-size:14px;letter-spacing:.04em;cursor:pointer}' +
    '.nb-pwa-go:active{opacity:.85}' +
    '.nb-pwa-steps{list-style:none;margin:18px 0 0;padding:14px 16px;background:#f6f6f4;text-align:left}' +
    '.nb-pwa-steps li{display:flex;gap:10px;align-items:flex-start;font-size:12.5px;font-weight:300;' +
    'line-height:1.55;color:#4a4a4a;padding:5px 0}' +
    '.nb-pwa-steps li b{font-weight:500;color:#111}' +
    '.nb-pwa-num{flex:0 0 18px;height:18px;margin-top:1px;border:1px solid #e5e5e2;background:#fff;color:#111;' +
    'font-size:10.5px;display:flex;align-items:center;justify-content:center}' +
    '.nb-pwa-share{display:inline-block;padding:0 4px;border:1px solid #111;font-size:11px;line-height:15px}' +
    '.nb-pwa-note{font-size:11.5px;font-weight:300;color:#8a8a86;margin-top:12px;line-height:1.6}' +
    '.nb-pwa-actions{display:flex;gap:8px;margin-top:16px}' +
    '.nb-pwa-actions button{flex:1;padding:11px 6px;border:1px solid #e5e5e2;background:#fff;color:#4a4a4a;' +
    'font-size:12.5px;letter-spacing:.02em;cursor:pointer}' +
    '.nb-pwa-actions .nb-pwa-later{border-color:#111;color:#111}';

  function injectCSS() {
    if (document.getElementById('nb-pwa-style')) return;
    var st = document.createElement('style');
    st.id = 'nb-pwa-style';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function step(n, html) {
    return '<li><span class="nb-pwa-num">' + n + '</span><span>' + html + '</span></li>';
  }

  function render() {
    var html;
    if (bip) {
      sub.textContent = '앱처럼 한 번에 열 수 있어요. 주소창 없이 전체 화면으로 켜집니다.';
      html =
        '<button class="nb-pwa-go" id="nbPwaGo">홈 화면에 추가</button>' +
        '<p class="nb-pwa-note">버튼을 누르고 [설치]를 고르면 홈 화면에 낮저밤이 아이콘이 생깁니다.</p>';
    } else if (inApp) {
      sub.textContent = '카톡·X 같은 앱 안에서는 홈 화면 추가가 막혀 있어요.';
      html =
        '<ol class="nb-pwa-steps">' +
        step(1, '오른쪽 위 <b>⋮</b> 또는 <b>공유</b> 버튼을 누릅니다.') +
        step(2, '<b>“다른 브라우저로 열기”</b> · <b>“Safari로 열기”</b> 를 고릅니다.') +
        step(3, '열린 브라우저에서 <b>공유 → 홈 화면에 추가</b>를 누르면 끝.') +
        '</ol>';
    } else if (isIOS) {
      sub.textContent = '사파리에서 두 번만 누르면 끝납니다.';
      html =
        '<ol class="nb-pwa-steps">' +
        step(1, '사파리 하단(또는 상단)의 <b>공유 버튼</b> <span class="nb-pwa-share">↑</span> 을 누릅니다.') +
        step(2, '목록에서 <b>“홈 화면에 추가”</b> 를 고릅니다.') +
        step(3, '오른쪽 위 <b>“추가”</b> 를 누르면 홈 화면에 낮저밤이 아이콘이 생깁니다.') +
        '</ol>';
    } else if (isAndroid) {
      sub.textContent = '브라우저 메뉴에서 두 번이면 끝납니다.';
      html =
        '<ol class="nb-pwa-steps">' +
        step(1, '브라우저 오른쪽 위 <b>⋮ 메뉴</b> 를 누릅니다.') +
        step(2, '<b>“앱 설치”</b> 또는 <b>“홈 화면에 추가”</b> 를 고릅니다.') +
        step(3, '<b>“설치”</b> 를 누르면 홈 화면에 낮저밤이 아이콘이 생깁니다.') +
        '</ol>';
    } else {
      sub.textContent = 'PC 브라우저에서도 앱처럼 설치할 수 있어요.';
      html =
        '<ol class="nb-pwa-steps">' +
        step(1, '크롬·엣지: 주소창 오른쪽 <b>설치 아이콘</b> 또는 <b>⋮ 메뉴 → 앱 → 이 사이트를 앱으로 설치</b>.') +
        step(2, '사파리(맥): 메뉴 막대 <b>파일 → Dock에 추가</b>.') +
        step(3, '설치하면 바탕화면·Dock에서 낮저밤이를 바로 열 수 있습니다.') +
        '</ol>';
    }
    body.innerHTML = html;
    var go = document.getElementById('nbPwaGo');
    if (go) {
      go.addEventListener('click', function () {
        if (!bip) return;
        var ev = bip;
        bip = null;
        ev.prompt();
        if (ev.userChoice && ev.userChoice.then) {
          ev.userChoice.then(function (c) {
            if (c && c.outcome === 'accepted') {
              write(HIDE_KEY, '1');
              close();
            }
          });
        }
        close();
      });
    }
  }

  function build() {
    injectCSS();
    var wrap = document.createElement('div');
    wrap.className = 'nb-pwa-backdrop';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', '낮저밤이 홈 화면에 추가');
    wrap.innerHTML =
      '<div class="nb-pwa-card">' +
      '<button class="nb-pwa-x" type="button" aria-label="닫기">✕</button>' +
      '<img class="nb-pwa-icon" src="/apple-touch-icon.png" alt="" />' +
      '<div class="nb-pwa-kicker">ADD TO HOME SCREEN</div>' +
      '<div class="nb-pwa-title">낮저밤이를 홈 화면에</div>' +
      '<p class="nb-pwa-sub"></p>' +
      '<div class="nb-pwa-body"></div>' +
      '<div class="nb-pwa-actions">' +
      '<button type="button" class="nb-pwa-never">다시 보지 않기</button>' +
      '<button type="button" class="nb-pwa-later">나중에</button>' +
      '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    root = wrap;
    sub = wrap.querySelector('.nb-pwa-sub');
    body = wrap.querySelector('.nb-pwa-body');
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap) close();
    });
    wrap.querySelector('.nb-pwa-x').addEventListener('click', close);
    wrap.querySelector('.nb-pwa-later').addEventListener('click', close);
    wrap.querySelector('.nb-pwa-never').addEventListener('click', function () {
      write(HIDE_KEY, '1');
      close();
    });
    return wrap;
  }

  function open() {
    if (standalone) return;
    if (!root) build();
    render();
    root.classList.add('is-open');
  }

  function close() {
    if (root) root.classList.remove('is-open');
  }

  window.notbamInstall = { open: open, close: close };

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    bip = e;
    if (root && root.classList.contains('is-open')) render();
  });

  window.addEventListener('appinstalled', function () {
    write(HIDE_KEY, '1');
    close();
  });

  // 첫 방문 안내: 한 세션에 한 번, '다시 보지 않기'면 뜨지 않는다.
  if (read(HIDE_KEY) === '1' || read(SESSION_KEY, sessionStorage) === '1') return;
  setTimeout(function () {
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch (e) {}
    open();
  }, 2600);
})();
