/**
 * Слой интерфейса: рендер, события, фокус, доступность.
 * Игровые правила живут в GameLogic, здесь только их вызовы.
 */
(function (global) {
    'use strict';

    if (typeof document === 'undefined') {
        return; // в Node файл не исполняется, нужен только node --check
    }

    var data = global.GameData;
    var logic = global.GameLogic;

    if (!data || !logic) {
        document.addEventListener('DOMContentLoaded', function () {
            var main = document.querySelector('.app');
            if (main) {
                main.textContent = 'Не удалось загрузить игру: не подключены js/data.js и js/logic.js.';
            }
        });
        return;
    }

    var KEYS = logic.KEYS;
    var FULL_LABELS = logic.LABELS;
    var OPTION_COLORS = ['c-gray', 'c-blue', 'c-cyan', 'c-pink'];
    var REVEAL_DURATION = 450;
    var FLASH_DURATION = 700;

    var state = null;
    var selectedRoleId = null;
    var revealing = false;
    var animationFrame = null;
    var flashTimers = {};

    var screens = {};

    function byId(id) {
        return document.getElementById(id);
    }

    function signed(value) {
        if (value > 0) {
            return '+' + value;
        }
        if (value < 0) {
            return '\u2212' + Math.abs(value);
        }
        return '0';
    }

    function prefersReducedMotion() {
        return typeof global.matchMedia === 'function' &&
            global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function stopAnimation() {
        if (animationFrame !== null) {
            global.cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }
    }

    function animateStats(before, after) {
        stopAnimation();

        if (prefersReducedMotion()) {
            KEYS.forEach(function (key) {
                var element = byId('current-' + key);
                if (element) {
                    element.textContent = String(after[key]);
                }
            });
            return;
        }

        var started = null;

        function step(now) {
            if (started === null) {
                started = now;
            }
            var progress = Math.min(1, (now - started) / REVEAL_DURATION);

            KEYS.forEach(function (key) {
                var element = byId('current-' + key);
                if (element) {
                    var value = before[key] + (after[key] - before[key]) * progress;
                    element.textContent = String(Math.round(value));
                }
            });

            if (progress < 1) {
                animationFrame = global.requestAnimationFrame(step);
            } else {
                animationFrame = null;
                KEYS.forEach(function (key) {
                    var element = byId('current-' + key);
                    if (element) {
                        element.textContent = String(after[key]);
                    }
                });
            }
        }

        animationFrame = global.requestAnimationFrame(step);
    }

    function flashStat(key, delta) {
        var cell = byId('stat-' + key);
        if (!cell) {
            return;
        }
        if (flashTimers[key]) {
            global.clearTimeout(flashTimers[key]);
        }

        cell.classList.remove('is-up', 'is-down', 'is-flat');
        if (delta > 0) {
            cell.classList.add('is-up');
        } else if (delta < 0) {
            cell.classList.add('is-down');
        } else {
            cell.classList.add('is-flat');
        }

        flashTimers[key] = global.setTimeout(function () {
            cell.classList.remove('is-up', 'is-down', 'is-flat');
            flashTimers[key] = null;
        }, FLASH_DURATION);
    }

    function bandClass(band) {
        if (band === 'low') {
            return 'is-low';
        }
        if (band === 'mid') {
            return 'is-mid';
        }
        return 'is-high';
    }

    function showScreen(screenId, focusId) {
        var target = screens[screenId];
        if (!target) {
            return;
        }
        Object.keys(screens).forEach(function (key) {
            screens[key].hidden = key !== screenId;
        });
        var focusTarget = byId(focusId || screenId);
        if (focusTarget) {
            if (!focusTarget.hasAttribute('tabindex')) {
                focusTarget.setAttribute('tabindex', '-1');
            }
            focusTarget.focus();
        }
    }

    /* Экран 1: роли */

    function renderRoles() {
        var list = byId('roles-list');
        list.textContent = '';

        data.ROLES.forEach(function (role) {
            var item = document.createElement('li');

            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'role-btn';
            button.setAttribute('aria-pressed', 'false');
            button.dataset.roleId = role.id;

            var name = document.createElement('strong');
            name.textContent = role.name;

            var desc = document.createElement('span');
            desc.textContent = role.desc;

            button.appendChild(name);
            button.appendChild(desc);
            button.addEventListener('click', function () {
                selectRole(role.id);
            });

            item.appendChild(button);
            list.appendChild(item);
        });
    }

    function selectRole(roleId) {
        selectedRoleId = roleId;
        var role = logic.getRole(roleId);

        Array.prototype.forEach.call(document.querySelectorAll('.role-btn'), function (button) {
            button.setAttribute('aria-pressed', String(button.dataset.roleId === roleId));
        });

        byId('btn-to-intro').disabled = false;
        byId('role-status').textContent = 'Выбрана роль: ' + (role ? role.name : '');
    }

    function resetRoleSelection() {
        selectedRoleId = null;
        Array.prototype.forEach.call(document.querySelectorAll('.role-btn'), function (button) {
            button.setAttribute('aria-pressed', 'false');
        });
        byId('btn-to-intro').disabled = true;
        byId('role-status').textContent = 'Роль не выбрана';
    }

    /* Экран 2: стартовые ресурсы */

    function showIntro() {
        if (!selectedRoleId) {
            return;
        }
        var role = logic.getRole(selectedRoleId);
        var preview = logic.createGame(selectedRoleId);

        byId('intro-desc').textContent = role.name + ': ' + role.strength;
        KEYS.forEach(function (key) {
            byId('start-' + key).textContent = String(preview[key]);
        });
        showScreen('screen-intro', 'intro-title');
    }

    /* Экран 3: раунд */

    function renderRound() {
        revealing = false;
        stopAnimation();

        var round = logic.ROUNDS[state.round];
        var role = logic.getRole(state.roleId);

        byId('round-title').textContent = round.title + ' · ' + role.name;
        byId('round-desc').textContent = round.desc;
        KEYS.forEach(function (key) {
            byId('current-' + key).textContent = String(state[key]);
            var cell = byId('stat-' + key);
            if (cell) {
                cell.classList.remove('is-up', 'is-down', 'is-flat');
            }
        });

        byId('round-progress-label').textContent = 'Раунд ' + (state.round + 1) + ' из ' + logic.ROUNDS.length;
        var progress = byId('round-progress');
        progress.max = logic.ROUNDS.length;
        progress.value = state.round + 1;

        byId('choice-status').textContent = 'Выберите вариант.';
        byId('reveal').hidden = true;
        byId('options-container').hidden = false;

        var container = byId('options-container');
        container.textContent = '';

        round.options.forEach(function (option, index) {
            var card = document.createElement('button');
            card.type = 'button';
            card.className = 'option-card ' + OPTION_COLORS[index % OPTION_COLORS.length];
            card.dataset.index = String(index);

            var head = document.createElement('span');

            var text = document.createElement('span');
            text.className = 'option-card__text';
            text.textContent = option.text;

            var quote = document.createElement('span');
            quote.className = 'option-card__quote';
            quote.textContent = '\u00AB' + option.quote + '\u00BB';

            head.appendChild(text);
            head.appendChild(quote);

            card.appendChild(head);
            card.addEventListener('click', function () {
                makeChoice(index);
            });

            container.appendChild(card);
        });

        showScreen('screen-round', 'round-title');
    }

    function describeApplied(applied, effect) {
        var parts = [];
        KEYS.forEach(function (key) {
            var delta = applied[key];
            var raw = effect[key] || 0;
            if (delta !== 0 || raw !== 0) {
                var text = FULL_LABELS[key].toLowerCase() + ' ' + signed(delta);
                if (raw !== 0 && delta !== raw) {
                    if (delta === 0) {
                        text += raw > 0 ? ' (уже на максимуме)' : ' (уже на минимуме)';
                    } else {
                        text += raw > 0 ? ' (максимум)' : ' (минимум)';
                    }
                }
                parts.push(text);
            }
        });
        return parts;
    }

    function makeChoice(optionIndex) {
        if (revealing || !state || state.finished) {
            return;
        }

        var round = logic.ROUNDS[state.round];
        var option = round.options[optionIndex];
        if (!option) {
            return;
        }

        revealing = true;
        var before = state;
        var after = logic.applyChoice(before, optionIndex);
        var applied = logic.diffStates(before, after);
        state = after;

        Array.prototype.forEach.call(document.querySelectorAll('.option-card'), function (card) {
            card.disabled = true;
        });

        animateStats(before, after);
        KEYS.forEach(function (key) {
            flashStat(key, applied[key]);
        });

        var changes = describeApplied(applied, option.effect);
        byId('reveal-title').textContent = 'Вы выбрали: ' + option.text;
        byId('reveal-quote').textContent = '\u00AB' + option.quote + '\u00BB';
        byId('reveal-deltas').textContent = changes.length
            ? changes.join(', ')
            : 'Показатели не изменились.';
        byId('choice-status').textContent = changes.length
            ? 'Принято: ' + changes.join(', ') + '.'
            : 'Принято: без изменений.';
        byId('btn-next').textContent = state.finished ? 'К итогам' : 'Следующий раунд';
        byId('reveal').hidden = false;
        byId('options-container').hidden = true;
        byId('reveal-title').focus();
    }

    function nextStep() {
        if (!state) {
            return;
        }
        if (state.finished) {
            showResults(state);
            return;
        }
        renderRound();
    }

    /* Экран 4: итоги */

    function renderOutcome(after) {
        var container = byId('outcome-container');
        container.textContent = '';

        var outcome = logic.getConclusion(after);

        var conclusion = document.createElement('section');
        conclusion.className = 'outcome__block';

        var conclusionTitle = document.createElement('h2');
        conclusionTitle.className = 'outcome__title';
        conclusionTitle.textContent = 'Ваш вывод';

        var conclusionText = document.createElement('p');
        conclusionText.className = 'outcome__text';
        conclusionText.textContent = outcome.text;

        var stats = document.createElement('p');
        stats.className = 'outcome__stats';
        if (outcome.weak) {
            stats.textContent = 'Сильная сторона: ' + outcome.strong.label + ' ' +
                outcome.strong.value + ' / ' + logic.MAX_STAT +
                '. Зона роста: ' + outcome.weak.label + ' ' +
                outcome.weak.value + ' / ' + logic.MAX_STAT + '.';
        } else {
            stats.textContent = 'Профиль ровный: ' + outcome.strong.label + ' ' +
                outcome.strong.value + ' / ' + logic.MAX_STAT + ' по всем навыкам.';
        }

        conclusion.appendChild(conclusionTitle);
        conclusion.appendChild(conclusionText);
        conclusion.appendChild(stats);
        container.appendChild(conclusion);

        if (outcome.support && outcome.links.length) {
            var support = document.createElement('section');
            support.className = 'outcome__block outcome__block--support';

            var supportTitle = document.createElement('h2');
            supportTitle.className = 'outcome__title';
            supportTitle.textContent = 'Что подтянуть';

            var supportText = document.createElement('p');
            supportText.className = 'outcome__text';
            supportText.textContent = outcome.weak
                ? 'Слабый навык — ' + outcome.weak.label.toLowerCase() + '. Начните с бесплатных материалов:'
                : 'Пока все навыки на базовом уровне. Начните с бесплатных материалов:';

            var link = document.createElement('a');
            link.className = 'support__link';
            link.href = outcome.links[0].url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = outcome.links[0].title;

            var sr = document.createElement('span');
            sr.className = 'sr-only';
            sr.textContent = ' (откроется в новой вкладке)';
            link.appendChild(sr);

            var note = document.createElement('p');
            note.className = 'outcome__note';
            note.textContent = outcome.links[0].note + ' Не реклама.';

            support.appendChild(supportTitle);
            support.appendChild(supportText);
            support.appendChild(link);
            support.appendChild(note);
            container.appendChild(support);
        }

        var meme = document.createElement('section');
        meme.className = 'outcome__block outcome__block--meme';

        var memeTitle = document.createElement('h2');
        memeTitle.className = 'outcome__title';
        memeTitle.textContent = 'Корпоративная мудрость';

        var memeText = document.createElement('p');
        memeText.className = 'outcome__text';
        memeText.textContent = logic.getMeme(after);

        meme.appendChild(memeTitle);
        meme.appendChild(memeText);
        container.appendChild(meme);
    }

    function showResults(after) {
        revealing = false;
        stopAnimation();

        var container = byId('results-container');
        container.textContent = '';

        var role = logic.getRole(after.roleId);
        byId('end-desc').textContent = 'Роль: ' + role.name + '. Вы прошли все ' + logic.ROUNDS.length + ' раунда.';

        renderOutcome(after);

        logic.getResults(after).forEach(function (result) {
            var block = document.createElement('div');
            block.className = 'result';

            var label = document.createElement('p');
            label.className = 'result__label';
            label.textContent = result.label;

            var score = document.createElement('p');
            score.className = 'result__score';
            score.textContent = result.value + ' / ' + logic.MAX_STAT + ' ';

            var delta = document.createElement('span');
            delta.className = 'result__delta ' + (result.delta > 0 ? 'result__delta--up' : result.delta < 0 ? 'result__delta--down' : '');
            delta.textContent = '(' + signed(result.delta) + ' за игру)';
            score.appendChild(delta);

            var bar = document.createElement('progress');
            bar.className = 'result__bar ' + bandClass(result.band);
            bar.max = logic.MAX_STAT;
            bar.value = result.value;
            bar.setAttribute('aria-label', result.label + ': ' + result.value + ' из ' + logic.MAX_STAT);

            var verdict = document.createElement('p');
            verdict.className = 'result__verdict';
            verdict.textContent = result.verdict;

            block.appendChild(label);
            block.appendChild(score);
            block.appendChild(bar);
            block.appendChild(verdict);
            container.appendChild(block);
        });

        showScreen('screen-end', 'end-title');
    }

    /* Сценарии */

    function startGame() {
        if (!selectedRoleId) {
            return;
        }
        state = logic.createGame(selectedRoleId);
        renderRound();
    }

    function restart() {
        state = null;
        revealing = false;
        stopAnimation();
        resetRoleSelection();
        showScreen('screen-start', 'screen-title');
    }

    function bind() {
        byId('btn-to-intro').addEventListener('click', showIntro);
        byId('btn-back').addEventListener('click', function () {
            resetRoleSelection();
            showScreen('screen-start', 'screen-title');
        });
        byId('btn-start').addEventListener('click', startGame);
        byId('btn-next').addEventListener('click', nextStep);
        byId('btn-restart').addEventListener('click', restart);
        byId('btn-other-role').addEventListener('click', restart);
    }

    function init() {
        screens['screen-start'] = byId('screen-start');
        screens['screen-intro'] = byId('screen-intro');
        screens['screen-round'] = byId('screen-round');
        screens['screen-end'] = byId('screen-end');

        renderRoles();
        bind();
        showScreen('screen-start', 'screen-title');
    }

    global.GameUI = { start: init };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
