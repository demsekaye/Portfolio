// Medications and notes for the Nursing page.
// Addresses: "#/" lists classifications, "#/<classification>" lists its
// medications, and "#/<classification>/<medication id>" shows one medication.
window.nursingNotes = (function () {
  const SECTIONS = [
    ['indications', 'Indications'],
    ['side_effects', 'Side Effects'],
    ['adverse_effects', 'Adverse Effects'],
    ['nursing_actions', 'Nursing Actions'],
    ['contraindications', 'Contraindications'],
    ['dose', 'Dose'],
  ];
  const SOURCES = [['uworld', 'UWorld'], ['ati', 'ATI']];

  const classesPage = document.getElementById('page-classes');
  const detailPage = document.getElementById('page-detail');
  const classNames = {};
  classesPage.querySelectorAll('.med-box').forEach((box) => {
    classNames[box.getAttribute('href').slice(2)] = box.textContent;
  });

  let db = null;
  let userId = null;
  let shownHash = null;
  let renderCount = 0;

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

  // ---- One classification ----

  async function classPage(slug) {
    const meds = await run(db.from('medications').select('id, name').eq('classification', slug));
    const list = el('ul', { className: 'med-grid' });
    const empty = el('p', { textContent: 'No medications yet.' });

    function draw() {
      meds.sort((a, b) => a.name.localeCompare(b.name));
      list.replaceChildren(...meds.map((med) => el('li', {},
        el('a', { className: 'med-box', href: `#/${slug}/${med.id}`, textContent: med.name }))));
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
        meds.push(await run(db.from('medications').insert({ classification: slug, name }).select('id, name').single()));
        input.value = '';
        draw();
        input.focus();
      });
    });

    draw();
    return [
      crumbs(['Medication Classifications', '#/']),
      el('h2', { textContent: classNames[slug] }),
      form, errorLine, empty, list,
    ];
  }

  // ---- One medication ----

  // The box for adding a note, or editing one when `note` is given.
  function noteForm(note, onSave, onCancel) {
    const chosen = note ? note.source : 'uworld';
    const group = 'source-' + Math.random().toString(36).slice(2);
    const choice = el('fieldset', { className: 'source-choice' }, el('legend', { className: 'sr-only', textContent: 'Source' }));
    SOURCES.forEach(([value, label]) => {
      choice.append(el('label', { className: value },
        el('input', { type: 'radio', name: group, value, checked: value === chosen }), label));
    });
    const text = el('textarea', { maxLength: 10000, required: true, value: note ? note.body : '' });
    text.setAttribute('aria-label', 'Details');
    text.dataset.original = text.value;
    const errorLine = errorText();
    const form = el('form', { className: 'note-form' }, choice, text, errorLine,
      el('div', { className: 'actions' },
        el('button', { type: 'submit', className: 'button', textContent: 'Save' }),
        button('Cancel', 'button quiet', onCancel)));
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const body = text.value.trim();
      if (!body) return;
      attempt(form, errorLine, () => onSave({ body, source: form.querySelector('input:checked').value }));
    });
    return form;
  }

  function sectionBox(medId, section, label, notes) {
    const box = el('section', { className: 'section-box' }, el('h3', { textContent: label }));
    const list = el('div');
    const footer = el('div');

    function noteRow(note) {
      const row = el('div', { className: 'note from-' + note.source });
      const sourceName = SOURCES.find(([value]) => value === note.source)[1];
      const errorLine = errorText();

      function view() {
        row.replaceChildren(
          el('span', { className: 'sr-only', textContent: 'From ' + sourceName + ': ' }),
          el('p', { textContent: note.body }),
          el('div', { className: 'actions' },
            button('Edit', 'link-button', edit),
            button('Delete', 'link-button', remove)),
          errorLine);
      }

      function edit() {
        const form = noteForm(note, async (changes) => {
          const saved = await run(db.from('medication_notes').update(changes).eq('id', note.id).select('id, section, source, body').single());
          row.replaceWith(noteRow(saved));
        }, view);
        row.replaceChildren(form);
        form.querySelector('textarea').focus();
      }

      function remove() {
        if (!confirm('Delete this note?')) return;
        attempt(row, errorLine, async () => {
          await run(db.from('medication_notes').delete().eq('id', note.id));
          row.remove();
        });
      }

      view();
      return row;
    }

    function showAddButton() {
      const add = button('Add details', 'button quiet', showForm);
      add.setAttribute('aria-label', 'Add details to ' + label);
      footer.replaceChildren(add);
    }

    function showForm() {
      const form = noteForm(null, async (values) => {
        const saved = await run(db.from('medication_notes')
          .insert({ medication_id: medId, section, ...values })
          .select('id, section, source, body').single());
        list.append(noteRow(saved));
        showAddButton();
        footer.querySelector('button').focus();
      }, showAddButton);
      footer.replaceChildren(form);
      form.querySelector('textarea').focus();
    }

    notes.forEach((note) => list.append(noteRow(note)));
    showAddButton();
    box.append(list, footer);
    return box;
  }

  async function medPage(slug, id) {
    const [med, notes] = await Promise.all([
      run(db.from('medications').select('id, name').eq('id', id).eq('classification', slug).maybeSingle()),
      run(db.from('medication_notes').select('id, section, source, body').eq('medication_id', id).order('created_at')),
    ]);
    const trail = crumbs(['Medication Classifications', '#/'], [classNames[slug], '#/' + slug]);
    if (!med) return [trail, el('p', { textContent: 'This medication was not found.' })];

    const title = el('h2', { textContent: med.name });
    const errorLine = errorText();
    const actions = el('div', { className: 'actions' },
      button('Rename', 'link-button', () => {
        const name = (prompt('Medication name', med.name) || '').trim();
        if (!name || name === med.name) return;
        attempt(actions, errorLine, async () => {
          await run(db.from('medications').update({ name }).eq('id', id).select('id').single());
          med.name = name;
          title.textContent = name;
        });
      }),
      button('Delete medication', 'link-button', () => {
        if (!confirm(`Delete ${med.name} and all of its notes? This cannot be undone.`)) return;
        attempt(actions, errorLine, async () => {
          await run(db.from('medications').delete().eq('id', id));
          detailPage.replaceChildren();
          location.replace('#/' + slug);
        });
      }));

    return [
      trail, title, actions, errorLine,
      el('div', { className: 'source-key' },
        ...SOURCES.map(([value, label]) => el('span', { className: 'from-' + value, textContent: label }))),
      el('div', { className: 'section-grid' }, ...SECTIONS.map(([key, label]) =>
        sectionBox(id, key, label, notes.filter((note) => note.section === key)))),
    ];
  }

  // ---- Moving between pages ----

  function hasUnsavedText() {
    return [...detailPage.querySelectorAll('textarea')].some((t) => t.value !== t.dataset.original);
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
    const isClass = Object.hasOwn(classNames, slug);

    classesPage.hidden = isClass;
    detailPage.hidden = !isClass;
    detailPage.replaceChildren();
    window.scrollTo(0, 0);
    if (!isClass) return;

    detailPage.append(el('p', { textContent: 'Loading...' }));
    let content;
    try {
      content = await (id ? medPage(slug, id) : classPage(slug));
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
      shownHash = null;
      render();
    },
    stop() {
      userId = null;
      shownHash = null;
      renderCount++;
      detailPage.replaceChildren();
    },
  };
})();
