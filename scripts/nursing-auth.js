// Login for the Nursing page.
// The publishable key is meant to be public. Private data is protected by
// Row Level Security rules in Supabase, not by hiding this page.
(function () {
  const SUPABASE_URL = 'https://bxarmlehblucugrzjyah.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_bYVMvk8O8IHufpcv5rMWFA_dHITpmpQ';

  const $ = (id) => document.getElementById(id);
  const views = ['loading', 'login', 'forgot', 'new-password', 'app'];
  const hash = new URLSearchParams(location.hash.slice(1));
  let recovering = hash.get('type') === 'recovery';

  function show(name) {
    views.forEach((v) => { $('view-' + v).hidden = v !== name; });
  }

  function message(id, text, isError) {
    $(id).textContent = text;
    $(id).classList.toggle('error', Boolean(isError));
  }

  function friendly(error) {
    if (error.code === 'invalid_credentials') return 'That email or password is not right.';
    if (error.status === 429) return 'Too many tries. Wait a few minutes, then try again.';
    if (error.name === 'AuthRetryableFetchError') return 'Could not reach the server. Check your connection and try again.';
    return error.message;
  }

  // Runs a form's action once at a time and shows any error next to it.
  function onSubmit(formId, messageId, action) {
    $(formId).addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = event.target.querySelector('button[type="submit"]');
      button.disabled = true;
      message(messageId, '');
      try {
        await action();
      } catch (error) {
        message(messageId, friendly(error), true);
      } finally {
        button.disabled = false;
      }
    });
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recovering = true;
    if (!session) {
      recovering = false;
      window.nursingNotes.stop();
      if ($('view-forgot').hidden) show('login');
    } else {
      show(recovering ? 'new-password' : 'app');
      // Wait for this callback to finish before asking Supabase for data.
      setTimeout(() => window.nursingNotes.start(client, session.user.id), 0);
    }
  });

  if (hash.get('error_description')) {
    message('login-message', 'That link has expired or was already used. Request a new one below.', true);
    history.replaceState(null, '', location.pathname);
  }

  onSubmit('login-form', 'login-message', async () => {
    const { error } = await client.auth.signInWithPassword({
      email: $('login-email').value.trim(),
      password: $('login-password').value,
    });
    if (error) throw error;
    $('login-form').reset();
  });

  onSubmit('forgot-form', 'forgot-message', async () => {
    const { error } = await client.auth.resetPasswordForEmail($('forgot-email').value.trim(), {
      redirectTo: location.origin + location.pathname,
    });
    if (error) throw error;
    message('forgot-message', 'If that email has an account, a reset link is on its way.');
  });

  onSubmit('new-password-form', 'new-password-message', async () => {
    const password = $('new-password').value;
    if (password !== $('new-password-again').value) throw new Error('The passwords do not match.');
    const { error } = await client.auth.updateUser({ password });
    if (error) throw error;
    recovering = false;
    $('new-password-form').reset();
    show('app');
  });

  $('show-forgot').addEventListener('click', () => {
    $('forgot-email').value = $('login-email').value;
    message('forgot-message', '');
    show('forgot');
  });

  $('show-login').addEventListener('click', () => show('login'));

  $('log-out').addEventListener('click', async () => {
    // "local" logs out this device only.
    await client.auth.signOut({ scope: 'local' });
  });
})();
