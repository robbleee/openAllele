'use strict';

// Cambridge BWS model settings and BaseInputSerializer.get_gene_mutation_sensitivity_fields.
const canRiskCountries=['UK','Australia','Canada','USA','Denmark','Estonia','Finland','France','Iceland','Netherlands','New-Zealand','Norway','Slovenia','Spain','Sweden','Other'];
const canRiskModelGenes={
 breast:['BRCA1','BRCA2','PALB2','CHEK2','ATM','BARD1','RAD51C','RAD51D'],
 ovarian:['BRCA1','BRCA2','RAD51D','RAD51C','BRIP1','PALB2'],
 prostate:['BRCA1','BRCA2','HOXB13']
};
function canRiskGeneValues(model,values){
 if(values===null||typeof values!=='object'||Array.isArray(values))throw Error('Invalid gene settings.');
 const entries=Object.entries(values);
 for(const [gene,value] of entries){
  if(!canRiskModelGenes[model].includes(gene)||!Number.isFinite(value)||value<0||value>1)throw Error('Choose sensitivities between 0% and 100% for genes in the selected model.');
 }
 return Object.fromEntries(entries);
}
function canRiskRequestedSettings(model,options={}){
 if(!Object.hasOwn(canRiskModelGenes,model)||!options||typeof options!=='object'||Array.isArray(options)||
    Object.keys(options).some(k=>!['cancerRates','sensitivities'].includes(k)))throw Error('Invalid CanRisk model settings.');
 const cancerRates=options.cancerRates===undefined?'UK':options.cancerRates;
 if(!canRiskCountries.includes(cancerRates))throw Error('Choose a supported country for cancer incidence.');
 return {cancerRates,sensitivities:canRiskGeneValues(model,options.sensitivities===undefined?{}:options.sensitivities)};
}
function canRiskEffectiveSettings(model,requested,raw,subject){
 const rates=raw.cancer_incidence_rates??null;
 const expected=requested.cancerRates==='Other'?'UK':requested.cancerRates.replace('-','_');
 if((rates!==null||requested.cancerRates!=='UK')&&rates!==expected)throw Error('Cambridge did not confirm the requested incidence rates.');
 const sensitivities=raw.mutation_sensitivity==null?null:canRiskGeneValues(model,raw.mutation_sensitivity);
 for(const [gene,n] of Object.entries(requested.sensitivities)){
  if(!sensitivities||!Object.hasOwn(sensitivities,gene)||Math.abs(sensitivities[gene]-n)>1e-9)throw Error('Cambridge did not confirm the requested gene sensitivity.');
 }
 // The service may switch from UK to Ashkenazi frequencies for this pedigree.
 // Top-level frequencies describe the request and may differ for that reason.
 const frequencies=subject?.mutation_frequency;
 let mutationFrequencies=null,geneFrequencies=null;
 if(frequencies!==undefined){
  if(!frequencies||typeof frequencies!=='object'||Array.isArray(frequencies)||Object.keys(frequencies).length!==1)throw Error('Invalid family mutation frequencies.');
  [mutationFrequencies]=Object.keys(frequencies);
  if(!['UK','Ashkenazi'].includes(mutationFrequencies))throw Error('Unexpected family mutation-frequency population.');
  geneFrequencies=canRiskGeneValues(model,frequencies[mutationFrequencies]);
 }
 return {cancerRates:rates,mutationFrequencies,sensitivities,geneFrequencies};
}
if(typeof module!=='undefined')module.exports={canRiskCountries,canRiskModelGenes,canRiskGeneValues,canRiskRequestedSettings,canRiskEffectiveSettings};
