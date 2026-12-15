# Marin ROI Workbench: John’s pilot acceptance backlog

Source: John Nelson’s completed Sales Growth Toolkit Questionnaire (questions 05–50); owner-directed pilot scope: ROI first, website deployment included, no expansion of commercial authorization. This is an internal requirements trace, not a new SOW, invoice, guarantee or customer dataset. Status is source inspection at 92bc8c26, not a claim of executed full qualification.

## Release priority

Q49 explicitly prioritizes new ROI calculations, then the Discovery 4S survey. Q50 defines the customer-facing outcome: a crisp, self-explanatory summary for nonfinancial decision makers, suitable first for COIT’s 12-person commercial team and also for a small franchisee investment around USD 6,000 per year. Neither is an approved financial baseline or quoted COIT price. Do not use demonstration values as actual customer values.

| ID | Questionnaire | Requirement | Current implementation / gap | Acceptance evidence |
|---|---|---|---|---|
| ROI-01 P0 | 06,22,24,25,50 | Forwardable executive business case | Present has modeled benefit, investment, net, ROI, evidence, paragraph and scenario comparison; not a standalone concise decision brief. | One page or equivalent print view with business challenges, objectives, current baseline, explicit inaction assumptions, opportunity, investment, net, ROI, payback, source/uncertainty and next decision; readable without consultant. Incomplete inputs never produce confident totals. |
| ROI-02 P0 | 06 | Conservative year-one and two-year ROI | Evaluation term scales annual benefits and costs; no explicit separate horizon comparison. | Show year-one and cumulative through year two together, with separately entered/confirmed costs and realization assumptions; no automatic doubling of setup cost or assumed renewal/compounding. Reconcile each horizon to contribution, cost and net. |
| ROI-03 P0 | 18,19,22 | Current, cost of inaction and expected improvement | Current operating measures and hypothetical improvement exist; no separately defined inaction model. | Define explicit unchanged-baseline or alternative counterfactual; distinguish modeled foregone opportunity from observed loss, display side-by-side comparable periods/units and exclude overlapping loss from ROI. |
| ROI-04 P0 | 18,20 | Close rates, order value, fewer proposals and editable gains | Win uplift and price levers exist; independent proposal volume/order-value sensitivity is implemented but excluded from aggregate ROI; quota attainment missing. | Validate current and target revenue = proposals × win rate × average order value. Show signed deltas and contribution; permit a reviewed replacement of existing overlapping win/price driver, never additive by default. Include editable percentage of reps hitting quota as context unless an evidence-based financial mapping is agreed. |
| ROI-05 P0 | 19,21 | Renewals/churn and ramp time | Ramp included; renewal rate sensitivity implemented separately. | Show retained revenue and contribution for eligible existing cohort; optional reviewed integration only with overlap decision. Test 0%, 100%, invalid rates, missing values and no renewal business. Ramp cannot exceed baseline. |
| ROI-06 P0 | 21 | Prevent double counting | Existing overlap adjustment covers win/account levers only; John explicitly wants to discuss further. | Document allowed combinations, replacement/exclusion rules and reviewed attribution. Preserve separate sensitivities if unresolved. No universal overlap assumption asserted as client-approved. |
| ROI-07 P0 | 27–29,50 | Simpler experience for small engagements | Full Workbench has multiple baseline fields and active drivers; no simplified view. | Simple mode uses user-entered revenue/close rates, compatible sales-volume/order-value or baseline revenue definition, contribution margin and investment; choose optional levers; switch to full mode without data loss or fabricated defaults. Test low-investment and 12-person cases with explicitly synthetic inputs until John supplies actuals. |
| ROI-08 P0 | 14–17 | Conservative estimates and applicable benchmarks | Source classifications exist; no validated sector benchmark library; estimates and references need distinct provenance. | Clearly distinguish customer-confirmed, estimate, benchmark and unknown; cite original source, date, population, definition and applicability. Do not default to unsupported 29:1 or USD 800k claims. Build curated guide only after source verification. |
| ROI-09 P0 | 09–11 | Aggregate pipeline only, 10/30/60/85 weights | Optional aggregate pipeline bridge exists with entered conversion, but no four-stage weighting. | Four aggregate stage totals, agreed stage labels, weighted forecast=sum(total×weight), not booked revenue or additive ROI. Missing stage is unknown unless explicit zero; 30% stage label to confirm. Do not collect deal records. |
| ROI-10 P1 | 19 | Retention of top performers and proposal effort efficiency | Existing ramp and proposal sensitivity; no explicit top-performer attrition or proposal labor time model. | Optional retention exposure and labor sensitivity use explicit cost/time inputs; distinguish cash savings, capacity and opportunity, do not add duplicate ramp or sales benefit. Discuss prioritization for pilot. |
| ROI-11 P1 | 19 | Consider TCO/TEI concepts | Fee-only and expanded investment scope implemented. | Clearly identify fees, participant time, recurring and one-time costs; review uncertainty and optional flexibility qualitatively. No claim of Gartner/Forrester certification or reproduction of proprietary framework. |
| ROI-12 P1 | 05,06,49 | Discovery refinement | Six-topic survey, independent or consultant-led workflow and reviewed handoff exist. | Confirm actual 4S sequence with John; capture challenges/goals, financial pain, and missing data explicitly; transfer only semantically equivalent fields, review before replacing customer work. |
| ROI-13 P0 | 30–32,50 | Marin-branded usable pilot | Executive style and Netlify site configured; latest development branch not deployed; external visitor access unresolved. | Full route acceptance and desktop/mobile/print inspection; real authorized external pilot sign-in, direct URL gate, deny unauthorized users, no team-admin access requirement; publish bounded runtime payload; custom domain/HTTPS subject to owner DNS. |

