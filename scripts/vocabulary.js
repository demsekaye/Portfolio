// Underlines saved vocabulary words in notes and shows their definitions on
// hover, or on tap without a mouse. A word is underlined only the first time it
// appears in each group, such as one box.
window.vocabularyMarks = (function () {
  const GROUPS = '.section-box, .side-panel, .med-note, .route-note';
  // Never touched: things being edited, buttons, headings and hidden text.
  const SKIP = 'form, button, h2, h3, h4, .hover-note, .sr-only, .image-area';

  const pop = document.createElement('div');
  pop.className = 'term-pop';
  pop.hidden = true;
  document.body.append(pop);

  let pattern = null;
  let words = new Map();
  let page = null;

  const key = (text) => text.toLowerCase().replace(/\s+/g, ' ');

  function clear(area) {
    area.querySelectorAll('.term').forEach((mark) => {
      const parent = mark.parentNode;
      mark.replaceWith(...mark.childNodes);
      parent.normalize();
    });
  }

  function markGroup(group) {
    const seen = new Set();
    const walker = document.createTreeWalker(group, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      // A note inside a box belongs to that box's group.
      if (node.parentElement.closest(GROUPS) === group || group.matches('.section-box')) {
        if (!node.parentElement.closest(SKIP)) texts.push(node);
      }
    }
    texts.forEach((node) => {
      const pieces = [];
      let last = 0;
      for (const match of node.data.matchAll(pattern)) {
        const word = words.get(key(match[1]));
        if (!word || seen.has(word)) continue;
        seen.add(word);
        const mark = document.createElement('span');
        mark.className = 'term';
        mark.textContent = match[0];
        mark.dataset.definition = word.definition;
        mark.dataset.term = word.term;
        mark.setAttribute('aria-description', word.definition);
        pieces.push(node.data.slice(last, match.index), mark);
        last = match.index + match[0].length;
      }
      if (pieces.length) node.replaceWith(...pieces, node.data.slice(last));
    });
  }

  const observer = new MutationObserver(update);

  function update() {
    if (!page) return;
    observer.disconnect();
    clear(page);
    if (pattern) {
      page.querySelectorAll(GROUPS).forEach((group) => {
        if (!group.parentElement.closest('.section-box')) markGroup(group);
      });
    }
    if (!pop.hidden) hide();
    observer.observe(page, { childList: true, subtree: true, characterData: true });
  }

  function show(mark) {
    const title = document.createElement('strong');
    title.textContent = mark.dataset.term;
    const text = document.createElement('div');
    text.textContent = mark.dataset.definition;
    pop.replaceChildren(title, text);
    pop.hidden = false;
    const at = mark.getClientRects()[0];
    const left = Math.min(at.left, document.documentElement.clientWidth - pop.offsetWidth - 8);
    const below = at.bottom + 6;
    const fits = below + pop.offsetHeight <= window.innerHeight;
    pop.style.left = `${Math.max(8, left)}px`;
    pop.style.top = `${fits ? below : Math.max(8, at.top - pop.offsetHeight - 6)}px`;
  }

  function hide() { pop.hidden = true; }

  document.addEventListener('mouseover', (event) => {
    const mark = event.target.closest?.('.term');
    if (mark) show(mark);
    else hide();
  });
  // Tapping a word shows its meaning instead of opening the detail.
  document.addEventListener('click', (event) => {
    const mark = event.target.closest?.('.term');
    if (!mark || !matchMedia('(hover: none)').matches) return;
    event.stopPropagation();
    show(mark);
  }, true);
  window.addEventListener('scroll', hide, { passive: true, capture: true });

  return {
    watch(element) { page = element; },
    // `list` holds { term, definition }. Longer words are matched first, so
    // "unstable angina" wins over "angina".
    use(list) {
      words = new Map(list.map((word) => [key(word.term.trim()), word]));
      const escaped = [...words.keys()].sort((a, b) => b.length - a.length)
        .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
      pattern = escaped.length
        ? new RegExp(`(?<![\\p{L}\\p{N}])(${escaped.join('|')})(?:e?s)?(?![\\p{L}\\p{N}])`, 'giu') : null;
      update();
    },
  };
})();
