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
  var FX = { feed: '🍚', wash: '🫧', train: '💪', poop: '✨', revive: '💫', find: '🏃', lost: '🔍', egg: '🥚', leave: '👋', enhance: '🔨', combine: '🛠️', checkin: '🪙', sleep: '💤' };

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

  function send(cmd, arg) {
    if (busy) return;
    busy = true;
    fetch(API, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'pet', group: group, user: user, payload: { cmd: cmd, arg: arg } }),
    }).then(function (r) { return r.json(); }).then(function (d) {
      busy = false;
      if (!d.ok) return fail(d.error || '불러오지 못했어요.');
      last = d;
      draw(cmd);
    }).catch(function (e) { busy = false; if (window.console) console.error(e); fail(e instanceof TypeError && /fetch|network|Failed/i.test(String(e.message)) ? '네트워크 오류예요.' : '화면을 그리지 못했어요. 다시 시도해 주세요.'); });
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
  /** 무료 복구는 하루 1번. 광고로 바로 하는 것은 채팅방 버튼에서만 된다 */
  function recover(p, cmd, label) {
    var b = el('button', { class: 'btn', text: p.freeUsed ? '오늘 무료 복구는 이미 썼어요' : label + ' (하루 1번 무료)', onclick: function () { send(cmd); } });
    b.disabled = p.freeUsed;
    var out = [b];
    if (p.ad) out.push(el('p', { class: 'muted center', text: '바로 하려면 채팅방에서 [깨비키우기] → [광고 보고 ' + label + ']를 눌러 주세요.' }));
    return out;
  }

  /** 조합: 수집품을 모아 조합품을 만든다. 가지고 있으면 대결 힘이 올라간다 */
  function recipes(p) {
    return p.recipes.map(function (r) {
      var cost = r.cost.map(function (c) { return c.icon + ' ' + c.have + '/' + c.need; }).join('  ');
      var b = el('button', { class: 'btn', text: r.have >= r.max ? '다 만들었어요' : '만들기', onclick: function () { send('combine', r.id); } });
      b.disabled = !r.can;
      return el('div', { class: 'card rec' }, [
        el('div', {}, [el('b', { text: r.icon + ' ' + r.name }), el('div', { class: 'muted', text: '힘 +' + r.power + ' · 성공 ' + r.rate + '% · 가진 수 ' + r.have + '/' + r.max }), el('div', { class: 'muted', text: '재료 ' + cost })]),
        b,
      ]);
    });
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
    var extra = '';
    var tabs = el('div', { class: 'tabs' }, [tabButton('forms', '진화'), tabButton('treasures', '보물'), tabButton('goods', '수집'), tabButton('craft', '조합'), tabButton('nicks', '호칭')]);
    if (tab === 'treasures' && p.ad) extra = '광고로 엽전을 받으려면 채팅방에서 [보물강화] → [광고 보고 엽전]을 눌러 주세요. (오늘 ' + p.adCoinsLeft + '번 남음)';
    if (tab === 'nicks') {
      var got = p.nicks.filter(function (n) { return n.have; }).length;
      return [tabs, el('p', { class: 'muted', text: '평소와 다르게 돌보면 얻어요 · ' + got + ' / ' + p.nicks.length + '개 (얻은 호칭은 골라서 달 수 있어요)' })].concat(p.nicks.map(function (n) {
        var pick = n.have ? el('button', { class: 'btn', text: n.on ? '떼기' : '달기', onclick: function () { send('nick', n.on ? '해제' : n.name); } }) : null;
        return el('div', { class: 'card rec' }, [el('div', {}, [el('b', { text: n.have ? n.icon + ' ' + n.name + (n.on ? ' (다는 중)' : '') : '❔ ???' }), el('div', { class: 'muted', text: n.have ? n.how : '아직 못 찾았어요' })]), pick]);
      }));
    }
    if (tab === 'craft') return [tabs, el('p', { class: 'muted', text: '놀이 수집으로 모은 재료로 만들어요. 실패해도 재료는 사라지고, 가진 수가 많을수록 성공 확률이 내려가요. 가지고 있으면 대결 힘이 세져요.' })].concat(recipes(p));
    if (tab === 'goods') return [tabs, el('p', { class: 'muted', text: '채팅방에서 게임을 끝까지 하면 모여요 (게임마다 하루 10번)' })].concat(goods(p.goods));
    var list = tab === 'forms' ? p.forms : p.treasures;
    var note = extra ? el('p', { class: 'muted', text: extra }) : null;
    var have = list.filter(function (x) { return x.have; }).length;
    return [
      tabs,
      note,
      el('p', { class: 'muted', text: have + ' / ' + list.length + '개 모았어요' + (tab === 'treasures' ? ' · 🪙 엽전 ' + p.coins : '') }),
      el('div', { class: 'dex' }, list.map(function (x) {
        var src = tab === 'forms' ? 'img/pet_' + x.id + '.png' : 'img/treasure_' + x.i + '.png';
        var kids = [
          x.have ? el('img', { src: src, alt: x.name, loading: 'lazy' }) : el('div', { class: 'none', text: '❔' }),
          el('figcaption', { text: x.have ? (tab === 'forms' ? x.name : (x.lv ? '+' + x.lv + ' ' : '') + x.name.slice(x.name.indexOf(' ') + 1)) : '???' }),
        ];
        if (tab === 'treasures' && x.have) {
          var up = el('button', { class: 'btn ghost up', text: x.cost === null ? '최대 +' + p.maxLv : '강화 🪙' + x.cost + ' · 성공 ' + x.rate + '%', onclick: function () { send('enhance', x.i); } });
          up.disabled = !x.can;
          kids.push(up);
        }
        return el('figure', {}, kids);
      })),
    ];
  }

  function draw(cmd) {
    var p = last.pet;
    var img = el('img', { src: 'img/' + p.image + '.png', alt: p.name });
    var stage = el('div', { class: 'stage' }, [img, p.poop ? el('div', { class: 'poop', text: new Array(p.poop + 1).join('💩') }) : null]);
    var nodes = [el('h1', { text: (p.nick ? p.nick + ' ' : '') + p.name + ' (' + p.gen + '대)' }), stage];
    nodes.push(el('p', { class: 'muted center', text: '⚔️ 힘 ' + p.power + ' · ' + p.fight.win + '승 ' + p.fight.lose + '패 · 오늘 대결 ' + p.fight.left + '번 남음 (채팅방에서 [깨비대결])' }));
    var checkin = el('button', { class: 'btn ghost', text: p.checkedIn ? '✅ 오늘 출석 완료 (연속 ' + p.streak + '일) · 🪙 ' + p.coins : '출석체크하고 엽전 받기 (🪙 ' + p.coins + ')', onclick: function () { send('checkin'); } });
    checkin.disabled = p.checkedIn;
    nodes.push(checkin);
    if (cmd && last.message) nodes.push(el('div', { class: 'msg ok', text: last.message }));
    if (p.state === 'dead') {
      nodes.push(el('div', { class: 'msg err', text: '🪦 ' + p.cause + ' 쓰러졌어요' }));
      nodes = nodes.concat(recover(p, 'revive', '되살리기'));
      nodes.push(el('button', { class: 'btn ghost', text: '새 알 받기', onclick: function () { send('egg'); } }));
    } else if (p.state === 'away') {
      nodes.push(el('div', { class: 'msg err', text: '💢 삐져서 가출했어요. 사흘이 지나면 스스로 돌아와요.' }));
      nodes = nodes.concat(recover(p, 'find', '깨비찾기'));
    } else {
      nodes.push(el('div', { class: 'card' }, [gauge('포만감', p.full), gauge('청결', p.clean), gauge('기력', p.energy), p.sleeping ? el('p', { class: 'muted center', text: '😴 쿨쿨 자는 중 (기력은 빨리 차고, 배는 빨리 꺼져요)' }) : null]));
      nodes.push(el('div', { class: 'acts' }, [
        act('feed', '🍚', '먹이', p.can.feed), act('wash', '🫧', '씻기', p.can.wash),
        act('train', '💪', '운동', p.can.train), act('sleep', '😴', '잠자기', p.can.sleep), act('poop', '🧹', '치우기', p.can.poop),
      ]));
      if (p.lost) {
        nodes.push(el('p', { class: 'muted center', text: '😢 ' + p.lost + ' 잃어버렸어요' }));
        nodes = nodes.concat(recover(p, 'lost', '분실물찾기'));
      }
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
    nodes.concat(dex(p)).forEach(function (n) { if (n) app.appendChild(n); });
    // 먹이 주기 같은 행동이 통했을 때만 움직임을 보여 준다
    if (cmd && FX[cmd] && !/안 |못 |없어요|이미|모자라|최대|까지만/.test(last.message)) {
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
