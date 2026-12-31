// Practice games for the Nursing page. The questions come from Supabase.
window.nursingGames = (function () {
  const GAMES = [
    ['match', 'Match Up', 'Pair each medication or condition with its key fact.'],
    ['first', 'What Comes First?', 'Read the situation and choose the priority.'],
    ['sort', 'Sort It', 'Put each card in the right group.'],
    ['values', 'Low, Normal, or High?', 'Judge as many values as you can in 60 seconds.'],
  ];
  const PAIRS = 6;
  const QUESTIONS = 8;
  const CARDS = 10;
  const SECONDS = 60;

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

  function stopTimer() {
    clearInterval(timer);
    timer = null;
  }

  // Shows the next screen of a game and moves the keyboard to it.
  function screen(...nodes) {
    area.replaceChildren(...nodes.filter(Boolean));
    area.focus({ preventScroll: true });
  }

  // Opens in a new tab, so the round is still there afterward.
  function reviewLink(name) {
    const topic = ui.findTopic(name);
    return topic ? ui.el('a', { href: ui.topicLink(topic), target: '_blank', textContent: `Review: ${topic.title}` }) : null;
  }

  // The end of a round. `missed` holds [question, answer, topic].
  function results(title, missed, again, change) {
    stopTimer();
    screen(ui.el('h2', { textContent: title }),
      missed.length ? ui.el('h3', { textContent: 'Look at these again' }) : ui.el('p', { textContent: 'Nothing missed. Well done!' }),
      missed.length ? ui.el('ul', { className: 'missed' }, ...missed.map(([question, answer, topic]) =>
        ui.el('li', {}, ui.el('strong', { textContent: question }), ui.el('div', { textContent: answer }), reviewLink(topic)))) : null,
      ui.el('div', { className: 'actions' }, ui.button('Play again', 'button', again),
        change ? ui.button('Choose another set', 'button quiet', change) : null));
  }

  function chooseSet(sets, play) {
    screen(ui.el('h2', { textContent: 'Choose a set' }),
      ui.el('div', { className: 'choices' }, ...sets.map((set) => ui.button(set[0], 'choice', () => play(set)))));
  }

  // Marks the right and wrong choices, in words as well as color.
  function mark(node, right) {
    node.classList.add(right ? 'right' : 'wrong');
    node.append(ui.el('span', { className: 'verdict', textContent: right ? '✓ Correct' : '✗ Not this one' }));
  }

  function feedback(right, why, topic, nextText, next) {
    const go = ui.button(nextText, 'button', next);
    const box = ui.el('div', { className: `feedback ${right ? 'good' : 'bad'}`, role: 'status' },
      ui.el('p', {}, ui.el('strong', { textContent: right ? 'Correct. ' : 'Not quite. ' }), why),
      right ? null : ui.el('p', {}, reviewLink(topic) || ''), go);
    area.append(box);
    go.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'nearest' });
  }

  function playMatch(set) {
    const [title, all] = set;
    const pairs = shuffle(all).slice(0, PAIRS);
    const missed = new Map();
    let picked = null;
    let left = pairs.length;
    let tries = 0;
    const status = ui.el('p', { className: 'quiet-text', role: 'status', textContent: 'Tap one from each side.' });

    function tile(pair, side) {
      const node = ui.button(pair[side], 'choice', () => {
        area.querySelectorAll('.wrong').forEach((other) => other.classList.remove('wrong'));
        if (!picked || picked.side === side) {
          const same = picked?.node === node;
          picked?.node.setAttribute('aria-pressed', 'false');
          picked = same ? null : { node, pair, side };
          node.setAttribute('aria-pressed', String(!same));
          return;
        }
        const other = picked;
        picked = null;
        other.node.setAttribute('aria-pressed', 'false');
        tries += 1;
        if (other.pair === pair) {
          [node, other.node].forEach((done) => { done.classList.add('right'); done.disabled = true; });
          left -= 1;
          status.textContent = `Correct: ${pair[0]} and ${pair[1]}. ${left} left.`;
          if (!left) finish();
          else area.querySelector('.choice:not(:disabled)').focus({ preventScroll: true });
          return;
        }
        [node, other.node].forEach((bad) => bad.classList.add('wrong'));
        const asked = side === 0 ? pair : other.pair;
        missed.set(asked, true);
        status.textContent = `${node.textContent} and ${other.node.textContent} do not go together. Try again.`;
      });
      node.setAttribute('aria-pressed', 'false');
      return node;
    }

    function finish() {
      results(`All ${pairs.length} pairs matched in ${tries} tries`,
        [...missed.keys()].map((pair) => [pair[0], pair[1], pair[2]]),
        () => playMatch(set), () => chooseSet(ui.data.match, playMatch));
    }

    screen(ui.el('h2', { textContent: title }), status,
      ui.el('div', { className: 'match-board' },
        ui.el('div', { className: 'choices' }, ...shuffle(pairs).map((pair) => tile(pair, 0))),
        ui.el('div', { className: 'choices' }, ...shuffle(pairs).map((pair) => tile(pair, 1)))));
  }

  // One card at a time with a few choices: used by two of the games.
  // Each question is { text, options, answer, why, topic, title }.
  function playQuestions(questions, className, again, change) {
    const missed = [];
    let at = 0;

    function ask() {
      const question = questions[at];
      const choices = question.options.map((text) => ui.button(text, 'choice', () => {
        const right = text === question.answer;
        choices.forEach((choice, i) => {
          choice.disabled = true;
          if (question.options[i] === question.answer) mark(choice, true);
          else if (question.options[i] === text) mark(choice, false);
        });
        if (!right) missed.push([question.text, `${question.answer}. ${question.why}`, question.topic]);
        at += 1;
        const last = at === questions.length;
        feedback(right, question.why, question.topic, last ? 'See results' : 'Next', () => {
          if (last) results(`${questions.length - missed.length} of ${questions.length} correct`, missed, again, change);
          else ask();
        });
      }));
      screen(question.title ? ui.el('h2', { textContent: question.title }) : null,
        ui.el('p', { className: 'quiet-text', textContent: `${at + 1} of ${questions.length}` }),
        ui.el('p', { className: 'question', textContent: question.text }),
        ui.el('div', { className: `choices ${className}` }, ...choices));
    }

    ask();
  }

  function playFirst() {
    playQuestions(shuffle(ui.data.first).slice(0, QUESTIONS).map(([text, options, why, topic]) => (
      { text, options: shuffle(options), answer: options[0], why, topic })), '', playFirst);
  }

  function playSort(set) {
    const [title, groups, cards] = set;
    playQuestions(shuffle(cards).slice(0, CARDS).map(([text, group, why, topic]) => (
      { title, text, options: groups, answer: groups[group], why, topic })), 'groups',
    () => playSort(set), () => chooseSet(ui.data.sort, playSort));
  }

  // Picks low, normal or high first, then a value that fits it.
  function makeValue([name, unit, low, high, min, max, step, topic]) {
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
    return { name, topic, answer, shown: withUnit(show(value)), range };
  }

  function playValues() {
    const missed = [];
    let deck = [];
    let right = 0;
    let total = 0;
    let left = SECONDS;
    let paused = false;
    const clock = ui.el('span', { className: 'clock' });
    const score = ui.el('span', {});

    function update() {
      clock.textContent = `${left} seconds left`;
      score.textContent = `${right} correct`;
    }

    function finish() {
      results(total ? `${right} of ${total} correct` : 'Time is up', missed, playValues);
    }

    function ask() {
      if (left <= 0) {
        finish();
        return;
      }
      paused = false;
      if (!deck.length) deck = shuffle(ui.data.values);
      const item = makeValue(deck.pop());
      const names = ['Low', 'Normal', 'High'];
      const choices = names.map((name) => ui.button(name, 'choice', () => {
        total += 1;
        if (name === item.answer) {
          right += 1;
          update();
          ask();
          return;
        }
        // The clock waits while the right answer is on the screen.
        paused = true;
        missed.push([`${item.name}: ${item.shown}`, `${item.answer}. Expected: ${item.range}.`, item.topic]);
        choices.forEach((choice, i) => {
          choice.disabled = true;
          if (names[i] === item.answer) mark(choice, true);
          else if (names[i] === name) mark(choice, false);
        });
        feedback(false, `Expected: ${item.range}. The clock is paused.`, item.topic, 'Next', ask);
      }));
      screen(ui.el('p', { className: 'quiet-text score' }, clock, score),
        ui.el('p', { className: 'question value' }, ui.el('span', { textContent: item.name }), ui.el('strong', { textContent: item.shown })),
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
      const game = GAMES.find(([id]) => id === name && ui.data[id]);
      if (!game) {
        return {
          nodes: [ui.crumbs(['Nursing', '#/']), ui.heading('Games'),
            ui.el('ul', { className: 'game-list' }, ...GAMES.filter(([id]) => ui.data[id]).map(([id, title, text]) =>
              ui.el('li', {}, ui.el('a', { className: 'med-box game-box', href: `#/games/${id}` },
                ui.el('strong', { textContent: title }), ui.el('span', { textContent: text })))))],
          leave: stopTimer,
        };
      }
      area = ui.el('div', { className: 'game', tabIndex: -1 });
      START[name]();
      return {
        nodes: [ui.crumbs(['Nursing', '#/'], ['Games', '#/games']), ui.heading(game[1]),
          ui.el('p', { textContent: game[2] }), area],
        leave: stopTimer,
      };
    },
  };
})();
