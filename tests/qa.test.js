'use strict';

/**
 * Независимый набор QA: границы, жизненный цикл, иммутабельность,
 * согласованность данных и статический разбор интерфейса без браузера.
 * Не повторяет tests/logic.test.js — проверяет то, чего там нет.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const logic = require('../js/logic.js');

const ROOT = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

const HTML = read('index.html');
const CSS = read('css/styles.css');
const UI = read('js/ui.js');

/* ---------- Границы и мусорные входы ---------- */

test('QA: clamp устойчив к мусорным типам', () => {
  const junk = [
    { input: true, expected: 0 },
    { input: false, expected: 0 },
    { input: [7], expected: 0 },
    { input: {}, expected: 0 },
    { input: '', expected: 0 },
    { input: '7', expected: 0 },
    { input: '7.6', expected: 0 },
    { input: Infinity, expected: 0 },
    { input: -Infinity, expected: 0 },
    { input: NaN, expected: 0 },
    { input: -1, expected: 0 },
    { input: -0.4, expected: 0 },
    { input: 11, expected: 10 },
    { input: 100, expected: 10 },
    { input: 9.5, expected: 10 },
    { input: 4.4, expected: 4 },
    { input: 4.5, expected: 5 }
  ];
  junk.forEach(({ input, expected }) => {
    assert.equal(logic.clamp(input), expected, `clamp(${String(input)})`);
  });
});

test('QA: clamp идемпотентен и не даёт -0', () => {
  [0, 1, 5, 9, 10, -3, 12].forEach((value) => {
    const once = logic.clamp(value);
    assert.equal(logic.clamp(once), once);
    assert.ok(!Object.is(once, -0), `clamp(${value}) вернул -0`);
  });
});

test('QA: verdictOf согласован с clamp на дробных', () => {
  assert.equal(logic.verdictOf(3.5), logic.verdictOf(4));
  assert.equal(logic.verdictOf(7.5), logic.verdictOf(8));
  assert.equal(logic.verdictOf(-1), logic.verdictOf(0));
});

/* ---------- Жизненный цикл ---------- */

test('QA: четвёртый ход невозможен и состояние после него не меняется', () => {
  let state = logic.createGame('analyst');
  for (let i = 0; i < logic.ROUNDS.length; i += 1) {
    state = logic.applyChoice(state, 0);
  }
  const frozen = JSON.parse(JSON.stringify(state));
  assert.throws(() => logic.applyChoice(state, 0), TypeError);
  assert.deepEqual(state, frozen, 'после исключения состояние изменилось');
});

test('QA: состояние с несуществующим раундом отвергается', () => {
  [99, -1, 3].forEach((round) => {
    const state = { ...logic.createGame('smm'), round, finished: false };
    assert.throws(() => logic.applyChoice(state, 0), TypeError, `round=${round}`);
  });
});

test('QA: applyChoice детерминирован при повторном вызове', () => {
  const state = { ...logic.createGame('designer'), round: 2 };
  const a = logic.applyChoice(state, 1);
  const b = logic.applyChoice(state, 1);
  assert.deepEqual(a, b);
});

test('QA: дельта в getResults считается от старта роли, а не от нуля', () => {
  logic.ROLES.forEach((role) => {
    const state = logic.createGame(role.id);
    logic.getResults(state).forEach((item) => {
      assert.equal(item.delta, 0, `${role.id}/${item.key}: дельта на старте не ноль`);
      assert.equal(item.value, role.start[item.key]);
    });
  });
});

/* ---------- Иммутабельность ---------- */

test('QA: данные глубоко заморожены', () => {
  assert.throws(() => {
    logic.ROLES[0].start.exp = 10;
  }, TypeError);
  assert.throws(() => {
    logic.ROUNDS[0].options[0].effect.exp = 10;
  }, TypeError);
  assert.throws(() => {
    logic.VERDICTS.push({ upTo: 10, text: 'x' });
  }, TypeError);
});

