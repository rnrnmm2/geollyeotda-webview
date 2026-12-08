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

  // 서버 호출 아끼기: 화면을 안 보고 있거나, 3분 동안 터치도 게임 변화도 없으면 자동 갱신을 쉰다 (터치하면 다시 시작)
  var IDLE_MS = 3 * 60 * 1000;
  var activeAt = Date.now();
  var lastState = '';
  function wake() { if (!document.hidden) activeAt = Date.now(); }
  document.addEventListener('pointerdown', wake, true);
  document.addEventListener('keydown', wake, true);
  document.addEventListener('visibilitychange', wake);
  function poller(fn, ms) {
    return setInterval(function () { if (!document.hidden && Date.now() - activeAt < IDLE_MS) fn(); }, ms);
  }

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
    }).then(function (r) { return r.json(); }).then(function (data) {
      if (action === 'state') {
        var text = JSON.stringify(data);
        if (text !== lastState) { lastState = text; activeAt = Date.now(); }
      }
      return data;
    });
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

  var namesMode = document.body.getAttribute('data-mode') === 'names';

  function render(s) {
    if (namesMode && s.view === 'pick-setup') return viewNames(s);
    var views = { 'updown-setup': viewUpdown, 'updown-guess': viewGuess, 'quiz-setup': viewQuiz, 'race-pick': viewPick, 'race-run': viewRace, 'wheel-run': viewWheel, 'trap-play': viewTrap, 'ladder-run': viewLadder, 'lots': viewLots, 'dice-roll': viewDice, 'pick-setup': viewPickSetup, 'names-setup': viewNames };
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
    var go = el('button', { class: 'btn', text: '출제하기' });
    go.addEventListener('click', function () {
      go.disabled = true;
      call('submit', { max: max.value, secret: secret.value }).then(function (r) {
        go.disabled = r.ok;
        out.textContent = '';
        if (r.ok) out.appendChild(note('ok', '✅ 출제 완료! 게임이 시작됐어요. 채팅방으로 돌아가요. 내 숫자는 ' + secret.value + ' (나만 봐요)'));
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

  // ---------- 업다운: 숫자 입력(제출하기) ----------
  function viewGuess(s) {
    if (s.isHost) return show([el('h1', { text: '🔢 업다운' }), note('err', '출제자는 맞힐 수 없어요. 채팅방에서 구경해요.')]);
    var input = el('input', { type: 'tel', inputmode: 'numeric', placeholder: '숫자를 입력해요', id: 'g' });
    var go = el('button', { class: 'btn', text: '제출하기' });
    var result = el('div', { class: 'result', text: '숫자를 넣고 제출해요' });
    var history = el('div', { class: 'card' });
    var items = [];
    function repaint() {
      history.textContent = '';
      if (!items.length) { history.style.display = 'none'; return; }
      history.style.display = '';
      history.appendChild(el('h2', { text: '내가 제출한 숫자' }));
      items.slice().reverse().forEach(function (t) { history.appendChild(el('div', { text: t })); });
    }
    function submit() {
      var v = input.value.trim();
      if (!/^[0-9]+$/.test(v)) { result.className = 'result bad'; result.textContent = '숫자만 입력해 주세요.'; return; }
      go.disabled = true;
      call('submit', { guess: v }).then(function (r) {
        go.disabled = false;
        if (!r.ok) { result.className = 'result bad'; result.textContent = r.error || '제출하지 못했어요.'; return; }
        var word = r.hint === 'up' ? '⬆️ UP' : r.hint === 'down' ? '⬇️ DOWN' : '🎯 정답!';
        result.className = 'result ' + (r.hint === 'correct' ? 'good' : '');
        result.textContent = v + ' → ' + word;
        items.push(v + ' → ' + word);
        repaint();
        input.value = '';
        if (r.hint === 'correct') { go.disabled = true; input.disabled = true; result.textContent += ' (' + r.tries + '번째 시도) 채팅방에서 확인해요!'; }
        else input.focus();
      }).catch(function () { go.disabled = false; result.className = 'result bad'; result.textContent = '네트워크 오류예요.'; });
    }
    go.addEventListener('click', submit);
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    repaint();
    show([
      el('h1', { class: 'center', text: '🔢 업다운' }),
      el('p', { class: 'muted center', text: '숫자를 제출하면 UP/DOWN을 알려줘요. 결과는 채팅방에도 올라가요.' }),
      el('div', { class: 'card' }, [el('label', { for: 'g', text: '내 숫자' }), input, go]),
      result, history,
    ]);
    input.focus();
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
    var go = el('button', { class: 'btn', text: '문제 등록하기' });
    go.addEventListener('click', function () {
      go.disabled = true;
      call('submit', { question: question.value, answer: answer.value, hint: hint.value }).then(function (r) {
        go.disabled = r.ok;
        out.textContent = '';
        if (r.ok) out.appendChild(note('ok', '✅ 등록 완료! 게임이 시작됐어요. 채팅방으로 돌아가요.'));
        else out.appendChild(note('err', r.error || '저장하지 못했어요.'));
      }).catch(function () { go.disabled = false; out.appendChild(note('err', '네트워크 오류예요.')); });
    });
    var form = [el('h1', { text: chosung ? '🔤 초성게임 출제' : '❓ 퀴즈 출제' }),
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
        if (r.ok && r.state && r.state.view === 'race-run') return render(r.state);
        if (r.ok) { out.appendChild(note('ok', '✅ 선택했어요! 모두 고르면 자동으로 달려요. 그 전까지는 바꿀 수 있어요.')); if (r.state && r.state.view === 'race-pick') { s.picked = r.state.picked; s.mine = r.state.mine; paint(); } }
        else out.appendChild(note('err', r.error || '저장하지 못했어요.'));
      }).catch(function () { go.disabled = false; out.appendChild(note('err', '네트워크 오류예요.')); });
    });
    var nodes = [el('h1', { text: '🏁 ' + s.round + '라운드 동물 고르기' }),
      el('p', { class: 'muted', text: s.canPick ? '가장 늦게 들어오는 동물을 고른 사람이 다음 라운드로 가요. 고른 동물은 채팅방에 바로 공개되고, 모두 고르면 달려요.' : '이번 라운드는 구경만 해요.' }),
      info, grid];
    if (s.canPick) nodes.push(go);
    nodes.push(out);
    show(nodes);
    timer = poller(function () {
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
  /** 결과가 나왔을 때 색종이가 떨어지는 연출 (몇 초 뒤 저절로 사라짐) */
  function confetti() {
    var colors = ['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7', '#cc5de8', '#ff922b'];
    var layer = el('div', { class: 'confetti' });
    for (var i = 0; i < 40; i++) {
      var d = el('i');
      d.style.left = Math.random() * 100 + '%';
      d.style.background = colors[i % colors.length];
      d.style.animationDelay = Math.random() * 0.6 + 's';
      d.style.animationDuration = 2 + Math.random() * 1.5 + 's';
      d.style.transform = 'rotate(' + Math.floor(Math.random() * 360) + 'deg)';
      layer.appendChild(d);
    }
    document.body.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 4500);
  }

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

  // ---------- 돌림판 / 핀볼게임 ----------
  function viewWheel(s) {
    return s.style === 'marble' ? viewMarble(s) : viewSpin(s);
  }
  function verdict(mine, result, names) {
    if (names) return el('div', { class: 'result bad', text: '😱 ' + names[result] + ' 걸렸어요!' });
    if (mine < 0) return el('div', { class: 'result', text: '구경 중이에요 👀' });
    return mine === result ? el('div', { class: 'result bad', text: '😱 내가 걸렸어요!' }) : el('div', { class: 'result good', text: '😮‍💨 이번엔 통과!' });
  }

  var PASTEL = ['#f7968f', '#b99ace', '#9cc0e7', '#aed65c', '#f8cc43', '#f1a345', '#7fd6c2', '#f4a6c8'];

  function viewSpin(s) {
    var n = s.icons.length;
    var cv = makeCanvas(320, 330);
    var theta = (Math.PI * 2) / n;
    var jitter = (Math.random() - 0.5) * 0.6 * theta;
    var finalRot = Math.PI * 2 * 6 - (s.result + 0.5) * theta + jitter;
    var spinning = false;
    function paint(rot) {
      var ctx = cv.ctx, cx = 160, cy = 175, r = 140;
      ctx.clearRect(0, 0, cv.w, cv.h);
      for (var i = 0; i < n; i++) {
        var a0 = rot - Math.PI / 2 + i * theta;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, a0, a0 + theta); ctx.closePath();
        // 칸 수가 색 수보다 하나 많을 때 처음과 끝이 같은 색이 되지 않게 한다
        ctx.fillStyle = PASTEL[(i === n - 1 && n % PASTEL.length === 1 ? 3 : i) % PASTEL.length]; ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1.5; ctx.stroke();
        var am = a0 + theta / 2;
        ctx.save(); ctx.translate(cx + Math.cos(am) * r * 0.68, cy + Math.sin(am) * r * 0.68); ctx.rotate(am + Math.PI / 2);
        ctx.font = Math.max(18, Math.min(34, 220 / n)) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#222'; ctx.fillText(s.icons[i], 0, 0);
        if (s.names || i === s.mine) { ctx.font = 'bold 12px sans-serif'; ctx.fillText(s.names ? s.names[i].slice(0, 4) : '나', 0, 22); }
        ctx.restore();
      }
      ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, Math.PI * 2); ctx.strokeStyle = '#5a4636'; ctx.lineWidth = 6; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fillStyle = '#3d2f25'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - 15, 8); ctx.lineTo(cx + 15, 8); ctx.lineTo(cx + 15, 30); ctx.lineTo(cx, 48); ctx.lineTo(cx - 15, 30); ctx.closePath();
      ctx.fillStyle = '#e02b20'; ctx.fill(); ctx.strokeStyle = '#8f160f'; ctx.lineWidth = 2; ctx.stroke();
    }
    var tail = el('div');
    var go = el('button', { class: 'btn', type: 'button', text: '원판 돌리기', onclick: play });
    function play() {
      if (spinning) return;
      spinning = true;
      go.disabled = true;
      tail.textContent = '';
      animate(5.5, function (t) { paint(finalRot * ease(clamp01(t / 5.5))); }, function () {
        spinning = false;
        go.disabled = false;
        go.textContent = '다시 돌리기';
        confetti();
        tail.appendChild(verdict(s.mine, s.result, s.names));
        tail.appendChild(el('p', { class: 'muted center', text: '채팅방에서 [결과 보기]를 누르면 모두에게 공개돼요.' }));
      });
    }
    // 원판을 아래로 쓸어내려도 돌아간다
    var startY = null;
    cv.c.addEventListener('touchstart', function (e) { startY = e.touches[0].clientY; }, { passive: true });
    cv.c.addEventListener('touchend', function (e) { if (startY !== null && e.changedTouches[0].clientY - startY > 30) play(); startY = null; });
    cv.c.style.touchAction = 'none';
    show([el('h1', { class: 'center', text: '🎡 돌림판' }), el('p', { class: 'muted center', text: '원판을 아래로 쓸거나 버튼을 눌러 돌려요' }), cv.c, go, tail]);
    paint(0);
  }

  function viewMarble(s) {
    var n = s.icons.length;
    var seed = s.order.reduce(function (acc, v) { return (acc * 31 + v + 7) >>> 0; }, 17);
    var sim = MarbleSim.simulate(n, seed);
    var map = sim.map, R = map.radius, FINISH = map.finish;
    // k번째로 도착하는 구슬 = 서버가 정한 k번째 참가자
    var owner = [];
    sim.finish.forEach(function (ball, k) { owner[ball] = s.order[k]; });

    var W = 320, H = 520, SCALE = W / map.width, VIEW = H / SCALE;
    var cv = makeCanvas(W, H);
    var tail = el('div');
    var camY = -60;
    var last = sim.frames.length - 1;

    function ballAt(f, i) {
      var a = Math.floor(f), b = Math.min(last, a + 1), u = f - a;
      return { x: sim.frames[a][i * 2] * (1 - u) + sim.frames[b][i * 2] * u, y: sim.frames[a][i * 2 + 1] * (1 - u) + sim.frames[b][i * 2 + 1] * u };
    }

    function draw(t, snap) {
      var ctx = cv.ctx;
      var f = Math.min(last, t * sim.fps);
      var pos = [], arrived = [], i;
      for (i = 0; i < n; i++) pos.push(ballAt(f, i));
      sim.finish.forEach(function (ball, k) { if (sim.times[k] <= t) arrived.push(ball); });

      // 카메라는 아직 못 들어온 구슬 중 가장 뒤처진 쪽(걸릴 위기)을 따라간다
      var back = null;
      for (i = 0; i < n; i++) if (arrived.indexOf(i) < 0 && (back === null || pos[i].y < back)) back = pos[i].y;
      var target = (back === null ? FINISH : back) - VIEW * 0.38;
      target = Math.max(-60, Math.min(FINISH + 70 - VIEW, target));
      camY = snap ? target : camY + (target - camY) * 0.08;

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0d1020'; ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.scale(SCALE, SCALE);
      ctx.translate(0, -camY);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#8ff7ff'; ctx.lineWidth = 3.5;
      ctx.beginPath();
      map.segs.forEach(function (g) { ctx.moveTo(g[0], g[1]); ctx.lineTo(g[2], g[3]); });
      ctx.stroke();
      ctx.fillStyle = '#19d3e6';
      map.pegs.forEach(function (p) { ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, 6.28); ctx.fill(); });
      ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 8;
      map.spinners.forEach(function (w) {
        var a = w.phase + w.speed * t, cx = Math.cos(a) * w.len, cy = Math.sin(a) * w.len;
        ctx.beginPath(); ctx.moveTo(w.x - cx, w.y - cy); ctx.lineTo(w.x + cx, w.y + cy); ctx.stroke();
      });
      for (var x = 0; x < map.width; x += 20) { ctx.fillStyle = (x / 20) % 2 ? '#fff' : '#d64545'; ctx.fillRect(x, FINISH, 20, 8); }
      for (i = 0; i < n; i++) {
        var q = pos[i], who = owner[i];
        if (q.y > FINISH + 20) continue;
        ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, 6.28); ctx.fillStyle = color(who, n); ctx.fill();
        if (who === s.mine) { ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); }
        ctx.font = '13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(s.icons[who], q.x, q.y + 1);
        if (s.names || who === s.mine) { ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#ffd93b'; ctx.fillText(s.names ? s.names[who].slice(0, 4) : '나', q.x, q.y - 18); }
      }
      ctx.restore();

      // 미니맵: 전체 구간에서 모든 구슬의 위치
      var mx = W - 20, my = 10, mh = H - 20;
      ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(mx, my, 12, mh);
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1;
      ctx.strokeRect(mx - 2, my + Math.max(0, camY / FINISH) * mh, 16, (VIEW / FINISH) * mh);
      for (i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(mx + 6, my + Math.max(0, Math.min(1, pos[i].y / FINISH)) * mh, 3, 0, 6.28); ctx.fillStyle = color(owner[i], n); ctx.fill(); }

      // 도착한 순서
      ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.font = 'bold 12px sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('남은 구슬 ' + (n - arrived.length), 8, 8);
      ctx.font = '14px sans-serif';
      arrived.forEach(function (ball, k) {
        var lose = k === n - 1;
        ctx.fillStyle = lose ? '#ff6b6b' : '#cfd6ff';
        ctx.fillText((lose ? '꼴찌 ' : (k + 1) + '등 ') + s.icons[owner[ball]] + (s.names ? ' ' + s.names[owner[ball]] : owner[ball] === s.mine ? ' 나' : ''), 8, 28 + k * 18);
      });

      // 남은 구슬이 2개 이하이고 결승선이 가까우면 느리게 보여준다
      return n - arrived.length <= 2 && back !== null && back > FINISH - 330;
    }

    function play() {
      tail.textContent = '';
      var t = 0, prev = null, slow = false;
      camY = -60;
      function frame(ts) {
        if (prev === null) prev = ts;
        t += Math.min(0.05, (ts - prev) / 1000) * (slow ? 0.45 : 1);
        prev = ts;
        slow = draw(t, false);
        if (t < sim.times[n - 1] + 0.4) raf = requestAnimationFrame(frame);
        else {
          raf = null;
          confetti();
          tail.appendChild(verdict(s.mine, s.result, s.names));
          tail.appendChild(el('p', { class: 'muted center', text: '가장 늦게 들어온 구슬이 걸려요. 채팅방에서 [결과 보기]를 눌러요.' }));
          tail.appendChild(el('button', { class: 'btn ghost', text: '다시 보기', onclick: play }));
        }
      }
      draw(0, true);
      raf = requestAnimationFrame(frame);
    }
    show([el('h1', { class: 'center', text: '🔮 핀볼게임' }), cv.c, tail]);
    play();
  }

  // ---------- 동물 달리기: 연출 ----------
  function viewRace(s) {
    var n = s.animals.length;
    var chosen = s.chosen || [];
    var rank = {};
    s.ranking.forEach(function (animal, r) { rank[animal] = r; });
    var rowH = 26, top = 8, W = 340, H = top + n * rowH + 30;
    var cv = makeCanvas(W, H);
    var phase = s.animals.map(function () { return Math.random() * 6.28; });
    var tf = function (a) { return 6 + rank[a] * (6 / (n - 1)); };
    var total = 12.6;
    var tail = el('div');
    var loser = s.losersAnimal;
    function draw(t) {
      var ctx = cv.ctx;
      ctx.clearRect(0, 0, W, H);
      var x0 = 74, x1 = W - 58;
      ctx.fillStyle = '#d64545'; ctx.fillRect(x1 + 14, top, 3, n * rowH);
      for (var a = 0; a < n; a++) {
        var y = top + a * rowH + rowH / 2;
        var isChosen = chosen.indexOf(a) >= 0;
        if (a % 2 === 0) { ctx.fillStyle = 'rgba(128,128,128,.07)'; ctx.fillRect(0, y - rowH / 2, W, rowH); }
        ctx.font = ((a === s.mine || isChosen) ? 'bold ' : '') + '11px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = a === s.mine ? '#ff6b4a' : (isChosen ? 'rgba(220,220,220,.98)' : 'rgba(128,128,128,.7)');
        ctx.fillText((a === s.mine ? '👉' : '') + s.animals[a].name, 4, y);
        var u = clamp01(t / tf(a));
        var p = clamp01(u + 0.05 * Math.sin(u * 14 + phase[a]) * (1 - u));
        var x = x0 + (x1 - x0) * p;
        ctx.font = '20px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000';
        ctx.fillText(s.animals[a].icon, x, y + 1);
        if (u >= 1) {
          var bad = a === loser;
          ctx.font = 'bold 10px sans-serif'; ctx.fillStyle = bad ? '#d64545' : 'rgba(128,128,128,.95)'; ctx.textAlign = 'left';
          ctx.fillText(String(rank[a] + 1) + '등' + (bad ? '⚠️' : ''), x1 + 22, y);
        }
      }
    }
    function play() {
      tail.textContent = '';
      animate(total, draw, function () {
        tail.appendChild(el('div', { class: 'result', text: '🥇 ' + s.animals[s.ranking[0]].icon + s.animals[s.ranking[0]].name + ' 우승!' }));
        if (s.solo && s.mine !== null && s.mine !== undefined) { // 혼자 하면 등수만
          tail.appendChild(el('div', { class: 'result good', text: '내 동물(' + s.animals[s.mine].icon + s.animals[s.mine].name + ')은 ' + (rank[s.mine] + 1) + '등!' }));
          tail.appendChild(el('p', { class: 'muted center', text: '채팅방에서 [결과 보기]를 누르면 게임이 끝나요.' }));
          tail.appendChild(el('button', { class: 'btn ghost', text: '다시 보기', onclick: play }));
          return;
        }
        if (loser !== null && loser !== undefined) {
          tail.appendChild(el('div', { class: 'result bad', text: '⚠️ 고른 동물 중 가장 늦게 들어온 동물: ' + s.animals[loser].icon + s.animals[loser].name + ' (' + (rank[loser] + 1) + '등)' }));
        }
        if (s.mine !== null && s.mine !== undefined) {
          var bad = loser === s.mine;
          tail.appendChild(el('div', { class: 'result ' + (bad ? 'bad' : 'good'), text: bad ? '😱 내 동물(' + s.animals[s.mine].name + ')이 고른 동물들 중 가장 늦었어요! 재대결이에요' : '😮‍💨 내 동물(' + s.animals[s.mine].name + ')은 ' + (rank[s.mine] + 1) + '등 · 통과!' }));
        }
        tail.appendChild(el('p', { class: 'muted center', text: '굵은 글씨는 누군가 고른 동물이에요. 채팅방에서 [결과 보기]를 누르면 모두에게 공개돼요.' }));
        tail.appendChild(el('button', { class: 'btn ghost', text: '다시 보기', onclick: play }));
      });
    }
    show([el('h1', { class: 'center', text: '🏁 ' + s.round + '라운드 달리기' }), cv.c, tail]);
    play();
  }

  // ---------- 복불복: 악어이빨 / 후크선장 (직접 누르기) ----------
  // ---------- 사다리·제비뽑기 설정 ----------
  // ---------- 직접 입력: 인원 수를 고르고 이름을 적어 바로 시작 (사다리·돌림판·핀볼게임) ----------
  function viewNames(s) {
    var picks = s.game === 'ladder' || s.game === 'lottery';
    var title = s.game === 'ladder' ? '🪜 사다리 직접 입력' : s.game === 'lottery' ? '🎫 제비뽑기 직접 입력' : (s.style === 'marble' ? '🔮 핀볼게임 직접 입력' : '🎡 돌림판 직접 입력');
    if (!s.isHost) return show([el('h1', { text: title }), note('err', '진행자만 입력할 수 있어요.')]);
    var n = 4, k = 1, typed = [];
    var count = el('b', { class: 'count' }), bads = el('b', { class: 'count' });
    var list = el('div');
    function stepper(label, onStep) {
      return el('div', { class: 'stepper' }, [el('button', { class: 'btn ghost', type: 'button', text: '−', onclick: function () { onStep(-1); } }), label, el('button', { class: 'btn ghost', type: 'button', text: '+', onclick: function () { onStep(1); } })]);
    }
    function paint() {
      k = Math.max(1, Math.min(n - 1, k));
      count.textContent = n + '명';
      bads.textContent = k + '명';
      list.textContent = '';
      for (var i = 0; i < n; i++) {
        (function (i) {
          var input = el('input', { type: 'text', maxlength: '10', placeholder: (i + 1) + '번', 'aria-label': (i + 1) + '번 이름' });
          input.value = typed[i] || '';
          input.addEventListener('input', function () { typed[i] = input.value; });
          list.appendChild(input);
        })(i);
      }
    }
    var bad = el('input', { type: 'text', maxlength: '20', placeholder: '꽝', value: (picks && s.bad) || '' });
    var out = el('div');
    var go = el('button', { class: 'btn', type: 'button', text: '시작하기' });
    go.addEventListener('click', function () {
      go.disabled = true; out.textContent = '';
      var names = [];
      for (var i = 0; i < n; i++) names.push(typed[i] || '');
      call('submit', { names: names, winners: k, bad: bad.value }).then(function (r) {
        if (r.ok && r.state) return render(r.state);
        go.disabled = false; out.appendChild(note('err', r.error || '시작하지 못했어요.'));
      }).catch(function () { go.disabled = false; out.appendChild(note('err', '네트워크 오류예요.')); });
    });
    show([el('h1', { text: title }),
      el('label', { text: '참여 인원 (2~15명)' }), stepper(count, function (d) { n = Math.max(2, Math.min(15, n + d)); paint(); }),
      el('label', { text: '이름 (비워 두면 번호로 표시)' }), list]
      .concat(picks ? [el('label', { text: '꽝 인원' }), stepper(bads, function (d) { k += d; paint(); }), el('label', { text: '꽝 문구 (예: 커피 쏘기!)' }), bad] : [])
      .concat([go, out]));
    paint();
  }

  function viewPickSetup(s) {
    var title = s.game === 'ladder' ? '🪜 사다리 설정' : '🎫 제비뽑기 설정';
    if (!s.isHost) return show([el('h1', { text: title }), note('err', '진행자만 설정할 수 있어요.')]);
    var k = s.winners;
    var count = el('b', { class: 'count' });
    var info = el('p', { class: 'muted center' });
    function paint() {
      count.textContent = k + '명';
      var rest = s.players - k;
      info.textContent = '지금 참가 ' + s.players + '명' + (rest > 0 || (s.players === 1 && k === 1) ? ' → 꽝 ' + k + '명 / 패스 ' + rest + '명' : ' (꽝보다 많이 모여야 시작할 수 있어요)');
    }
    function step(d) { k = Math.max(1, Math.min(14, k + d)); paint(); }
    var bad = el('input', { type: 'text', maxlength: '20', placeholder: '꽝', value: s.bad });
    var pass = el('input', { type: 'text', maxlength: '20', placeholder: '패스', value: s.pass });
    var out = el('div');
    var go = el('button', { class: 'btn', type: 'button', text: '저장하기' });
    go.addEventListener('click', function () {
      go.disabled = true; out.textContent = '';
      call('submit', { winners: k, bad: bad.value, pass: pass.value }).then(function (r) {
        go.disabled = false;
        out.appendChild(r.ok ? note('ok', '저장했어요! 채팅방으로 돌아가 [시작]을 눌러요.') : note('err', r.error || '저장하지 못했어요.'));
      }).catch(function () { go.disabled = false; out.appendChild(note('err', '네트워크 오류예요.')); });
    });
    show([el('h1', { text: title }),
      el('label', { text: '꽝 인원' }),
      el('div', { class: 'stepper' }, [el('button', { class: 'btn ghost', type: 'button', text: '−', onclick: function () { step(-1); } }), count, el('button', { class: 'btn ghost', type: 'button', text: '+', onclick: function () { step(1); } })]),
      info,
      el('label', { text: '꽝 문구 (예: 커피 쏘기!)' }), bad,
      el('label', { text: '패스 문구 (예: 살았다)' }), pass,
      go, out]);
    paint();
  }

  // ---------- 사다리타기 ----------
  var LINE_COLORS = ['#ff6b6b', '#4cd97b', '#b06bff', '#ffd43b', '#4dc3ff', '#ff7ab8', '#ff9f43', '#2dd4bf', '#a3e635', '#818cf8', '#f472b6', '#fbbf24', '#34d399', '#60a5fa', '#c084fc'];

  // 가로줄을 무작위로 놓는다. 같은 높이에서 이웃한 칸은 겹치지 않는다
  function makeRungs(n, rows) {
    var rungs = [];
    for (var r = 0; r < rows; r++) {
      var row = [];
      for (var c = 0; c < n - 1; c++) row.push(!row[c - 1] && Math.random() < 0.45);
      rungs.push(row);
    }
    // 세로줄 사이마다 가로줄이 최소 2개는 있게 한다
    for (var k = 0; k < n - 1; k++) {
      for (var guard = 0; guard < 50 && rungs.filter(function (row) { return row[k]; }).length < 2; guard++) {
        var y = Math.floor(Math.random() * rows);
        if (!rungs[y][k - 1] && !rungs[y][k + 1]) rungs[y][k] = true;
      }
    }
    return rungs;
  }

  function viewLadder(s) {
    var n = s.icons.length, ROWS = 12;
    var W = Math.max(320, n * 34), H = 420, TOP = 46, BOTTOM = H - 46;
    var cv = makeCanvas(W, H);
    var gapX = W / n, gapY = (BOTTOM - TOP) / (ROWS + 1);
    var rungs, paths, ends, winAt, done, running = null;
    var banner = el('div');

    function X(c) { return gapX * (c + 0.5); }
    function build() {
      rungs = makeRungs(n, ROWS);
      paths = []; ends = []; winAt = []; done = [];
      for (var p = 0; p < n; p++) {
        var c = p, path = [[X(c), TOP]];
        for (var r = 0; r < ROWS; r++) {
          var y = TOP + gapY * (r + 1);
          if (rungs[r][c]) { path.push([X(c), y], [X(c + 1), y]); c++; }
          else if (rungs[r][c - 1]) { path.push([X(c), y], [X(c - 1), y]); c--; }
        }
        path.push([X(c), BOTTOM]);
        paths.push(path); ends.push(c);
        winAt[c] = s.win[p]; // 당첨 여부는 서버가 정한 대로, 도착 칸에 붙인다
      }
      running = null;
      banner.textContent = '';
      paint();
    }
    function trace(p, len) {
      var ctx = cv.ctx, path = paths[p], head = path[0];
      ctx.beginPath(); ctx.moveTo(head[0], head[1]);
      for (var i = 1; i < path.length && len > 0; i++) {
        var a = path[i - 1], b = path[i], d = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
        var u = d ? Math.min(1, len / d) : 1;
        head = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        ctx.lineTo(head[0], head[1]);
        len -= d;
      }
      ctx.strokeStyle = LINE_COLORS[p % LINE_COLORS.length]; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
      return head;
    }
    function paint(len) {
      var ctx = cv.ctx, c, r;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = '#6b6f76'; ctx.lineWidth = 3; ctx.lineCap = 'butt';
      ctx.beginPath();
      for (c = 0; c < n; c++) { ctx.moveTo(X(c), TOP); ctx.lineTo(X(c), BOTTOM); }
      for (r = 0; r < ROWS; r++) for (c = 0; c < n - 1; c++) if (rungs[r][c]) { ctx.moveTo(X(c), TOP + gapY * (r + 1)); ctx.lineTo(X(c + 1), TOP + gapY * (r + 1)); }
      ctx.stroke();
      done.forEach(function (p) { trace(p, 1e9); });
      var head = running === null ? null : trace(running, len);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var size = Math.min(26, gapX * 0.66);
      for (c = 0; c < n; c++) {
        ctx.font = size + 'px sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(s.icons[c], X(c), TOP - 24);
        if (s.names || c === s.mine) { ctx.font = 'bold ' + (n > 8 ? 9 : 12) + 'px sans-serif'; ctx.fillStyle = s.names ? '#555' : '#ffd43b'; ctx.fillText(s.names ? s.names[c].slice(0, n > 8 ? 2 : 4) : '나', X(c), TOP - 6); }
        var opened = done.some(function (p) { return ends[p] === c; });
        ctx.font = size + 'px sans-serif'; ctx.fillStyle = '#fff';
        ctx.fillText(opened ? (winAt[c] ? '💥' : '✅') : '🎁', X(c), BOTTOM + 24);
      }
      if (head) { ctx.font = size + 'px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(s.icons[running], head[0], head[1]); }
    }
    function ride(p) {
      if (running !== null || done.indexOf(p) >= 0) return;
      running = p;
      var total = paths[p].reduce(function (sum, b, i, path) { return i ? sum + Math.abs(b[0] - path[i - 1][0]) + Math.abs(b[1] - path[i - 1][1]) : 0; }, 0);
      var sec = Math.min(4.5, total / 190);
      banner.textContent = '';
      animate(sec, function (t) { paint(total * clamp01(t / sec)); }, function () {
        done.push(p); running = null; paint();
        banner.className = 'result ' + (s.win[p] ? 'bad' : 'good');
        banner.textContent = s.icons[p] + (s.names ? ' ' + s.names[p] : p === s.mine ? ' (나)' : '') + (s.win[p] ? ' 💥 ' + s.bad : ' 😄 ' + s.pass);
        if (s.win[p]) confetti();
      });
    }
    cv.c.addEventListener('click', function (e) {
      var box = cv.c.getBoundingClientRect();
      var x = (e.clientX - box.left) * W / box.width, y = (e.clientY - box.top) * H / box.height;
      if (y < TOP + gapY) ride(Math.max(0, Math.min(n - 1, Math.floor(x / gapX))));
    });
    var shuffleBtn = el('button', { class: 'btn ghost', type: 'button', text: '↻ 줄 바꾸기', onclick: function () { if (running === null) build(); } });
    var allBtn = el('button', { class: 'btn ghost', type: 'button', text: '전체 보기', onclick: function () {
      if (running !== null) return;
      done = s.icons.map(function (_, i) { return i; }); paint();
      var who = s.icons.map(function (icon, i) { return s.names ? icon + s.names[i] : icon; }).filter(function (_, i) { return s.win[i]; }).join(' ');
      banner.className = 'result bad'; banner.textContent = '💥 ' + s.bad + ': ' + who;
    } });
    var wrap = el('div', { class: 'ladder-wrap' }, [cv.c]);
    show([el('h1', { class: 'center', text: '🪜 사다리타기' }), el('p', { class: 'muted center', text: '위의 그림을 누르면 줄을 타고 내려가요' }), wrap, banner, shuffleBtn, allBtn,
      el('p', { class: 'muted center', text: '줄을 바꿔도 꽝인 사람은 그대로예요. 채팅방에서 [결과 보기]를 누르면 모두에게 공개돼요.' })]);
    build();
  }

  // ---------- 제비뽑기 ----------
  var SLIP_COLORS = ['#f7706b', '#4da3ec', '#8fcf4a', '#ffd23f', '#b98ae0', '#ff9f43', '#2fc7b0', '#f486bd', '#c9a27a', '#8d9cf5', '#e8e8e8', '#e0575b', '#5bbf72', '#f2b5a0', '#7fd3f0'];

  function viewLots(first) {
    var cur = first, busy = false, shuffled = false, last = '';
    var grid = el('div', { class: 'lots mixing' });
    var banner = el('div', { class: 'result', text: '쪽지를 섞는 중…' });
    var err = el('div');

    function paint(st) {
      cur = st;
      grid.textContent = '';
      var opened = {};
      st.opened.forEach(function (o) { opened[o.i] = o.win; });
      for (var i = 0; i < st.count; i++) {
        (function (num) {
          var known = opened.hasOwnProperty(num);
          var b = el('button', { type: 'button', class: 'slip' + (known ? ' open' : '') + (st.mine === num ? ' mine' : ''), 'aria-label': (num + 1) + '번 쪽지' });
          b.style.background = SLIP_COLORS[st.colors[num] % SLIP_COLORS.length];
          b.style.animationDelay = (num % 5) * 0.07 + 's';
          b.textContent = known ? (opened[num] ? '😭\n꽝' : '😄\n패스') + (st.owners && st.owners[num] ? '\n' + st.owners[num].slice(0, 4) : '') : String(num + 1);
          b.disabled = known || !shuffled || !st.isPlayer || st.mine !== null || busy;
          b.addEventListener('click', function () { pick(num); });
          grid.appendChild(b);
        })(i);
      }
      if (!shuffled) return;
      if (st.owners) { // 직접 입력: 적어 넣은 순서대로 한 명씩 뽑는다
        banner.className = 'result';
        banner.textContent = (last ? last + ' · ' : '') + (st.turn ? '👉 ' + st.turn + ' 차례' : '모두 뽑았어요!');
        return;
      }
      if (st.mine !== null) {
        var win = opened[st.mine];
        banner.className = 'result ' + (win ? 'bad' : 'good');
        banner.textContent = win ? '😱 ' + st.bad : '😮‍💨 ' + st.pass;
      } else {
        banner.className = 'result';
        banner.textContent = st.isPlayer ? '👉 쪽지를 하나 골라요' : '구경 중이에요 👀';
      }
    }
    function pick(num) {
      if (busy) return;
      busy = true;
      call('submit', { slip: num }).then(function (r) {
        busy = false; err.textContent = '';
        if (!r.ok) { err.appendChild(note('err', r.error || '뽑지 못했어요.')); return poll(); }
        if (r.win) confetti();
        var owners;
        if (cur.owners) {
          last = cur.turn + ' → ' + (r.win ? cur.bad : cur.pass);
          owners = {};
          Object.keys(cur.owners).forEach(function (k) { owners[k] = cur.owners[k]; });
          owners[num] = cur.turn;
        }
        // 마지막 사람이 뽑으면 게임이 정리돼 상태가 없으므로, 받은 결과로 화면을 채운다
        paint(r.state && r.state.view === 'lots' ? r.state : { count: cur.count, colors: cur.colors, opened: cur.opened.concat([{ i: num, win: r.win }]), mine: num, isPlayer: true, owners: owners, turn: null, bad: cur.bad, pass: cur.pass });
      }).catch(function () { busy = false; err.appendChild(note('err', '네트워크 오류예요.')); });
    }
    function poll() {
      call('state').then(function (st) {
        if (busy || !st.ok || st.view !== 'lots') return;
        if (st.opened.length !== cur.opened.length) paint(st);
      }).catch(function () {});
    }
    show([el('h1', { class: 'center', text: '🎫 제비뽑기' }), banner, grid, err, el('p', { class: 'muted center', text: '결과는 채팅방에도 알려져요.' })]);
    paint(first);
    setTimeout(function () { shuffled = true; grid.classList.remove('mixing'); paint(cur); }, 1600);
    timer = poller(poll, 2500);
  }

  // ---------- 주사위 ----------
  var PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

  function viewDice(s) {
    function die() {
      var d = el('div', { class: 'die' });
      for (var i = 0; i < 9; i++) d.appendChild(el('i'));
      return d;
    }
    function face(d, v) {
      for (var i = 0; i < 9; i++) d.children[i].className = PIPS[v].indexOf(i) >= 0 ? 'on' : '';
    }
    var a = die(), b = die();
    var banner = el('div', { class: 'result' });
    var err = el('div');
    var go = el('button', { class: 'btn', type: 'button', text: '🎲 주사위 굴리기' });
    var rolling = null;
    function tumble() {
      a.classList.add('roll'); b.classList.add('roll');
      rolling = setInterval(function () { face(a, 1 + Math.floor(Math.random() * 6)); face(b, 1 + Math.floor(Math.random() * 6)); }, 90);
    }
    function stop(v) {
      clearInterval(rolling);
      a.classList.remove('roll'); b.classList.remove('roll');
      if (v) { face(a, v.a); face(b, v.b); banner.className = 'result good'; banner.textContent = '내 주사위: ' + v.a + ' + ' + v.b + ' = ' + (v.a + v.b); }
    }
    go.addEventListener('click', function () {
      go.disabled = true; err.textContent = ''; banner.textContent = '데구르르…';
      var from = Date.now();
      tumble();
      call('submit', {}).then(function (r) {
        setTimeout(function () {
          if (!r.ok) { stop(null); banner.textContent = ''; go.disabled = false; err.appendChild(note('err', r.error || '굴리지 못했어요.')); return; }
          stop(r.dice); confetti(); go.textContent = '굴렸어요';
        }, Math.max(0, 1400 - (Date.now() - from)));
      }).catch(function () { stop(null); banner.textContent = ''; go.disabled = false; err.appendChild(note('err', '네트워크 오류예요.')); });
    });
    show([el('h1', { class: 'center', text: '🎲 주사위 대결' }), el('div', { class: 'dice-table' }, [a, b]), banner, go, err,
      el('p', { class: 'muted center', text: '결과는 채팅방에도 알려져요. (' + s.done + '/' + s.total + '명 굴림)' })]);
    face(a, 1); face(b, 6);
    if (s.mine) { stop(s.mine); go.disabled = true; go.textContent = '이미 굴렸어요'; }
    else if (!s.isPlayer) { go.disabled = true; banner.textContent = '구경 중이에요 👀'; }
    else banner.textContent = '버튼을 눌러 굴려요';
  }

  function viewTrap(first) {
    var cur = first;
    var croc = first.theme === 'croc';
    var banner = el('div', { class: 'result' });
    var chomp = el('div', { class: 'chomp' });
    var note2 = el('div');
    var busy = false;
    var art = TrapArt.create(first.theme, first.slots, press);
    var stage = el('div', { class: 'toy-box' });
    stage.appendChild(art.el);
    stage.appendChild(chomp);
    var spin = croc ? null : el('button', { class: 'btn ghost', type: 'button', text: '🔄 통 돌리기', onclick: function () { art.spin(); } });

    function bannerText(st) {
      if (st.over) return st.caughtMe ? '😱 내가 걸렸어요!' : '😮‍💨 이번엔 통과! 걸린 사람은 채팅방에서 확인해요';
      if (st.myTurn) return croc ? '👉 내 차례예요! 이빨을 눌러요' : '👉 내 차례예요! 구멍에 칼을 꽂아요';
      if (!st.isPlayer) return '구경 중이에요 👀';
      return st.ahead === 1 ? '다음이 내 차례예요' : '내 차례까지 ' + st.ahead + '명 남았어요';
    }
    function paint(st) {
      cur = st;
      banner.textContent = bannerText(st);
      banner.className = 'result' + (st.over ? (st.caughtMe ? ' bad' : ' good') : (st.myTurn ? ' good' : ''));
      art.paint(st);
      if (st.over) { chomp.textContent = croc ? '앙! 💥' : '쾅! 💥'; stage.classList.add('over'); }
    }
    function press(num) {
      if (busy || cur.over) return;
      if (!cur.myTurn) { note2.textContent = ''; note2.appendChild(note('err', '지금은 내 차례가 아니에요.')); return; }
      busy = true;
      call('submit', { slot: num }).then(function (r) {
        note2.textContent = '';
        if (!r.ok) { busy = false; note2.appendChild(note('err', r.error || '누르지 못했어요.')); return poll(); }
        if (r.hit) art.boom();
        setTimeout(function () { busy = false; if (r.state && r.state.view === 'trap-play') paint(r.state); }, r.hit ? 900 : 150);
      }).catch(function () { busy = false; note2.appendChild(note('err', '네트워크 오류예요.')); });
    }
    function poll() {
      call('state').then(function (st) {
        if (busy || !st.ok) return;
        if (st.view !== 'trap-play') { if (!cur.over) render(st); return; } // 끝난 게임이 정리돼도 결과 화면은 그대로 둔다
        if (JSON.stringify([st.opened, st.over, st.myTurn, st.ahead]) !== JSON.stringify([cur.opened, cur.over, cur.myTurn, cur.ahead])) paint(st);
      }).catch(function () {});
    }

    show([
      el('h1', { class: 'center', text: croc ? '🐊 복불복 악어이빨' : '🏴‍☠️ 복불복 후크선장' }),
      el('p', { class: 'muted center', text: croc ? '걸리는 이빨은 딱 하나! 차례가 오면 이빨을 눌러요.' : '후크선장이 튀어나오는 구멍은 딱 하나! 통을 돌려 가며 칼을 꽂아요.' }),
      banner, stage, spin || el('span'), note2,
    ]);
    paint(first);
    timer = poller(poll, 2500);
  }

  load();
})();
