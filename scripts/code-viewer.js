// Shows the code of the Monthly Planner page.
// The files are in code/monthly-planner. To add a file, copy it there and list it here.
(() => {
  const FOLDER = '../code/monthly-planner/';
  const FILES = ['index.html', 'style.css', 'app.js'];

  const title = document.getElementById('code-title');
  const list = document.getElementById('file-list');
  const view = document.getElementById('file-view');
  const message = document.getElementById('file-message');
  const box = document.getElementById('code-box');
  const numbers = document.getElementById('line-numbers');
  const code = document.getElementById('code-text');

  function buildList() {
    for (const path of FILES) {
      const link = document.createElement('a');
      link.href = '#' + path;
      link.textContent = path;
      const item = document.createElement('li');
      item.append(link);
      list.append(item);
    }
  }

  async function showFile(path) {
    message.textContent = 'Loading...';
    message.hidden = false;
    box.hidden = true;
    let text;
    try {
      const response = await fetch(FOLDER + path);
      if (!response.ok) throw new Error(response.status);
      text = await response.text();
    } catch {
      text = null;
    }
    // Another file may have been opened while this one was loading.
    if (currentPath() !== path) return;
    if (text === null) {
      message.textContent = 'This file could not be loaded. Try again.';
      return;
    }
    const lineCount = text.replace(/\n$/, '').split('\n').length;
    numbers.textContent = Array.from({ length: lineCount }, (_, i) => i + 1).join('\n');
    code.textContent = text;
    message.hidden = true;
    box.hidden = false;
    box.scrollTo(0, 0);
  }

  function currentPath() {
    return decodeURIComponent(location.hash.slice(1));
  }

  function show() {
    const path = currentPath();
    const isFile = FILES.includes(path);
    title.textContent = isFile ? path : 'Monthly Planner';
    document.title = title.textContent;
    list.hidden = isFile;
    view.hidden = !isFile;
    window.scrollTo(0, 0);
    if (isFile) showFile(path);
  }

  buildList();
  window.addEventListener('hashchange', show);
  show();
})();
