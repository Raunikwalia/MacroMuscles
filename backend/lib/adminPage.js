// A tiny moderation page served at /admin. It asks for ADMIN_KEY and talks to /api/admin/*.
// Apple expects reported content to be acted on within 24 hours: check this page daily
// (set ADMIN_EMAIL to get an email for every new report).

function adminPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>MacroMuscles · Moderation</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; max-width: 860px; margin: 0 auto; padding: 24px 16px; background: #f5f5f5; color: #1a1a1a; }
  h1 { font-size: 22px; }
  .bar { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 16px; }
  input, select, button { font: inherit; padding: 8px 12px; border-radius: 8px; border: 1px solid #ccc; }
  button { cursor: pointer; background: #fff; }
  button.primary { background: #E53935; color: #fff; border-color: #E53935; }
  .card { background: #fff; border-radius: 12px; padding: 16px; margin-bottom: 12px; box-shadow: 0 1px 3px rgba(0,0,0,.08); }
  .meta { color: #666; font-size: 13px; margin-bottom: 8px; }
  .content { background: #fafafa; border-left: 3px solid #E53935; padding: 8px 12px; margin: 8px 0; white-space: pre-wrap; word-break: break-word; }
  .content img { max-width: 240px; max-height: 240px; display: block; margin-top: 8px; border-radius: 8px; }
  .actions { display: flex; gap: 8px; margin-top: 8px; }
  .tag { display: inline-block; background: #eee; border-radius: 6px; padding: 2px 8px; font-size: 12px; margin-right: 6px; }
  #msg { color: #666; }
</style>
</head>
<body>
<h1>Moderation queue</h1>
<div class="bar">
  <input id="key" type="password" placeholder="Admin key" autocomplete="off">
  <select id="status">
    <option value="open">Open</option>
    <option value="actioned">Actioned</option>
    <option value="dismissed">Dismissed</option>
  </select>
  <button class="primary" id="load">Load reports</button>
  <span id="msg"></span>
</div>
<div id="list"></div>
<script>
  const keyInput = document.getElementById('key');
  keyInput.value = sessionStorage.getItem('mm_admin_key') || '';
  const msg = (t) => { document.getElementById('msg').textContent = t; };

  async function api(path, options = {}) {
    const res = await fetch(path, {
      ...options,
      headers: { 'Content-Type': 'application/json', 'x-admin-key': keyInput.value, ...(options.headers || {}) }
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || res.statusText);
    return data;
  }

  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => (k === 'text' ? (node.textContent = v) : node.setAttribute(k, v)));
    children.forEach((c) => c && node.appendChild(c));
    return node;
  }

  async function load() {
    sessionStorage.setItem('mm_admin_key', keyInput.value);
    msg('Loading…');
    const list = document.getElementById('list');
    list.innerHTML = '';
    try {
      const reports = await api('/api/admin/reports?status=' + document.getElementById('status').value);
      msg(reports.length + ' report(s)');
      reports.forEach((r) => {
        const content = el('div', { class: 'content' });
        if (r.content && r.content.caption !== undefined) content.textContent = 'Post caption: ' + (r.content.caption || '(none)');
        else if (r.content && r.content.comment !== undefined) content.textContent = 'Comment: ' + r.content.comment;
        else if (r.target_type === 'user') content.textContent = 'User profile reported';
        else content.textContent = '(content already deleted)';
        if (r.content && r.content.image_url && r.content.image_url.startsWith('data:image/')) {
          content.appendChild(el('img', { src: r.content.image_url, alt: 'attached image' }));
        }
        if (r.content && r.content.hidden) content.appendChild(el('div', { class: 'meta', text: 'Currently hidden from users' }));

        const actions = el('div', { class: 'actions' });
        if (r.status === 'open') {
          [['dismiss', 'Dismiss (keep)'], ['remove', 'Remove content'], ['ban', 'Remove + ban user']].forEach(([action, label]) => {
            const b = el('button', { text: label });
            b.onclick = async () => {
              if (action === 'ban' && !confirm('Ban this user and hide all their posts and comments?')) return;
              try { await api('/api/admin/reports/' + r._id, { method: 'POST', body: JSON.stringify({ action }) }); load(); }
              catch (e) { alert(e.message); }
            };
            actions.appendChild(b);
          });
        }

        const who = (u) => (u ? u.name + ' <' + u.email + '>' : '(deleted user)');
        list.appendChild(el('div', { class: 'card' }, [
          el('div', {}, [el('span', { class: 'tag', text: r.target_type }), el('span', { class: 'tag', text: r.reason })]),
          el('div', { class: 'meta', text: new Date(r.createdAt).toLocaleString() + ' · reported by ' + who(r.reporter_id) + ' · about ' + who(r.target_user_id) + (r.target_user_id && r.target_user_id.banned ? ' (banned)' : '') }),
          content,
          r.details ? el('div', { class: 'meta', text: 'Reporter note: ' + r.details }) : null,
          actions
        ]));
      });
    } catch (e) {
      msg('Error: ' + e.message);
    }
  }

  document.getElementById('load').onclick = load;
  if (keyInput.value) load();
</script>
</body>
</html>`;
}

module.exports = { adminPage };
