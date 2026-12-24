// Medications and notes for the Nursing page.
// Addresses: "#/" lists classifications, "#/<classification>" lists its
// medications, "#/<classification>/<medication id>" shows one medication, and
// "#/vocabulary" lists saved words.
window.nursingNotes = (function () {
  const SECTIONS = [
    ['mechanism_of_action', 'Mechanism of Action'],
    ['indications', 'Indications'],
    ['side_effects', 'Side Effects'],
    ['adverse_effects', 'Adverse Effects'],
    ['drug_interactions', 'Drug Interactions'],
    ['nursing_actions', 'Nursing Actions'],
    ['patient_teaching', 'Patient Teaching'],
    ['contraindications', 'Contraindications'],
    ['dose', 'Dose'],
  ];
  // Herbal supplements have no brand lookup and no Dose box.
  const HERBAL = 'herbal-supplements';
  const SOURCES = [['uworld', 'UWorld'], ['ati', 'ATI']];
  const NOTE_FIELDS = 'id, parent_id, section, source, body, long_note, images, starred';
  const MAX_IMAGES = 12;
  const ROUTES = ['PO', 'IV', 'IM', 'SubQ', 'SL', 'Buccal', 'PR', 'Topical', 'Transdermal', 'Inhaled', 'Intranasal', 'Ophthalmic', 'Otic', 'Vaginal'];

  const classesPage = document.getElementById('page-classes');
  const detailPage = document.getElementById('page-detail');
  const classNames = {};
  classesPage.querySelectorAll('.med-box').forEach((box) => {
    classNames[box.getAttribute('href').slice(2)] = box.textContent;
  });

  const pictures = window.noteImages;
  let db = null;
  let userId = null;
  let shownHash = null;
  let openPanel = null;
  let renderCount = 0;
  // True while previewing the page the way someone who cannot edit would see it.
  let viewing = false;
  const viewSwitch = document.getElementById('view-switch');

  // Builds an element. Text is always added as text, never as HTML.
  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function button(text, className, onClick) {
    const node = el('button', { type: 'button', className, textContent: text });
    node.addEventListener('click', onClick);
    return node;
  }

  const ICONS = {
    edit: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4',
    remove: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    add: 'M12 5v14M5 12h14',
    close: 'M6 6l12 12M18 6L6 18',
    long: 'M4 6h16M4 12h16M4 18h9',
    star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',
    previous: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7',
    addImage: 'M13 5H4v14h16v-8M4 16l5-5 4 4 2-2 5 4M18 3v6M15 6h6',
    paste: 'M9 4h6v4H9zM9 6H5v15h14V6h-4M9 13h6M9 17h4',
    image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',
  };

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'icon');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  function iconButton(name, label, onClick) {
    const node = button('', 'icon-button', onClick);
    node.title = label;
    node.setAttribute('aria-label', label);
    node.append(icon(name));
    return node;
  }

  // A star marks something likely to come up on questions.
  function starButton(starred, onClick) {
    const node = iconButton('star', starred ? 'Remove star' : 'Star as likely on questions', onClick);
    node.classList.toggle('starred', starred);
    return node;
  }

  // Notes keep bold text between pairs of stars, like **this**.
  function withBold(text) {
    return text.split(/\*\*(\S(?:.*?\S)?)\*\*/s)
      .map((part, i) => (i % 2 ? el('strong', { textContent: part }) : part));
  }

  // Bolds the selected text, or removes bold if it already has it.
  function toggleBold(text) {
    text.focus();
    const { value } = text;
    let { selectionStart: start, selectionEnd: end } = text;
    while (start < end && /\s/.test(value[start])) start += 1;
    while (end > start && /\s/.test(value[end - 1])) end -= 1;
    const picked = value.slice(start, end);
    let replacement = `**${picked}**`;
    let inside = 2;
    if (value.slice(start - 2, start) === '**' && value.slice(end, end + 2) === '**') {
      start -= 2;
      end += 2;
      replacement = picked;
      inside = 0;
    } else if (/^\*\*[^]+\*\*$/.test(picked)) {
      replacement = picked.slice(2, -2);
      inside = 0;
    }
    text.setSelectionRange(start, end);
    // insertText keeps Ctrl+Z working. The other way is for browsers without it.
    const done = replacement ? document.execCommand('insertText', false, replacement)
      : document.execCommand('delete');
    if (!done) text.setRangeText(replacement, start, end);
    text.setSelectionRange(start + inside, start + replacement.length - inside);
  }

  function boldButton(text) {
    text.addEventListener('keydown', (event) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggleBold(text);
      }
    });
    const node = button('B', 'bold-button', () => toggleBold(text));
    // Keeps the text selected while the button is pressed.
    node.addEventListener('mousedown', (event) => event.preventDefault());
    node.title = 'Bold (Ctrl+B)';
    node.setAttribute('aria-label', 'Bold');
    return node;
  }

  function starredText(...content) {
    const star = icon('star');
    star.classList.add('star-mark');
    return [star, el('span', { className: 'sr-only', textContent: 'Starred. ' }),
      el('mark', {}, ...content)];
  }

  async function run(query) {
    const { data, error } = await query;
    if (error) throw error;
    return data;
  }

  function friendly(error) {
    if (error.code === '23505') return 'That medication is already in this classification.';
    if (/fetch|network/i.test(error.message)) return 'Could not reach the server. Check your connection and try again.';
    return error.message;
  }

  // Runs a save or delete with its buttons turned off, and reports any error.
  async function attempt(container, errorLine, action) {
    const buttons = [...container.querySelectorAll('button')];
    buttons.forEach((b) => { b.disabled = true; });
    errorLine.textContent = '';
    try {
      await action();
    } catch (error) {
      errorLine.textContent = friendly(error);
    } finally {
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  function errorText() {
    const node = el('p', { className: 'error' });
    node.setAttribute('role', 'alert');
    return node;
  }

  function crumbs(...links) {
    const nav = el('nav', { className: 'crumbs' });
    nav.setAttribute('aria-label', 'Breadcrumb');
    links.forEach(([text, href], i) => {
      if (i) nav.append(' / ');
      nav.append(el('a', { href, textContent: text }));
    });
    return nav;
  }

  function brandLine(med) {
    return med.brand ? [el('span', { className: 'brand', textContent: `(${med.brand})` })] : [];
  }

  // Looks up the brand for a medication that never had one looked up.
  async function fillBrand(med, onFound) {
    if (med.brand !== null) return;
    const brand = await window.medicationLookup.brands(med.name);
    if (brand === null) return;
    const { error } = await db.from('medications').update({ brand }).eq('id', med.id).is('brand', null);
    if (error) return;
    med.brand = brand;
    onFound();
  }

  async function addMedication(classification, name) {
    const brand = classification === HERBAL ? '' : await window.medicationLookup.brands(name);
    return run(db.from('medications').insert({ classification, name, brand }).select('id, name, brand').single());
  }

  // ---- All classifications ----

  const classTools = document.getElementById('class-tools');

  const classTitle = classesPage.querySelector('h2');
  const classGroups = [...classesPage.querySelectorAll('section')];
  // Kept while moving around, so going back returns to the same list.
  let showAll = false;
  let search = '';
  let hiddenClasses = new Set();

  function showCounts(meds) {
    const counts = {};
    meds.forEach((med) => { counts[med.classification] = (counts[med.classification] || 0) + 1; });
    classesPage.querySelectorAll('section .med-box').forEach((box) => {
      box.querySelector('.count')?.remove();
      const count = counts[box.getAttribute('href').slice(2)];
      if (!count) return;
      const badge = el('span', { className: 'count', textContent: count });
      badge.append(el('span', { className: 'sr-only', textContent: count === 1 ? ' medication' : ' medications' }));
      box.append(badge);
    });
  }

  function classChoice(first) {
    return el('select', {},
      ...(first ? [el('option', { value: '', textContent: first })] : []),
      ...classGroups.map((group) => {
        const options = el('optgroup', { label: group.querySelector('h3').textContent });
        group.querySelectorAll('.med-box').forEach((box) => {
          const slug = box.getAttribute('href').slice(2);
          options.append(el('option', { value: slug, textContent: classNames[slug] }));
        });
        return options;
      }));
  }

  async function allClassesPage(isCurrent) {
    let meds = null;
    const reload = async () => {
      const found = await run(db.from('medications').select('id, name, brand, classification').eq('is_class', false));
      if (!isCurrent()) return;
      meds = found.sort((a, b) => a.name.localeCompare(b.name));
      showCounts(meds);
      draw();
    };

    const searchBox = el('input', { type: 'search', placeholder: 'Search medications', value: search });
    searchBox.setAttribute('aria-label', 'Search medications by generic or brand name');
    searchBox.addEventListener('input', () => {
      search = searchBox.value;
      draw();
    });
    const views = [[false, 'Classifications'], [true, 'All medications']].map(([all, label]) => {
      const node = button(label, 'view-choice', () => {
        showAll = all;
        search = '';
        searchBox.value = '';
        draw();
      });
      node.dataset.all = all;
      return node;
    });
    const filters = el('div', { className: 'filters' });
    const list = el('ul', { className: 'med-list' });
    const empty = el('p', { className: 'nothing' });
    empty.setAttribute('role', 'status');

    // Searching shows matching medications in either view.
    function draw() {
      const words = search.trim().toLowerCase();
      const asList = showAll || Boolean(words);
      views.forEach((node) => node.setAttribute('aria-pressed', node.dataset.all === String(showAll)));
      classTitle.textContent = showAll ? 'All Medications' : 'Medication Classifications';
      classGroups.forEach((group) => { group.hidden = asList; });
      list.hidden = !asList;
      drawFilters(Boolean(showAll && !words && meds?.length > 0));
      empty.textContent = '';
      if (!asList || !meds) return;
      const matches = meds.filter((med) => (words
        ? `${med.name} ${med.brand || ''}`.toLowerCase().includes(words)
        : !hiddenClasses.has(med.classification)));
      list.replaceChildren(...matches.map((med) => el('li', {},
        el('a', { href: `#/${med.classification}/${med.id}` },
          el('span', { className: 'list-name', textContent: med.name }), ...brandLine(med)),
        el('span', { className: 'in-class', textContent: classNames[med.classification] }))));
      if (matches.length) return;
      if (words) empty.textContent = `No medications match "${search.trim()}".`;
      else empty.textContent = meds.length ? 'All categories are hidden.' : 'No medications yet.';
    }

    // One button for each category that has a medication. Click to hide or show.
    function drawFilters(visible) {
      filters.hidden = !visible;
      if (!visible) return;
      const used = Object.keys(classNames).filter((slug) => meds.some((med) => med.classification === slug));
      const set = (slugs) => {
        hiddenClasses = new Set(slugs);
        draw();
      };
      filters.replaceChildren(
        ...used.map((slug) => {
          const shown = !hiddenClasses.has(slug);
          const total = meds.filter((med) => med.classification === slug).length;
          const chip = button(`${classNames[slug]} (${total})`, 'filter', () => {
            set(shown ? [...hiddenClasses, slug] : [...hiddenClasses].filter((each) => each !== slug));
            filters.querySelector(`[data-slug="${slug}"]`).focus();
          });
          chip.dataset.slug = slug;
          chip.setAttribute('aria-pressed', shown);
          return chip;
        }),
        button('Show all', 'link-button', () => set([])),
        button('Hide all', 'link-button', () => set(used)));
    }
    classTools.replaceChildren();
    const errorLine = errorText();
    if (!viewing) {
      const input = el('input', { type: 'text', placeholder: 'Medication name', maxLength: 120, required: true });
      input.setAttribute('aria-label', 'Medication name');
      const choice = classChoice('Classification: automatic');
      choice.setAttribute('aria-label', 'Classification');
      const status = el('p', { className: 'added' });
      status.setAttribute('role', 'status');
      const form = el('form', { className: 'add-med' }, input, choice,
        el('button', { type: 'submit', className: 'button', textContent: 'Add medication' }));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const name = input.value.trim();
        if (!name) return;
        status.replaceChildren();
        attempt(form, errorLine, async () => {
          const slug = choice.value || await window.medicationLookup.classification(name);
          if (!slug) {
            choice.focus();
            throw new Error(`I'm not sure where ${name} belongs. Choose its classification, then add it.`);
          }
          let med;
          try {
            med = await addMedication(slug, name);
          } catch (error) {
            if (error.code === '23505') throw new Error(`${name} is already in ${classNames[slug]}.`);
            throw error;
          }
          status.append('Added ', el('a', { href: `#/${slug}/${med.id}`, textContent: med.name }), ` to ${classNames[slug]}.`);
          hiddenClasses.delete(slug);
          input.value = '';
          choice.value = '';
          input.focus();
          await reload();
        });
      });
      classTools.append(form, errorLine, status);
    } else {
      classTools.append(errorLine);
    }
    const choices = el('div', { className: 'view-choices' }, ...views,
      el('a', { className: 'view-choice', href: '#/vocabulary', textContent: 'Vocabulary' }));
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', 'Show');
    classTools.append(el('div', { className: 'find-med' }, searchBox, choices), filters, empty, list);
    draw();
    try {
      await reload();
    } catch (error) {
      errorLine.textContent = friendly(error);
    }
  }

  // A note that is always visible on its page. `about` holds the note and its
  // star, and `save` stores changes to them.
  // With `quiet`, an empty note shows nothing and its `write` opens it instead.
  function visibleNote(about, what, save, quiet = false) {
    const line = el('div', { className: 'med-note' });
    const errorLine = errorText();

    function change(area, changes) {
      return attempt(area, errorLine, async () => {
        await save(changes);
        Object.assign(about, changes);
        read();
      });
    }

    function read() {
      line.classList.toggle('filled', Boolean(about.note));
      if (!about.note) {
        line.replaceChildren(...(viewing || quiet ? [] : [button('+ Note', 'link-button', write)]));
        return;
      }
      line.replaceChildren(
        ...(viewing ? [] : [el('div', { className: 'note-tools' },
          starButton(about.note_starred, () => change(line, { note_starred: !about.note_starred })),
          iconButton('edit', 'Edit note', write),
          iconButton('remove', 'Delete note', () => {
            if (confirm('Delete this note?')) change(line, { note: null, note_starred: false });
          }))]),
        el('p', {}, ...(about.note_starred ? starredText(...withBold(about.note)) : withBold(about.note))));
    }

    function write() {
      const text = el('textarea', { maxLength: 20000, value: about.note || '', placeholder: `Write a note about this ${what}` });
      text.setAttribute('aria-label', `Note about this ${what}`);
      text.dataset.original = text.value;
      const form = el('form', { className: 'note-form' }, boldButton(text), text,
        el('div', { className: 'actions' },
          el('button', { type: 'submit', className: 'button', textContent: 'Save' }),
          button('Cancel', 'button quiet', read)));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const note = text.value.trim() || null;
        change(form, { note, note_starred: Boolean(note) && about.note_starred });
      });
      line.classList.remove('filled');
      line.replaceChildren(form);
      text.focus();
    }

    read();
    return Object.assign([line, errorLine], { write });
  }

  // ---- One classification ----

  async function classPage(slug) {
    const [meds, saved, details] = await Promise.all([
      run(db.from('medications').select('id, name, brand').eq('classification', slug).eq('is_class', false)),
      run(db.from('classification_notes').select('note, note_starred').eq('classification', slug).maybeSingle()),
      loadClassDetails(slug),
    ]);
    const panel = sidePanel();
    openPanel = panel;
    const about = saved || { note: null, note_starred: false };
    const classNote = visibleNote(about, 'classification', (changes) =>
      run(db.from('classification_notes').upsert({ classification: slug, ...about, ...changes }, { onConflict: 'user_id,classification' }).select('classification').single()));
    const list = el('ul', { className: 'med-grid' });
    const empty = el('p', { textContent: 'No medications yet.' });

    function draw() {
      meds.sort((a, b) => a.name.localeCompare(b.name));
      list.replaceChildren(...meds.map((med) => el('li', {},
        el('a', { className: 'med-box', href: `#/${slug}/${med.id}` },
          el('span', {}, el('span', { textContent: med.name }), ...brandLine(med))))));
      empty.hidden = meds.length > 0;
    }

    const input = el('input', { type: 'text', placeholder: 'Medication name', maxLength: 120, required: true });
    input.setAttribute('aria-label', 'Medication name');
    const form = el('form', { className: 'add-med' }, input,
      el('button', { type: 'submit', className: 'button', textContent: 'Add medication' }));
    const errorLine = errorText();
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) return;
      attempt(form, errorLine, async () => {
        meds.push(await addMedication(slug, name));
        input.value = '';
        draw();
        input.focus();
      });
    });

    draw();
    if (!viewing) meds.forEach((med) => fillBrand(med, draw));
    return [
      crumbs(['Medication Classifications', '#/']),
      el('h2', { textContent: classNames[slug] }),
      ...classNote,
      ...classBoxes(slug, details, panel),
      el('h3', { className: 'list-title', textContent: 'Medications' }),
      ...(viewing ? [] : [form, errorLine]), empty, list,
    ];
  }

  // ---- One medication ----

  // The box for adding a detail, or editing one when `note` is given.
  // While adding, Enter saves and asks for the next one (`another` is true),
  // and Shift+Enter starts a new line.
  function noteForm(note, source, onSave, onCancel) {
    const group = 'source-' + Math.random().toString(36).slice(2);
    const choice = el('fieldset', { className: 'source-choice' }, el('legend', { className: 'sr-only', textContent: 'Source' }));
    SOURCES.forEach(([value, label]) => {
      choice.append(el('label', { className: value },
        el('input', { type: 'radio', name: group, value, checked: value === source }), label));
    });
    // Only a detail that already has an image may have no text.
    const text = el('textarea', { maxLength: 10000, required: !note?.images.length, value: note ? note.body : '' });
    text.setAttribute('aria-label', 'Details');
    text.dataset.original = text.value;
    let another = false;
    if (!note) {
      text.placeholder = 'Enter saves and starts the next one. Shift+Enter adds a line.';
      text.addEventListener('keydown', (event) => {
        // isComposing: Enter is still choosing a character, not finishing.
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        if (!text.value.trim() || text.readOnly) return;
        another = true;
        form.requestSubmit();
      });
    }
    const errorLine = errorText();
    const form = el('form', { className: 'note-form' }, choice, text, errorLine,
      el('div', { className: 'actions' },
        el('button', { type: 'submit', className: 'button', textContent: 'Save' }),
        button('Cancel', 'button quiet', onCancel)));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const body = text.value.trim();
      if (!body && text.required) return;
      const next = another;
      another = false;
      text.readOnly = true;
      attempt(form, errorLine, () => onSave({ body, source: form.querySelector('input:checked').value }, next))
        .finally(() => { text.readOnly = false; });
    });
    return form;
  }

  // Images that save right away, shown one at a time. `owner` holds the list,
  // `save` stores it, and `keepLast` may give a reason not to remove the last.
  function gallery(owner, save, { changed, keepLast, readOnly = viewing } = {}) {
    const status = el('p', { className: 'nothing' });
    status.setAttribute('role', 'status');
    const errorLine = errorText();
    const frame = el('div', { className: 'image-frame' });
    let shown = 0;

    // One image at a time, with arrows at the sides when there are more.
    function draw() {
      const total = owner.images.length;
      frame.hidden = !total;
      frame.replaceChildren();
      if (!total) return;
      shown = Math.min(shown, total - 1);
      const path = owner.images[shown];
      const picture = button('', 'enlarge', () => pictures.enlarge(path));
      picture.setAttribute('aria-label', 'Enlarge image');
      picture.append(pictures.show(path));
      const move = (step) => () => {
        shown = (shown + step + total) % total;
        draw();
        frame.querySelector(step < 0 ? '.previous' : '.next').focus();
      };
      frame.append(picture);
      if (total > 1) {
        const previous = iconButton('previous', 'Previous image', move(-1));
        const next = iconButton('next', 'Next image', move(1));
        previous.classList.add('previous');
        next.classList.add('next');
        frame.append(previous, next, el('span', { className: 'image-count', textContent: `${shown + 1} / ${total}` }));
      }
      if (!readOnly) {
        const remove = iconButton('remove', 'Remove image', () => removeImage(path));
        remove.classList.add('remove');
        frame.append(remove);
      }
    }

    async function saveImages(images) {
      await save(images);
      owner.images = images;
      if (changed) changed();
    }

    function removeImage(path) {
      const problem = keepLast && owner.images.length === 1 && keepLast();
      if (problem) {
        errorLine.textContent = problem;
        return;
      }
      if (!confirm('Remove this image?')) return;
      attempt(frame, errorLine, async () => {
        await saveImages(owner.images.filter((other) => other !== path));
        pictures.remove([path]);
        draw();
      });
    }

    draw();
    const nodes = { frame, messages: [status, errorLine] };
    if (readOnly) return { ...nodes, tools: [], add: null };

    const tools = el('span', { className: 'note-tools' });
    let busy = false;
    const add = async (getFiles) => {
      if (busy) return;
      busy = true;
      await attempt(tools, errorLine, async () => {
        for (const file of await getFiles()) {
          if (owner.images.length >= MAX_IMAGES) throw new Error(`You can add up to ${MAX_IMAGES} images here.`);
          status.textContent = 'Adding image...';
          const path = await pictures.upload(await pictures.shrink(file));
          try {
            await saveImages([...owner.images, path]);
          } catch (error) {
            pictures.remove([path]);
            throw error;
          }
          shown = owner.images.length - 1;
          draw();
        }
      });
      status.textContent = '';
      busy = false;
    };
    const picker = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    picker.addEventListener('change', async () => {
      const files = [...picker.files];
      picker.value = '';
      await add(() => files);
    });
    tools.append(picker, iconButton('addImage', 'Add image', () => picker.click()),
      ...(pictures.canReadClipboard
        ? [iconButton('paste', 'Paste image', () => add(pictures.fromClipboard))] : []));
    return { ...nodes, tools: [tools], add };
  }

  // Details that come from the classification are changed on its page, not here.
  function locked(note) {
    return viewing || Boolean(note.inherited);
  }

  // The panel on the right with a detail's longer note and its images.
  // `pasteOnPage` takes a pasted image while the panel is closed.
  function sidePanel(pasteOnPage) {
    const node = el('aside', { className: 'side-panel', hidden: true });
    node.setAttribute('aria-label', 'More about this detail');
    const noteArea = el('div');
    const imageArea = el('div', { className: 'image-area' });
    let current = null;
    let addImages = null;

    function okToLeave() {
      return !hasUnsavedText(node) || confirm('Leave without saving your note?');
    }

    function close() {
      if (current) current.line.classList.remove('selected');
      current = null;
      addImages = null;
      node.hidden = true;
      noteArea.replaceChildren();
      imageArea.replaceChildren();
      node.replaceChildren();
    }

    // ---- Longer note ----

    function readNote() {
      const { note } = current;
      noteArea.replaceChildren();
      if (locked(note) && !note.long_note) return;
      noteArea.append(el('h4', { textContent: 'Longer note' }));
      if (note.long_note) noteArea.append(el('p', { className: 'long-text' }, ...withBold(note.long_note)));
      if (!locked(note)) noteArea.append(button(note.long_note ? 'Edit longer note' : 'Add longer note', 'button quiet', () => writeNote(true)));
    }

    function writeNote(focus) {
      const { note, refresh } = current;
      const text = el('textarea', { maxLength: 20000, value: note.long_note || '', placeholder: 'Write a longer note' });
      text.setAttribute('aria-label', 'Longer note');
      text.dataset.original = text.value;
      const errorLine = errorText();
      const form = el('form', { className: 'note-form' }, boldButton(text), text, errorLine,
        el('div', { className: 'actions' },
          el('button', { type: 'submit', className: 'button', textContent: 'Save' }),
          button('Cancel', 'button quiet', readNote)));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        // Saving an empty box removes the longer note.
        const long_note = text.value.trim() || null;
        attempt(form, errorLine, async () => {
          await run(db.from('medication_notes').update({ long_note }).eq('id', note.id).select('id').single());
          note.long_note = long_note;
          refresh();
          if (current?.note === note) readNote();
        });
      });
      noteArea.replaceChildren(el('h4', { textContent: 'Longer note' }), form);
      if (focus) text.focus();
    }

    // Fills the image space and returns the small buttons for adding one.
    function showImages() {
      const { note, refresh } = current;
      const images = gallery(note,
        (paths) => run(db.from('medication_notes').update({ images: paths }).eq('id', note.id).select('id').single()),
        {
          changed: refresh,
          readOnly: locked(note),
          keepLast: () => !note.body && 'This detail has no text. Add some before removing its only image, or delete the detail.',
        });
      imageArea.replaceChildren(images.frame, ...images.messages);
      addImages = images.add;
      return images.tools;
    }

    node.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && okToLeave()) close();
    });

    return {
      node,
      open(note, line, label, refresh) {
        if (current?.note === note) return;
        if (!okToLeave()) return;
        close();
        current = { note, line, label, refresh };
        line.classList.add('selected');
        node.hidden = false;
        node.append(
          el('div', { className: 'panel-top' },
            el('span', { className: 'panel-label', textContent: label }),
            ...showImages(),
            iconButton('close', 'Close', () => { if (okToLeave()) close(); })),
          el('h3', { textContent: note.body || 'Image' }),
          imageArea, noteArea);
        if (locked(note) || note.long_note || note.images.length) readNote();
        else writeNote(false);
        // The boxes may have moved to make room, so keep this one in sight.
        line.scrollIntoView({ block: 'nearest' });
      },
      // Ctrl+V anywhere on the page, unless another detail is being typed.
      paste(event) {
        const add = addImages || pasteOnPage;
        if (!add || !node.isConnected) return;
        if (event.target.closest?.('form, input, textarea') && !node.contains(event.target)) return;
        const files = pictures.fromPaste(event);
        if (!files.length) return;
        event.preventDefault();
        add(() => files);
      },
      // Keeps the panel's title right after its detail is edited.
      retitle(note) {
        if (current?.note === note) node.querySelector('h3').textContent = note.body || 'Image';
      },
      closeIf(isGone) {
        if (current && isGone(current.note)) close();
      },
    };
  }

  // `getId` gives the row the details belong to. `fromClass`, on a medication's
  // page, holds what its classification has for this box.
  function sectionBox(getId, section, label, notes, panel, about, fromClass) {
    const headingNote = visibleNote(about, 'box', async (changes) =>
      run(db.from('section_notes').upsert({ medication_id: await getId(), section, ...about, ...changes }, { onConflict: 'medication_id,section' }).select('section').single()), true);
    // The note shows while the mouse is on the heading. Without a mouse, tapping
    // the icon shows and hides it.
    const head = el('div', { className: 'section-head' });
    const noteButton = iconButton('long', `Note on ${label}`, () => {
      if (about.note) head.classList.toggle('open');
      else if (!head.querySelector('form')) headingNote.write();
    });
    head.append(
      el('div', { className: 'section-top' }, el('h3', { textContent: label }),
        ...(viewing && !about.note ? [] : [noteButton])),
      ...headingNote);
    const box = el('section', { className: 'section-box' }, head);
    const list = el('div');
    const footer = el('div');

    async function save(values) {
      return run(db.from('medication_notes')
        .insert({ medication_id: await getId(), section, ...values }).select(NOTE_FIELDS).single());
    }

    // One detail with its subdetails under it. Subdetails do not nest further.
    function noteRow(note, all = notes) {
      const isSub = Boolean(note.parent_id);
      const line = el('div');
      const errorLine = errorText();
      const subs = el('div', { className: 'subnotes' });
      const subForm = el('div', { className: 'subnotes' });
      const row = el('div', {}, line, errorLine, subs, subForm);

      function view() {
        const selected = line.classList.contains('selected');
        const canOpen = Boolean(note.long_note) || note.images.length > 0 || !locked(note);
        const open = () => panel.open(note, line, label, view);
        const sourceName = SOURCES.find(([value]) => value === note.source)[1];

        const text = el('p', {}, el('span', { className: 'sr-only', textContent: `From ${sourceName}: ` }),
          ...(note.starred ? starredText(note.body || 'Image')
            : [note.body || el('span', { className: 'nothing', textContent: 'Image' })]));
        const addMark = (name, meaning) => {
          const mark = icon(name);
          mark.classList.add('mark');
          text.append(' ', mark, el('span', { className: 'sr-only', textContent: ` ${meaning}` }));
        };
        if (note.long_note) addMark('long', 'Has a longer note.');
        if (note.images.length) addMark('image', 'Has an image.');
        if (canOpen) {
          text.tabIndex = 0;
          text.setAttribute('role', 'button');
          text.addEventListener('click', () => {
            // Dragging to select text should not open the panel.
            if (getSelection().isCollapsed) open();
          });
          text.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            open();
          });
        }

        line.className = `note from-${note.source}`;
        line.classList.toggle('can-open', canOpen);
        line.classList.toggle('selected', selected);
        line.replaceChildren(
          ...(locked(note) ? [] : [el('div', { className: 'note-tools' },
            starButton(note.starred, toggleStar),
            ...(isSub ? [] : [iconButton('add', 'Add subdetail', addSub)]),
            iconButton('edit', 'Edit', edit),
            iconButton('remove', 'Delete', remove))]),
          text,
          ...(note.long_note ? [el('div', { className: 'hover-note' }, ...withBold(note.long_note))] : []));
        line.querySelector('.hover-note')?.setAttribute('aria-hidden', 'true');
      }

      function toggleStar() {
        attempt(line, errorLine, async () => {
          const starred = !note.starred;
          await run(db.from('medication_notes').update({ starred }).eq('id', note.id).select('id').single());
          note.starred = starred;
          view();
        });
      }

      function edit() {
        const form = noteForm(note, note.source, async (changes) => {
          Object.assign(note, await run(db.from('medication_notes').update(changes).eq('id', note.id).select(NOTE_FIELDS).single()));
          view();
          panel.retitle(note);
        }, view);
        line.className = line.classList.contains('selected') ? 'selected' : '';
        line.replaceChildren(form);
        form.querySelector('textarea').focus();
      }

      function remove() {
        const question = subs.childElementCount ? 'Delete this detail and its subdetails?' : 'Delete this detail?';
        if (!confirm(question)) return;
        attempt(line, errorLine, async () => {
          const { data: gone } = await db.from('medication_notes').select('images').or(`id.eq.${note.id},parent_id.eq.${note.id}`);
          await run(db.from('medication_notes').delete().eq('id', note.id));
          pictures.remove((gone || []).flatMap((each) => each.images));
          panel.closeIf((open) => open.id === note.id || open.parent_id === note.id);
          row.remove();
        });
      }

      function addSub() {
        if (subForm.childElementCount) subForm.querySelector('textarea').focus();
        else openSubForm(note.source);
      }

      function openSubForm(source) {
        const form = noteForm(null, source, async (values, another) => {
          subs.append(noteRow(await save({ parent_id: note.id, ...values })));
          if (another) openSubForm(values.source);
          else subForm.replaceChildren();
        }, () => subForm.replaceChildren());
        subForm.replaceChildren(form);
        form.querySelector('textarea').focus();
      }

      view();
      all.filter((other) => other.parent_id === note.id).forEach((sub) => subs.append(noteRow(sub, all)));
      return row;
    }

    function showAddButton() {
      const add = button('Add details', 'button quiet', () => showForm('uworld'));
      add.setAttribute('aria-label', 'Add details to ' + label);
      footer.replaceChildren(add);
    }

    function showForm(source) {
      const form = noteForm(null, source, async (values, another) => {
        list.append(noteRow(await save(values)));
        if (another) {
          showForm(values.source);
          return;
        }
        showAddButton();
        footer.querySelector('button').focus();
      }, showAddButton);
      footer.replaceChildren(form);
      form.querySelector('textarea').focus();
    }

    notes.filter((note) => !note.parent_id).forEach((note) => list.append(noteRow(note)));
    if (!viewing) showAddButton();
    box.append(list);
    if (fromClass?.notes.length || fromClass?.about.note) {
      box.append(el('div', { className: 'inherited' },
        el('p', { className: 'inherited-from' }, 'From ', el('a', { href: `#/${fromClass.slug}`, textContent: classNames[fromClass.slug] })),
        ...(fromClass.about.note ? [el('p', { className: 'inherited-note' }, ...withBold(fromClass.about.note))] : []),
        ...fromClass.notes.filter((note) => !note.parent_id).map((note) => noteRow(note, fromClass.notes))));
    }
    box.append(footer);
    return box;
  }

  // The details and heading notes of a medication, or of a classification.
  async function loadDetails(id) {
    const [notes, headingNotes] = id ? await Promise.all([
      run(db.from('medication_notes').select(NOTE_FIELDS).eq('medication_id', id).order('created_at')),
      run(db.from('section_notes').select('section, note, note_starred').eq('medication_id', id)),
    ]) : [[], []];
    await pictures.prepare(notes.flatMap((note) => note.images));
    return {
      id,
      notes: (key) => notes.filter((note) => note.section === key),
      about: (key) => {
        const { note = null, note_starred = false } = headingNotes.find((each) => each.section === key) || {};
        return { note, note_starred };
      },
      has: (key) => notes.some((note) => note.section === key) || headingNotes.some((each) => each.section === key && each.note),
      inherit: () => notes.forEach((note) => { note.inherited = true; }),
    };
  }

  async function loadClassDetails(slug) {
    const row = await run(db.from('medications').select('id').eq('classification', slug).eq('is_class', true).maybeSingle());
    return loadDetails(row?.id);
  }

  // The boxes on a classification's page. Only ones with something in them show
  // until the button asks for all, so the medications stay near the top.
  function classBoxes(slug, details, panel) {
    let id = details.id;
    // The hidden row is made the first time something is written.
    const getId = async () => {
      if (!id) {
        id = (await run(db.from('medications')
          .insert({ classification: slug, name: `(${classNames[slug]})`, brand: '', is_class: true }).select('id').single())).id;
      }
      return id;
    };
    const boxes = SECTIONS.filter(([key]) => key !== 'dose' || slug !== HERBAL || details.has(key))
      .map(([key, label]) => sectionBox(getId, key, label, details.notes(key), panel, details.about(key)));
    const holder = el('div', { className: 'med-layout' });
    let all = false;
    const toggle = button('', 'link-button', () => {
      all = !all;
      draw();
    });

    function draw() {
      const shown = all ? boxes : boxes.filter((box) => box.querySelector('.note, .med-note.filled, form'));
      toggle.textContent = all ? 'Hide empty boxes' : '+ Details for this classification';
      holder.replaceChildren(...(shown.length ? [columns(shown)] : []), panel.node);
    }

    draw();
    return [...(viewing ? [] : [toggle]), holder];
  }

  // Puts boxes in columns, each new box under the shortest one, so boxes of
  // different heights leave no gaps. Boxes only change columns when the number
  // of columns does, so nothing jumps around while typing.
  function columns(boxes) {
    const grid = el('div', { className: 'section-grid' });
    let count = 0;
    new ResizeObserver(() => {
      const fits = Math.max(1, Math.floor((grid.clientWidth + 10) / 310));
      if (!grid.clientWidth || fits === count) return;
      count = fits;
      const focused = document.activeElement;
      const stacks = Array.from({ length: count }, () => el('div', { className: 'section-column' }));
      grid.replaceChildren(...stacks);
      boxes.forEach((box) => {
        const shortest = stacks.reduce((best, stack) => (stack.offsetHeight < best.offsetHeight ? stack : best));
        shortest.append(box);
      });
      if (boxes.some((box) => box.contains(focused))) focused.focus();
    }).observe(grid);
    return grid;
  }

  async function medPage(slug, id) {
    const [med, details, shared] = await Promise.all([
      run(db.from('medications').select('id, name, brand, routes, starred_routes, route_notes, note, note_starred, images, other_classifications').eq('id', id).eq('classification', slug).eq('is_class', false).maybeSingle()),
      loadDetails(id),
      loadClassDetails(slug),
    ]);
    shared.inherit();
    const trail = crumbs(['Medication Classifications', '#/'], [classNames[slug], '#/' + slug]);
    if (!med) return [trail, el('p', { textContent: 'This medication was not found.' })];
    await pictures.prepare(med.images);

    // A dose written before a medication was moved here still shows.
    // Someone who cannot edit only sees boxes that have something in them.
    const sections = SECTIONS.filter(([key]) => details.has(key) || shared.has(key)
      || (!viewing && !(key === 'dose' && slug === HERBAL)));
    const photos = gallery(med, (images) =>
      run(db.from('medications').update({ images }).eq('id', id).select('id').single()));
    photos.frame.classList.add('med-photo');
    const panel = sidePanel(photos.add);
    openPanel = panel;
    const heading = el('div', { className: 'med-heading' });
    const errorLine = errorText();

    const othersLine = el('p', { className: 'other-classes' });

    function showHeading() {
      othersLine.textContent = med.other_classifications ? `Other Classifications: ${med.other_classifications}` : '';
      heading.replaceChildren(
        el('h2', {}, el('span', { textContent: med.name }), ...brandLine(med)),
        ...(viewing ? [] : [el('div', { className: 'note-tools' },
          iconButton('edit', 'Edit medication name', editHeading),
          iconButton('remove', 'Delete medication', removeMed),
          ...photos.tools)]));
    }

    function editHeading() {
      const name = el('input', { type: 'text', value: med.name, maxLength: 120, required: true });
      const brand = el('input', { type: 'text', value: med.brand || '', maxLength: 200 });
      const others = el('input', { type: 'text', value: med.other_classifications || '', maxLength: 500 });
      const group = classChoice();
      group.value = slug;
      const form = el('form', { className: 'med-form' },
        el('label', {}, 'Generic name', name),
        el('label', {}, 'Brand name', brand),
        el('label', {}, 'Classification', group),
        el('label', {}, 'Other classifications', others),
        el('div', { className: 'actions' },
          el('button', { type: 'submit', className: 'button', textContent: 'Save' }),
          button('Cancel', 'button quiet', showHeading)));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const changes = { name: name.value.trim(), brand: brand.value.trim(), other_classifications: others.value.trim() || null };
        if (!changes.name) return;
        attempt(form, errorLine, async () => {
          // A new generic name with an untouched brand gets a fresh lookup.
          if (changes.name !== med.name && changes.brand === (med.brand || '')) {
            changes.brand = await window.medicationLookup.brands(changes.name);
          }
          const moved = group.value !== slug;
          if (moved) changes.classification = group.value;
          Object.assign(med, await run(db.from('medications').update(changes).eq('id', id).select('id, name, brand, other_classifications').single()));
          if (moved) {
            location.replace(`#/${group.value}/${id}`);
            return;
          }
          showHeading();
        });
      });
      heading.replaceChildren(form);
      name.focus();
    }

    function removeMed() {
      if (!confirm(`Delete ${med.name} and all of its notes? This cannot be undone.`)) return;
      attempt(heading, errorLine, async () => {
        const { data: gone } = await db.from('medication_notes').select('images').eq('medication_id', id);
        await run(db.from('medications').delete().eq('id', id));
        pictures.remove([...med.images, ...(gone || []).flatMap((each) => each.images)]);
        detailPage.replaceChildren();
        location.replace('#/' + slug);
      });
    }

    // How it can be given, shown under the brand name. Each change saves itself.
    const routeLine = el('div', { className: 'routes' });
    const routeError = errorText();

    function showRoutes() {
      routeLine.replaceChildren(
        ...med.routes.map((route) => {
          const starred = med.starred_routes.includes(route);
          const content = starred ? starredText(route) : [route];
          if (viewing) return el('span', { className: 'route' }, ...content);
          const chip = button('', 'route', () => starRoute(route, !starred));
          chip.append(...content);
          chip.title = starred ? 'Remove star' : 'Star as likely on questions';
          chip.setAttribute('aria-pressed', starred);
          return chip;
        }),
        ...(viewing ? [] : [med.routes.length
          ? iconButton('edit', 'Edit routes and their notes', () => editRoutes())
          : button('+ Route', 'link-button', () => editRoutes())]),
        ...med.routes.filter((route) => med.route_notes[route]).map((route) => el('p', { className: 'route-note' },
          el('strong', { textContent: `${route}: ` }), med.route_notes[route])));
    }

    function starRoute(route, starred) {
      attempt(routeLine, routeError, async () => {
        const starred_routes = med.routes.filter((each) => (each === route ? starred : med.starred_routes.includes(each)));
        await run(db.from('medications').update({ starred_routes }).eq('id', id).select('id').single());
        med.starred_routes = starred_routes;
        showRoutes();
      });
    }

    // `typed` holds route notes that are not saved yet.
    function editRoutes(typed = { ...med.route_notes }) {
      const saveRoutes = (routes, next = editRoutes) => attempt(routeLine, routeError, async () => {
        const changes = {
          routes,
          starred_routes: med.starred_routes.filter((route) => routes.includes(route)),
          route_notes: Object.fromEntries(routes.map((route) => [route, (typed[route] || '').trim()]).filter(([, note]) => note)),
        };
        await run(db.from('medications').update(changes).eq('id', id).select('id').single());
        Object.assign(med, changes);
        next();
      });
      const done = () => saveRoutes(med.routes, showRoutes);
      const noteInputs = med.routes.map((route) => {
        const input = el('input', { type: 'text', maxLength: 500, value: typed[route] || '', placeholder: 'Note (optional)' });
        input.dataset.original = med.route_notes[route] || '';
        input.addEventListener('input', () => { typed[route] = input.value; });
        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter' && !event.isComposing) done();
        });
        return el('label', { className: 'route-note-input' }, route, input);
      });
      const options = [...ROUTES, ...med.routes.filter((route) => !ROUTES.includes(route))];
      const other = el('input', { type: 'text', placeholder: 'Other', maxLength: 30 });
      other.setAttribute('aria-label', 'Other route');
      other.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        const route = other.value.trim();
        if (!route) return;
        const same = options.find((option) => option.toLowerCase() === route.toLowerCase()) || route;
        if (!med.routes.includes(same)) saveRoutes([...med.routes, same]);
      });
      routeLine.replaceChildren(
        ...options.map((route) => {
          const on = med.routes.includes(route);
          const toggle = button(route, 'route pick', () => saveRoutes(
            on ? med.routes.filter((each) => each !== route) : options.filter((each) => each === route || med.routes.includes(each))));
          toggle.setAttribute('aria-pressed', on);
          return toggle;
        }),
        other, ...noteInputs, button('Done', 'button quiet', done));
    }

    const [noteLine, noteError] = visibleNote(med, 'medication', (changes) =>
      run(db.from('medications').update(changes).eq('id', id).select('id').single()));

    showHeading();
    showRoutes();
    if (!viewing) fillBrand(med, () => { if (!heading.querySelector('form')) showHeading(); });

    return [
      trail, photos.frame, heading, errorLine, ...photos.messages, routeLine, routeError, othersLine, noteLine, noteError,
      el('div', { className: 'source-key' },
        ...SOURCES.map(([value, label]) => el('span', { className: 'from-' + value, textContent: label })),
        ...(SECTIONS.some(([key]) => shared.has(key))
          ? [el('span', { className: 'from-class', textContent: 'From classification' })] : [])),
      el('div', { className: 'med-layout' },
        sections.length
          ? columns(sections.map(([key, label]) =>
            sectionBox(async () => id, key, label, details.notes(key), panel, details.about(key),
              { slug, notes: shared.notes(key), about: shared.about(key) })))
          : el('p', { className: 'nothing', textContent: 'No details yet.' }),
        panel.node),
    ];
  }

  // ---- Vocabulary ----

  async function loadVocabulary() {
    const list = await run(db.from('vocabulary').select('id, term, definition'));
    list.sort((a, b) => a.term.localeCompare(b.term));
    window.vocabularyMarks.use(list);
    return list;
  }

  function wordForm(word, onSave, onCancel) {
    const term = el('input', { type: 'text', value: word?.term || '', placeholder: 'Word', maxLength: 100, minLength: 2, required: true });
    term.setAttribute('aria-label', 'Word');
    const definition = el('textarea', { value: word?.definition || '', placeholder: 'Definition', maxLength: 2000, required: true });
    definition.setAttribute('aria-label', 'Definition');
    definition.dataset.original = definition.value;
    const errorLine = errorText();
    const form = el('form', { className: 'word-form' }, term, definition, errorLine,
      el('div', { className: 'actions' },
        el('button', { type: 'submit', className: 'button', textContent: word ? 'Save' : 'Add word' }),
        ...(onCancel ? [button('Cancel', 'button quiet', onCancel)] : [])));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const values = { term: term.value.trim(), definition: definition.value.trim() };
      if (!values.term || !values.definition) return;
      attempt(form, errorLine, async () => {
        try {
          await onSave(values);
        } catch (error) {
          if (error.code === '23505') throw new Error(`"${values.term}" is already in your vocabulary.`);
          throw error;
        }
        if (!word) {
          form.reset();
          term.focus();
        }
      });
    });
    return form;
  }

  async function vocabularyPage() {
    let list = await loadVocabulary();
    const rows = el('dl', { className: 'words' });
    const empty = el('p', { className: 'nothing' });
    const searchBox = el('input', { type: 'search', placeholder: 'Search vocabulary' });
    searchBox.setAttribute('aria-label', 'Search vocabulary');
    searchBox.addEventListener('input', draw);

    async function refresh() {
      list = await loadVocabulary();
      draw();
    }

    function wordRow(word) {
      const row = el('div', { className: 'word' });
      const errorLine = errorText();
      function read() {
        row.replaceChildren(
          ...(viewing ? [] : [el('div', { className: 'note-tools' },
            iconButton('edit', `Edit ${word.term}`, () => {
              const form = wordForm(word, async (values) => {
                await run(db.from('vocabulary').update(values).eq('id', word.id).select('id').single());
                await refresh();
              }, read);
              row.replaceChildren(form);
              form.querySelector('textarea').focus();
            }),
            iconButton('remove', `Delete ${word.term}`, () => {
              if (!confirm(`Delete "${word.term}" from your vocabulary?`)) return;
              attempt(row, errorLine, async () => {
                await run(db.from('vocabulary').delete().eq('id', word.id));
                await refresh();
              });
            }))]),
          el('dt', { textContent: word.term }), el('dd', { textContent: word.definition }), errorLine);
      }
      read();
      return row;
    }

    function draw() {
      const words = searchBox.value.trim().toLowerCase();
      const matches = list.filter((word) => `${word.term} ${word.definition}`.toLowerCase().includes(words));
      rows.replaceChildren(...matches.map(wordRow));
      empty.textContent = '';
      if (!list.length) empty.textContent = 'No words yet.';
      else if (!matches.length) empty.textContent = 'No words match.';
    }

    draw();
    return [
      crumbs(['Medication Classifications', '#/']),
      el('h2', { textContent: 'Vocabulary' }),
      ...(viewing ? [] : [wordForm(null, async (values) => {
        await run(db.from('vocabulary').insert(values).select('id').single());
        searchBox.value = '';
        await refresh();
      })]),
      el('div', { className: 'find-med' }, searchBox), empty, rows,
    ];
  }

  // ---- Moving between pages ----

  function hasUnsavedText(area = detailPage) {
    return [...area.querySelectorAll('[data-original]')].some((t) => t.value !== t.dataset.original);
  }

  async function render() {
    if (!userId) return;
    if (location.hash === shownHash) return;
    if (hasUnsavedText() && !confirm('Leave without saving your note?')) {
      history.pushState(null, '', shownHash || '#/');
      return;
    }
    shownHash = location.hash;
    const thisRender = ++renderCount;
    const [slug, id] = location.hash.replace(/^#\/?/, '').split('/');
    const isVocabulary = slug === 'vocabulary';
    const isClass = isVocabulary || Object.hasOwn(classNames, slug);

    classesPage.hidden = isClass;
    detailPage.hidden = !isClass;
    detailPage.replaceChildren();
    window.scrollTo(0, 0);
    openPanel = null;
    if (!isClass) {
      allClassesPage(() => thisRender === renderCount);
      return;
    }

    detailPage.append(el('p', { textContent: 'Loading...' }));
    let content;
    try {
      if (isVocabulary) content = await vocabularyPage();
      else content = await (id ? medPage(slug, id) : classPage(slug));
    } catch (error) {
      const line = errorText();
      line.textContent = friendly(error);
      content = [crumbs(['Medication Classifications', '#/']), line,
        button('Try again', 'button', () => { shownHash = null; render(); })];
    }
    // Ignore a slow answer for a page the user has already left.
    if (thisRender === renderCount) detailPage.replaceChildren(...content);
  }

  window.addEventListener('hashchange', render);
  viewSwitch.addEventListener('change', () => {
    if (hasUnsavedText() && !confirm('Leave without saving your note?')) {
      viewSwitch.checked = viewing;
      return;
    }
    viewing = viewSwitch.checked;
    detailPage.replaceChildren();
    shownHash = null;
    render();
  });
  document.addEventListener('paste', (event) => openPanel?.paste(event));
  window.addEventListener('beforeunload', (event) => {
    if (hasUnsavedText()) event.preventDefault();
  });

  return {
    // Supabase repeats its "signed in" event, so only the first one counts.
    // Otherwise returning to the tab would wipe a half-written note.
    start(client, id) {
      if (userId === id) return;
      db = client;
      userId = id;
      pictures.start(client, id);
      window.vocabularyMarks.watch(detailPage);
      // Notes still work without underlines, so a failure here stays quiet.
      loadVocabulary().catch(() => {});
      shownHash = null;
      render();
    },
    stop() {
      userId = null;
      pictures.stop();
      window.vocabularyMarks.use([]);
      viewing = false;
      viewSwitch.checked = false;
      shownHash = null;
      renderCount++;
      detailPage.replaceChildren();
      classTools.replaceChildren();
      showAll = false;
      search = '';
      hiddenClasses = new Set();
      showCounts([]);
    },
  };
})();
