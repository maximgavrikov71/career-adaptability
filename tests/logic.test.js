'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const logic = require('../js/logic.js');

test('в наборе 10 ролей с уникальными идентификаторами', () => {
  assert.equal(logic.ROLES.length, 10);
  const ids = new Set(logic.ROLES.map((role) => role.id));
  assert.equal(ids.size, 10, 'идентификаторы ролей должны быть уникальны');
});

test('у каждой роли уникальный стартовый профиль', () => {
  const profiles = logic.ROLES.map((role) => `${role.start.exp}/${role.start.adap}/${role.start.res}`);
  assert.equal(new Set(profiles).size, logic.ROLES.length, 'профили не должны повторяться');
});

test('данные заморожены и не портятся игрой', () => {
  assert.ok(Object.isFrozen(logic.ROLES), 'ROLES должен быть заморожен');
  assert.ok(Object.isFrozen(logic.ROUNDS), 'ROUNDS должен быть заморожен');
  assert.ok(Object.isFrozen(logic.ROLES[0].start), 'стартовые статы должны быть заморожены');

  const before = JSON.stringify(logic.ROLES);
  const state = logic.createGame(logic.ROLES[0].id);
  logic.applyChoice(state, 0);
  assert.equal(JSON.stringify(logic.ROLES), before, 'данные ролей не должны меняться');
});

test('getRole находит роль и возвращает null для неизвестной', () => {
  const role = logic.getRole('analyst');
  assert.ok(role);
  assert.equal(role.name, 'Аналитик');
  assert.equal(logic.getRole('no-such-role'), null);
  assert.equal(logic.getRole(undefined), null);
});

test('createGame выдает стартовые статы роли', () => {
  logic.ROLES.forEach((role) => {
    const state = logic.createGame(role.id);
    assert.deepEqual(state, {
      roleId: role.id,
      exp: role.start.exp,
      adap: role.start.adap,
      res: role.start.res,
      round: 0,
      finished: false
    });
  });
});

test('createGame бросает TypeError на неизвестной роли', () => {
  assert.throws(() => logic.createGame('unknown'), TypeError);
  assert.throws(() => logic.createGame(), TypeError);
});

test('applyChoice не мутирует входное состояние', () => {
  const state = logic.createGame('copywriter');
  const snapshot = JSON.parse(JSON.stringify(state));
  const next = logic.applyChoice(state, 1);

  assert.deepEqual(state, snapshot, 'исходное состояние изменилось');
  assert.notEqual(next, state);
  assert.equal(next.round, 1);
});

test('applyChoice применяет дельты выбранного варианта', () => {
  const state = logic.createGame('designer');
  const effect = logic.ROUNDS[0].options[2].effect;
  const next = logic.applyChoice(state, 2);

  assert.equal(next.exp, logic.clamp(state.exp + effect.exp));
  assert.equal(next.adap, logic.clamp(state.adap + effect.adap));
  assert.equal(next.res, logic.clamp(state.res + effect.res));
});

test('applyChoice соблюдает верхнюю границу 10', () => {
  const state = { roleId: 'copywriter', exp: 9, adap: 9, res: 9, round: 0, finished: false };
  const next = logic.applyChoice(state, 2);
  assert.equal(next.exp, 10, 'экспертиза должна упереться в 10');
  assert.ok(next.adap <= 10 && next.res <= 10);
});

test('applyChoice соблюдает нижнюю границу 0', () => {
  const state = { roleId: 'copywriter', exp: 0, adap: 0, res: 0, round: 0, finished: false };
  const next = logic.applyChoice(state, 0);
  assert.equal(next.adap, 0, 'адаптивность не должна уйти ниже нуля');
  assert.ok(next.exp >= 0 && next.res >= 0);
});

test('applyChoice бросает RangeError на неверном индексе варианта', () => {
  const state = logic.createGame('copywriter');
  [-1, 4, 10, 1.5, '1', null, undefined].forEach((index) => {
    assert.throws(() => logic.applyChoice(state, index), RangeError, `индекс ${String(index)}`);
  });
});

test('applyChoice бросает TypeError на завершенной игре', () => {
  const state = { ...logic.createGame('copywriter'), round: 3, finished: true };
  assert.throws(() => logic.applyChoice(state, 0), TypeError);
});

test('applyChoice бросает TypeError без состояния', () => {
  assert.throws(() => logic.applyChoice(null, 0), TypeError);
  assert.throws(() => logic.applyChoice(undefined, 0), TypeError);
});

test('после третьего выбора игра помечается завершенной', () => {
  let state = logic.createGame('strategist');
  for (let i = 0; i < logic.ROUNDS.length; i += 1) {
    state = logic.applyChoice(state, 0);
  }
  assert.equal(state.round, logic.ROUNDS.length);
  assert.equal(state.finished, true);
});

