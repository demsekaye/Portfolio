// Practice games for the Nursing page. The questions come from Supabase, and
// each one lists the highlighted notes that it covers.
window.nursingGames = (function () {
  const GAMES = [
    ['match', 'Match Up', 'Drag each card to its match.', '🧩'],
    ['first', 'What Comes First?', 'Choose the priority.', '🚨'],
    ['sort', 'Sort It', 'Drag each card to the right group.', '🗂️'],
    ['values', 'Low, Normal, or High?', 'Beat the 60-second clock. It pauses while you read.', '⏱️'],
  ];
  const PAIRS = 5;
  const QUESTIONS = 8;
  const CARDS = 10;
  const SECONDS = 60;
  const STORE = 'nursing-practiced';

  let ui = null;
  let area = null;
  let timer = null;

  function shuffle(list) {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  /* What was answered correctly is remembered on this device, so each round
     starts with what has been practiced least. */

  let practiced = {};
  try {
    practiced = JSON.parse(localStorage.getItem(STORE)) || {};
  } catch { /* Private windows can refuse storage. The games still work. */ }

  const keyOf = (set, item) => `${set}|${item.a}`;

  function remember(set, item) {
    const key = keyOf(set, item);
    practiced[key] = (practiced[key] || 0) + 1;
    try {
      localStorage.setItem(STORE, JSON.stringify(practiced));
    } catch { /* Same as above. */ }
  }

  function pick(set, items, count) {
    const times = (item) => practiced[keyOf(set, item)] || 0;
    return shuffle(items).sort((a, b) => times(a) - times(b)).slice(0, count);
  }

  function countDone(set, items) {
    return items.filter((item) => practiced[keyOf(set, item)]).length;
  }

  function highlightProgress() {
    const all = new Set();
    const done = new Set();
    const add = (set, items) => items.forEach((item) => item.h.forEach((id) => {
      all.add(id);
      if (practiced[keyOf(set, item)]) done.add(id);
    }));
    [...ui.data.match, ...ui.data.sort].forEach((set) => add(set.title, set.items));
    add('first', ui.data.first);
    add('values', ui.data.values);
    const text = `${done.size} of ${all.size} highlighted notes practiced`;
    return ui.el('div', { className: 'progress' }, ui.el('span', { textContent: text }),
      ui.el('progress', { max: all.size, value: done.size, ariaLabel: text }));
  }

  function stopTimer() {
    clearInterval(timer);
    timer = null;
  }

  // Shows the next screen of a game and moves the keyboard to it.
  function screen(...nodes) {
    area.replaceChildren(...nodes.filter(Boolean));
    area.focus({ preventScroll: true });
    // On a phone, a long round starts at the top of the screen.
    if (area.getBoundingClientRect().bottom > window.innerHeight) area.scrollIntoView();
  }

  function shake(...nodes) {
    nodes.forEach((node) => {
      node.classList.remove('shake');
      // Reading the size lets the same shake play again.
      void node.offsetWidth;
      node.classList.add('shake');
    });
  }

  // Lets a card be dragged onto one of the targets, by mouse or finger.
  // Every card also works by tapping or with the keyboard.
  function draggable(node, targets, drop) {
    let from = null;
    let moved = false;
    let over = null;

    function end() {
      from = null;
      node.classList.remove('dragging');
      node.style.translate = '';
      over?.classList.remove('over');
    }

    node.classList.add('draggable');
    node.addEventListener('pointerdown', (event) => {
      if (event.button || node.disabled || node.classList.contains('done')) return;
      from = { x: event.clientX, y: event.clientY + window.scrollY };
      moved = false;
      over = null;
      const box = node.getBoundingClientRect();
      node.style.transformOrigin = `${event.clientX - box.left}px ${event.clientY - box.top}px`;
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener('pointermove', (event) => {
      if (!from) return;
      const x = event.clientX - from.x;
      // Near the top or bottom edge, the page scrolls along with the card.
      if (moved && event.clientY > window.innerHeight - 50) window.scrollBy(0, 14);
      if (moved && event.clientY < 50) window.scrollBy(0, -14);
      const y = event.clientY + window.scrollY - from.y;
      if (!moved && Math.hypot(x, y) < 6) return;
      moved = true;
      node.classList.add('dragging');
      node.style.translate = `${x}px ${y}px`;
      over?.classList.remove('over');
      over = targets().find((target) => {
        const box = target.getBoundingClientRect();
        return event.clientX >= box.left && event.clientX <= box.right
          && event.clientY >= box.top && event.clientY <= box.bottom;
      });
      over?.classList.add('over');
    });
    node.addEventListener('pointerup', () => {
      if (!from) return;
      end();
      if (moved && over) drop(over);
      // The click that follows a drag is not a tap.
      setTimeout(() => { moved = false; }, 0);
    });
    node.addEventListener('pointercancel', () => {
      end();
      moved = false;
    });
    node.addEventListener('click', (event) => {
      if (moved) event.stopImmediatePropagation();
    }, true);
  }

  // Opens in a new tab, so the round is still there afterward.
  function reviewLink(name) {
    const topic = ui.findTopic(name);
    return topic ? ui.el('a', { href: ui.topicLink(topic), target: '_blank', textContent: `Review: ${topic.title}` }) : null;
  }

  // The end of a round. `missed` holds [question, answer, topic].
  function results(title, missed, again, change) {
    stopTimer();
    screen(ui.picture(missed.length ? '🌷' : '🎉'), ui.el('h2', { textContent: title }),
      ui.el('div', { className: 'actions' }, ui.button('Play again', 'button', again),
        change ? ui.button('Choose another set', 'button quiet', change) : null),
      missed.length ? ui.el('h3', { textContent: 'Look at these again' }) : ui.el('p', { textContent: 'Nothing missed. Well done!' }),
      missed.length ? ui.el('ul', { className: 'missed' }, ...missed.map(([question, answer, topic]) =>
        ui.el('li', {}, ui.el('strong', { textContent: question }), ui.el('div', { textContent: answer }), reviewLink(topic)))) : null);
  }

  function chooseSet(sets, play) {
    screen(ui.el('div', { className: 'choices sets' }, ...sets.map((set) => {
      const node = ui.button(set.title, 'choice', () => play(set));
      node.append(ui.el('span', { className: 'count', textContent: `${countDone(set.title, set.items)} of ${set.items.length} practiced` }));
      return node;
    })));
  }

  // Marks the right and wrong choices, in words as well as color.
  function mark(node, right) {
    node.classList.add(right ? 'right' : 'wrong');
    node.append(ui.el('span', { className: 'verdict', textContent: right ? '✓ Correct' : '✗ Not this one' }));
  }

  function feedback(right, why, topic, nextText, next) {
    const go = ui.button(nextText, 'button', next);
    const box = ui.el('div', { className: `feedback ${right ? 'good' : 'bad'}` },
      ui.el('p', { role: 'status' }, ui.el('strong', { textContent: right ? 'Correct! ' : 'Not quite. ' }), why),
      right ? null : ui.el('p', {}, reviewLink(topic) || ''), go);
    area.append(box);
    go.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest' });
  }

  // Some pairs could trade answers, so they never share a board.
  function pickPairs(set) {
    const chosen = [];
    for (const item of pick(set.title, set.items, set.items.length)) {
      const clash = (set.apart || []).some((names) => names.includes(item.a)
        && chosen.some((other) => names.includes(other.a)));
      if (!clash) chosen.push(item);
      if (chosen.length === PAIRS) break;
    }
    return chosen;
  }

  function playMatch(set) {
    const pairs = pickPairs(set);
    const missed = new Set();
    let picked = null;
    let left = pairs.length;
    const status = ui.el('div', { className: 'match-status', role: 'status' }, 'Drag a pink card onto its match, or tap one and then the other.');
    const matched = ui.el('ul', { className: 'matched' });
    const tiles = new Map();

    function unpick() {
      picked?.setAttribute('aria-pressed', 'false');
      picked = null;
    }

    function join(first, second) {
      unpick();
      const [card, target] = tiles.get(first).side ? [second, first] : [first, second];
      const pair = tiles.get(card).pair;
      if (tiles.get(target).pair !== pair) {
        missed.add(pair);
        status.className = 'match-status bad';
        status.textContent = `"${pair.a}" and "${tiles.get(target).pair.b}" do not go together. Try again.`;
        [card, target].forEach((node) => node.classList.add('wrong'));
        shake(card, target);
        setTimeout(() => [card, target].forEach((node) => node.classList.remove('wrong')), 900);
        return;
      }
      if (!missed.has(pair)) remember(set.title, pair);
      left -= 1;
      [card, target].forEach((node) => {
        node.classList.add('right', 'done');
        node.disabled = true;
      });
      const explained = [ui.el('strong', { textContent: `✓ ${pair.a}: ${pair.b}` }), pair.why];
      status.className = 'match-status good';
      status.replaceChildren(...explained);
      if (left) {
        [...tiles.keys()].find((node) => !node.disabled).focus({ preventScroll: true });
        return;
      }
      const done = ui.button('See results', 'button', () => {
        const right = pairs.length - missed.size;
        results(`${right} of ${pairs.length} matched on the first try`,
          [...missed].map((item) => [item.a, `${item.b}. ${item.why}`, item.topic]),
          () => playMatch(set), () => chooseSet(ui.data.match, playMatch));
      });
      matched.append(...pairs.filter((item) => item !== pair).map((item) =>
        ui.el('li', {}, ui.el('strong', { textContent: `✓ ${item.a}: ${item.b}` }), item.why)));
      matched.before(ui.el('div', { className: 'actions' }, done));
      done.focus({ preventScroll: true });
    }

    function tile(pair, side) {
      const node = ui.button(side ? pair.b : pair.a, `choice ${side ? 'target' : ''}`, () => {
        if (picked && tiles.get(picked).side !== side) {
          join(picked, node);
          return;
        }
        const same = picked === node;
        unpick();
        if (same) return;
        picked = node;
        node.setAttribute('aria-pressed', 'true');
      });
      node.setAttribute('aria-pressed', 'false');
      tiles.set(node, { pair, side });
      if (!side) {
        draggable(node, () => [...tiles.keys()].filter((other) => tiles.get(other).side && !other.disabled),
          (target) => join(node, target));
      }
      return node;
    }

    screen(ui.el('h2', { textContent: set.title }), status,
      ui.el('div', { className: 'match-board' },
        ui.el('div', { className: 'choices' }, ...shuffle(pairs).map((pair) => tile(pair, 0))),
        ui.el('div', { className: 'choices' }, ...shuffle(pairs).map((pair) => tile(pair, 1)))),
      matched);
  }

  // One card at a time with a few choices: used by two of the games.
  // Each question is { item, options, answer }. With `drag`, the card can be
  // dragged onto a choice.
  function playQuestions(set, title, questions, drag, again, change) {
    const missed = [];
    let at = 0;

    function ask() {
      const { item, options, answer } = questions[at];
      const card = ui.el('div', { className: 'big-card question' }, item.a);
      const choices = options.map((text) => ui.button(text, 'choice', () => choose(text)));

      function choose(text) {
        const right = text === answer;
        card.classList.add('done');
        choices.forEach((choice, i) => {
          choice.disabled = true;
          if (options[i] === answer) mark(choice, true);
          else if (options[i] === text) {
            mark(choice, false);
            shake(card, choice);
          }
        });
        if (right) remember(set, item);
        else missed.push([item.a, `${answer}. ${item.why}`, item.topic]);
        at += 1;
        const last = at === questions.length;
        feedback(right, item.why, item.topic, last ? 'See results' : 'Next', () => {
          if (last) results(`${questions.length - missed.length} of ${questions.length} correct`, missed, again, change);
          else ask();
        });
      }

      if (drag) draggable(card, () => choices, (target) => target.click());
      screen(title ? ui.el('h2', { textContent: title }) : null,
        ui.el('p', { className: 'quiet-text', textContent: `${at + 1} of ${questions.length}${drag && !at ? ' · Drag the card, or tap a group' : ''}` }),
        card, ui.el('div', { className: `choices ${drag ? 'groups' : ''}` }, ...choices));
    }

    ask();
  }

  function playFirst() {
    playQuestions('first', '', pick('first', ui.data.first, QUESTIONS).map((item) => (
      { item, options: shuffle(item.options), answer: item.options[0] })), false, playFirst);
  }

  function playSort(set) {
    playQuestions(set.title, set.title, shuffle(pick(set.title, set.items, CARDS)).map((item) => (
      { item, options: set.groups, answer: set.groups[item.g] })), true,
    () => playSort(set), () => chooseSet(ui.data.sort, playSort));
  }

  // Picks low, normal or high first, then a value that fits it.
  function makeValue(item) {
    const { unit, low, high, min, max, step } = item;
    const kinds = ['Normal'];
    if (low !== null) kinds.push('Low');
    if (high !== null) kinds.push('High');
    const answer = kinds[Math.floor(Math.random() * kinds.length)];
    const units = (value) => Math.round(value / step);
    let from = units(low ?? min);
    let to = units(high ?? max);
    if (answer === 'Low') [from, to] = [units(min), units(low) - 1];
    if (answer === 'High') [from, to] = [units(high) + 1, units(max)];
    const digits = (String(step).split('.')[1] || '').length;
    const show = (value) => value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    const withUnit = (text) => (/^[/%°]/.test(unit) || !unit ? text + unit : `${text} ${unit}`);
    const value = (from + Math.floor(Math.random() * (to - from + 1))) * step;
    let range = `${show(low ?? min)} to ${withUnit(show(high ?? max))}`;
    if (low === null) range = `less than ${withUnit(show(high + step))}`;
    const meaning = { Low: item.ifLow, High: item.ifHigh, Normal: '' }[answer];
    return { answer, shown: withUnit(show(value)), why: `The expected range is ${range}. ${meaning}`.trim() };
  }

  function playValues() {
    const missed = [];
    let deck = [];
    let right = 0;
    let total = 0;
    let left = SECONDS;
    let paused = false;
    const clock = ui.el('span', {});
    const score = ui.el('span', {});

    function update() {
      clock.textContent = `${left} seconds left`;
      score.textContent = `${right} correct`;
    }

    function finish() {
      results(total ? `${right} of ${total} correct` : 'Time is up', missed, playValues);
    }

    function ask() {
      paused = false;
      if (!deck.length) deck = pick('values', ui.data.values, ui.data.values.length).reverse();
      const item = deck.pop();
      const value = makeValue(item);
      const names = ['Low', 'Normal', 'High'];
      const card = ui.el('div', { className: 'big-card value' }, ui.el('span', { textContent: item.a }), ui.el('strong', { textContent: value.shown }));
      const choices = names.map((name) => ui.button(name, 'choice', () => {
        const correct = name === value.answer;
        // The clock waits while the explanation is on the screen.
        paused = true;
        total += 1;
        if (correct) {
          right += 1;
          remember('values', item);
        } else {
          missed.push([`${item.a}: ${value.shown}`, `${value.answer}. ${value.why}`, item.topic]);
        }
        update();
        choices.forEach((choice, i) => {
          choice.disabled = true;
          if (names[i] === value.answer) mark(choice, true);
          else if (names[i] === name) {
            mark(choice, false);
            shake(card, choice);
          }
        });
        feedback(correct, value.why, item.topic, 'Next', ask);
      }));
      screen(ui.el('p', { className: 'quiet-text score' }, clock, score), card,
        ui.el('div', { className: 'choices groups' }, ...choices));
    }

    update();
    ask();
    stopTimer();
    timer = setInterval(() => {
      if (paused || document.hidden) return;
      left -= 1;
      update();
      if (left <= 0) finish();
    }, 1000);
  }

  const START = {
    match: () => chooseSet(ui.data.match, playMatch),
    first: () => screen(ui.button('Start', 'button', playFirst)),
    sort: () => chooseSet(ui.data.sort, playSort),
    values: () => screen(ui.button('Start', 'button', playValues)),
  };

  return {
    // Returns what to show for "#/games" or one game, and how to leave it.
    open(name, tools) {
      ui = tools;
      stopTimer();
      const game = GAMES.find(([id]) => id === name);
      if (!game) {
        return {
          nodes: [ui.crumbs(['Nursing', '#/']), ui.heading('Games'), highlightProgress(),
            ui.el('ul', { className: 'cards' }, ...GAMES.map(([id, title, text, emoji]) =>
              ui.el('li', {}, ui.el('a', { className: 'card game-card', href: `#/games/${id}` },
                ui.picture(emoji), ui.el('strong', { textContent: title }), ui.el('span', { textContent: text })))))],
          leave: stopTimer,
        };
      }
      area = ui.el('div', { className: 'game', tabIndex: -1 });
      START[name]();
      return {
        nodes: [ui.crumbs(['Nursing', '#/'], ['Games', '#/games']), ui.heading(game[1]),
          ui.el('p', { className: 'quiet-text', textContent: game[2] }), area],
        leave: stopTimer,
      };
    },
  };
})();
