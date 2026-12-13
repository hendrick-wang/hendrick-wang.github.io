(() => {
  const byId = id => document.getElementById(id);
  const root = document.documentElement;
  const theme = byId('theme-toggle');
  function toggleLabel() {
    theme.setAttribute('aria-pressed', root.dataset.theme === 'ink');
  }
  toggleLabel();
  theme.addEventListener('click', () => {
    const next = root.dataset.theme === 'ink' ? 'light' : 'ink';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch {}
    toggleLabel();
  });
  const form = byId('book-form');
  const preview = byId('mail-preview');
  const email = byId('chat-address').textContent;
  const topic = form.elements.topic;
  const wechat = byId('wechat-id');

  async function copy(text, source, status) {
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      // Local files and restricted browsers can block the Clipboard API.
      const selection = window.getSelection();
      selection.selectAllChildren(source);
      try { copied = document.execCommand('copy'); } catch {}
      if (copied) selection.removeAllRanges();
    }
    status.textContent = copied
      ? 'Copied'
      : 'Copy the selected text manually.';
    window.setTimeout(() => { status.textContent = ''; }, 3500);
  }

  byId('chat-copy-id').addEventListener('click', () => {
    copy(wechat.textContent, wechat, byId('chat-id-status'));
  });
  byId('pv-copy').addEventListener('click', () => {
    const draft = 'To: ' + email + '\nSubject: ' + byId('pv-subject').textContent
      + '\n\n' + byId('pv-body').textContent;
    copy(draft, byId('chat-draft'), byId('chat-copy-status'));
  });

  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (localZone) form.elements.tz.value = localZone;
  form.addEventListener('input', () => {
    topic.setCustomValidity('');
    if (preview.open) preview.close();
    byId('chat-copy-status').textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    const value = field => data.get(field).trim();
    const message = value('topic');
    if (!message) {
      topic.setCustomValidity('Please enter a topic.');
      topic.reportValidity();
      return;
    }

    // Keep the wall time as typed, even if the visitor chose another time zone.
    const [day, time] = value('when').split('T');
    const date = new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', {
      weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'
    });
    const name = value('name');
    const kind = value('kind');
    const role = value('role');
    const title = kind === 'other' ? '' : ', ' + kind;
    const affiliation = role ? ' at ' + role : '';
    const subject = '[Chat request] ' + name + ' — ' + Array.from(message.split('\n')[0]).slice(0, 60).join('');
    const body = [
      'Hi Yuheng,',
      'I’m ' + name + title + affiliation + '.',
      message,
      'Would ' + date + ' at ' + time + ' (' + value('tz') + ') work for a chat ' + value('channel') + '? Feel free to suggest another time.',
      'Best,\n' + name
    ].join('\n\n');

    byId('pv-to').textContent = email;
    byId('pv-subject').textContent = subject;
    byId('pv-body').textContent = body;
    byId('pv-mailto').href = 'mailto:' + email + '?subject=' + encodeURIComponent(subject)
      + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'));

    preview.showModal();
    preview.scrollTop = 0;
  });

  byId('chat-copy-id').hidden = false;
  preview.querySelector('.close').onclick = () => preview.close();
  preview.querySelector('.edit').onclick = () => {
    preview.close();
    topic.focus();
  };
  preview.addEventListener('click', e => {
    if (e.target === preview) preview.close();
  });
  form.hidden = false;
})();
