// Images inside details. Files live in a private Supabase bucket, in a folder
// named after the account, and are shown through links that expire.
window.noteImages = (function () {
  const BUCKET = 'note-images';
  const LONGEST_SIDE = 1600;
  const LINK_SECONDS = 24 * 60 * 60;

  let store = null;
  let folder = null;
  let links = new Map();

  function toBlob(canvas, type) {
    return new Promise((resolve) => { canvas.toBlob(resolve, type, 0.9); });
  }

  // Shrinks an image so it loads quickly and does not fill up storage.
  async function shrink(file) {
    let picture;
    try {
      picture = await createImageBitmap(file);
    } catch (error) {
      throw new Error('That image could not be read. Try a PNG or JPG.');
    }
    const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    // Some browsers cannot make WebP and quietly return a large PNG instead.
    let blob = await toBlob(canvas, 'image/webp');
    if (blob?.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg');
    if (!blob) throw new Error('That image could not be read. Try a PNG or JPG.');
    return blob;
  }

  // Gets the image files out of a paste. Word and Excel add a picture of the
  // text they copy, so a paste that has text is treated as text.
  function fromPaste(event) {
    const data = event.clipboardData;
    if (!data || data.getData('text/plain').trim()) return [];
    return [...data.files].filter((file) => file.type.startsWith('image/'));
  }

  const canReadClipboard = Boolean(navigator.clipboard?.read);

  async function fromClipboard() {
    let items;
    try {
      items = await navigator.clipboard.read();
    } catch (error) {
      throw new Error('Your browser did not allow pasting. Try Ctrl+V or Cmd+V in the text box.');
    }
    const files = [];
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) files.push(await item.getType(type));
    }
    if (!files.length) throw new Error('There is no image on your clipboard.');
    return files;
  }

  async function upload(blob) {
    const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${folder}/${crypto.randomUUID()}.${extension}`;
    const { error } = await store.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
    if (error) throw error;
    links.set(path, URL.createObjectURL(blob));
    return path;
  }

  // Leftover files are harmless, so a failed cleanup is not reported.
  async function remove(paths) {
    if (paths.length) await store.remove(paths).catch(() => {});
  }

  async function prepare(paths) {
    const missing = paths.filter((path) => !links.has(path));
    if (!missing.length) return;
    const { data } = await store.createSignedUrls(missing, LINK_SECONDS);
    (data || []).forEach((item) => { if (item.signedUrl) links.set(item.path, item.signedUrl); });
  }

  // An <img> that asks for a fresh link once if its link has expired.
  function show(path) {
    const img = document.createElement('img');
    img.alt = 'Image in this detail';
    img.decoding = 'async';
    if (links.has(path)) img.src = links.get(path);
    async function refresh() {
      links.delete(path);
      await prepare([path]);
      if (links.has(path)) img.src = links.get(path);
      else img.alt = 'Image could not be loaded';
    }
    img.addEventListener('error', refresh, { once: true });
    if (!img.src) refresh();
    return img;
  }

  // Opens an image large, over the page. Click anywhere or press Esc to close.
  function enlarge(path) {
    const dialog = document.createElement('dialog');
    dialog.className = 'image-viewer';
    dialog.setAttribute('aria-label', 'Image');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'button quiet';
    close.textContent = 'Close';
    dialog.append(show(path), close);
    dialog.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  return {
    start(client, userId) { store = client.storage.from(BUCKET); folder = userId; },
    stop() {
      document.querySelector('.image-viewer')?.close();
      links.forEach((link) => { if (link.startsWith('blob:')) URL.revokeObjectURL(link); });
      links = new Map();
    },
    shrink, fromPaste, fromClipboard, canReadClipboard, upload, remove, prepare, show, enlarge,
  };
})();