test('QA: getResults не мутирует состояние и возвращает новый массив', () => {
  const state = { ...logic.createGame('strategist'), round: 3, finished: true };
  const snapshot = JSON.parse(JSON.stringify(state));
  const first = logic.getResults(state);
  const second = logic.getResults(state);
  assert.deepEqual(state, snapshot);
  assert.notEqual(first, second);
  assert.notEqual(first[0], second[0]);
});

/* ---------- maxReachable против полного перебора ---------- */

test('QA: maxReachable совпадает с перебором всех путей', () => {
  const paths = [];
  for (let a = 0; a < 4; a += 1) {
    for (let b = 0; b < 4; b += 1) {
      for (let c = 0; c < 4; c += 1) {
        paths.push([a, b, c]);
      }
    }
  }

  let checks = 0;
  logic.ROLES.forEach((role) => {
    logic.KEYS.forEach((key) => {
      let bruteMax = 0;
      paths.forEach((path) => {
        let state = logic.createGame(role.id);
        path.forEach((optionIndex) => {
          state = logic.applyChoice(state, optionIndex);
        });
        bruteMax = Math.max(bruteMax, state[key]);
      });
      assert.equal(logic.maxReachable(role.id, key), bruteMax, `${role.id}/${key}`);
      checks += 1;
    });
  });
  assert.equal(checks, 30);
});

/* ---------- Целостность данных ---------- */

test('QA: структура данных соответствует схеме', () => {
  assert.equal(logic.ROLES.length, 10);
  assert.equal(logic.ROUNDS.length, 3);

  logic.ROUNDS.forEach((round, index) => {
    assert.ok(round.id, `раунд ${index}: нет id`);
    assert.ok(round.title.trim(), `раунд ${index}: пустой title`);
    assert.ok(round.desc.trim(), `раунд ${index}: пустой desc`);
    assert.equal(round.options.length, 4, `раунд ${index}: вариантов не 4`);

    round.options.forEach((option, optionIndex) => {
      const where = `раунд ${index}, вариант ${optionIndex}`;
      assert.ok(option.text.trim(), `${where}: пустой текст`);
      assert.ok(option.quote.trim(), `${where}: пустая реплика`);
      assert.deepEqual(
        Object.keys(option.effect).sort(),
        ['adap', 'exp', 'res'],
        `${where}: состав эффекта`
      );
      const values = Object.values(option.effect);
      values.forEach((value) => {
        assert.ok(Number.isInteger(value), `${where}: нецелая дельта ${value}`);
        assert.ok(Math.abs(value) <= 3, `${where}: дельта ${value} выходит за ±3`);
      });
      assert.ok(values.some((value) => value > 0), `${where}: нет ни одного плюса`);
    });
  });
});

test('QA: у ролей заполнены все текстовые поля', () => {
  logic.ROLES.forEach((role) => {
    ['id', 'name', 'desc', 'strength'].forEach((field) => {
      assert.equal(typeof role[field], 'string', `${role.id}: ${field} не строка`);
      assert.ok(role[field].trim().length > 0, `${role.id}: пустое поле ${field}`);
    });
  });
});

/* ---------- Статический разбор интерфейса ---------- */

test('QA: в ui.js нет innerHTML, eval и document.write', () => {
  assert.equal(/\.innerHTML\s*=/.test(UI), false, 'найден innerHTML');
  assert.equal(/insertAdjacentHTML|document\.write|eval\s*\(|new\s+Function/.test(UI), false);
});

test('QA: все статические id из ui.js есть в разметке', () => {
  const ids = new Set();
  const regex = /byId\('([^']+)'\)/g;
  let match = regex.exec(UI);
  while (match) {
    ids.add(match[1]);
    match = regex.exec(UI);
  }
  ['start-exp', 'start-adap', 'start-res', 'current-exp', 'current-adap', 'current-res'].forEach((id) => ids.add(id));

  assert.ok(ids.size >= 10, `найдено подозрительно мало id: ${ids.size}`);
  ids.forEach((id) => {
    assert.ok(HTML.includes('id="' + id + '"'), `id ${id} используется в ui.js, но отсутствует в index.html`);
  });
});