test('clamp приводит значения к целым 0…10, нечисла дают 0', () => {
  const cases = [
    [5, 5],
    [0, 0],
    [10, 10],
    [-5, 0],
    [11, 10],
    [9.6, 10],
    [0.4, 0],
    ['7', 0],
    ['abc', 0],
    [true, 0],
    [[7], 0],
    [NaN, 0],
    [Infinity, 0],
    [null, 0],
    [undefined, 0]
  ];
  cases.forEach(([input, expected]) => {
    assert.equal(logic.clamp(input), expected, `clamp(${String(input)})`);
  });
});

test('diffStates считает фактические дельты между состояниями', () => {
  const before = { roleId: 'designer', exp: 5, adap: 4, res: 2, round: 0, finished: false };
  const after = { roleId: 'designer', exp: 8, adap: 3, res: 2, round: 1, finished: false };

  assert.deepEqual(logic.diffStates(before, after), { exp: 3, adap: -1, res: 0 });
});

test('diffStates учитывает кламп на границах 0 и 10', () => {
  const high = { roleId: 'copywriter', exp: 9, adap: 10, res: 10, round: 0, finished: false };
  const afterHigh = { roleId: 'copywriter', exp: 10, adap: 10, res: 10, round: 1, finished: false };
  assert.deepEqual(logic.diffStates(high, afterHigh), { exp: 1, adap: 0, res: 0 });

  const low = { roleId: 'copywriter', exp: 1, adap: 0, res: 0, round: 0, finished: false };
  const afterLow = { roleId: 'copywriter', exp: 0, adap: 0, res: 0, round: 1, finished: false };
  assert.deepEqual(logic.diffStates(low, afterLow), { exp: -1, adap: 0, res: 0 });
});

test('diffStates не мутирует состояния и возвращает новый объект', () => {
  const before = logic.createGame('analyst');
  const after = logic.applyChoice(before, 1);
  const snapshot = JSON.parse(JSON.stringify(before));
  const diff = logic.diffStates(before, after);

  assert.deepEqual(before, snapshot);
  assert.notEqual(diff, before);
  assert.deepEqual(Object.keys(diff).sort(), ['adap', 'exp', 'res']);
});

test('diffStates бросает TypeError без состояния', () => {
  const state = logic.createGame('smm');
  assert.throws(() => logic.diffStates(null, state), TypeError);
  assert.throws(() => logic.diffStates(state, null), TypeError);
  assert.throws(() => logic.diffStates(undefined, undefined), TypeError);
});

test('verdictBand совпадает с границами verdictOf', () => {
  assert.equal(logic.verdictBand(0), 'low');
  assert.equal(logic.verdictBand(3), 'low');
  assert.equal(logic.verdictBand(4), 'mid');
  assert.equal(logic.verdictBand(7), 'mid');
  assert.equal(logic.verdictBand(8), 'high');
  assert.equal(logic.verdictBand(10), 'high');
  assert.equal(logic.verdictBand(50), 'high');
  assert.equal(logic.verdictBand(-50), 'low');
});

test('getResults отдает полосу для шкалы', () => {
  const start = logic.createGame('marketer');
  const results = logic.getResults({ ...start, exp: 9, adap: 1, res: 3 });

  assert.deepEqual(results.map((item) => item.band), ['high', 'low', 'low']);
});

test('verdictOf различает три полосы оценок', () => {
  assert.equal(logic.verdictOf(0), 'Потенциал для прокачки скилла');
  assert.equal(logic.verdictOf(3), 'Потенциал для прокачки скилла');
  assert.equal(logic.verdictOf(4), 'Крепкий середняк, но через год пересмотрите ситуацию');
  assert.equal(logic.verdictOf(7), 'Крепкий середняк, но через год пересмотрите ситуацию');
  assert.equal(logic.verdictOf(8), 'Скилл прокачан как бицепс у Шварценеггера');
  assert.equal(logic.verdictOf(10), 'Скилл прокачан как бицепс у Шварценеггера');
});

test('verdictOf не падает на значениях вне диапазона', () => {
  assert.equal(logic.verdictOf(50), 'Скилл прокачан как бицепс у Шварценеггера');
  assert.equal(logic.verdictOf(-50), 'Потенциал для прокачки скилла');
});

test('getResults считает дельту от старта роли', () => {
  const start = logic.createGame('marketer');
  const state = { ...start, exp: 9, adap: 1, res: 3 };
  const results = logic.getResults(state);

  assert.equal(results.length, 3);
  assert.deepEqual(results.map((item) => item.key), ['exp', 'adap', 'res']);
  assert.deepEqual(results.map((item) => item.label), ['Экспертиза', 'Адаптивность', 'Ресурс развития']);
  assert.deepEqual(results.map((item) => item.value), [9, 1, 3]);
  assert.deepEqual(results.map((item) => item.delta), [3, -1, 0]);
  assert.equal(results[0].verdict, 'Скилл прокачан как бицепс у Шварценеггера');
  assert.equal(results[1].verdict, 'Потенциал для прокачки скилла');
});

test('getResults бросает TypeError без состояния или с чужой ролью', () => {
  assert.throws(() => logic.getResults(null), TypeError);
  assert.throws(
    () => logic.getResults({ roleId: 'nobody', exp: 9, adap: 9, res: 9 }),
    TypeError,
    'неизвестная роль не должна давать дельты от нуля'
  );
});

