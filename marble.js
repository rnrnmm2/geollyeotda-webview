/*
 * 핀볼게임 물리 시뮬레이션 (화면과 분리된 순수 계산. 브라우저와 Node에서 같이 쓴다)
 * 레이스 전체를 먼저 계산해 두고, 화면은 그 기록을 재생한다.
 * k번째로 도착한 구슬에 서버가 정한 k번째 참가자를 붙이므로 결과는 항상 서버와 같다.
 */
(function (root) {
  'use strict';

  var W = 360, FINISH = 2680, R = 9;
  var DT = 1 / 240, SAMPLE = 4; // 기록은 1/60초 간격
  var GRAVITY = 560, MAX_SPEED = 520, MAX_TIME = 90;

  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildMap() {
    var segs = [], pegs = [], spinners = [];
    function line(x1, y1, x2, y2) { segs.push([x1, y1, x2, y2]); }
    function diamond(x, y, r) { line(x - r, y, x, y - r); line(x, y - r, x + r, y); line(x + r, y, x, y + r); line(x, y + r, x - r, y); }
    function spin(x, y, len, speed, phase) { spinners.push({ x: x, y: y, len: len, speed: speed, phase: phase }); }
    var row, col;

    line(8, -80, 8, FINISH + 60); line(352, -80, 352, FINISH + 60);

    // 1. 마름모 밭
    for (row = 0; row < 5; row++) for (col = 0; col < (row % 2 ? 6 : 7); col++) diamond((row % 2 ? 67.5 : 45) + col * 45, 120 + row * 55, 7);
    // 2. 지그재그 비탈
    line(8, 420, 250, 500); line(352, 540, 110, 625); line(8, 670, 250, 745);
    // 3. 가운데로 모은 뒤 회전 막대: 가운데 막대가 좌우로 흩뿌리고 양옆 막대가 다시 친다
    line(8, 785, 142, 835); line(352, 765, 218, 835);
    spin(180, 882, 38, 3.2, 0); spin(88, 955, 44, 2.4, 1); spin(272, 955, 44, -2.4, 2);
    // 4. 넓은 갈림길: 가운데 마름모에 부딪혀 좌우로 갈라진다
    line(8, 1010, 112, 1080); line(352, 1010, 248, 1080);
    line(112, 1080, 52, 1180); line(248, 1080, 308, 1180);
    line(52, 1180, 52, 1290); line(308, 1180, 308, 1290);
    spin(180, 1062, 34, 3.4, 0);
    line(180, 1140, 104, 1225); line(180, 1140, 256, 1225); line(104, 1225, 180, 1325); line(256, 1225, 180, 1325);
    // 5. 둥근 핀 밭
    for (row = 0; row < 7; row++) for (col = 0; col < (row % 2 ? 7 : 8); col++) pegs.push([(row % 2 ? 60 : 40) + col * 40, 1390 + row * 42, 5]);
    // 6. 풍차 세 개
    spin(74, 1760, 38, -3, 0.5); spin(180, 1760, 42, 3, 1.5); spin(286, 1760, 38, -3, 2.5);
    // 7. 갈지자 선반
    line(8, 1850, 200, 1915); line(352, 1950, 160, 2020); line(8, 2060, 200, 2125); line(352, 2160, 160, 2230);
    for (col = 0; col < 6; col++) diamond(45 + col * 54, 2300, 8);
    // 8. 마지막 깔때기와 문지기 막대
    line(8, 2340, 112, 2425); line(352, 2340, 248, 2425);
    line(112, 2425, 104, 2475); line(248, 2425, 256, 2475);
    line(104, 2475, 104, 2575); line(256, 2475, 256, 2575);
    line(104, 2575, 161, 2640); line(256, 2575, 199, 2640);
    spin(180, 2532, 63, 5.6, 0);
    return { width: W, finish: FINISH, radius: R, segs: segs, pegs: pegs, spinners: spinners };
  }

  /** 구슬 n개를 굴려 위치 기록(frames), 도착 순서(finish), 도착 시각(times)을 돌려준다 */
  function simulate(n, seed) {
    var map = buildMap(), rnd = seeded(seed);
    var balls = [], i, j, k;
    var slots = [];
    for (i = 0; i < n; i++) slots.push(i);
    for (i = n - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); var tmp = slots[i]; slots[i] = slots[j]; slots[j] = tmp; }
    for (i = 0; i < n; i++) {
      balls.push({ x: 50 + (slots[i] % 8) * 37 + rnd() * 6, y: 30 - Math.floor(slots[i] / 8) * 30, vx: (rnd() - 0.5) * 60, vy: 0, done: false, ax: 0, ay: 0, since: 0 });
    }
    var frames = [], finish = [], times = [], t = 0, step = 0;

    /** 선분(또는 점)과의 충돌. (sx, sy)는 부딪힌 면 자체의 속도 */
    function bounce(b, px, py, min, sx, sy, rest) {
      var dx = b.x - px, dy = b.y - py, d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 < 1e-9) return;
      var d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      b.x = px + nx * min; b.y = py + ny * min;
      var vn = (b.vx - sx) * nx + (b.vy - sy) * ny;
      if (vn < 0) { b.vx -= (1 + rest) * vn * nx; b.vy -= (1 + rest) * vn * ny; b.vx += (rnd() - 0.5) * 6; }
    }
    function nearest(b, x1, y1, x2, y2) {
      var ex = x2 - x1, ey = y2 - y1;
      var u = ((b.x - x1) * ex + (b.y - y1) * ey) / (ex * ex + ey * ey);
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      return [x1 + ex * u, y1 + ey * u];
    }

    while (finish.length < n && t < MAX_TIME) {
      for (i = 0; i < n; i++) {
        var b = balls[i];
        if (b.done) continue;
        b.vy += GRAVITY * DT;
        var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (sp > MAX_SPEED) { b.vx *= MAX_SPEED / sp; b.vy *= MAX_SPEED / sp; }
        b.x += b.vx * DT; b.y += b.vy * DT;
        for (k = 0; k < map.segs.length; k++) {
          var s = map.segs[k];
          if (b.y < Math.min(s[1], s[3]) - R || b.y > Math.max(s[1], s[3]) + R) continue;
          var p = nearest(b, s[0], s[1], s[2], s[3]);
          bounce(b, p[0], p[1], R + 2, 0, 0, 0.42);
        }
        for (k = 0; k < map.pegs.length; k++) {
          var g = map.pegs[k];
          if (Math.abs(b.y - g[1]) < R + g[2]) bounce(b, g[0], g[1], R + g[2], 0, 0, 0.62);
        }
        for (k = 0; k < map.spinners.length; k++) {
          var w = map.spinners[k];
          if (Math.abs(b.y - w.y) > w.len + R) continue;
          var a = w.phase + w.speed * t, cx = Math.cos(a) * w.len, cy = Math.sin(a) * w.len;
          var q = nearest(b, w.x - cx, w.y - cy, w.x + cx, w.y + cy);
          // 막대가 도는 속도를 구슬에 전달한다
          bounce(b, q[0], q[1], R + 4, -w.speed * (q[1] - w.y), w.speed * (q[0] - w.x), 0.35);
        }
      }
      for (i = 0; i < n; i++) {
        for (j = i + 1; j < n; j++) {
          var m = balls[i], o = balls[j];
          if (m.done || o.done) continue;
          var dx = o.x - m.x, dy = o.y - m.y, d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R || d2 < 1e-9) continue;
          var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (2 * R - d) / 2;
          m.x -= nx * push; m.y -= ny * push; o.x += nx * push; o.y += ny * push;
          var rel = (o.vx - m.vx) * nx + (o.vy - m.vy) * ny;
          if (rel < 0) { var imp = rel * 0.8; m.vx += imp * nx; m.vy += imp * ny; o.vx -= imp * nx; o.vy -= imp * ny; }
        }
      }
      t += DT; step++;
      for (i = 0; i < n; i++) {
        var c = balls[i];
        if (c.done) continue;
        if (c.y > FINISH) { c.done = true; finish.push(i); times.push(t); continue; }
        // 제자리에 끼면 바로 쳐서 풀어 준다 (구르는 중인 구슬은 건드리지 않는다)
        if (Math.abs(c.x - c.ax) + Math.abs(c.y - c.ay) > 8) { c.ax = c.x; c.ay = c.y; c.since = t; }
        else if (t - c.since > 1) { c.vx += (rnd() - 0.5) * 360; c.vy -= 120 + rnd() * 140; c.since = t; }
      }
      if (step % SAMPLE === 0) {
        var f = [];
        for (i = 0; i < n; i++) f.push(balls[i].x, balls[i].y);
        frames.push(f);
      }
    }
    // 시간 안에 못 들어온 구슬은 아래에 있는 순서로 도착 처리
    var rest = [];
    for (i = 0; i < n; i++) if (!balls[i].done) rest.push(i);
    rest.sort(function (x, y) { return balls[y].y - balls[x].y; });
    rest.forEach(function (idx) { finish.push(idx); times.push(t); });
    return { map: map, frames: frames, finish: finish, times: times, fps: 1 / (DT * SAMPLE), duration: t };
  }

  root.MarbleSim = { simulate: simulate, buildMap: buildMap };
  if (typeof module !== 'undefined') module.exports = root.MarbleSim;
})(typeof window !== 'undefined' ? window : globalThis);
