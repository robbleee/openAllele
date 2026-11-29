const test=require('node:test');
const assert=require('node:assert/strict');
const {examples,relativesOf}=require('../public/model');

test('relationships follow the selected person through both branches and back',()=>{
 const f=examples().find(f=>f.demoId==='griffiths');
 const labels=id=>Object.fromEntries(relativesOf(f,f.people.find(q=>q.id===id)).map(r=>[r.person.id,r.relation]));
 const carys=labels('carys');
 assert.equal(carys.carys,undefined);
 assert.equal(carys.gwen,'Maternal aunt');
 assert.equal(carys.aled,'Maternal uncle');
 assert.equal(carys.nia,'Paternal aunt');
 assert.equal(carys.bethan,'Maternal cousin');
 assert.equal(carys.owain,'Co-parent');
 assert.equal(labels('gwen').carys,'Niece');
 assert.equal(labels('elin').ffion,'Granddaughter');
 assert.equal(labels('ffion').mabli,'Great-grandmother');
});
