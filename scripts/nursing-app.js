// The Nursing page after logging in.
// Addresses: "#/" is the start, "#/notes" lists the categories,
// "#/notes/<category>" lists its topics, "#/notes/<category>/<topic>" opens
// one of them, "#/games" lists the games and "#/games/<game>" plays one.
// The notes and the game questions are private, so they come from Supabase.
window.nursingApp = (function () {
  const page = document.getElementById('nursing-page');
  let db = null;
  let userId = null;
  let topics = null;
  let games = null;
  // Changes whenever another page is shown, so slow answers can be ignored.
  let visit = 0;
  let leavePage = null;

  const PICTURES = {
    'Normal values': '📊',
    'Test strategies': '💡',
    Medications: '💊',
    Conditions: '🩺',
    Pediatrics: '🧸',
    'Maternal newborn': '👶',
    'Basic nursing care': '🧼',
  };

  // Builds an element. Text is always added as text, never as HTML.
  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter((child) => child !== null && child !== undefined));
    return node;
  }

  function button(text, className, onClick) {
    const node = el('button', { type: 'button', className, textContent: text });
    node.addEventListener('click', onClick);
    return node;
  }

  const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const topicLink = (topic) => `#/notes/${slug(topic.category)}/${topic.slug}`;
  const findTopic = (name) => topics.find((topic) => topic.slug === name);

  function heading(text) {
    return el('h1', { textContent: text, tabIndex: -1 });
  }

  // A small picture that only decorates, so screen readers skip it.
  function picture(emoji) {
    const node = el('span', { className: 'picture', textContent: emoji });
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  function crumbs(...links) {
    const nav = el('nav', { className: 'crumbs', ariaLabel: 'Back' });
    links.forEach(([text, href], i) => {
      nav.append(el('a', { href, textContent: i === links.length - 1 ? `← ${text}` : text }));
    });
    return nav;
  }

  /* Notes: each topic is a list of blocks, and text is a list of pieces that
     are plain or bold, italic, highlighted or a link. */

  function pieces(list) {
    return list.map((piece) => {
      if (typeof piece === 'string') return piece;
      if (piece.b) return el('strong', {}, ...pieces(piece.b));
      if (piece.i) return el('em', {}, ...pieces(piece.i));
      if (piece.m) return el('mark', {}, ...pieces(piece.m));
      if (piece.topic) {
        const topic = findTopic(piece.topic);
        return topic ? el('a', { href: topicLink(topic) }, ...pieces(piece.a)) : el('span', {}, ...pieces(piece.a));
      }
      if (piece.a && /^https:/.test(piece.href)) {
        return el('a', { href: piece.href, target: '_blank', rel: 'noopener' }, ...pieces(piece.a));
      }
      return '';
    });
  }

  function block(data) {
    if (data.t === 'p') return el('p', {}, ...pieces(data.x));
    if (data.t === 'table') {
      const head = el('tr', {}, ...data.head.map((text) => el('th', { scope: 'col', textContent: text })));
      const rows = data.rows.map((row) => el('tr', {}, ...row.map((cell, i) => {
        const node = el(i ? 'td' : 'th', {}, el('div', {}, ...pieces(cell)));
        if (!i) node.scope = 'row';
        // On a phone each row becomes a card, and this names the cell.
        node.dataset.label = data.head[i];
        node.classList.toggle('empty', !cell.length);
        return node;
      })));
      return el('div', { className: 'table-wrap' },
        el('table', { className: `columns-${data.head.length}` }, el('thead', {}, head), el('tbody', {}, ...rows)));
    }
    return el(data.t, {}, ...data.items.map((item) => el('li', { className: item.note ? 'outdated' : '' },
      ...pieces(item.x), ...(item.sub || []).map(block))));
  }

  function plain(data) {
    if (typeof data === 'string') return data;
    if (Array.isArray(data)) return data.map(plain).join('');
    if (data.t) {
      return [data.x, data.head?.join(' '), ...(data.rows || []).flat(),
        ...(data.items || []).flatMap((item) => [item.x, ...(item.sub || [])])]
        .filter(Boolean).map(plain).join(' ');
    }
    return plain(data.b || data.i || data.m || data.a || '');
  }

  function topicBox(topic, label) {
    const box = el('details', { className: 'topic', id: `topic-${topic.slug}` });
    box.append(el('summary', {}, el('span', { className: 'topic-title', textContent: topic.title }),
      label ? el('span', { className: 'topic-tag', textContent: label }) : null));
    // Filled in the first time it is opened.
    box.addEventListener('toggle', () => {
      if (box.open && box.childElementCount === 1) {
        box.append(el('div', { className: 'topic-body' }, ...topic.blocks.map(block)));
      }
    });
    return box;
  }

  function searchBox(results, rest) {
    const input = el('input', { type: 'search', placeholder: 'Search all notes', ariaLabel: 'Search all notes', autocomplete: 'off' });
    input.addEventListener('input', () => {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      rest.hidden = words.length > 0;
      results.hidden = !words.length;
      if (!words.length) return;
      const found = topics.filter((topic) => words.every((word) => topic.search.includes(word)));
      const inTitle = (topic) => words.every((word) => topic.title.toLowerCase().includes(word));
      found.sort((a, b) => inTitle(b) - inTitle(a));
      results.replaceChildren(
        el('p', { className: 'quiet-text', role: 'status', textContent: found.length === 1 ? '1 topic' : `${found.length} topics` }),
        ...found.map((topic) => topicBox(topic, topic.category)));
    });
    return input;
  }

  function notesHome() {
    const results = el('div', { hidden: true });
    const names = [...new Set(topics.map((topic) => topic.category))];
    const list = el('ul', { className: 'cards' }, ...names.map((name) => {
      const count = topics.filter((topic) => topic.category === name).length;
      return el('li', {}, el('a', { className: 'card', href: `#/notes/${slug(name)}` },
        picture(PICTURES[name] || '📖'),
        el('strong', { textContent: name }),
        el('span', { className: 'count', textContent: `${count} ${count === 1 ? 'topic' : 'topics'}` })));
    }));
    return [crumbs(['Nursing', '#/']), heading('Notes'), searchBox(results, list), results, list];
  }

  function category(name, openTopic) {
    const own = topics.filter((topic) => slug(topic.category) === name);
    if (!own.length) return null;
    const sections = [...new Set(own.map((topic) => topic.section))];
    const parts = sections.map((title) => el('section', { id: `section-${slug(title)}` },
      el('h2', { textContent: title, tabIndex: -1 }),
      ...own.filter((topic) => topic.section === title).map((topic) => topicBox(topic, topic.tag))));
    const jump = sections.length < 2 ? null : el('div', { className: 'jump' }, ...sections.map((title, i) =>
      button(title, 'chip', () => {
        parts[i].scrollIntoView();
        parts[i].querySelector('h2').focus({ preventScroll: true });
      })));
    const all = button('Open all', 'button quiet', () => {
      const boxes = [...page.querySelectorAll('.topic')];
      const open = boxes.some((box) => !box.open);
      boxes.forEach((box) => { box.open = open; });
      all.textContent = open ? 'Close all' : 'Open all';
    });
    return {
      nodes: [crumbs(['Nursing', '#/'], ['Notes', '#/notes']),
        heading(own[0].category), jump, el('div', { className: 'actions' }, all), ...parts],
      then() {
        const box = openTopic && document.getElementById(`topic-${openTopic}`);
        if (!box) return false;
        box.open = true;
        box.scrollIntoView();
        box.querySelector('summary').focus({ preventScroll: true });
        return true;
      },
    };
  }

  function startPage() {
    const card = (href, icon, text) => el('a', { className: 'card start-card', href },
      el('img', { src: `../icons/${icon}.svg`, alt: '' }), el('strong', { textContent: text }));
    return [el('div', { className: 'start' }, heading('Nursing'),
      el('div', { className: 'cards' }, card('#/notes', 'notes', 'Notes'), card('#/games', 'games', 'Games')))];
  }

  function show(nodes, then, moveFocus) {
    page.replaceChildren(...nodes.filter(Boolean));
    if (then?.()) return;
    window.scrollTo(0, 0);
    if (moveFocus) page.querySelector('h1')?.focus({ preventScroll: true });
  }

  async function fetchAll() {
    const [notes, questions] = await Promise.all([
      db.from('nursing_topics').select('slug, category, section, title, tag, blocks').order('position'),
      db.from('nursing_games').select('game, data'),
    ]);
    if (notes.error || questions.error) throw notes.error || questions.error;
    notes.data.forEach((topic) => {
      topic.search = `${topic.title} ${topic.tag} ${topic.section} ${plain(topic.blocks)}`.toLowerCase();
    });
    topics = notes.data;
    games = Object.fromEntries(questions.data.map((row) => [row.game, row.data]));
  }

  async function render(moveFocus) {
    if (!db) return;
    visit += 1;
    const current = visit;
    leavePage?.();
    leavePage = null;
    const [area, name, topic] = location.hash.replace(/^#\/?/, '').split('/');
    if (area !== 'notes' && area !== 'games') {
      show(startPage(), null, moveFocus);
      return;
    }
    if (!topics) {
      show([crumbs(['Nursing', '#/']), el('p', { role: 'status', textContent: 'Loading...' })]);
      try {
        await fetchAll();
      } catch (error) {
        if (current !== visit) return;
        show([crumbs(['Nursing', '#/']), el('p', { className: 'error', role: 'alert', textContent: 'Could not load your notes. Check your connection and try again.' }),
          button('Try again', 'button', () => render(true))]);
        return;
      }
      if (current !== visit) return;
    }
    if (area === 'notes') {
      const found = name && category(name, topic);
      if (found) show(found.nodes, found.then, moveFocus);
      else show(notesHome(), null, moveFocus);
      return;
    }
    const game = window.nursingGames.open(name, { data: games, el, button, heading, crumbs, picture, findTopic, topicLink });
    leavePage = game.leave;
    show(game.nodes, null, moveFocus);
  }

  window.addEventListener('hashchange', () => render(true));

  return {
    // Supabase also reports a login when the tab is opened again, which must
    // not restart a game that is being played.
    start(client, id) {
      if (userId === id) return;
      db = client;
      userId = id;
      render(false);
    },
    stop() {
      visit += 1;
      leavePage?.();
      leavePage = null;
      db = userId = topics = games = null;
      page.replaceChildren();
    },
  };
})();