test('maxReachable считает максимум по всем раундам', () => {
  assert.equal(logic.maxReachable('copywriter', 'exp'), 10);
  assert.equal(logic.maxReachable('strategist', 'res'), 10);
  assert.equal(logic.maxReachable('marketer', 'adap'), 10);
});

test('maxReachable отвергает неизвестные аргументы', () => {
  assert.throws(() => logic.maxReachable('nobody', 'exp'), TypeError);
  assert.throws(() => logic.maxReachable('copywriter', 'luck'), TypeError);
});

test('данные выводов покрывают все роли и все три слабых навыка', () => {
  logic.ROLES.forEach((role) => {
    const roleConclusions = logic.CONCLUSIONS[role.id];
    assert.ok(roleConclusions, `${role.id}: нет выводов`);
    logic.KEYS.forEach((key) => {
      const text = roleConclusions[key];
      assert.equal(typeof text, 'string', `${role.id}/${key}: не строка`);
      assert.ok(text.trim().length > 20, `${role.id}/${key}: слишком короткий текст`);
      assert.ok(text.includes(role.name), `${role.id}/${key}: нет названия роли`);
      assert.equal(/undefined|NaN/.test(text), false, `${role.id}/${key}: мусор в тексте`);
    });
  });
});

test('ссылка на бесплатные материалы — каталог Нетологии', () => {
  assert.equal(logic.SUPPORT_LINKS.length, 1);
  const link = logic.SUPPORT_LINKS[0];
  assert.equal(link.url, 'https://netology.ru/navigation?price=free');
  assert.ok(link.url.startsWith('https://'), 'ссылка должна быть https');
  assert.ok(link.title.trim().length > 0);
  assert.ok(link.note.trim().length > 0);
});

test('мемы уникальны и непустые', () => {
  assert.ok(logic.MEMES.length >= 8);
  assert.equal(new Set(logic.MEMES).size, logic.MEMES.length, 'мемы повторяются');
  logic.MEMES.forEach((meme) => {
    assert.ok(meme.trim().length > 10, 'слишком короткий мем');
  });
});

test('getConclusion выдаёт текст для каждой роли и каждого слабого навыка', () => {
  logic.ROLES.forEach((role) => {
    logic.KEYS.forEach((key) => {
      const state = { roleId: role.id, exp: 8, adap: 8, res: 8, round: 3, finished: true };
      state[key] = 2;

      const outcome = logic.getConclusion(state);
      assert.equal(outcome.roleId, role.id);
      assert.equal(outcome.balanced, false, `${role.id}/${key}: ложный баланс`);
      assert.equal(outcome.weak.key, key, `${role.id}/${key}: неверная зона роста`);
      assert.equal(outcome.text, logic.CONCLUSIONS[role.id][key]);
      assert.equal(outcome.support, true, `${role.id}/${key}: нет поддержки при слабом навыке`);
      assert.equal(outcome.links.length, 1);
      assert.equal(outcome.links[0].url, 'https://netology.ru/navigation?price=free');
      assert.ok(outcome.strong.value >= 8);
    });
  });
});

test('getConclusion не показывает материалы при навыке 4 и выше', () => {
  const outcome = logic.getConclusion({
    roleId: 'marketer',
    exp: 4,
    adap: 8,
    res: 8,
    round: 3,
    finished: true
  });

  assert.equal(outcome.weak.key, 'exp');
  assert.equal(outcome.support, false);
  assert.deepEqual(outcome.links, []);
});

test('getConclusion обрабатывает ровный профиль', () => {
  const normal = logic.getConclusion({
    roleId: 'designer',
    exp: 5,
    adap: 5,
    res: 5,
    round: 3,
    finished: true
  });

  assert.equal(normal.balanced, true);
  assert.equal(normal.weak, null);
  assert.equal(normal.support, false);
  assert.ok(normal.text.includes('Дизайнер'));
  assert.deepEqual(normal.links, []);

  const low = logic.getConclusion({
    roleId: 'designer',
    exp: 3,
    adap: 3,
    res: 3,
    round: 3,
    finished: true
  });

  assert.equal(low.balanced, true);
  assert.equal(low.support, true);
  assert.equal(low.links.length, 1);
});

test('getConclusion отвергает пустое состояние и неизвестную роль', () => {
  assert.throws(() => logic.getConclusion(null), TypeError);
  assert.throws(() => logic.getConclusion({ roleId: 'nobody', exp: 5, adap: 5, res: 5 }), TypeError);
});

test('getMeme детерминирован и возвращает мем из набора', () => {
  const state = { roleId: 'analyst', exp: 7, adap: 5, res: 4, round: 3, finished: true };
  const first = logic.getMeme(state);

  assert.equal(logic.getMeme(state), first);
  assert.ok(logic.MEMES.includes(first), 'мем не из набора');
  assert.throws(() => logic.getMeme(null), TypeError);
  assert.throws(() => logic.getMeme({ roleId: 'nobody', exp: 1, adap: 1, res: 1 }), TypeError);
});