test('QA: порядок скриптов data → logic → ui', () => {
  const data = HTML.indexOf('js/data.js');
  const logicIndex = HTML.indexOf('js/logic.js');
  const ui = HTML.indexOf('js/ui.js');
  assert.ok(data > -1 && logicIndex > -1 && ui > -1);
  assert.ok(data < logicIndex && logicIndex < ui, 'нарушен порядок подключения');
});

test('QA: интерактив только кнопками, без inline-обработчиков', () => {
  assert.equal(/\sonclick=|\sonchange=/.test(HTML), false, 'найден inline-обработчик');
  const buttons = HTML.match(/<button\b[^>]*>/g) || [];
  assert.ok(buttons.length >= 4);
  buttons.forEach((tag) => {
    assert.ok(/type="button"/.test(tag), `кнопка без type: ${tag}`);
  });
});

test('QA: разметка содержит живые области и скрытие экранов', () => {
  const liveAreas = HTML.match(/aria-live="polite"/g) || [];
  assert.ok(liveAreas.length >= 2, 'меньше двух aria-live');
  assert.ok(/aria-pressed/.test(UI), 'aria-pressed не выставляется');
  assert.ok(/\.hidden\s*=/.test(UI), 'экраны не скрываются через hidden');
  assert.ok(/:focus-visible/.test(CSS), 'нет стиля фокуса');
  assert.ok(/prefers-reduced-motion/.test(CSS), 'не учтён prefers-reduced-motion');
});

/* ---------- Новые элементы версии 1.1 ---------- */

test('QA: дельты скрыты с карточек, эффект рендерится только после выбора', () => {
  assert.equal(/option-card__effect/.test(UI), false, 'в UI остался рендер дельты на карточке');
  assert.equal(/option-card__effect/.test(HTML), false, 'в разметке остался класс дельты');
  assert.equal(/describeEffect/.test(UI), false, 'старый describeEffect не удалён');
  assert.ok(/logic\.diffStates/.test(UI), 'UI не использует фактические дельты');
});

