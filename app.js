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
    var views = { 'updown-setup': viewUpdown, 'updown-guess': viewGuess, 'quiz-setup': viewQuiz, 'race-pick': viewPick, 'race-run': viewRace, 'wheel-run': viewWheel, 'trap-play': viewTrap };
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
        confetti();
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
        if (who === s.mine) { ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = '#ffd93b'; ctx.fillText('나', q.x, q.y - 18); }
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
        ctx.fillText((lose ? '꼴찌 ' : (k + 1) + '등 ') + s.icons[owner[ball]] + (owner[ball] === s.mine ? ' 나' : ''), 8, 28 + k * 18);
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
          tail.appendChild(verdict(s.mine, s.result));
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
    timer = setInterval(poll, 2500);
  }

  load();
})();
