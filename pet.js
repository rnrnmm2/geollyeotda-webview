/* 깨비 방: 돌보기와 도감. 규칙과 저장은 서버(webview-api, action: 'pet')가 한다. */
(function () {
  'use strict';
  var API = 'https://redgtcgsqvfyywjrhdsf.supabase.co/functions/v1/webview-api';
  var params = new URLSearchParams(location.search);
  var group = params.get('botGroupKey');
  var user = params.get('botUserKey');
  var app = document.getElementById('app');
  var tab = 'forms';
  var busy = false;
  var last = null;
  var FX = { feed: '🍚', wash: '🫧', train: '💪', poop: '✨', revive: '💫', find: '🏃', lost: '🔍', egg: '🥚', leave: '👋' };

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function fail(message) {
    app.textContent = '';
    app.appendChild(el('h1', { text: '👹 깨비 방' }));
    app.appendChild(el('div', { class: 'msg err', text: message }));
    app.appendChild(el('button', { class: 'btn ghost', text: '다시 시도', onclick: function () { send('status'); } }));
  }

  function send(cmd) {
    if (busy) return;
    busy = true;
    fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'pet', group: group, user: user, payload: { cmd: cmd } }),
    }).then(function (r) { return r.json(); }).then(function (d) {
      busy = false;
      if (!d.ok) return fail(d.error || '불러오지 못했어요.');
      last = d;
      draw(cmd);
    }).catch(function () { busy = false; fail('네트워크 오류예요.'); });
  }

  function gauge(label, value) {
    var fill = el('i');
    fill.style.width = value + '%';
    return el('div', { class: 'gauge' }, [el('b', { text: label }), el('span', {}, [fill])]);
  }
  function act(cmd, icon, label, enabled) {
    var b = el('button', { onclick: function () { send(cmd); } }, [el('i', { text: icon }), document.createTextNode(label)]);
    b.disabled = !enabled;
    return b;
  }
  /** 광고를 켠 뒤의 복구는 채팅방 버튼에서만 된다 */
  function recover(p, cmd, label) {
    if (p.ad) return el('p', { class: 'muted center', text: '채팅방에서 [깨비키우기] → [광고 보고 ' + label + ']를 눌러 주세요.' });
    var b = el('button', { class: 'btn', text: p.freeUsed ? '오늘 복구는 이미 썼어요' : label + ' (하루 1번 무료)', onclick: function () { send(cmd); } });
    b.disabled = p.freeUsed;
    return b;
  }

  function goods(g) {
    var out = [el('div', { class: 'dex' }, g.items.map(function (x) {
      return el('figure', {}, [el('div', { class: 'none', text: x.count ? x.icon : '❔' }), el('figcaption', { text: x.name + ' ' + x.count + '개' })]);
    }))];
    g.sets.forEach(function (s) {
      var have = s.values.filter(function (x) { return x.n; }).length;
      out.push(el('h2', { class: 'set', text: s.icon + ' ' + s.name + ' ' + have + ' / ' + s.values.length }));
      out.push(el('div', { class: 'cells' }, s.values.map(function (x) {
        var cell = el('div', { class: x.n ? 'have' : '', text: x.v });
        if (x.n > 1) cell.appendChild(el('small', { text: '×' + x.n }));
        return cell;
      })));
    });
    if (g.titles.length) out.unshift(el('div', { class: 'msg ok', text: '🏅 ' + g.titles.join(', ') }));
    return out;
  }

  function dex(p) {
    function tabButton(id, label) {
      return el('button', { class: tab === id ? 'on' : '', text: label, onclick: function () { tab = id; draw(); } });
    }
    var tabs = el('div', { class: 'tabs' }, [tabButton('forms', '진화'), tabButton('treasures', '보물'), tabButton('goods', '놀이 수집')]);
    if (tab === 'goods') return [tabs, el('p', { class: 'muted', text: '채팅방에서 게임을 끝까지 하면 모여요 (게임마다 하루 10번)' })].concat(goods(p.goods));
    var list = tab === 'forms' ? p.forms : p.treasures;
    var have = list.filter(function (x) { return x.have; }).length;
    return [
      tabs,
      el('p', { class: 'muted', text: have + ' / ' + list.length + '개 모았어요' }),
      el('div', { class: 'dex' }, list.map(function (x) {
        var src = tab === 'forms' ? 'img/pet_' + x.id + '.png' : 'img/treasure_' + x.i + '.png';
        return el('figure', {}, [
          x.have ? el('img', { src: src, alt: x.name, loading: 'lazy' }) : el('div', { class: 'none', text: '❔' }),
          el('figcaption', { text: x.have ? (tab === 'forms' ? x.name : x.name.slice(x.name.indexOf(' ') + 1)) : '???' }),
        ]);
      })),
    ];
  }

  function draw(cmd) {
    var p = last.pet;
    var img = el('img', { src: 'img/' + p.image + '.png', alt: p.name });
    var stage = el('div', { class: 'stage' }, [img, p.poop ? el('div', { class: 'poop', text: new Array(p.poop + 1).join('💩') }) : null]);
    var nodes = [el('h1', { text: p.name + ' (' + p.gen + '대)' }), stage];
    if (cmd && last.message) nodes.push(el('div', { class: 'msg ok', text: last.message }));
    if (p.state === 'dead') {
      nodes.push(el('div', { class: 'msg err', text: '🪦 ' + p.cause + ' 쓰러졌어요' }), recover(p, 'revive', '되살리기'),
        el('button', { class: 'btn ghost', text: '새 알 받기', onclick: function () { send('egg'); } }));
    } else if (p.state === 'away') {
      nodes.push(el('div', { class: 'msg err', text: '💢 삐져서 가출했어요. 사흘이 지나면 스스로 돌아와요.' }), recover(p, 'find', '깨비찾기'));
    } else {
      nodes.push(el('div', { class: 'card' }, [gauge('포만감', p.full), gauge('청결', p.clean), gauge('기력', p.energy)]));
      nodes.push(el('div', { class: 'acts' }, [
        act('feed', '🍚', '먹이', p.can.feed), act('wash', '🫧', '씻기', p.can.wash),
        act('train', '💪', '운동', p.can.train), act('poop', '🧹', '치우기', p.poop > 0),
      ]));
      if (p.lost) nodes.push(el('p', { class: 'muted center', text: '😢 ' + p.lost + ' 잃어버렸어요' }), recover(p, 'lost', '분실물찾기'));
      if (p.grownUp) {
        // 실수로 눌러 깨비를 보내지 않도록 두 번 누르게 한다
        var leave = el('button', { class: 'btn ghost', text: '독립시키고 새 알 받기' });
        var armed = false;
        leave.addEventListener('click', function () {
          if (armed) return send('leave');
          armed = true;
          leave.textContent = '정말 보낼까요? 한 번 더 누르세요';
        });
        nodes.push(leave);
      }
    }
    app.textContent = '';
    nodes.concat(dex(p)).forEach(function (n) { app.appendChild(n); });
    // 먹이 주기 같은 행동이 통했을 때만 움직임을 보여 준다
    if (cmd && FX[cmd] && !/안 |못 |없어요|이미/.test(last.message)) {
      img.className = 'hop';
      [20, 46, 72].forEach(function (x, i) {
        var f = el('div', { class: 'fx', text: FX[cmd] });
        f.style.left = x + '%';
        f.style.animationDelay = i * 0.15 + 's';
        stage.appendChild(f);
      });
    }
  }

  if (!group || !user) return fail('카카오톡 채팅방의 버튼으로 열어 주세요. (PC 카카오톡은 로그인이 필요해요)');
  document.addEventListener('visibilitychange', function () { if (!document.hidden) send('status'); });
  send('status');
})();
