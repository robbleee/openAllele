'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const note = byId('note');
  const steps = [...document.querySelectorAll('[data-step]')];
  let family;
  function showStep(step) {
    for (const button of steps) {
      const active = Number(button.dataset.step) === step;
      if (active) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
      byId('stage' + button.dataset.step).hidden = !active;
    }
    byId('stage' + step).querySelector('h2').focus();
  }
  function el(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }
  function findings(person) {
    if (person.diagnoses.length) return person.diagnoses.map(d =>
      d.site + ' cancer' + (d.age === null ? ' · age unknown' : ' at ' + d.age) + ' · ' + d.source
    ).join('; ');
    return person.historyStatus === 'unaffected' ? 'No personal cancer reported' : 'No cancer diagnosis recorded';
  }
  function selectPerson(person) {
    for (const button of byId('plot').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.person === person.id));
    }
    byId('personSummary').replaceChildren(el('strong', person.name), el('span', findings(person)));
    byId('flagPerson').value = person.id;
    const results = routes(family, person).map(hit => {
      const entry = document.createElement('article');
      entry.append(el('h3', hit.code), el('p', hit.reason));
      return entry;
    });
    byId('findings').replaceChildren(el('p', findings(person)), ...results);
  }
  function renderTree() {
    const plot = byId('plot');
    plot.replaceChildren();
    const people = new Map(family.people.map(p => [p.id, p]));
    const depths = new Map();
    function depth(person) {
      if (!depths.has(person.id)) {
        const parents = person.parents.map(id => depth(people.get(id)));
        depths.set(person.id, parents.length ? Math.max(...parents) + 1 : 0);
      }
      return depths.get(person.id);
    }
    const rows = [];
    for (const person of family.people) (rows[depth(person)] ??= []).push(person);
    const width = Math.max(300, ...rows.map(row => row.length * 126));
    const height = rows.length * 82;
    plot.style.minWidth = width + 'px';
    plot.style.height = height + 'px';
    const ns = 'http://www.w3.org/2000/svg';
    const wires = document.createElementNS(ns, 'svg');
    wires.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    wires.setAttribute('preserveAspectRatio', 'none');
    wires.setAttribute('aria-hidden', 'true');
    plot.append(wires);
    const positions = new Map();
    rows.forEach((row, r) => row.forEach((person, col) => {
      const x = width * (col + .5) / row.length, y = r * 82 + 22;
      positions.set(person.id, {x, y});
      const button = el('button', person.name);
      button.dataset.person = person.id;
      button.dataset.sex = person.sex;
      button.classList.toggle('affected', person.diagnoses.length > 0);
      button.style.left = x / width * 100 + '%';
      button.style.top = y + 'px';
      button.addEventListener('click', () => selectPerson(person));
      plot.append(button);
    }));
    for (const child of family.people) {
      const end = positions.get(child.id);
      for (const id of child.parents) {
        const start = positions.get(id);
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', 'M' + start.x + ' ' + (start.y + 34) + ' V' + (end.y - 22) + ' H' + end.x + ' V' + end.y);
        wires.append(path);
      }
    }
  }
  function build() {
    byId('noteError').textContent = '';
    try {
      const base = makePerson('sophie', 'Sophie', 'F', 32);
      family = draftHistory({name:'Walkthrough', index:base.id, people:[base]}, base.id, note.value,
        {matches, addRelative, relationshipSlots, parseHistory}).family;
      renderTree();
      byId('flagPerson').replaceChildren(...family.people.map(p => new Option(p.name, p.id)));
      const pending = family.historyDrafts[0].pending;
      const details = document.createElement('details');
      details.append(el('summary', 'Details to clarify (' + pending.length + ')'));
      for (const item of pending) details.append(el('p', item.raw + ' — ' + item.reason));
      byId('pending').replaceChildren(...(pending.length ? [details] : []));
      selectPerson(family.people.find(p => p.diagnoses.length) || family.people[0]);
      for (const button of steps) button.disabled = false;
      showStep(2);
    } catch (error) {
      byId('noteError').textContent = error.message;
      note.focus();
    }
  }
  note.addEventListener('input', () => {
    for (const button of steps.slice(1)) button.disabled = true;
    byId('noteError').textContent = '';
  });
  byId('build').addEventListener('click', build);
  steps.forEach(b => b.addEventListener('click', () => showStep(Number(b.dataset.step))));
  document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => showStep(1)));
  byId('toFlags').addEventListener('click', () => showStep(3));
  byId('flagPerson').addEventListener('change', e => selectPerson(family.people.find(p => p.id === e.target.value)));
})();
