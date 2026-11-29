# openAllele replacement review

**29 November 2026 · CanRisk**

All four bundled families can now be calculated without rewriting the saved family history. openAllele also supports switching the calculation target, legacy imports, prostate calculations and country-specific incidence. A clinical replacement decision still needs independent numerical reference cases and assurance for the intended setting.

## Four-tree verification

The live test used the shipped fictional cases and a openAllele account’s authorised Cambridge connection. Each original index person returned age-specific cancer risk and carrier probabilities for both breast and ovarian models. The separate browser test compared the reviewed file with the submitted bytes, checked the person receiving the result and compared every saved clinical field before and after.

| Tree | What the review accounts for |
|---|---|
| Morgan | The fictional BRCA1 laboratory report, birth years and unrecorded cancer histories have explicit demo inputs. |
| Evans | Eleanor’s colorectal cancer and Lucy’s endometrial cancer remain in the family record. They are listed as excluded from the breast and ovarian model inputs. |
| Griffiths | The review identifies the coded BRCA1 test, out-of-model diagnoses and three calculation-only co-parents. |
| Wynne | The calculation distinguishes positive and negative familial BRCA2 tests and uses five calculation-only co-parents. Siblings who share a fictional co-parent remain linked. |

The co-parent rows carry unspecified age and birth year. Cambridge returned corresponding incomplete-age warnings. The ovarian model also reported unavailable ten-year series for these cases. openAllele retains the returned warnings. Demo supplements apply to recognised fictional seed evidence. A changed clinical finding requires fresh reconciliation.

## Workflow comparison

| Workflow | Verified capability | Further work or evidence |
|---|---|---|
| File migration | Import CanRisk v1–v4 and legacy BOADICEA 2.0 and 4.0. Tests cover combined BRCA codes, individual tests, pathology, targets, multi-family files and parent IDs. Original legacy inputs can be downloaded. | Exercise a broader corpus from the actual migrating service. Verify uncommon legacy codes against that service’s exports. [Cambridge migration formats](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/69566482) |
| Calculation preparation | Review or download the exact model input, exclusions, settings and fictional assumptions before confirming. Classifications can be explicitly reconciled to model test codes while keeping the original evidence. | A family with an unknown parent or unreviewed cancer history may need additional review. openAllele makes no automatic missing-parent assumptions for ordinary families. |
| Target and parameters | Select another family member, enter their own risk factors, choose incidence country and supply model-specific mutation-search sensitivities. Both the requested and returned parameters are available with new results. | Extend testing across populations and settings. Verify defaults and numerical results against the service’s clinical reference cases. [Changing the target](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/69304321) · [Settings](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/977174535) |
| Models and reports | Breast, ovarian and prostate models use Cambridge services. Target-specific results retain separate carrier panels, absolute risk tables, warnings and age curves with baseline where available. Print output includes model settings and disclosures. | Validate independently against the official interface with pinned input, model version, probabilities and risk horizon. [CanRisk guide](https://www.canrisk.org/guide/) |
| Risk-factor collection | Manual PRS, density, pathology, gene testing, reproductive factors and individual model fields are editable. The outgoing pedigree validates schema by file version, excludes free-text ethnicity and flags relatives with incomplete age information. | VCF-to-PRS and reference-panel selection remain outstanding. [Cambridge PRS workflow](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/690290689) |
| Family drawing | Parent and co-parent editing works on manual, imported and narrative trees. The chart distinguishes cancer sites and explicitly recorded contralateral disease. The chart distinguishes identical and explicitly recorded fraternal twins. openAllele preserves fraternal relationships locally and discloses the CanRisk format limitation before export or calculation. | Expand reference drawings for complex multi-partner and consanguineous families. [Cambridge pedigree editor](https://www.canrisk.org/guide/) |
| Laptop use | At 1366 × 768 the 22-person wide-tree test now renders the selected branch with 18-pixel name-label boxes. Generation-based selection, keyboard navigation and a whole-tree overview are available. | Verify accessibility and readability with clinical users across their actual workloads. |
| Clinical replacement | The software tests exercise data exchange, target association, model settings and preserved family history. | Independent clinical acceptance, governance, deployment assurance and ongoing version monitoring remain open. See [clinical readiness](CLINICAL-READINESS.md). |

## Other systems a genetics service might use

I selected Progeny Clinical and TrakGene as secondary benchmarks because Cambridge identifies both as sources of BOADICEA pedigrees. These comparisons use published product documentation. A full replacement of either platform would be a wider product decision. [Cambridge interoperability list](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/69566482)

| Comparator | Overlap with openAllele | Additional workflows the vendor documents |
|---|---|---|
| Progeny Clinical | Family pedigree, individual risk assessment and reporting | Calculation for any family member across several models including Tyrer–Cuzick, BRCAPRO, MMRpro, PREMM5 and Gail. openAllele now supports selecting a relative for a Cambridge calculation. Progeny also describes patient-completed history, clinical letters, test ordering and EHR integration. [Risk models](https://progenygenetics.com/clinical/risk/) · [Clinical workflows](https://progenygenetics.com/clinical/) |
| TrakGene | Pedigree editing, clinical notes and CanRisk calculation | Patient questionnaire links that generate a pre-visit pedigree, Gail risk, HPO-coded findings, ClinVar-linked variants, sample tracking and EHR integration. openAllele’s clinician-entered narrative intake covers a different route into the pedigree. [Pedigree and clinical workflows](https://www.trakgene.com/pedigree-drawing-software-for-clinical-genetics-and-genetic-counseling/) |