## Recommended execution order

1. Establish current test baseline on consolidated branch; fix discovered defects without weakening assertions. Do not trigger CI for every edit.
2. Agree financial definitions (ROI-02/03/04/05/06); implement pure functions with signed deltas, unknown propagation, validation and negative tests. Preserve legacy calculations and file compatibility.
3. Build simplified mode, quota context, aggregate stage weighting and provenance controls. Verify small and larger synthetic fixtures, zero and missing inputs, excluded levers and scope of cost.
4. Create the executive decision brief and print-specific layout; show year-one/two-year results and the current/inaction/opportunity comparison. Keep deeper calculations accessible rather than crowding the first page.
5. Complete verified benchmark references and targeted Discovery handoff. Consult primary sources before populating ranges; references named by John are leads, not evidence.
6. Qualify every public-facing route/stage with native tests, static preflight, Chromium, print, import/export regression and unauthenticated/authenticated Netlify access; then one consolidated PR qualification and authorized production promotion.

## Tomorrow’s decisions (do not invent)

- Actual COIT inputs and investment, intended payback and evaluation horizon; confirm USD 6,000 small-case example is separate.
- Definition of inaction, year-two recurring investment and realization, which financial benefits are additive vs alternatives.
- Quota definition, 30% pipeline stage label, and whether efficiency/attrition is required for initial pilot or next iteration.
- Authorized source material (Columbia/Sandler, OMG, Forbes, Salesforce, RepVue, SellingPower); exact definitions and publication permissions.
- 4S sequence and authorized external pilot access.

## Deferred / separately authorized

Q33–39: standalone financial exposure from hiring mistakes; optional merged metric only after overlap policy. No candidate assessment storage. Q40–44: central account-based records for 3–4 affiliates, later self-service and history; no integrations initially. Pipeline Organizer, Activity Cookbook and other proposal items remain separate. These are not commitments to build under the ROI-only immediate work.

## Release gate

John must be able to understand and forward an internally consistent brief without guidance, run the pilot with authorized access, and distinguish sample assumptions from customer data. No newly invented billable time or deployment surcharge. A green CI alone is not customer acceptance.

## Implementation checkpoint: conservative outlook

ROI-01: executive brief now includes entered business challenges/objectives, the existing selected-period narrative, a conservative horizon comparison, a proposed inaction view and next decision. Standalone print qualification remains outstanding. ROI-02/03: independent conservative annual reference, explicit year-one/year-two cost and realization inputs, cumulative net/ROI and non-additive foregone contribution implemented. John has not approved the unchanged-baseline definition or year-two assumptions. All new numeric fields are blank by default. No changes to combined selected-period ROI. Full native/browser qualification and customer acceptance remain open.

## Implementation checkpoint: quick business case

ROI-07: implemented reversible Quick/Comprehensive selector with shared customer record, win-rate-only aggregate, same investment/evidence rules, optional non-additive proposal volume/order-value analysis and confirmed blank-case action. Existing comprehensive assumptions and exclusions retained on mode switch and JSON save/load. Synthetic USD 6,000 annual fee fixture checks USD 20,000 contribution and USD 14,000 net; not actual SCA or COIT data. Full UI and print acceptance pending; reviewed order-value integration remains ROI-04/06 work.

## Implementation checkpoint: Q09–11, Q20, Q12/14–17

Reopened John's completed questionnaire directly. ROI-09: fixed 10/30/60/85% aggregate weighted snapshot implemented; stage 30 name remains explicitly provisional. ROI-04: editable quota attainment context implemented, no additive financial mapping. ROI-08: conservative-estimate status with rationale requirement implemented; benchmark sourcing remains open. No deal-level records, fabricated customer values or assumed Salesforce benchmarks. Focused engine tests only; native and browser qualification outstanding.

## Protected Netlify preview qualification

Draft PR #20 created for the consolidated candidate. Netlify preview deploy `6b205bb7c45145e0c5030e0c` ready at `da6d5826`; production unchanged and project-level team SSO configured for all deploys. Native Actions run 49394013751: 148/148 tests passed, static preflight and 22-file Netlify build passed. Chromium rejected wide desktop Discover height 1065px at 900px viewport (quota context expanded baseline grid); local smoke step not reached. Remediation uses compact three-column baseline grid on wide desktop, without clipping or changing acceptance thresholds. Requalification required. Preview readiness is not customer release acceptance.

## Guided intake checkpoint
Owner requests white-glove service, grade 10 or easier language, distinct survey/import/manual paths. Added explicit entry routes, blank manual cases, file chooser and simpler copy; review and source safeguards remain. Existing direct route is labeled example. Previous run 49394282945 passed native tests, static checks, build and Chromium; smoke failed on stale page labels. Updated those assertions, not access or route thresholds. New batch requires qualification.

### Owner correction: guided defaults
Blank means unknown, but users must not be stranded. Offer visible muted placeholders and one-click acceptance of a relevant sourced reference or clearly labeled example scenario assumption; no automatic application or universal industry-standard claim. Initial reference candidates: HubSpot 2024 report (21% sales win rate; broad survey/definition caveat) and Salesforce July 2024 survey (16% met prior-year quota, derived from 84% missing). External reference status and source retained, and manual edits demote to unconfirmed. No invented customer-specific dollar amounts or automatic growth claims. The original scenario presets may be used explicitly as hypothetical starting points, not benchmarks. Missing saved-model fields remain blank. Preflight updated to test the actual new manual route. Further sector-specific benchmark validation and user journey/browser acceptance outstanding.
