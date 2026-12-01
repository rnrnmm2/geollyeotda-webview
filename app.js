/* 걸렸다봇 웹뷰: 카카오톡 버튼으로 열리는 화면(입력 폼 + 연출). 서버(webview-api)가 지금 필요한 화면을 알려준다. */
(function () {
  'use strict';

  var API = 'https://redgtcgsqvfyywjrhdsf.supabase.co/functions/v1/webview-api';
  var params = new URLSearchParams(location.search);
  var group = params.get('botGroupKey');
  var user = params.get('botUserKey');
  var app = document.getElementById('app');
  var timer = null;
  var raf = null;

  // ---------- 작은 도구 ----------
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function show(nodes) {
    if (timer) { clearInterval(timer); timer = null; }
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    app.textContent = '';
    nodes.forEach(function (n) { app.appendChild(n); });
  }
  function note(kind, message) { return el('div', { class: 'msg ' + kind, text: message }); }
  function call(action, payload) {
    return fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: action, group: group, user: user, payload: payload || {} }),
    }).then(function (r) { return r.json(); });
  }
  function fail(message) {
    show([el('h1', { text: '🎮 걸렸다봇' }), note('err', message)]);
  }

  // ---------- 화면 고르기 ----------
  function load() {
    if (!group || !user) {
      return fail('카카오톡 채팅방의 버튼으로 열어 주세요. (PC 카카오톡은 로그인이 필요해요)');
    }
    call('state').then(function (s) {
      if (!s.ok) return fail(s.error || '불러오지 못했어요.');
      render(s);
    }).catch(function () { fail('네트워크 오류예요. 잠시 뒤 다시 열어 주세요.'); });
  }

  function render(s) {
    var views = { 'updown-setup': viewUpdown, 'quiz-setup': viewQuiz, 'race-pick': viewPick, 'race-run': viewRace, 'wheel-run': viewWheel };
    (views[s.view] || viewNone)(s);
  }

  function viewNone() {
    show([
      el('h1', { text: '🎮 걸렸다봇' }),
      note('err', '지금은 열 수 있는 화면이 없어요. 채팅방에서 게임이 진행 중인지 확인해 주세요. (15분이 지나면 게임이 끝나요)'),
      el('button', { class: 'btn ghost', text: '새로고침', onclick: load }),
    ]);
  }

  // ---------- 업다운: 출제 ----------
  function viewUpdown(s) {
    if (!s.isHost) return show([el('h1', { text: '🔢 업다운' }), note('err', '출제자만 숫자를 정할 수 있어요.')]);
    var max = el('input', { type: 'tel', inputmode: 'numeric', value: String(s.max || 100), id: 'max' });
    var secret = el('input', { type: 'tel', inputmode: 'numeric', placeholder: '예: 42', id: 'secret' });
    if (s.secret) secret.value = String(s.secret);
    var out = el('div');
    var go = el('button', { class: 'btn', text: s.hasSecret ? '다시 정하기' : '출제하기' });
    go.addEventListener('click', function () {
      go.disabled = true;
      call('submit', { max: max.value, secret: secret.value }).then(function (r) {
        go.disabled = false;
        out.textContent = '';
        if (r.ok) out.appendChild(note('ok', '✅ 출제 완료! 카카오톡 채팅방으로 돌아가 [시작]을 눌러요. 내 숫자는 ' + secret.value + ' (나만 봐요)'));
        else out.appendChild(note('err', r.error || '저장하지 못했어요.'));
      }).catch(function () { go.disabled = false; out.appendChild(note('err', '네트워크 오류예요.')); });
    });
    show([
      el('h1', { text: '🔢 업다운 출제' }),
      el('p', { class: 'muted', text: '숫자는 나만 볼 수 있어요. 채팅방에는 공개되지 않아요.' }),
      el('div', { class: 'card' }, [
        el('label', { for: 'max', text: '범위 (1 ~ 몇까지?)' }), max,
        el('label', { for: 'secret', text: '비밀 숫자' }), secret,
        go, out,
      ]),
    ]);
  }

  // ---------- 퀴즈: 문제 등록 ----------
  var CHO = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
  function initials(w) {
    return Array.from(w).map(function (ch) {
      var c = ch.charCodeAt(0);
      return c >= 0xac00 && c <= 0xd7a3 ? CHO[Math.floor((c - 0xac00) / 588)] : ch;
    }).join('');
  }
  function viewQuiz(s) {
    if (!s.isHost) return show([el('h1', { text: '❓ 퀴즈' }), note('err', '출제자만 문제를 낼 수 있어요.')]);
    var chosung = s.kind === 'chosung';
    var question = el('input', { type: 'text', maxlength: '100', placeholder: '예: 원숭이가 좋아하는 과일은?', id: 'q' });
    var answer = el('input', { type: 'text', maxlength: '30', placeholder: chosung ? '예: 사과' : '예: 바나나', id: 'a' });
    var hint = el('input', { type: 'text', maxlength: '40', placeholder: '예: 과일 (비워도 돼요)', id: 'h' });
    var preview = el('div', { class: 'preview' });
    if (s.question) question.value = s.question;
    if (s.answer) answer.value = s.answer;
    function upd() { preview.textContent = chosung ? initials(answer.value.replace(/\s/g, '')) : ''; }
    answer.addEventListener('input', upd); upd();
    var out = el('div');
    var go = el('button', { class: 'btn', text: s.hasQuestion ? '다시 등록하기' : '문제 등록하기' });
    go.addEventListener('click', function () {
      go.disabled = true;
      call('submit', { question: question.value, answer: answer.value, hint: hint.value }).then(function (r) {
        go.disabled = false;
        out.textContent = '';
        if (r.ok) out.appendChild(note('ok', '✅ 등록 완료! 카카오톡 채팅방으로 돌아가 [시작]을 눌러요.'));
        else out.appendChild(note('err', r.error || '저장하지 못했어요.'));
      }).catch(function () { go.disabled = false; out.appendChild(note('err', '네트워크 오류예요.')); });
    });
    var form = [el('h1', { text: chosung ? '🔤 초성퀴즈 출제' : '🤪 넌센스퀴즈 출제' }),
      el('p', { class: 'muted', text: '정답은 나만 볼 수 있어요.' })];
    var box = el('div', { class: 'card' });
    if (!chosung) { box.appendChild(el('label', { for: 'q', text: '문제' })); box.appendChild(question); }
    box.appendChild(el('label', { for: 'a', text: '정답' })); box.appendChild(answer);
    if (chosung) { box.appendChild(el('label', { text: '채팅방에 나갈 초성' })); box.appendChild(preview); }
    box.appendChild(el('label', { for: 'h', text: '힌트 (선택)' })); box.appendChild(hint);
    box.appendChild(go); box.appendChild(out);
    show(form.concat([box]));
  }

  // ---------- 동물 달리기: 동물 고르기 ----------
  function viewPick(s) {
    var selected = s.mine;
    var info = el('p', { class: 'muted' });
    var out = el('div');
    var grid = el('div', { class: 'grid' });
    var go = el('button', { class: 'btn', text: '이 동물로 정했어요' });
    function paint() {
      grid.textContent = '';
      s.animals.forEach(function (a, i) {
        var b = el('button', { class: 'animal' + (selected === i ? ' sel' : ''), type: 'button' }, [el('span', { class: 'ico', text: a.icon }), a.name]);
        if (s.canPick) b.addEventListener('click', function () { selected = i; paint(); });
        grid.appendChild(b);
      });
      info.textContent = '선택 완료 ' + s.picked + '/' + s.total + (selected !== null && selected !== undefined ? ' · 내 동물: ' + s.animals[selected].icon + ' ' + s.animals[selected].name : '');
    }
    paint();
    go.addEventListener('click', function () {
      if (selected === null || selected === undefined) { out.textContent = ''; out.appendChild(note('err', '동물을 먼저 골라 주세요.')); return; }
      go.disabled = true;
      call('submit', { animal: selected }).then(function (r) {
        go.disabled = false;
        out.textContent = '';
        if (r.ok) { out.appendChild(note('ok', '✅ 선택했어요! 달리기 전까지는 바꿀 수 있어요. 채팅방에서 진행자가 [달리기시작]을 눌러요.')); if (r.state && r.state.view === 'race-pick') { s.picked = r.state.picked; s.mine = r.state.mine; paint(); } }
        else out.appendChild(note('err', r.error || '저장하지 못했어요.'));
      }).catch(function () { go.disabled = false; out.appendChild(note('err', '네트워크 오류예요.')); });
    });
    var nodes = [el('h1', { text: '🏁 ' + s.round + '라운드 동물 고르기' }),
      el('p', { class: 'muted', text: s.canPick ? '가장 늦게 들어오는 동물을 고른 사람이 다음 라운드로 가요. 선택은 나만 볼 수 있어요.' : '이번 라운드는 구경만 해요.' }),
      info, grid];
    if (s.canPick) nodes.push(go);
    nodes.push(out);
    show(nodes);
    timer = setInterval(function () {
      call('state').then(function (n) {
        if (!n.ok) return;
        if (n.view !== 'race-pick' || n.round !== s.round) return render(n);
        s.picked = n.picked; paint();
      }).catch(function () {});
    }, 4000);
  }

  // ---------- 연출 공통 ----------
  function makeCanvas(w, h) {
    var c = el('canvas');
    var r = Math.min(window.devicePixelRatio || 1, 2);
    c.width = w * r; c.height = h * r;
    var ctx = c.getContext('2d');
    ctx.scale(r, r);
    return { c: c, ctx: ctx, w: w, h: h };
  }
  function ease(u) { return 1 - Math.pow(1 - u, 3); }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function color(i, n) { return 'hsl(' + Math.round((i * 360) / n) + ',70%,62%)'; }
  function animate(duration, draw, done) {
    var start = null;
    function frame(ts) {
      if (start === null) start = ts;
      var t = (ts - start) / 1000;
      draw(t);
      if (t < duration) raf = requestAnimationFrame(frame);
      else { raf = null; draw(duration); if (done) done(); }
    }
    raf = requestAnimationFrame(frame);
  }

  // ---------- 돌림판 / 구슬 레이스 ----------
  function viewWheel(s) {
    return s.style === 'marble' ? viewMarble(s) : viewSpin(s);
  }
  function verdict(mine, result) {
    if (mine < 0) return el('div', { class: 'result', text: '구경 중이에요 👀' });
    return mine === result ? el('div', { class: 'result bad', text: '😱 내가 걸렸어요!' }) : el('div', { class: 'result good', text: '😮‍💨 이번엔 통과!' });
  }

  function viewSpin(s) {
    var n = s.icons.length;
    var cv = makeCanvas(320, 330);
    var box = el('div');
    var theta = (Math.PI * 2) / n;
    var jitter = (Math.random() - 0.5) * 0.6 * theta;
    var finalRot = Math.PI * 2 * 5 - (s.result + 0.5) * theta + jitter;
    function draw(t) {
      var u = clamp01(t / 5.5);
      var rot = finalRot * ease(u);
      var ctx = cv.ctx;
      var cx = 160, cy = 175, r = 140;
      ctx.clearRect(0, 0, cv.w, cv.h);
      for (var i = 0; i < n; i++) {
        var a0 = rot - Math.PI / 2 + i * theta;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a0 + theta); ctx.closePath();
        ctx.fillStyle = color(i, n); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        var am = a0 + theta / 2;
        ctx.save(); ctx.translate(cx + Math.cos(am) * r * 0.66, cy + Math.sin(am) * r * 0.66);
        ctx.font = Math.max(18, Math.min(34, 220 / n)) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(s.icons[i], 0, 0);
        if (i === s.mine) { ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#222'; ctx.fillText('나', 0, 22); }
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - 14, 14); ctx.lineTo(cx + 14, 14); ctx.lineTo(cx, 44); ctx.closePath(); ctx.fillStyle = '#d64545'; ctx.fill();
    }
    box.appendChild(cv.c);
    var tail = el('div');
    function play() {
      tail.textContent = '';
      animate(5.5, draw, function () {
        tail.appendChild(verdict(s.mine, s.result));
        tail.appendChild(el('p', { class: 'muted center', text: '채팅방에서 [결과 보기]를 누르면 모두에게 공개돼요.' }));
        tail.appendChild(el('button', { class: 'btn ghost', text: '다시 보기', onclick: play }));
      });
    }
    show([el('h1', { class: 'center', text: '🎡 돌림판' }), box, tail]);
    play();
  }

  function viewMarble(s) {
    var n = s.icons.length;
    var cv = makeCanvas(320, 480);
    var rank = {};
    s.order.forEach(function (idx, r) { rank[idx] = r; });
    var tf = function (idx) { return 5 + rank[idx] * (8 / Math.max(1, n - 1)); };
    var phase = s.icons.map(function () { return Math.random() * 6.28; });
    var total = 5 + 8 + 0.8;
    var pegs = [];
    for (var row = 0; row < 9; row++) for (var col = 0; col < 8; col++) pegs.push([(col + (row % 2 ? 0.5 : 0.1) + 0.45) * 40, 70 + row * 36]);
    var tail = el('div');
    function draw(t) {
      var ctx = cv.ctx, W = cv.w, H = cv.h;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(128,128,128,.35)';
      pegs.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, 6.28); ctx.fill(); });
      ctx.fillStyle = '#d64545'; ctx.fillRect(0, H - 48, W, 3);
      ctx.font = '11px sans-serif'; ctx.fillStyle = 'rgba(128,128,128,.9)'; ctx.textAlign = 'center';
      ctx.fillText('도착선 (왼쪽부터 1등)', W / 2, H - 52);
      for (var i = 0; i < n; i++) {
        var u = clamp01(t / tf(i));
        var x0 = ((i + 0.5) / n) * W, x1 = ((rank[i] + 0.5) / n) * W;
        var e = u * u * (3 - 2 * u);
        var x = x0 + (x1 - x0) * e + Math.sin(u * 22 + phase[i]) * 14 * (1 - u);
        var y = 22 + (H - 80) * (u + 0.05 * Math.sin(u * 9 + phase[i]) * (1 - u));
        ctx.beginPath(); ctx.arc(x, y, 13, 0, 6.28); ctx.fillStyle = color(i, n); ctx.fill();
        ctx.lineWidth = i === s.mine ? 3 : 1; ctx.strokeStyle = i === s.mine ? '#222' : '#fff'; ctx.stroke();
        ctx.font = '15px sans-serif'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(s.icons[i], x, y + 1);
        if (u >= 1) {
          ctx.font = 'bold 11px sans-serif'; ctx.fillStyle = rank[i] === n - 1 ? '#d64545' : 'rgba(128,128,128,.95)';
          ctx.fillText(rank[i] === n - 1 ? '꼴찌' : String(rank[i] + 1), x, H - 28);
          if (i === s.mine) ctx.fillText('나', x, H - 14);
        }
      }
    }
    function play() {
      tail.textContent = '';
      animate(total, draw, function () {
        tail.appendChild(verdict(s.mine, s.result));
        tail.appendChild(el('p', { class: 'muted center', text: '가장 늦게 들어온 구슬이 걸려요. 채팅방에서 [결과 보기]를 눌러요.' }));
        tail.appendChild(el('button', { class: 'btn ghost', text: '다시 보기', onclick: play }));
      });
    }
    show([el('h1', { class: 'center', text: '🔮 구슬 레이스' }), cv.c, tail]);
    play();
  }

  // ---------- 동물 달리기: 연출 ----------
  function viewRace(s) {
    var n = s.animals.length;
    var rank = {};
    s.ranking.forEach(function (animal, r) { rank[animal] = r; });
    var rowH = 26, top = 8, W = 340, H = top + n * rowH + 30;
    var cv = makeCanvas(W, H);
    var phase = s.animals.map(function () { return Math.random() * 6.28; });
    var tf = function (a) { return 6 + rank[a] * (6 / (n - 1)); };
    var total = 12.6;
    var tail = el('div');
    function draw(t) {
      var ctx = cv.ctx;
      ctx.clearRect(0, 0, W, H);
      var x0 = 74, x1 = W - 58;
      ctx.fillStyle = '#d64545'; ctx.fillRect(x1 + 14, top, 3, n * rowH);
      for (var a = 0; a < n; a++) {
        var y = top + a * rowH + rowH / 2;
        if (a % 2 === 0) { ctx.fillStyle = 'rgba(128,128,128,.07)'; ctx.fillRect(0, y - rowH / 2, W, rowH); }
        ctx.font = (a === s.mine ? 'bold ' : '') + '11px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = a === s.mine ? '#ff6b4a' : 'rgba(128,128,128,.95)';
        ctx.fillText((a === s.mine ? '👉' : '') + s.animals[a].name, 4, y);
        var u = clamp01(t / tf(a));
        var p = clamp01(u + 0.05 * Math.sin(u * 14 + phase[a]) * (1 - u));
        var x = x0 + (x1 - x0) * p;
        ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000';
        ctx.fillText(s.animals[a].icon, x, y + 1);
        if (u >= 1) { ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = rank[a] === n - 1 ? '#d64545' : 'rgba(128,128,128,.95)'; ctx.textAlign = 'left'; ctx.fillText(String(rank[a] + 1) + '등', x1 + 22, y); }
      }
    }
    function play() {
      tail.textContent = '';
      animate(total, draw, function () {
        var last = s.ranking[n - 1];
        tail.appendChild(el('div', { class: 'result', text: '🥇 ' + s.animals[s.ranking[0]].icon + s.animals[s.ranking[0]].name + ' 우승!' }));
        if (s.mine !== null && s.mine !== undefined) {
          var bad = s.losersAnimal === s.mine;
          tail.appendChild(el('div', { class: 'result ' + (bad ? 'bad' : 'good'), text: bad ? '😱 내 동물(' + s.animals[s.mine].name + ')이 가장 늦게 들어온 동물이에요!' : '😮‍💨 내 동물(' + s.animals[s.mine].name + ')은 ' + (rank[s.mine] + 1) + '등 · 통과!' }));
        }
        tail.appendChild(el('p', { class: 'muted center', text: '채팅방에서 [결과 보기]를 누르면 모두에게 공개돼요.' }));
        tail.appendChild(el('button', { class: 'btn ghost', text: '다시 보기', onclick: play }));
      });
    }
    show([el('h1', { class: 'center', text: '🏁 ' + s.round + '라운드 달리기' }), cv.c, tail]);
    play();
  }

  load();
})();
