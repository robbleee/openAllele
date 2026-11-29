const morgan = examples().find(family => family.name === 'Morgan family');
const relationships = {
  g: "Sophie's grandmother", h: "Sophie's grandfather",
  m: "Sophie's mother", f: "Sophie's father", a: "Sophie's aunt",
  b: "Sophie's brother", s: 'Index person'
};
const relatives = document.querySelectorAll('.tree button');

function selectRelative(id) {
  const person = morgan.people.find(relative => relative.id === id);
  const diagnosis = person.diagnoses[0];
  for (const button of relatives) {
    button.setAttribute('aria-pressed', String(button.dataset.id === id));
  }
  document.querySelector('#relative').textContent = person.name;
  document.querySelector('#relation').textContent = relationships[id] + ' · Age ' + person.age;
  document.querySelector('#history').textContent = diagnosis
    ? diagnosis.site + ' cancer at ' + diagnosis.age : 'No cancer diagnosis recorded';
  document.querySelector('#source').textContent = diagnosis
    ? [diagnosis.source, diagnosis.ref].filter(Boolean).join(' · ') : 'No diagnosis source recorded';
}

for (const button of relatives) {
  button.addEventListener('click', () => selectRelative(button.dataset.id));
}
selectRelative('m');

fetch('/api/account', {cache: 'no-store'})
  .then(response => response.ok ? response.json() : null)
  .then(account => {
    if (!account?.email) return;
    const workspace = document.querySelector('.case-heading a');
    workspace.className = 'primary';
    workspace.textContent = 'Open workspace';
    document.querySelector('#accountNav').replaceChildren(workspace);
  })
  .catch(() => {});
