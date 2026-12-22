// Medications and notes for the Nursing page.
// Addresses: "#/" lists classifications, "#/<classification>" lists its
// medications, and "#/<classification>/<medication id>" shows one medication.
window.nursingNotes = (function () {
  const SECTIONS = [
    ['mechanism_of_action', 'Mechanism of Action'],
    ['indications', 'Indications'],
    ['side_effects', 'Side Effects'],
    ['adverse_effects', 'Adverse Effects'],
    ['nursing_actions', 'Nursing Actions'],
    ['contraindications', 'Contraindications'],
    ['dose', 'Dose'],
  ];
  const SOURCES = [['uworld', 'UWorld'], ['ati', 'ATI']];
  const NOTE_FIELDS = 'id, parent_id, section, source, body, long_note, images';
  const MAX_IMAGES = 12;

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
    const brand = await window.findBrandNames(med.name);
    if (brand === null) return;
    const { error } = await db.from('medications').update({ brand }).eq('id', med.id).is('brand', null);
    if (error) return;
    med.brand = brand;
    onFound();
  }

  // ---- One classification ----

  async function classPage(slug) {
    const meds = await run(db.from('medications').select('id, name, brand').eq('classification', slug));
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
        const brand = await window.findBrandNames(name);
        meds.push(await run(db.from('medications').insert({ classification: slug, name, brand }).select('id, name, brand').single()));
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
      ...(viewing ? [] : [form, errorLine]), empty, list,
    ];
  }

  // ---- One medication ----

  // The box for adding a detail, or editing one when `note` is given.
  function noteForm(note, source, onSave, onCancel) {
    const group = 'source-' + Math.random().toString(36).slice(2);
    const choice = el('fieldset', { className: 'source-choice' }, el('legend', { className: 'sr-only', textContent: 'Source' }));
    SOURCES.forEach(([value, label]) => {
      choice.append(el('label', { className: value },
        el('input', { type: 'radio', name: group, value, checked: value === source }), label));
    });
    const text = el('textarea', { maxLength: 10000, value: note ? note.body : '', placeholder: 'Type, or paste an image' });
    text.setAttribute('aria-label', 'Details');
    text.dataset.original = text.value;
    const errorLine = errorText();

    // Each image is either saved already (path) or waiting to be saved (blob).
    const before = note ? note.images : [];
    let images = before.map((path) => ({ path }));
    const previews = el('div', { className: 'thumbs' });

    function drawPreviews() {
      previews.replaceChildren(...images.map((image) => {
        const picture = image.path ? pictures.show(image.path)
          : el('img', { src: image.preview, alt: 'Image to add' });
        return el('div', { className: 'thumb' }, picture,
          iconButton('close', 'Remove image', () => {
            images = images.filter((other) => other !== image);
            changed();
          }));
      }));
    }

    function changed() {
      text.dataset.imagesChanged = 'yes';
      drawPreviews();
    }

    function addImages(getFiles) {
      return attempt(form, errorLine, async () => {
        for (const file of await getFiles()) {
          if (images.length >= MAX_IMAGES) throw new Error(`A detail can have up to ${MAX_IMAGES} images.`);
          const blob = await pictures.shrink(file);
          images.push({ blob, preview: URL.createObjectURL(blob) });
          changed();
        }
      });
    }

    const picker = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    picker.addEventListener('change', async () => {
      await addImages(() => [...picker.files]);
      picker.value = '';
    });

    function cancel() {
      // Clears files from a save that uploaded images but then failed.
      pictures.remove(images.filter((image) => image.blob && image.path).map((image) => image.path));
      onCancel();
    }

    const form = el('form', { className: 'note-form' }, choice, text, previews, picker,
      el('div', { className: 'image-tools' },
        button('Add image', 'link-button', () => picker.click()),
        ...(pictures.canReadClipboard
          ? [button('Paste image', 'link-button', () => addImages(pictures.fromClipboard))] : [])),
      errorLine,
      el('div', { className: 'actions' },
        el('button', { type: 'submit', className: 'button', textContent: 'Save' }),
        button('Cancel', 'button quiet', cancel)));

    form.addEventListener('paste', (event) => {
      const files = pictures.fromPaste(event);
      if (!files.length) return;
      event.preventDefault();
      addImages(() => files);
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const body = text.value.trim();
      if (!body && !images.length) {
        errorLine.textContent = 'Type something or add an image first.';
        return;
      }
      attempt(form, errorLine, async () => {
        for (const image of images) {
          if (!image.path) image.path = await pictures.upload(image.blob);
        }
        const paths = images.map((image) => image.path);
        await onSave({ body, source: form.querySelector('input:checked').value, images: paths });
        pictures.remove(before.filter((path) => !paths.includes(path)));
      });
    });

    drawPreviews();
    return form;
  }

  // The panel on the right that shows a detail's longer note.
  function sidePanel() {
    const node = el('aside', { className: 'side-panel', hidden: true });
    node.setAttribute('aria-label', 'Longer note');
    let current = null;

    function okToLeave() {
      return !hasUnsavedText(node) || confirm('Leave without saving your note?');
    }

    function close() {
      if (current) current.line.classList.remove('selected');
      current = null;
      node.hidden = true;
      node.replaceChildren();
    }

    function draw(...content) {
      const { note, label } = current;
      node.replaceChildren(
        el('div', { className: 'panel-top' },
          el('span', { className: 'panel-label', textContent: label }),
          iconButton('close', 'Close', () => { if (okToLeave()) close(); })),
        el('h3', { textContent: note.body || 'Image' }),
        ...content);
    }

    function read() {
      draw(el('p', { className: 'long-text', textContent: current.note.long_note }),
        ...(viewing ? [] : [button('Edit longer note', 'button quiet', write)]));
    }

    function write() {
      const { note, refresh } = current;
      const text = el('textarea', { maxLength: 20000, value: note.long_note || '', placeholder: 'Write a longer note' });
      text.setAttribute('aria-label', 'Longer note');
      text.dataset.original = text.value;
      const errorLine = errorText();
      const form = el('form', { className: 'note-form' }, text, errorLine,
        el('div', { className: 'actions' },
          el('button', { type: 'submit', className: 'button', textContent: 'Save' }),
          button('Cancel', 'button quiet', () => (note.long_note ? read() : close()))));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        // Saving an empty box removes the longer note.
        const long_note = text.value.trim() || null;
        attempt(form, errorLine, async () => {
          await run(db.from('medication_notes').update({ long_note }).eq('id', note.id).select('id').single());
          note.long_note = long_note;
          refresh();
          if (current?.note !== note) return;
          if (long_note) read();
          else close();
        });
      });
      draw(form);
      text.focus();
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
        if (note.long_note) read();
        else write();
        // The boxes may have moved to make room, so keep this one in sight.
        line.scrollIntoView({ block: 'nearest' });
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

  function sectionBox(medId, section, label, notes, panel) {
    const box = el('section', { className: 'section-box' }, el('h3', { textContent: label }));
    const list = el('div');
    const footer = el('div');

    function save(values) {
      return run(db.from('medication_notes')
        .insert({ medication_id: medId, section, ...values }).select(NOTE_FIELDS).single());
    }

    // One detail with its subdetails under it. Subdetails do not nest further.
    function noteRow(note) {
      const isSub = Boolean(note.parent_id);
      const line = el('div');
      const errorLine = errorText();
      const subs = el('div', { className: 'subnotes' });
      const subForm = el('div', { className: 'subnotes' });
      const row = el('div', {}, line, errorLine, subs, subForm);

      function view() {
        const selected = line.classList.contains('selected');
        const canOpen = Boolean(note.long_note) || !viewing;
        const open = () => panel.open(note, line, label, view);
        const sourceName = SOURCES.find(([value]) => value === note.source)[1];

        const text = el('p', {}, el('span', { className: 'sr-only', textContent: `From ${sourceName}: ` }),
          note.body || el('span', { className: 'nothing', textContent: 'Image' }));
        if (note.long_note) {
          const mark = icon('long');
          mark.classList.add('long-mark');
          text.append(' ', mark, el('span', { className: 'sr-only', textContent: ' Has a longer note.' }));
        }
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
          ...(viewing ? [] : [el('div', { className: 'note-tools' },
            ...(isSub ? [] : [iconButton('add', 'Add subdetail', addSub)]),
            iconButton('edit', 'Edit', edit),
            iconButton('remove', 'Delete', remove))]),
          text,
          ...(note.images.length ? [el('div', { className: 'thumbs' }, ...note.images.map((path) => {
            const thumb = button('', 'thumb', () => pictures.enlarge(path));
            thumb.setAttribute('aria-label', 'Enlarge image');
            thumb.append(pictures.show(path));
            return thumb;
          }))] : []),
          ...(note.long_note ? [el('div', { className: 'hover-note', textContent: note.long_note })] : []));
        line.querySelector('.hover-note')?.setAttribute('aria-hidden', 'true');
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
        if (subForm.childElementCount) {
          subForm.querySelector('textarea').focus();
          return;
        }
        const form = noteForm(null, note.source, async (values) => {
          subs.append(noteRow(await save({ parent_id: note.id, ...values })));
          subForm.replaceChildren();
        }, () => subForm.replaceChildren());
        subForm.append(form);
        form.querySelector('textarea').focus();
      }

      view();
      notes.filter((other) => other.parent_id === note.id).forEach((sub) => subs.append(noteRow(sub)));
      return row;
    }

    function showAddButton() {
      const add = button('Add details', 'button quiet', showForm);
      add.setAttribute('aria-label', 'Add details to ' + label);
      footer.replaceChildren(add);
    }

    function showForm() {
      const form = noteForm(null, 'uworld', async (values) => {
        list.append(noteRow(await save(values)));
        showAddButton();
        footer.querySelector('button').focus();
      }, showAddButton);
      footer.replaceChildren(form);
      form.querySelector('textarea').focus();
    }

    notes.filter((note) => !note.parent_id).forEach((note) => list.append(noteRow(note)));
    if (!viewing) showAddButton();
    else if (!notes.length) footer.append(el('p', { className: 'nothing', textContent: 'No notes yet.' }));
    box.append(list, footer);
    return box;
  }

  async function medPage(slug, id) {
    const [med, notes] = await Promise.all([
      run(db.from('medications').select('id, name, brand').eq('id', id).eq('classification', slug).maybeSingle()),
      run(db.from('medication_notes').select(NOTE_FIELDS).eq('medication_id', id).order('created_at')),
    ]);
    const trail = crumbs(['Medication Classifications', '#/'], [classNames[slug], '#/' + slug]);
    await pictures.prepare(notes.flatMap((note) => note.images));
    if (!med) return [trail, el('p', { textContent: 'This medication was not found.' })];

    const panel = sidePanel();
    const heading = el('div', { className: 'med-heading' });
    const errorLine = errorText();

    function showHeading() {
      heading.replaceChildren(
        el('h2', {}, el('span', { textContent: med.name }), ...brandLine(med)),
        ...(viewing ? [] : [el('div', { className: 'note-tools' },
          iconButton('edit', 'Edit medication name', editHeading),
          iconButton('remove', 'Delete medication', removeMed))]));
    }

    function editHeading() {
      const name = el('input', { type: 'text', value: med.name, maxLength: 120, required: true });
      const brand = el('input', { type: 'text', value: med.brand || '', maxLength: 200 });
      const form = el('form', { className: 'med-form' },
        el('label', {}, 'Generic name', name),
        el('label', {}, 'Brand name', brand),
        el('div', { className: 'actions' },
          el('button', { type: 'submit', className: 'button', textContent: 'Save' }),
          button('Cancel', 'button quiet', showHeading)));
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const changes = { name: name.value.trim(), brand: brand.value.trim() };
        if (!changes.name) return;
        attempt(form, errorLine, async () => {
          // A new generic name with an untouched brand gets a fresh lookup.
          if (changes.name !== med.name && changes.brand === (med.brand || '')) {
            changes.brand = await window.findBrandNames(changes.name);
          }
          Object.assign(med, await run(db.from('medications').update(changes).eq('id', id).select('id, name, brand').single()));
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
        pictures.remove((gone || []).flatMap((each) => each.images));
        detailPage.replaceChildren();
        location.replace('#/' + slug);
      });
    }

    showHeading();
    if (!viewing) fillBrand(med, () => { if (!heading.querySelector('form')) showHeading(); });

    return [
      trail, heading, errorLine,
      el('div', { className: 'source-key' },
        ...SOURCES.map(([value, label]) => el('span', { className: 'from-' + value, textContent: label }))),
      el('div', { className: 'med-layout' },
        el('div', { className: 'section-grid' }, ...SECTIONS.map(([key, label]) =>
          sectionBox(id, key, label, notes.filter((note) => note.section === key), panel))),
        panel.node),
    ];
  }

  // ---- Moving between pages ----

  function hasUnsavedText(area = detailPage) {
    return [...area.querySelectorAll('textarea')].some((t) => t.value !== t.dataset.original || t.dataset.imagesChanged);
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
      shownHash = null;
      render();
    },
    stop() {
      userId = null;
      pictures.stop();
      viewing = false;
      viewSwitch.checked = false;
      shownHash = null;
      renderCount++;
      detailPage.replaceChildren();
    },
  };
})();
