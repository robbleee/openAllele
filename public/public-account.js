fetch('/api/account', {cache: 'no-store'})
  .then(response => response.ok ? response.json() : null)
  .then(account => {
    if (!account?.email) return;
    const workspace = document.querySelector('.case-heading a') || document.createElement('a');
    workspace.href = '/app';
    workspace.className = 'primary';
    workspace.textContent = 'Open workspace';
    document.querySelector('#accountNav').replaceChildren(workspace);
  })
  .catch(() => {});
