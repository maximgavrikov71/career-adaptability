/**
 * Игровые данные: роли, раунды, тексты оценок.
 * Только данные — никакой логики и вычислений.
 * Двойной экспорт: window.GameData в браузере, module.exports в Node.
 */
(function (global, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    global.GameData = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function deepFreeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.getOwnPropertyNames(value).forEach(function (key) {
        deepFreeze(value[key]);
      });
      Object.freeze(value);
    }
    return value;
  }

  var ROLES = [
    {
      id: 'copywriter',
      name: 'Копирайтер',
      desc: 'Пишет тексты. Уязвимость: AI делает работу быстрее.',
      strength: 'Быстро упаковывает смысл в слова.',
      start: { exp: 6, adap: 3, res: 2 }
    },
    {
      id: 'ux-editor',
      name: 'UX-редактор',
      desc: 'Работает с интерфейсами. Уязвимость: автоматизация AI.',
      strength: 'Видит интерфейс глазами человека.',
      start: { exp: 5, adap: 3, res: 3 }
    },
    {
      id: 'ux-researcher',
      name: 'UX-исследователь',
      desc: 'Проводит интервью. Уязвимость: бизнес не ждет результатов.',
      strength: 'Умеет разговаривать с пользователями.',
      start: { exp: 3, adap: 6, res: 2 }
    },
    {
      id: 'designer',
      name: 'Дизайнер',
      desc: 'Создает визуал. Уязвимость: AI ускоряет производство.',
      strength: 'Мыслит образами и системами.',
      start: { exp: 5, adap: 4, res: 2 }
    },
    {
      id: 'smm',
      name: 'SMM-специалист',
      desc: 'Создает контент. Уязвимость: конкуренция растет.',
      strength: 'Чувствует, что зайдет аудитории.',
      start: { exp: 3, adap: 5, res: 3 }
    },
    {
      id: 'marketer',
      name: 'Маркетолог',
      desc: 'Запускает кампании. Уязвимость: AI упрощает рекламу.',
      strength: 'Понимает, как устроен спрос.',
      start: { exp: 6, adap: 2, res: 3 }
    },
    {
      id: 'analyst',
      name: 'Аналитик',
      desc: 'Работает с данными. Уязвимость: AI автоматизирует отчетность.',
      strength: 'Достает выводы из данных.',
      start: { exp: 5, adap: 2, res: 4 }
    },
    {
      id: 'product-manager',
      name: 'Продакт-менеджер',
      desc: 'Ставит приоритеты. Уязвимость: сокращение бюджетов.',
      strength: 'Решает, что делать и что нет.',
      start: { exp: 4, adap: 3, res: 4 }
    },
    {
      id: 'ai-specialist',
      name: 'AI-специалист',
      desc: 'Внедряет процессы. Уязвимость: навыки устаревают.',
      strength: 'Строит процессы вокруг моделей.',
      start: { exp: 2, adap: 5, res: 4 }
    },
    {
      id: 'strategist',
      name: 'Стратег',
      desc: 'Видит общую картину. Уязвимость: трудно продавать стратегию.',
      strength: 'Смотрит на всю доску сразу.',
      start: { exp: 2, adap: 4, res: 5 }
    }
  ];

  var ROUNDS = [
    {
      id: 'ai-arrived',
      title: 'Раунд 1: AI пришел на вашу работу',
      desc: 'Теперь типовые задачи выполняются быстрее x2. Выберите, что будете делать:',
      options: [
        {
          text: 'Проигнорирую изменения',
          quote: 'Куда они без меня денутся',
          effect: { exp: 2, adap: -1, res: 0 }
        },
        {
          text: 'Освою AI-инструменты',
          quote: 'Ща мы к тебе подберем ключик, машина!',
          effect: { exp: 0, adap: 3, res: -1 }
        },
        {
          text: 'Взять более сложные задачи',
          quote: 'Гора Эверест на фоне меня — это фигня!',
          effect: { exp: 3, adap: 0, res: -1 }
        },
        {
          text: 'Стать наставником команды',
          quote: 'Как здорово, что все мы здесь сегодня собрались',
          effect: { exp: 0, adap: -1, res: 3 }
        }
      ]
    },
    {
      id: 'budget-cut',
      title: 'Раунд 2: Компания сокращает бюджет',
      desc: 'Денег стало меньше. Корпоративов не будет. Теперь надо доказывать свою ценность. Что будете делать?',
      options: [
        {
          text: 'Работать дешевле и быстрее',
          quote: 'Ладно, о повышении забуду — теперь бы удержаться бы',
          effect: { exp: -1, adap: 3, res: 0 }
        },
        {
          text: 'Доказывать бизнес-ценность',
          quote: 'Ведь мы этого достойны!',
          effect: { exp: 3, adap: 0, res: -1 }
        },
        {
          text: 'Расширить зону ответственности',
          quote: 'За базар отвечаем',
          effect: { exp: 0, adap: -1, res: 3 }
        },
        {
          text: 'Сохранить узкую специализацию',
          quote: 'Я уникальный спец на рынке',
          effect: { exp: 2, adap: -1, res: 0 }
        }
      ]
    },
    {
      id: 'new-demands',
      title: 'Раунд 3: Новые требования в работе',
      desc: 'Нужны не отдельные специалисты, а люди для комплексных задач.',
      options: [
        {
          text: 'Стать мультиспецом (T-shaped)',
          quote: 'Могу даже на машинке вышивать!',
          effect: { exp: 2, adap: -1, res: 0 }
        },
        {
          text: 'Углубить экспертизу',
          quote: 'Эксперт Профиевич Специалистов на связи',
          effect: { exp: 3, adap: -1, res: 0 }
        },
        {
          text: 'Перейти в управление',
          quote: 'Дайте руль',
          effect: { exp: -1, adap: 0, res: 2 }
        },
        {
          text: 'Стать экспертом по AI',
          quote: 'Не можешь бороться — возглавь',
          effect: { exp: 0, adap: 2, res: -1 }
        }
      ]
    }
  ];

  var VERDICTS = [
    { upTo: 3, text: 'Потенциал для прокачки скилла' },
    { upTo: 7, text: 'Крепкий середняк, но через год пересмотрите ситуацию' },
    { upTo: 10, text: 'Скилл прокачан как бицепс у Шварценеггера' }
  ];

  return deepFreeze({
    ROLES: ROLES,
    ROUNDS: ROUNDS,
    VERDICTS: VERDICTS
  });
});
