'use strict';

/**
 * Инварианты баланса B1–B6 из спецификации проекта.
 * Полный перебор: 10 ролей × 4 × 4 × 4 = 640 траекторий.
 * Тест намеренно не содержит чисел баланса — только правила,
 * поэтому любая правка js/data.js, ломающая баланс, роняет тест.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const logic = require('../js/logic.js');

const KEYS = logic.KEYS;
const START_SUM = 11;
const START_MIN = 2;
const START_MAX = 7;

/** Все траектории выбора: массив массивов индексов вариантов. */
function allPaths() {
  const paths = [];
  const depth = logic.ROUNDS.length;
  const total = Math.pow(4, depth);
  for (let code = 0; code < total; code += 1) {
    const path = [];
    let rest = code;
    for (let round = 0; round < depth; round += 1) {
      path.push(rest % 4);
      rest = Math.floor(rest / 4);
    }
    paths.push(path);
  }
  return paths;
}

function finalStats(roleId, path) {
  let state = logic.createGame(roleId);
  path.forEach((optionIndex) => {
    state = logic.applyChoice(state, optionIndex);
  });
  return state;
}

const PATHS = allPaths();

test('B1: сумма стартовых статов каждой роли равна 11', () => {
  logic.ROLES.forEach((role) => {
    const sum = KEYS.reduce((acc, key) => acc + role.start[key], 0);
    assert.equal(sum, START_SUM, `роль ${role.id}: сумма ${sum}`);
  });
});

test('B2: каждый стартовый стат в диапазоне 2…7', () => {
  logic.ROLES.forEach((role) => {
    KEYS.forEach((key) => {
      const value = role.start[key];
      assert.ok(
        value >= START_MIN && value <= START_MAX,
        `роль ${role.id}: ${key}=${value} вне ${START_MIN}…${START_MAX}`
      );
    });
  });
});

test('B3: для любой роли и навыка достижимо 10', () => {
  logic.ROLES.forEach((role) => {
    KEYS.forEach((key) => {
      assert.equal(
        logic.maxReachable(role.id, key),
        10,
        `роль ${role.id}: ${key} не дотягивает до 10`
      );
    });
  });
});

test('B4: ни одна роль не набирает 10 по всем трем навыкам сразу', () => {
  logic.ROLES.forEach((role) => {
    const perfect = PATHS.some((path) => {
      const state = finalStats(role.id, path);
      return KEYS.every((key) => state[key] === 10);
    });
    assert.equal(perfect, false, `роль ${role.id}: найден путь 10/10/10`);
  });
});

test('B5: для любой роли есть путь, где все три навыка не ниже 5', () => {
  logic.ROLES.forEach((role) => {
    const balanced = PATHS.some((path) => {
      const state = finalStats(role.id, path);
      return KEYS.every((key) => state[key] >= 5);
    });
    assert.equal(balanced, true, `роль ${role.id}: нет пути со всеми навыками >= 5`);
  });
});

test('B6: все значения в диапазоне 0…10 и целые', () => {
  let checked = 0;
  logic.ROLES.forEach((role) => {
    PATHS.forEach((path) => {
      const state = finalStats(role.id, path);
      KEYS.forEach((key) => {
        const value = state[key];
        assert.ok(Number.isInteger(value), `роль ${role.id}, путь ${path}: ${key}=${value} не целое`);
        assert.ok(value >= 0 && value <= 10, `роль ${role.id}, путь ${path}: ${key}=${value} вне 0…10`);
        checked += 1;
      });
    });
  });
  assert.equal(checked, logic.ROLES.length * PATHS.length * KEYS.length);
});

test('B6: перебор покрывает все траектории без повторов', () => {
  const expected = Math.pow(4, logic.ROUNDS.length);
  assert.equal(PATHS.length, expected);
  assert.equal(PATHS.length * logic.ROLES.length, 640, 'всего траекторий 10 ролей × 64 пути');
  const unique = new Set(PATHS.map((path) => path.join('')));
  assert.equal(unique.size, expected, 'траектории должны быть уникальны');
  PATHS.forEach((path) => {
    assert.equal(path.length, logic.ROUNDS.length);
    path.forEach((index) => {
      assert.ok(Number.isInteger(index) && index >= 0 && index < 4);
    });
  });
});

test('баланс устойчив: ни одна роль не доминирует по сумме итогов', () => {
  const sums = logic.ROLES.map((role) => {
    let best = 0;
    PATHS.forEach((path) => {
      const state = finalStats(role.id, path);
      best = Math.max(best, KEYS.reduce((acc, key) => acc + state[key], 0));
    });
    return { id: role.id, best };
  });

  const values = sums.map((item) => item.best);
  const spread = Math.max(...values) - Math.min(...values);
  assert.ok(spread <= 3, `разброс лучших сумм слишком велик: ${JSON.stringify(sums)}`);
});
