'use strict';

const guides = new Map([
  ['/guides/family-history', {
    title: 'Build a family history',
    intro: 'A pedigree is a family tree that also records health history. Start with one person, then add what you know about their relatives.',
    sections: [
      ['Draw the family', 'Open My trees and choose Create tree, or explore a fictional family already in the workspace. Add relatives to the person they belong to so that parents, partners and children stay connected.', 'morgan-pedigree', 'Three generations of the Morgan family, with Sophie selected.'],
      ['See the tree from either side', 'Select Sophie in the Morgan family and open Relatives. Helen appears as her mother and Ruth as her aunt. Select Helen instead and Ruth appears as her sister.', 'sophie-relatives', 'Sophie’s relatives listed by name and relationship, including Ruth, her aunt.'],
      ['Record where a diagnosis came from', 'Helen and Ruth both have breast cancer recorded. Helen’s entry cites a pathology report and an age at diagnosis of 36. Ruth’s entry records what the family reported, at age 44. In History, each diagnosis keeps its own source.', 'helen-history', 'Helen’s breast cancer record showing age 36, the pathology report and its reference.']
    ],
    action: 'Explore the workspace', href: '/app'
  }],
  ['/guides/import', {
    title: 'Bring a tree from CanRisk',
    intro: 'If you already have a pedigree in CanRisk, its text file can carry the family into openAllele without redrawing each relationship.',
    sections: [
      ['Choose the pedigree file', 'From My trees, choose Load CanRisk file and select your fictional pedigree. The importer accepts CanRisk versions 1–4 and BOADICEA versions 2.0 and 4.0.', 'tree-library', 'My trees with the Load CanRisk file button above the demo families.'],
      ['Check the preview', 'The preview shows each family’s identifier, number of people and target person. The target is the person the file identifies for assessment. Compare these details with your original tree.', 'import-preview', 'The preview for family XX1 shows seven people and target 301.'],
      ['Open the imported tree', 'Choose Import and open. Parent identifiers in the file connect children to their parents. Select a person to inspect their relatives and recorded diagnoses before making edits.', 'imported-tree', 'The imported family drawn across three generations, with target 301 selected.']
    ],
    action: 'Open the workspace', href: '/app'
  }],
  ['/guides/risk-review', {
    title: 'Review testing and risk',
    intro: 'Two views answer different questions. Family review helps you decide what to look into next. Calculate asks CanRisk for a numerical estimate for a person in the open tree.',
    sections: [
      ['Explore a change in the history', 'Use the what-if calculator to try a different diagnosis or age at diagnosis. Compare the testing review before and after the change while keeping the original family record.', 'what-if', 'The what-if calculator showing Helen’s recorded diagnosis at 36 and the control for changing that age.'],
      ['Choose the person and model', 'For a hosted calculation, sign in and connect your CanRisk account. Use Calculate to select a person and the breast, ovarian or prostate model as appropriate.', 'select-person', 'Sophie selected in the Calculate for menu.'],
      ['Check what will leave the workspace', 'Choose Review what will be sent to inspect the exact pedigree file, model settings and exclusions. Names are replaced by numbers, but family health details may still identify someone. Only Confirm and send to CanRisk submits the calculation.', 'calculation-review', 'The review before sending, including model exclusions, the exact file option and the confirmation button.']
    ],
    action: 'Explore the Wynne example', href: '/app?family=wynne&tab=risk'
  }]
]);

function guideContent(path) {
  const guide = guides.get(path);
  const navigation = [...guides].map(([url, item]) =>
    `<a href="${url}"${url === path ? ' aria-current="page"' : ''}>${item.title}</a>`
  ).join('');
  const sections = guide.sections.map(([title, body, image, description]) => {
    const src = `/guide-images/${image}.webp`;
    return `<section class="guide-step"><h2>${title}</h2>
      <a class="guide-image" href="${src}" aria-label="Enlarge screenshot: ${description}">
        <img src="${src}" alt="${description}"><span aria-hidden="true">Enlarge ↗</span>
      </a><p>${body}</p></section>`;
  }).join('');
  return `<div class="guide-layout"><nav class="guide-nav" aria-label="Guides">${navigation}</nav>
    <article class="guide"><h1>${guide.title}</h1><p class="guide-intro">${guide.intro}</p>
    <div class="guide-steps">${sections}</div><a class="guide-action" href="${guide.href}">${guide.action} →</a></article>
    <dialog id="screenshot-view" aria-labelledby="screenshot-caption">
      <div><p id="screenshot-caption"></p><button type="button" autofocus>Close</button></div>
      <img alt="">
    </dialog></div>`;
}

module.exports = { guides, guideContent };
