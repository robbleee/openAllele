const histories = {
  g: ['Margaret, 78', 'Ovarian cancer at 53 · Family reported'],
  h: ['Peter, 81', 'No cancer diagnosis recorded'],
  f: ['David, 58', 'No cancer diagnosis recorded'],
  m: ['Helen, 56', 'Breast cancer at 36 · Pathology report'],
  a: ['Ruth, 52', 'Breast cancer at 44 · Family reported'],
  b: ['Daniel, 29', 'No cancer diagnosis recorded'],
  s: ['Sophie, 32', 'Index person · No cancer diagnosis recorded']
};
const relatives = document.querySelectorAll('.tree button');
for (const button of relatives) {
  button.setAttribute('aria-pressed', String(button.dataset.id === 'm'));
  button.addEventListener('click', () => {
    for (const other of relatives) other.setAttribute('aria-pressed', String(other === button));
    const [name, history] = histories[button.dataset.id];
    document.querySelector('#relative').textContent = name;
    document.querySelector('#history').textContent = history;
  });
}
