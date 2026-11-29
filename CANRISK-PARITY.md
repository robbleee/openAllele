# Kinfield replacement review

**29 November 2026 · Kinfield release a9c6c1d · comparator: CanRisk**

Kinfield can take a supported pedigree from import through an explicitly confirmed Cambridge calculation to a result on the index person. Replacing CanRisk across a genetics service would leave gaps in case preparation, calculation settings, results and pedigree drawing. CanRisk was the incumbent identified for this review.

## What was exercised

- After the fixes below, all 61 automated tests passed against a disposable PostgreSQL database. Coverage includes family and target matching, round trips, malformed ancestry, account scope and unconfirmed submissions.
- A local Chrome run opened a fictional tree, previewed the outgoing file, cancelled, reopened the review and confirmed. A simulated service received exactly the previewed bytes and the result appeared on the original index person. Cancellation produced no submission.
- On Heroku, the saved connection for the requested Gmail workspace successfully ran Cambridge’s published fictional pedigree through the deployed adapter using replacement identifiers. Both breast and ovarian models returned carrier probabilities and age-specific risk. This live check exercised the adapter separately from the browser check. No user pedigree was used for the test.
- Running the same preparation function on the four bundled Kinfield families blocked all four. Morgan and Wynne hit germline reconciliation. Evans and Griffiths hit an endometrial diagnosis outside the model. Some families also have single-parent records. These checks prevent silent information loss, but the user needs a way to resolve them.

## Workflow comparison

| Workflow | Current coverage | Gap and acceptance check |
|---|---|---|
| Import and export | Kinfield reads CanRisk v1–v4 family blocks, links children to parents independently of row order, distinguishes targets, and retains source input. | Legacy BOADICEA 2.0 and 4.0 headers are unsupported. Import representative files in both formats and compare targets, parents, gene tests, cancer slots and missing values with the reference pedigree. [Cambridge migration formats](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/69566482) |
| Native tree to model | Representable native trees export, with replacement identifiers for calculation. | Provide a review showing every incompatible finding and how it changes the model input. A user must be able to retain the clinical record, resolve parentage and genetic codes, and see any excluded history before submission. Exercise every bundled case and a single-parent family. |
| Input validation | Kinfield exposes the 28 v4 columns and all 18 optional factor names. | The review found that a v4 file missing HOXB13 and a file containing Ashkn=99 reached calculation preparation. Both now stop before transmission. Complete version-specific import validation and test twin consistency across relatives. [v4 specification](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/2749661185/CanRisk+Pedigree+Data+v4+File+Format+Specification) |
| Model selection and settings | Live breast and ovarian calculations support UK incidence and mutation frequencies. Prostate output can be imported. | Add live prostate calculation, country selection and per-gene test sensitivities. Record effective settings and compare outputs for a male target and a non-UK case against Cambridge. [CanRisk guide](https://www.canrisk.org/guide/) · [Cambridge settings](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/977174535) |
| Risk factor collection | Editors support coded genes, tumour pathology, density, reproductive factors, PRS and other file inputs. | Add VCF-based PRS and reference-panel selection. Surface relatives whose age or year of birth is missing and explain how that affects model inclusion. [Cambridge PRS workflow](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/690290689) · [Age and year of birth](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/68517928) |
| Results and reporting | Age tables, baseline values when returned, warnings, version, timestamp and browser printing are available. | Sequential breast and ovarian carrier results now survive as separate labelled panels in the record and print view. The contradictory empty risk message was corrected. Add risk curves and a reproducible record of the settings used, then compare reopened reports with Cambridge. [CanRisk results](https://www.canrisk.org/) |
| Family drawing | Kinfield supports a selectable pedigree, ordinary parent/child relationships, relatives from each person’s perspective, and imported identical-twin codes. | Cover existing-person co-parents, half-siblings, consanguineous partnerships, distinct twin connectors and cancer-specific markings. Verify by constructing and visually tracing a case with each relationship. [Cambridge pedigree editor](https://www.canrisk.org/guide/) |
| Laptop use | Trees fit in the available diagram area. | A 22-person family with 20 siblings at 1366 × 768 fitted at 31.7%, with a name-label box under 6 CSS pixels tall. Verify a legible branch-focused view on wide trees and keyboard access to all relatives and results without page scrolling. |
| Clinical replacement | Integration checks demonstrate transport, parsing and association with the intended target. | Agree representative cases, settings, numerical tolerances and warning expectations with the clinical owner. Independently compare results and reports across models before claiming clinical equivalence. See [clinical readiness](CLINICAL-READINESS.md). |

**Suggested order.** First resolve the native-tree blockers and enable changing the calculation target. Next close the schema, model and settings gaps. Then exercise the complete migration, pedigree and reporting workflows against independently prepared reference cases.

## Corrections made during the review

- A native person with an unknown cancer history previously generated the same submitted values as someone confirmed unaffected. Kinfield now identifies the people needing review before calculation. Imported records with explicit unaffected codes remain usable.
- Separate breast and ovarian carrier panels now retain each model’s probabilities, including in printed reports. A local browser check ran both models in succession against simulated responses and verified that subsequent tree edits cleared both panels.
- The submission check now validates the v4 column set and coded values for ancestry, birth year, twins, gene tests and tumour markers. The ordinary file import remains more permissive than calculation preparation.

## Other systems a genetics service might use

I selected Progeny Clinical and TrakGene as secondary benchmarks because Cambridge identifies both as sources of BOADICEA pedigrees. These comparisons use published product documentation. A full replacement of either platform would be a wider product decision. [Cambridge interoperability list](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/69566482)

| Comparator | Overlap with Kinfield | Additional workflows the vendor documents |
|---|---|---|
| Progeny Clinical | Family pedigree, individual risk assessment and reporting | Calculation for any family member across several models including Tyrer–Cuzick, BRCAPRO, MMRpro, PREMM5 and Gail. Kinfield currently calculates for the index person. Progeny also describes patient-completed history, clinical letters, test ordering and EHR integration. [Risk models](https://progenygenetics.com/clinical/risk/) · [Clinical workflows](https://progenygenetics.com/clinical/) |
| TrakGene | Pedigree editing, clinical notes and CanRisk calculation | Patient questionnaire links that generate a pre-visit pedigree, Gail risk, HPO-coded findings, ClinVar-linked variants, sample tracking and EHR integration. Kinfield’s clinician-entered narrative intake covers a different route into the pedigree. [Pedigree and clinical workflows](https://www.trakgene.com/pedigree-drawing-software-for-clinical-genetics-and-genetic-counseling/) |

CanRisk already supports changing the target within a pedigree. A useful acceptance case for Kinfield is to switch between siblings and verify that the second calculation uses the new target’s age, personal history and PRS while retaining both people’s previously dated reports. [Cambridge target workflow](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/69304321)