test('QA: прогресс раунда и шкалы сделаны нативным progress', () => {
  assert.ok(/<progress[^>]*id="round-progress"/.test(HTML), 'нет progress раунда');
  assert.ok(/aria-label="Прогресс игры"/.test(HTML), 'у прогресса нет доступного имени');
  assert.ok(/id="reveal"/.test(HTML), 'нет блока раскрытия');
  assert.ok(/id="reveal-title"[^>]*tabindex="-1"/.test(HTML), 'заголовок раскрытия не принимает фокус');

  const nextTag = HTML.match(/<button[^>]*id="btn-next"[^>]*>/);
  assert.ok(nextTag, 'нет кнопки перехода к следующему раунду');
  assert.ok(/type="button"/.test(nextTag[0]), 'кнопка перехода без type="button"');

  assert.ok(/bar\.setAttribute\('aria-label'/.test(UI), 'шкала итогов без aria-label');
  assert.ok(/bar\.max = logic\.MAX_STAT/.test(UI), 'шкала не ограничена MAX_STAT');
});

test('QA: анимация уважает prefers-reduced-motion', () => {
  assert.ok(/requestAnimationFrame/.test(UI), 'нет анимации через requestAnimationFrame');
  assert.ok(/prefers-reduced-motion: reduce/.test(UI), 'UI не проверяет reduced motion');
  assert.ok(/prefers-reduced-motion: reduce/.test(CSS), 'CSS не отключает анимацию');
  assert.ok(/card\.disabled = true/.test(UI), 'карточки не блокируются после выбора');
  assert.ok(/reveal-title'\)\.focus\(\)/.test(UI), 'фокус не переходит на раскрытие');
});

test('QA: CSP-совместимость — без inline-стилей', () => {
  assert.equal(/\sstyle=/.test(HTML), false, 'в разметке появился inline style');
  assert.equal(/setAttribute\(\s*['"]style/.test(UI), false, 'UI ставит style через setAttribute');
  assert.equal(/\.style\./.test(UI), false, 'UI пишет в element.style');
});

/* ---------- Контент версии 1.2 ---------- */

test('QA: выводы и материалы покрывают все роли и навыки', () => {
  logic.ROLES.forEach((role) => {
    logic.KEYS.forEach((key) => {
      const text = logic.CONCLUSIONS[role.id][key];
      assert.equal(typeof text, 'string', `${role.id}/${key}: нет текста`);
      assert.ok(text.trim().length > 20, `${role.id}/${key}: короткий текст`);
      assert.ok(text.includes(role.name), `${role.id}/${key}: нет роли`);
    });
  });

  assert.equal(logic.SUPPORT_LINKS.length, 1);
  assert.equal(logic.SUPPORT_LINKS[0].url, 'https://netology.ru/navigation?price=free');
  assert.ok(logic.MEMES.length >= 8);
});

test('QA: данные выводов, ссылок и мемов заморожены', () => {
  assert.throws(() => {
    logic.CONCLUSIONS.marketer.exp = 'x';
  }, TypeError);
  assert.throws(() => {
    logic.SUPPORT_LINKS.push({ id: 'x' });
  }, TypeError);
  assert.throws(() => {
    logic.MEMES.push('x');
  }, TypeError);
});

test('QA: итоги содержат персональный вывод, ссылку и мем', () => {
  assert.ok(/id="outcome-container"/.test(HTML), 'нет контейнера выводов');
  assert.ok(/logic\.getConclusion\(/.test(UI), 'UI не вызывает getConclusion');
  assert.ok(/logic\.getMeme\(/.test(UI), 'UI не вызывает getMeme');
  assert.ok(/link\.target = '_blank'/.test(UI), 'ссылка не открывается в новой вкладке');
  assert.ok(/link\.rel = 'noopener noreferrer'/.test(UI), 'у ссылки нет rel="noopener noreferrer"');
  assert.ok(/link\.href = outcome\.links\[0\]\.url/.test(UI), 'ссылка не берёт URL из данных');
  assert.ok(/outcome\.support/.test(UI), 'UI не проверяет порог поддержки');
});

/* ---------- Контраст ---------- */

function luminance(hex) {
  const clean = hex.replace('#', '');
  const channels = [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16) / 255);
  const linear = channels.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

function token(name) {
  const match = CSS.match(new RegExp('--' + name + ':\\s*(#[0-9a-fA-F]{6})'));
  assert.ok(match, `токен --${name} не найден в css/styles.css`);
  return match[1];
}

test('QA: контраст текста не ниже WCAG AA 4.5:1', () => {
  const pairs = [
    ['#ffffff', token('accent-strong'), 'белый текст на кнопках и сводке'],
    ['#ffffff', token('gray'), 'белый текст на серой карточке'],
    [token('muted'), '#ffffff', 'приглушённый текст на белом'],
    [token('accent-strong'), '#ffffff', 'текст ghost-кнопки на белом'],
    [token('text'), '#ffffff', 'основной текст на белом'],
    [token('accent-strong'), '#eef7f3', 'ссылка поддержки на светлом фоне'],
    [token('muted'), '#eef7f3', 'примечание поддержки на светлом фоне'],
    [token('text'), '#fff8e6', 'текст мема на светлом фоне']
  ];

  pairs.forEach(([fg, bg, label]) => {
    const ratio = contrast(fg, bg);
    assert.ok(ratio >= 4.5, `${label}: ${ratio.toFixed(2)}:1 < 4.5:1`);
  });
});
