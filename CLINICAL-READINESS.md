# Kinfield clinical readiness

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

The hosted demo supports passwordless accounts. For the Heroku Mailgun add-on, configure `KINFIELD_MAILGUN_DOMAIN` and a matching `KINFIELD_MAIL_FROM`. The app uses the add-on API key and checks domain verification when sign-in is requested, caching the answer for five minutes. Alternatively configure Heroku with a Resend sending key in `RESEND_API_KEY` and an address on a verified sending domain in `KINFIELD_MAIL_FROM`. Without both settings, the public app continues to offer guest workspaces and explains why email sign-in is unavailable. Only the recipient address and sign-in message go to the mail provider. Codes expire after ten minutes and successful verification creates a separate, revocable device session. New users can opt in to copy the guest workspace at first sign-in. Use fictional pedigrees in this deployment.

Narrative intake runs locally in the browser. Each extracted finding appears alongside its source statement. Unsupported or uncertain statements default to skipped and can be edited. Where the browser exposes a compatible language model, the reviewer can request an on-device suggestion for an unresolved statement. The suggestion requires an explicit person selection. Enter laboratory and registry evidence through the structured evidence editor.
