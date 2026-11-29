'use strict';

const guides = new Map([
  ['/guides/family-history', {
    title: 'Build a family history',
    intro: 'Create a pedigree with a record for each relative.',
    sections: [
      ['Start a tree', 'In My trees, choose Create tree. Add parents, partners and children to the person they belong to.', 'morgan-pedigree', 'Three generations of the Morgan family, with Sophie selected.'],
      ['Explore relatives', 'Open Sophie’s Relatives to find her aunt Ruth. Switch to Helen to see Ruth listed as her sister.', 'sophie-relatives', 'Sophie’s relatives listed by name and relationship, including Ruth, her aunt.'],
      ['Add evidence', 'In History, record the diagnosis, age and source. Helen’s breast cancer at 36 is linked to a pathology report.', 'helen-history', 'Helen’s breast cancer record showing age 36, the pathology report and its reference.']
    ],
    action: 'Explore the workspace', href: '/app'
  }],
  ['/guides/import', {
    title: 'Import a CanRisk tree',
    intro: 'Open a CanRisk or BOADICEA text file with its family links intact.',
    sections: [
      ['Choose a file', 'In My trees, choose Load CanRisk file. Use a fictional CanRisk v1–4 or BOADICEA 2.0 or 4.0 text file.', 'tree-library', 'My trees with the Load CanRisk file button above the demo families.'],
      ['Check the preview', 'Match the family ID, number of people and target person to your original file.', 'import-preview', 'The preview for family XX1 shows seven people and target 301.'],
      ['Open the tree', 'Choose Import and open. Select a relative to check their family links and diagnoses.', 'imported-tree', 'The imported family drawn across three generations, with target 301 selected.']
    ],
    action: 'Open the workspace', href: '/app'
  }],
  ['/guides/risk-review', {
    title: 'Review testing and risk',
    intro: 'Explore testing indications or request a risk estimate with your CanRisk account.',
    sections: [
      ['Try a change', 'Use the what-if calculator to see how a different diagnosis or age would change the testing review.', 'what-if', 'The what-if calculator showing Helen’s recorded diagnosis at 36 and the control for changing that age.'],
      ['Choose a model', 'Sign in and connect CanRisk. In Calculate, choose the person and the breast, ovarian or prostate model.', 'select-person', 'Sophie selected in the Calculate for menu.'],
      ['Review and send', 'Check the file, settings and exclusions. Family details can still identify someone. Choose Confirm and send to CanRisk when ready.', 'calculation-review', 'The review before sending, including model exclusions, the exact file option and the confirmation button.']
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
