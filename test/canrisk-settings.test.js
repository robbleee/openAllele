const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {canRiskRequestedSettings,canRiskEffectiveSettings}=require('../public/canrisk-settings');
const {calculatePedigree}=require('../lib/hosted-canrisk');
const {readCanRiskFile}=require('../public/canrisk-file');
const {validateFamilies}=require('../lib/validate');

test('hosted calculation sends the reviewed country and model-specific overrides and returns the Cambridge pedigree settings',async t=>{
 const file=fs.readFileSync(require.resolve('../scripts/fixtures/canrisk-example.txt'),'utf8'),[f]=readCanRiskFile(file),target=f.people.find(p=>p.id===f.index);
 const requested={cancerRates:'France',sensitivities:{BRCA1:0.85,ATM:0}};
 const actualSensitivities={BRCA1:0.85,BRCA2:.99,ATM:0};
 t.mock.method(global,'fetch',async(_url,options)=>{
  assert.equal(options.body.get('cancer_rates'),'France');
  assert.equal(options.body.get('mut_freq'),'UK');
  assert.equal(options.body.get('brca1_mut_sensitivity'),'0.85');
  assert.equal(options.body.get('atm_mut_sensitivity'),'0');
  assert.equal(options.body.has('brca2_mut_sensitivity'),false);
  return Response.json({version:'fixture',timestamp:'2026-01-01',cancer_incidence_rates:'France',
   mutation_sensitivity:actualSensitivities,mutation_frequency:{UK:{BRCA1:0.001}},
   pedigree_result:[{family_id:f.code,proband_id:f.index,mutation_frequency:{Ashkenazi:{BRCA1:.008,BRCA2:.006}},
    cancer_risks:[{age:65,'breast cancer risk':{decimal:.03,percent:3}}]}]});
 });
 const {effectiveSettings}=await calculatePedigree('fixture','breast',file,'kinfield',requested);
 assert.equal(effectiveSettings.mutationFrequencies,'Ashkenazi');
 assert.equal(effectiveSettings.geneFrequencies.BRCA1,.008);
 assert.deepEqual(effectiveSettings.sensitivities,actualSensitivities);
 target.canriskRuns={breast:{...requested,mutationFrequencies:'UK',effective:effectiveSettings,disclosures:[]}};
 assert.equal(validateFamilies([f]),null);
 target.canriskRuns.breast.effective.sensitivities.BRCA1=.7;
 assert.match(validateFamilies([f]),/unconfirmed/);
});

test('model-specific gene lists, incidence aliases, defaults and unexpected echoes are checked',()=>{
 assert.deepEqual(canRiskRequestedSettings('prostate'),{cancerRates:'UK',sensitivities:{}});
 for(const options of [{cancerRates:'unknown'},{sensitivities:{HOXB13:1.5}},{sensitivities:{BRIP1:.85}},{sensitivities:{BRCA1:'0.9'}}]){
  assert.throws(()=>canRiskRequestedSettings('prostate',options));
 }
 for(const [selection,actual] of [['New-Zealand','New_Zealand'],['Other','UK']]){
  const request=canRiskRequestedSettings('ovarian',{cancerRates:selection});
  assert.equal(canRiskEffectiveSettings('ovarian',request,{cancer_incidence_rates:actual},{}).cancerRates,actual);
  assert.throws(()=>canRiskEffectiveSettings('ovarian',request,{cancer_incidence_rates:'Canada'},{}));
 }
 const requested=canRiskRequestedSettings('ovarian',{sensitivities:{BRIP1:1}});
 assert.throws(()=>canRiskEffectiveSettings('ovarian',requested,{},{}));
 const defaults=canRiskEffectiveSettings('ovarian',canRiskRequestedSettings('ovarian'),{},{});
 assert.deepEqual(defaults,{cancerRates:null,sensitivities:null,mutationFrequencies:null,geneFrequencies:null});
});
