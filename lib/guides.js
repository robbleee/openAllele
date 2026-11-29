'use strict';

const guides = new Map([
  ['/guides/family-history', {
    title: 'Build a family history',
    intro: 'A pedigree is a family tree that also records health history. Start with one person, then add what you know about their relatives.',
    sections: [
      ['Draw the family', 'Open My trees and choose Create tree, or explore a fictional family already in the workspace. Add relatives to the person they belong to so that parents, partners and children stay connected.'],
      ['See the tree from either side', 'Select Sophie in the Morgan family and open Relatives. Helen appears as her mother and Ruth as her aunt. Select Helen instead and Ruth appears as her sister.'],
      ['Record where a diagnosis came from', 'Helen and Ruth both have breast cancer recorded. Helen’s entry cites a pathology report and an age at diagnosis of 36. Ruth’s entry records what the family reported, at age 44. In History, each diagnosis keeps its own source.']
    ],
    action: 'Explore the workspace', href: '/app'
  }],
  ['/guides/import', {
    title: 'Bring a tree from CanRisk',
    intro: 'If you already have a pedigree in CanRisk, its text file can carry the family into openAllele without redrawing each relationship.',
    sections: [
      ['Choose the pedigree file', 'From My trees, choose Load CanRisk file and select your fictional pedigree. The importer accepts CanRisk versions 1–4 and BOADICEA versions 2.0 and 4.0.'],
      ['Check the preview', 'The preview shows each family’s identifier, number of people and target person. The target is the person the file identifies for assessment. Compare these details with your original tree.'],
      ['Open the imported tree', 'Choose Import and open. Parent identifiers in the file connect children to their parents. Select a person to inspect their relatives and recorded diagnoses before making edits.']
    ],
    action: 'Open the workspace', href: '/app'
  }],
  ['/guides/risk-review', {
    title: 'Review testing and risk',
    intro: 'Two views answer different questions. Family review helps you decide what to look into next. Calculate asks CanRisk for a numerical estimate for a person in the open tree.',
    sections: [
      ['Explore a change in the history', 'Use the what-if calculator to try a different diagnosis or age at diagnosis. Compare the testing review before and after the change while keeping the original family record.'],
      ['Choose the person and model', 'For a hosted calculation, sign in and connect your CanRisk account. Use Calculate to select a person and the breast, ovarian or prostate model as appropriate.'],
      ['Check what will leave the workspace', 'Choose Review what will be sent to inspect the exact pedigree file, model settings and exclusions. Names are replaced by numbers, but family health details may still identify someone. Only Confirm and send to CanRisk submits the calculation.']
    ],
    action: 'Explore the Wynne example', href: '/app?family=wynne&tab=risk'
  }]
]);

function guideContent(path) {
  const guide = guides.get(path);
  const navigation = [...guides].map(([url, item]) =>
    `<a href="${url}"${url === path ? ' aria-current="page"' : ''}>${item.title}</a>`
  ).join('');
  const sections = guide.sections.map(([title, body]) =>
    `<section><h2>${title}</h2><p>${body}</p></section>`
  ).join('');
  return `<div class="guide-layout"><nav class="guide-nav" aria-label="Guides">${navigation}</nav>
    <article class="guide"><h1>${guide.title}</h1><p class="guide-intro">${guide.intro}</p>
    ${sections}<a class="guide-action" href="${guide.href}">${guide.action} →</a></article></div>`;
}

module.exports = { guides, guideContent };
