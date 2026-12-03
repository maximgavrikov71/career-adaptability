/**
 * Правила игры: чистые функции без обращений к DOM.
 * Двойной экспорт: window.GameLogic в браузере, module.exports в Node.
 */
(function (global, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    global.GameLogic = factory(global.GameData);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (data) {
  'use strict';

  if (!data || !data.ROLES || !data.ROUNDS || !data.VERDICTS ||
      !data.CONCLUSIONS || !data.SUPPORT_LINKS || !data.MEMES) {
    throw new Error('GameData не загружен: проверьте порядок подключения скриптов');
  }

  var ROLES = data.ROLES;
  var ROUNDS = data.ROUNDS;
  var VERDICTS = data.VERDICTS;
  var CONCLUSIONS = data.CONCLUSIONS;
  var SUPPORT_LINKS = data.SUPPORT_LINKS;
  var MEMES = data.MEMES;

  var KEYS = ['exp', 'adap', 'res'];
  var LABELS = {
    exp: 'Экспертиза',
    adap: 'Адаптивность',
    res: 'Ресурс развития'
  };
  var MIN_STAT = 0;
  var MAX_STAT = 10;

  /**
   * Приводит значение к целому в диапазоне 0…10. Нечисло → 0.
   * @param {unknown} value
   * @returns {number}
   */
  function clamp(value) {
    if (!Number.isFinite(value)) {
      return MIN_STAT;
    }
    return Math.max(MIN_STAT, Math.min(MAX_STAT, Math.round(value)));
  }

  /**
   * Находит роль по идентификатору.
   * @param {string} roleId
   * @returns {object|null}
   */
  function getRole(roleId) {
    for (var i = 0; i < ROLES.length; i += 1) {
      if (ROLES[i].id === roleId) {
        return ROLES[i];
      }
    }
    return null;
  }

  /**
   * Создает начальное состояние игры для выбранной роли.
   * @param {string} roleId
   * @returns {{roleId: string, exp: number, adap: number, res: number, round: number, finished: boolean}}
   */
  function createGame(roleId) {
    var role = getRole(roleId);
    if (!role) {
      throw new TypeError('Неизвестная роль: ' + String(roleId));
    }
    return {
      roleId: role.id,
      exp: role.start.exp,
      adap: role.start.adap,
      res: role.start.res,
      round: 0,
      finished: false
    };
  }

  /**
   * Применяет выбранный вариант к состоянию. Входное состояние не меняется.
   * @param {object} state
   * @param {number} optionIndex
   * @returns {object} новое состояние
   */
  function applyChoice(state, optionIndex) {
    if (!state || typeof state !== 'object') {
      throw new TypeError('Состояние игры не передано');
    }
    if (state.finished) {
      throw new TypeError('Игра уже завершена');
    }
    var round = ROUNDS[state.round];
    if (!round) {
      throw new TypeError('Раунд с индексом ' + String(state.round) + ' не существует');
    }
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= round.options.length) {
      throw new RangeError('Неверный индекс варианта: ' + String(optionIndex));
    }

    var effect = round.options[optionIndex].effect;
    var nextRound = state.round + 1;

    return {
      roleId: state.roleId,
      exp: clamp(state.exp + (effect.exp || 0)),
      adap: clamp(state.adap + (effect.adap || 0)),
      res: clamp(state.res + (effect.res || 0)),
      round: nextRound,
      finished: nextRound >= ROUNDS.length
    };
  }

  /**
   * Фактические изменения статов между двумя состояниями.
   * Учитывает кламп: при упоре в 10 или 0 вернёт реальную дельту.
   * @param {object} before
   * @param {object} after
   * @returns {{exp: number, adap: number, res: number}}
   */
  function diffStates(before, after) {
    if (!before || typeof before !== 'object') {
      throw new TypeError('Начальное состояние не передано');
    }
    if (!after || typeof after !== 'object') {
      throw new TypeError('Конечное состояние не передано');
    }
    var diff = {};
    KEYS.forEach(function (key) {
      diff[key] = clamp(after[key]) - clamp(before[key]);
    });
    return diff;
  }

  /**
   * Полоса значения навыка: low, mid или high.
   * Границы те же, что у verdictOf.
   * @param {number} value
   * @returns {'low'|'mid'|'high'}
   */
  function verdictBand(value) {
    var score = clamp(value);
    for (var i = 0; i < VERDICTS.length; i += 1) {
      if (score <= VERDICTS[i].upTo) {
        return i === 0 ? 'low' : i === 1 ? 'mid' : 'high';
      }
    }
    return 'high';
  }

  /**
   * Текстовая оценка значения навыка.
   * @param {number} value
   * @returns {string}
   */
  function verdictOf(value) {
    var score = clamp(value);
    for (var i = 0; i < VERDICTS.length; i += 1) {
      if (score <= VERDICTS[i].upTo) {
        return VERDICTS[i].text;
      }
    }
    return VERDICTS[VERDICTS.length - 1].text;
  }

  /**
   * Итоги по каждому навыку: значение, дельта от старта, оценка.
   * @param {object} state
   * @returns {Array<{key: string, label: string, value: number, delta: number, verdict: string}>}
   */
  function getResults(state) {
    if (!state || typeof state !== 'object') {
      throw new TypeError('Состояние игры не передано');
    }
    var role = getRole(state.roleId);
    if (!role) {
      throw new TypeError('Неизвестная роль: ' + String(state.roleId));
    }
    var start = role.start;

    return KEYS.map(function (key) {
      var value = clamp(state[key]);
      return {
        key: key,
        label: LABELS[key],
        value: value,
        delta: value - start[key],
        verdict: verdictOf(value),
        band: verdictBand(value)
      };
    });
  }

  /**
   * Персональный вывод по роли, сильному навыку и зоне роста.
   * Если все навыки равны, зона роста не выбирается (balanced: true).
   * @param {object} state
   * @returns {object}
   */
  function getConclusion(state) {
    if (!state || typeof state !== 'object') {
      throw new TypeError('Состояние игры не передано');
    }
    var role = getRole(state.roleId);
    if (!role) {
      throw new TypeError('Неизвестная роль: ' + String(state.roleId));
    }

    var results = getResults(state);
    var strong = results[0];
    var weak = results[0];

    results.forEach(function (item) {
      if (item.value > strong.value) {
        strong = item;
      }
      if (item.value < weak.value) {
        weak = item;
      }
    });

    var balanced = results.every(function (item) {
      return item.value === strong.value;
    });

    if (balanced) {
      var low = strong.band === 'low';
      return {
        roleId: role.id,
        roleName: role.name,
        strong: strong,
        weak: null,
        balanced: true,
        text: 'Как ' + role.name + ', вы держите ровный профиль: все три навыка на одном уровне. ' +
          (low
            ? 'Пока это база: выберите один навык и подтяните его до 5–6.'
            : 'Это хорошая база, чтобы двигаться дальше без перекосов.'),
        support: low,
        links: low ? SUPPORT_LINKS.slice() : []
      };
    }

    var roleConclusions = CONCLUSIONS[role.id];
    if (!roleConclusions || !roleConclusions[weak.key]) {
      throw new Error('Нет текста вывода для роли ' + role.id + ' и навыка ' + weak.key);
    }

    var support = weak.band === 'low';

    return {
      roleId: role.id,
      roleName: role.name,
      strong: strong,
      weak: weak,
      balanced: false,
      text: roleConclusions[weak.key],
      support: support,
      links: support ? SUPPORT_LINKS.slice() : []
    };
  }

  /**
   * Корпоративная реплика, детерминированная по роли и итоговым статам.
   * @param {object} state
   * @returns {string}
   */
  function getMeme(state) {
    if (!state || typeof state !== 'object') {
      throw new TypeError('Состояние игры не передано');
    }
    var role = getRole(state.roleId);
    if (!role) {
      throw new TypeError('Неизвестная роль: ' + String(state.roleId));
    }
    var roleIndex = ROLES.indexOf(role);
    var seed = clamp(state.exp) + clamp(state.adap) * 2 + clamp(state.res) * 3 + roleIndex;
    return MEMES[seed % MEMES.length];
  }

  /**
   * Максимальное значение навыка, достижимое за все раунды.
   * @param {string} roleId
   * @param {string} key
   * @returns {number}
   */
  function maxReachable(roleId, key) {
    var role = getRole(roleId);
    if (!role) {
      throw new TypeError('Неизвестная роль: ' + String(roleId));
    }
    if (KEYS.indexOf(key) === -1) {
      throw new TypeError('Неизвестный навык: ' + String(key));
    }

    var reachable = [role.start[key]];
    ROUNDS.forEach(function (round) {
      var next = [];
      round.options.forEach(function (option) {
        reachable.forEach(function (value) {
          var candidate = clamp(value + (option.effect[key] || 0));
          if (next.indexOf(candidate) === -1) {
            next.push(candidate);
          }
        });
      });
      reachable = next;
    });

    return Math.max.apply(null, reachable);
  }

  return Object.freeze({
    ROLES: ROLES,
    ROUNDS: ROUNDS,
    VERDICTS: VERDICTS,
    CONCLUSIONS: CONCLUSIONS,
    SUPPORT_LINKS: SUPPORT_LINKS,
    MEMES: MEMES,
    KEYS: Object.freeze(KEYS.slice()),
    LABELS: Object.freeze(Object.assign({}, LABELS)),
    MIN_STAT: MIN_STAT,
    MAX_STAT: MAX_STAT,
    clamp: clamp,
    getRole: getRole,
    createGame: createGame,
    applyChoice: applyChoice,
    diffStates: diffStates,
    getResults: getResults,
    getConclusion: getConclusion,
    getMeme: getMeme,
    verdictOf: verdictOf,
    verdictBand: verdictBand,
    maxReachable: maxReachable
  });
});
