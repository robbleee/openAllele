const viewer = document.querySelector('#screenshot-view');
for (const link of document.querySelectorAll('.guide-image')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !viewer.showModal) return;
    event.preventDefault();
    viewer.querySelector('img').src = link.href;
    viewer.querySelector('p').textContent = link.querySelector('img').alt;
    viewer.showModal();
  });
}
viewer.querySelector('button').addEventListener('click', () => viewer.close());
