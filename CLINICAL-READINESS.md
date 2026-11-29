# openAllele clinical readiness

This release runs a fictional-data demonstration. The intended clinical setting, accountable clinical owner and patient population still need agreement with the deploying service. The current decision support is scoped to selected NHS England indications. Welsh commissioning pathways would need their own review.

## What can be reproduced

The API validates a pedigree before evaluating or saving it. New saves capture the input, SHA-256 fingerprint, rule version, output and database timestamp in the same PostgreSQL statement. A stale save cannot replace a newer revision. Retrying the same committed write returns its revision. The session that owns a workspace can request a saved assessment at `GET /api/assessment?revision=N`. Earlier releases did not retain historical assessments. Current evaluation of an older record is distinct from a historical receipt.

The web interface and backend use the same decision functions. A flagged indication requires clinical review. The code does not implement the complete Test Directory or a validated absolute cancer-risk or carrier-probability engine. The what-if calculator compares testing flags. Family-reported diagnoses remain evidence to verify.

## Outstanding clinical and operational work

| Area | Evidence needed before real patient use |
|---|---|
| Medical purpose and assurance | Document intended use and jurisdiction with the clinical owner. Determine the applicable MHRA route and complete the clinical safety case, hazard log and deployment assessment for that setting. |
| Clinical validation | Have clinical geneticists independently adjudicate reference pedigrees, including non-eligible cases, negative findings, unusual inheritance, missing data and competing syndromes. Agree acceptance criteria before testing, investigate discordance and sign off a pinned rule release. |
| Model performance | Establish lawful access or a validated implementation of the required risk models. Compare against independent reference outputs and assess calibration for the intended population. |
| Identity and governance | Replace demo-session access with verified clinician identity, roles and organisational boundaries. Agree consent, access to relatives’ records, lawful data flows, retention and deletion of historical revisions. |
| Infrastructure | Review hosting and data processing terms, enforce database identity verification with a trusted CA, complete an independent security review, and demonstrate restore, monitoring, incident response and rollback. |
| Release maintenance | Assign ownership for guidance updates and version changes. Reassess historical cases under new rules explicitly and retain the original output. |

## Verification

Run `npm test`. Set `KINFIELD_TEST_DATABASE_URL` to a disposable PostgreSQL database to include migration, persistence and session-isolation checks. The integration test creates the application tables and seeds demo data.

## References

- [NHS England National Genomic Test Directory](https://www.england.nhs.uk/genomics/the-national-genomic-test-directory/)
- [NHS England clinical safety assurance](https://www.england.nhs.uk/long-read/digital-clinical-safety-assurance/)
- [MHRA guidance on bringing software as a medical device to market](https://www.gov.uk/government/publications/guidance-on-bringing-software-as-a-medical-device-to-market)

### Carrier probabilities

The demo computes at-conception transmission priors through documented biological descent for a reviewed heterozygous autosomal dominant finding. It does not use diagnoses to adjust those priors. The person view also accepts a reviewed CanRisk JSON output matching the displayed family and target IDs. An import is an operator-supplied result. Identifiers and numerical consistency are checked, while model provenance and concordance with the current source pedigree require operator review. Edits in the pedigree editor clear all imported results for that family.

To enable on-demand computation in a private installation, provision an authorised Cambridge BWS installation with its model binaries on loopback. Set KINFIELD_BWS_URL to its complete BOADICEA endpoint and KINFIELD_BWS_TOKEN to its server-side credential. The person view then accepts a reviewed CanRisk pedigree file with a single matching target. The adapter currently uses UK incidence rates and UK mutation frequencies. It does not infer missing model inputs from free text. Before clinical use, benchmark the complete workflow against licensed reference cases and validate the intended population, workflow and security controls.

### Email accounts and narrative intake

The hosted demo uses an email address and password. Registration opens the account immediately. The address is an unverified account identifier. Passwords are salted and hashed using scrypt. New users can opt in to copy their guest workspace. Email-based recovery is paused. Use fictional pedigrees in this deployment.

Narrative intake builds a pedigree draft in the browser and saves the source text. It records supported explicit diagnoses as family reported. Approximate ages, uncertain diagnoses and ambiguous branches remain available for review. Counsellors can edit relationships and findings after creation. On compatible browsers, individual unresolved statements can also be reviewed with the on-device model.

### Hosted BOADICEA test

With a CanRisk account authorised for this use, make its API token available in the local process environment as `KINFIELD_BWS_TOKEN` and run `npm run canrisk:smoke`. The command posts Cambridge’s published fictional ex1.canrisk2 pedigree to the hosted BOADICEA endpoint using UK settings. It verifies the returned family ID, target ID, model version, timestamp and carrier distribution. Credentials stay in the process environment. The test is independent of the production calculation route.

[CanRisk example pedigrees](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/44531724/CanRisk+Pedigree+Data+File+Examples) · [Web-service authentication](https://canrisk.atlassian.net/wiki/spaces/FAQS/pages/45940919/About+CanRisk+Web-Services)

In the Heroku demo, sign in to openAllele and use **My trees → CanRisk connection**. The sign-in form posts directly to Cambridge’s auth-token service in a new tab. Paste the returned token into the connection dialog and select **Calculate example**. openAllele uses that user’s token for each request and checks the active openAllele session and workspace. Disconnect or reload to clear the tab’s token. The example route accepts only the bundled pedigree. For an open tree, Calculate supports the Cambridge breast, ovarian and prostate models. The user selects a person, incidence country and any custom gene sensitivities, reviews the coded file and confirms each transmission. The result and model settings are saved on the selected person. The four bundled families include separately disclosed fictional model inputs. See the [CanRisk replacement review](CANRISK-PARITY.md) for verification and remaining gaps.
