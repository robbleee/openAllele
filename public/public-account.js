fetch('/api/account', {cache: 'no-store'})
  .then(response => response.ok ? response.json() : null)
  .then(account => {
    if (!account?.email) return;
    if (document.querySelector('.home-overview')) {
      document.querySelector('#accountNav').replaceChildren();
      return;
    }
    const workspace = document.createElement('a');
    workspace.href = '/app';
    workspace.className = 'primary';
    workspace.textContent = 'Open workspace';
    document.querySelector('#accountNav').replaceChildren(workspace);
  })
  .catch(() => {});
