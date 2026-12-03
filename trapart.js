/*
 * 복불복 장난감 그림 (SVG). 이빨/칼 구멍을 직접 누른다.
 * TrapArt.create(theme, slots, onPick) -> { el, paint(state), boom(num), spin() }
 */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var SWORD = ['#e53935', '#fbc02d', '#43a047', '#1e88e5'];

  function s(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }
  function tappable(node, label, fn) {
    node.setAttribute('role', 'button');
    node.setAttribute('aria-label', label);
    node.style.cursor = 'pointer';
    node.addEventListener('click', fn);
  }

  // ---------- 악어: 아래턱 이빨을 누른다 ----------
  function croc(slots, onPick) {
    var svg = s('svg', { viewBox: '0 0 360 460', class: 'toy croc-toy' });
    // 아래턱
    s('path', { d: 'M8 190 C0 372 80 450 180 450 C280 450 360 372 352 190 Z', fill: '#3f9c35' }, svg);
    s('path', { d: 'M24 192 C20 356 90 426 180 426 C270 426 340 356 336 192 Z', fill: '#c62828' }, svg);
    s('path', { d: 'M180 228 C146 274 140 336 180 362 C220 336 214 274 180 228 Z', fill: '#e53935' }, svg);

    // U자 곡선을 길이 기준으로 고르게 나눠 이빨을 놓는다
    var pts = [], len = [0], i, t;
    for (i = 0; i <= 200; i++) {
      t = Math.PI * (0.97 - 0.94 * i / 200);
      pts.push([180 + 136 * Math.cos(t), 238 + 158 * Math.sin(t)]);
      if (i) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    var gap = len[200] / slots, w = Math.min(28, Math.max(9, gap - 12)), h = Math.min(36, w + 10);
    var teeth = [];
    function tooth(num, x, y) {
      var g = s('g', {}, svg);
      s('ellipse', { cx: x, cy: y + 4, rx: w / 2 + 2, ry: 6, fill: '#7f1414' }, g);
      var body = s('path', { d: 'M' + (x - w / 2) + ' ' + (y + 5) + ' L' + (x - w * 0.32) + ' ' + (y - h * 0.62) + ' Q' + x + ' ' + (y - h * 0.9) + ' ' + (x + w * 0.32) + ' ' + (y - h * 0.62) + ' L' + (x + w / 2) + ' ' + (y + 5) + ' Z', fill: '#fffdf2', stroke: '#cfc6ad', 'stroke-width': 1.5, class: 'tooth' }, g);
      s('circle', { cx: x, cy: y - h * 0.3, r: Math.min(gap * 0.46, 24), fill: 'transparent' }, g);
      tappable(g, num + '번 이빨', function () { onPick(num); });
      teeth.push({ g: g, body: body });
    }
    var j = 0;
    for (i = 0; i < slots; i++) {
      var want = gap * (i + 0.5);
      while (len[j] < want) j++;
      tooth(i + 1, pts[j][0], pts[j][1]);
    }

    // 위턱과 머리 (닫힐 때 아래로 내려온다)
    var head = s('g', { class: 'croc-head' }, svg);
    s('path', { d: 'M34 190 C30 110 80 76 180 76 C280 76 330 110 326 190 C290 214 70 214 34 190 Z', fill: '#4caf3d' }, head);
    for (i = 0; i < 9; i++) s('path', { d: 'M' + (62 + i * 28) + ' 199 l9 20 l9 -20 Z', fill: '#fffdf2' }, head);
    [112, 248].forEach(function (x) {
      s('circle', { cx: x, cy: 82, r: 36, fill: '#4caf3d' }, head);
      s('circle', { cx: x, cy: 78, r: 24, fill: '#fff' }, head);
      s('circle', { cx: x, cy: 82, r: 12, fill: '#2b1b4a' }, head);
      s('circle', { cx: x + 4, cy: 77, r: 4, fill: '#fff' }, head);
    });
    [150, 210].forEach(function (x) { s('ellipse', { cx: x, cy: 150, rx: 13, ry: 9, fill: '#1f4d19' }, head); });

    return {
      el: svg,
      paint: function (st) {
        teeth.forEach(function (it, k) {
          var num = k + 1, down = st.opened.indexOf(num) >= 0;
          it.g.setAttribute('transform', down ? 'translate(0 9)' : '');
          it.body.setAttribute('fill', st.over && st.bad === num ? '#ff5252' : down ? '#a89f8c' : '#fffdf2');
          it.g.style.pointerEvents = down || st.over ? 'none' : 'auto';
        });
        svg.classList.toggle('mine', !!st.myTurn && !st.over);
        if (st.over) svg.classList.add('snap');
      },
      boom: function () { svg.classList.add('snap'); },
    };
  }

  // ---------- 해적 통: 구멍에 칼을 꽂는다 ----------
  function barrel(slots, onPick) {
    var svg = s('svg', { viewBox: '0 0 360 400', class: 'toy barrel-toy' });
    var CX = 180, R = 104;
    var rows = slots > 20 ? 3 : slots > 6 ? 2 : 1;
    var per = Math.ceil(slots / rows);
    var back = s('g', {}, svg); // 통 뒤쪽에 꽂힌 칼

    // 해적 (평소엔 통 위로 머리만)
    var pirate = s('g', { class: 'pirate' }, svg);
    s('path', { d: 'M146 152 Q180 130 214 152 L214 200 L146 200 Z', fill: '#37474f' }, pirate);
    s('circle', { cx: CX, cy: 108, r: 36, fill: '#f6c7a1' }, pirate);
    s('path', { d: 'M143 100 Q146 62 180 62 Q214 62 217 100 Q180 86 143 100 Z', fill: '#6a1b9a' }, pirate);
    s('path', { d: 'M145 94 L216 118', stroke: '#222', 'stroke-width': 4 }, pirate);
    s('circle', { cx: 196, cy: 112, r: 9, fill: '#222' }, pirate);
    s('circle', { cx: 165, cy: 108, r: 4, fill: '#222' }, pirate);
    s('path', { d: 'M158 126 Q180 116 202 126 Q192 136 180 130 Q168 136 158 126 Z', fill: '#3e2723' }, pirate);

    s('path', { d: 'M92 146 C60 210 60 300 92 362 Q180 394 268 362 C300 300 300 210 268 146 Z', fill: '#8d5524' }, svg);
    [-58, -20, 20, 58].forEach(function (d) {
      s('path', { d: 'M' + (CX + d) + ' 156 C' + (CX + d * 1.35) + ' 220 ' + (CX + d * 1.35) + ' 300 ' + (CX + d) + ' 374', fill: 'none', stroke: '#6d3f18', 'stroke-width': 2 }, svg);
    });
    ['M80 178 Q180 204 280 178', 'M80 336 Q180 366 280 336'].forEach(function (d) {
      s('path', { d: d, fill: 'none', stroke: '#3e2723', 'stroke-width': 11 }, svg);
    });
    s('ellipse', { cx: CX, cy: 146, rx: 88, ry: 17, fill: '#a86b32', stroke: '#3e2723', 'stroke-width': 4 }, svg);
    s('ellipse', { cx: CX, cy: 146, rx: 42, ry: 8, fill: '#2a170a', opacity: 0.55 }, svg);
    var front = s('g', {}, svg); // 구멍과 앞쪽 칼

    var holes = [], rot = 0, target = 0, anim = null, state = { opened: [], over: false };
    for (var i = 0; i < slots; i++) {
      (function (num) {
        var row = (num - 1) % rows, col = Math.floor((num - 1) / rows);
        var g = s('g', {}, front);
        var slit = s('rect', { x: -5, y: -15, width: 10, height: 30, rx: 5, fill: '#2a170a', stroke: '#e0b070', 'stroke-width': 2 }, g);
        s('circle', { r: 21, fill: 'transparent' }, g);
        var sword = s('g', {}, front);
        var blade = s('line', { stroke: '#cfd8dc', 'stroke-width': 5 }, sword);
        var guard = s('line', { stroke: SWORD[num % 4], 'stroke-width': 8, 'stroke-linecap': 'round' }, sword);
        var grip = s('line', { stroke: SWORD[num % 4], 'stroke-width': 11, 'stroke-linecap': 'round' }, sword);
        tappable(g, num + '번 구멍', function () { onPick(num); });
        holes.push({ num: num, a: (col + row / rows) / per * Math.PI * 2, y: rows === 1 ? 258 : 224 + row * (rows === 2 ? 72 : 44), g: g, slit: slit, sword: sword, blade: blade, guard: guard, grip: grip });
      })(i + 1);
    }

    function line(n, x1, y1, x2, y2) { n.setAttribute('x1', x1); n.setAttribute('y1', y1); n.setAttribute('x2', x2); n.setAttribute('y2', y2); }
    function draw() {
      holes.forEach(function (h) {
        var a = h.a + rot, side = Math.sin(a), depth = Math.cos(a);
        var x = CX + R * side, y = h.y + 12 * depth;
        var used = state.opened.indexOf(h.num) >= 0;
        var visible = depth > 0.12;
        h.g.style.display = visible ? '' : 'none';
        h.g.style.pointerEvents = used || state.over ? 'none' : 'auto';
        h.g.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + Math.max(0.3, depth) + ' 1)');
        h.slit.setAttribute('fill', state.over && state.bad === h.num ? '#ff5252' : '#2a170a');
        h.sword.style.display = used ? '' : 'none';
        if (!used) return;
        (depth > 0 ? front : back).appendChild(h.sword);
        var dx = side * 52, dy = depth * 24 + 4;
        var gx = x + dx * 0.45, gy = y + dy * 0.45, n = Math.hypot(dx, dy) || 1, px = -dy / n * 13, py = dx / n * 13;
        line(h.blade, x, y, gx, gy);
        line(h.guard, gx - px, gy - py, gx + px, gy + py);
        line(h.grip, gx, gy, x + dx, y + dy);
      });
    }
    function spin() {
      target += Math.PI / 2;
      if (anim) return;
      var last = null;
      anim = requestAnimationFrame(function step(ts) {
        var dt = last === null ? 0.016 : Math.min(0.05, (ts - last) / 1000);
        last = ts;
        rot = Math.min(target, rot + Math.max(0.6, (target - rot) * 5) * dt);
        draw();
        anim = rot < target ? requestAnimationFrame(step) : null;
      });
    }
    draw();

    return {
      el: svg,
      paint: function (st) {
        state = st;
        draw();
        svg.classList.toggle('mine', !!st.myTurn && !st.over);
        if (st.over) svg.classList.add('pop');
      },
      boom: function () { svg.classList.add('pop'); },
      spin: spin,
    };
  }

  window.TrapArt = {
    create: function (theme, slots, onPick) { return theme === 'croc' ? croc(slots, onPick) : barrel(slots, onPick); },
  };
})();
