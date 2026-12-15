# Sandler ROI Workbench: architecture and contracts

**Status:** Proposed baseline for the unmerged MVP, not a production certification.  
**Recorded:** 2026-11-23  
**Scope:** `MythologIQ-Labs-LLC/sandler-roi`, feature branch `feat/sandler-roi-workbench-mvp` and PR #1.  
**Intended operator:** a Sandler sales representative presenting financial possibilities to a prospective client.

## 1. Product definition

The app is a **rep-led, prospect-facing value demonstration workbench**, not a Sandler training delivery system, a COIT-specific spreadsheet, a prediction service, or an autonomous closing agent. Its primary job is to make the business case inspectable in a live conversation:

1. **Discover** prospective-client financial baselines and engagement cost.
2. **Explore** plausible improvement hypotheses in editable scenarios.
3. **Explain** each modeled financial contribution, assumptions, limits and tradeoffs.
4. **Present** a legible executive summary; export a locally saved, revisable model.

The Sandler rep owns the conversation and selects assumptions. The prospect or an approved source owns real-world baseline facts. The program's outcome is **hypothetical** until observed results exist. Calculated ROI is not proof that Sandler caused improvement.

### Non-goals for MVP

No login, shared CRM, agentic autonomy, network analytics, server-side storage, automated financial verification, deal closure, actual-cash-flow payback or certification of a client's financials. Never imply Sandler brand approval beyond the fact that this is a tool for a representative.

## 2. Current runtime topology (as inspected on the feature branch)

```text
Sandler rep + prospect
       |
       v
index.html                presentation shell / responsive styles
       |
       v
src/app.mjs               input editing / scenario selection / rendering / import-export
       |
       v
src/roi.mjs               deterministic validation and financial calculations
       |
       +--> in-memory model + scenario state (no automatic persistence)
       +--> local JSON/CSV download; print presentation
       
server.mjs                Node.js loopback static server (127.0.0.1)
tests/roi.test.mjs        node:test calculation tests
.github/workflows/test.yml  targeted PR check (currently not green)
```

This is a **single static frontend with a local development server**. No network service or data repository is needed to demonstrate value. Browser application and calculation engine are separate modules. The engine must remain callable without DOM, browser globals, or remote services.

### Ownership boundaries

| Component | Responsibility | Must not do |
| --- | --- | --- |
| `src/roi.mjs` | Numeric validation, formula definitions, scenario result/status and errors | Read from DOM, issue network requests, silently coerce unknowns to zero |
| `src/app.mjs` | User interaction, scenario state, input binding, projections, presentation, import/export | Maintain a second competing financial formula implementation |
| `index.html` | Accessible presentation and layout | Add business logic or obscure assumptions |
| `server.mjs` | Local-only preview and restrictive file serving | Become production authentication/storage API by accident |
| `tests/*` | Formula, boundary, integration and UX regressions | Treat a green unit suite as proof of financial validity |
| `docs/*`, `AGENTS.md` | Human-readable decisions, constraints, model semantics | Claim governance authority that has not been established |

## 3. Model contract (current)

Inputs: annual baseline metrics, training investment `monthlyFee * programMonths + setupFee`, participation count, optional source notes.  
Scenarios: `conservative`, `expected`, `upside`, each with independent value-driver improvement and realization assumptions.  
Enabled drivers: pricing, wins, accounts, ramp.  
Evaluation period: `programMonths` (1 to 60); current implementation scales annual amounts by `programMonths/12`.

The four **current** value drivers are fixed in code, while their inputs and selected scenarios are configurable. **User-authored formula definitions, an unlimited KPI catalog, a value-driver plugin system, and actual-vs-projected reconciliation do not exist yet.** Do not present them as delivered features.

| Driver | Current contribution formula (profit-valued) | Important unit |
| --- | --- | --- |
| Pricing | discounted annual revenue × price improvement points / 100 × price profit-flow fraction × realized fraction × period years | Percentage **points**, not relative percentage |
| Proposal wins | annual proposals × improved win-rate points / 100 × average deal revenue × gross-margin fraction × realized fraction × period years | Additional deals per year |
| Major accounts | signed accounts × annual revenue/account × first-year capture fraction × gross-margin fraction × realized fraction × period years | Counts and annual dollars |
| Faster ramp | new hires × saved months / 12 × annual revenue/productive seller × gross-margin fraction × realized fraction × period years | Months of seller productivity |

**Optional renewal sensitivity:** Discover stores a revenue-weighted renewal rate, annual existing revenue due for renewal (before churn), and incremental contribution margin. Model stores a separate nonnegative proposed percentage-point delta and realization rate per scenario. Current rate + full proposed delta must not exceed 100%. Modeled rate = current rate + realized delta. Incremental retained revenue = annual eligible revenue × proposed points / 100 × realization / 100 × period years. Contribution = retained revenue × renewal margin / 100. The annual eligible pool is constant; no compounding, expansion, new-account revenue or price uplift is modeled. Renewal is reported separately from aggregate ROI until overlap is reconciled. Unknown renewal inputs do not invalidate the original four-driver total. Blank delta means not modeled. Existing snapshots retain their original ROI; new baseline fields and scenario fields are optional. The intake and CSV contracts accept baselines, not scenario changes.

Overlap: the current implementation applies a **configurable percentage reduction only to the combined win-rate and major-account contributions**. It does not fully resolve cross-driver attribution. Treat any remaining overlap as a disclosed modeling limitation.

```text
known_contributions = sum(enabled, fully valid driver contributions)
overlap_deduction    = (wins + accounts) * overlap_fraction
modeled_benefit      = max(0, known_contributions - overlap_deduction)
net_value            = modeled_benefit - program_cost
ROI_percent          = net_value / program_cost * 100, if cost > 0
multiple             = modeled_benefit / program_cost, if cost > 0
simple_payback       = program_cost / (modeled_benefit / program_months), if benefit > 0
```

**Semantics:** The reported benefits are *modeled incremental gross-profit/contribution*, not gross sales, revenue booked, or realized cash. Payback is a simplified uniform-run-rate estimate, not a monthly cumulative cash-flow crossing.

### Input and calculation rules

- `missing`, `invalid`, `excluded`, `ready` must remain distinct states. Never silently replace a missing included input with numeric zero.
- An included invalid lever makes **total** ROI incomplete; excluded levers contribute zero by explicit user choice.
- Percentages must have explicit ranges and units. Never confuse 0.5% relative growth with a 0.5 percentage-point improvement.
- Do not mix annual revenue with period revenue without explicit time normalization.
- Refuse impossible assumptions (e.g., win rate above 100%; ramp months saved above current ramp).
- Training investment and costs must be scoped to the same period as modeled benefit.
- A price-affected revenue base is not itself a dollar discount amount.
- “Realization/attribution” rates are user-entered sensitivity factors, **not evidence of causality**.
- Annualizing or extending first-year/account values beyond a single year requires an explicit documented model decision.

### Known math and modeling limitations to resolve before production use

1. **Major-account period semantics:** `accountFirstYearPct` and `programMonths/12` both affect modeled revenue. For periods over 12 months, or signed accounts arriving late in the period, the meaning must be clarified and tested.
2. **Ramp cohorts:** `newHires` is treated as a period-wide count despite the annual cadence. Hiring dates and ramp curves are not modeled.
3. **Overlap accounting:** a single win/account deduction cannot fully account for pricing, pipeline, hiring and account overlap; richer attribution requires independent validation.
4. **Time-to-value:** the current simple payback ignores month-by-month training costs, adoption delays, sales-cycle lag and staged account wins.
5. **Display semantics:** label forecast, incremental profit contribution and actual revenue distinctly.
6. **Evidence scope:** source notes are free text, not a verified provenance ledger. Financial completeness is different from evidentiary confidence.

## 4. Desired stable model layers (future, not yet implemented)

```text
[Prospect profile / engagement]
             |
[Metric registry]            units, baseline, source, provenance, timestamp, trust state
             |
[Value-driver definitions]  formula id, version, dependencies, bounds, overlap group
             |
[Scenario engine]           named assumptions, timelines, sensitivity, conflict checking
             |
[Financial aggregation]     contribution, costs, net value, ROI, break-even, payback
             |
[Presentation / export]     interactive charts, explainability, prospect-ready summary
             |
[Realization ledger]        OPTIONAL LATER: verified measured actuals vs forecast
```

The calculation engine is the authority for arithmetic. Templates are configuration, not copies of business logic. Never create a new formula in the UI layer to avoid changing the engine. A future model schema should support explicit versioning, import migration, typed units, evidence status and deterministic formula dependency ordering.

## 5. Safety, privacy, and claims

- Prospect-reported pricing, revenue, win rates and hiring costs can be commercially sensitive.
- As implemented, the app is client-only. Local JSON and CSV exports remain on the rep's device, subject to that device's data handling. Do not add remote persistence or telemetry without a reviewed authorization and privacy model.
- Avoid arbitrary imported expressions or remote code evaluation. Formula extensions must use a constrained, reviewed registry; **no `eval`**.
- Never generate statements such as “Sandler will deliver X% ROI” from modeled scenarios. Use “If these inputs and improvements hold, the model estimates…”
- Disclose fictional starting data, missing baselines, unknown attribution, time assumptions, and any driver exclusions visibly in customer-facing summaries.
- No official Sandler logo, endorsement claim, external credential, or prospect account integration should be assumed without separate approval.

## 6. Verification and release boundaries

**Current state:** PR #1 is open. The GitHub validation workflow has reported failures; the previous session could not obtain job steps or logs. Local smoke assertions reported previously do not substitute for completed CI or a browser UX acceptance run.

Minimum implementation gates:

1. Independent engine tests for each formula, units, missing/invalid/excluded fields, zero-cost case, negative bounds, scenario separation and overlap.
2. Integration checks: changing any input updates all dependent outputs; exports re-import consistently; present/print do not hide essential disclosures.
3. Property/invariant tests: no negative contribution from allowed inputs; no NaN/Infinity displayed; benefits and costs use consistent periods.
4. Human review of financial semantics and prospect-facing language. The sales rep must be able to explain the math without asserting causality.
5. Explicit owner approval and passing available repository checks before merging or deploying. **Failed or unavailable CI is not a pass.**

## 7. Decisions and open questions

**Decided for the first iteration:** rep-led interface, independent deterministic calculation module, no backend, local exports, three scenarios, explicit model limitations, no production/official Sandler claims.

**Not decided:** named Sandler operator authorization, official brand usage, persistence platform, CRM integration, general formula DSL, whether to model monthly cash flow, formal audit of scenario assumptions, hosting and authentication.

**Next architecture decision:** settle a versioned metric/driver contract and modeling horizon semantics before adding more financial formulas. A generic workbench must be extensible without making its ROI math impossible to audit.

## 8. Qortara Logic orientation record

Qortara Logic Demo capabilities were consulted on 2026-11-23. The hosted tool is an evaluator of **caller-supplied** policy, applicability, context and gate inputs. It cannot inspect GitHub, initialize repository files or grant authority. Host GitHub actions are separate.

An applicability request for this documentation change returned `resolved` with **zero governance sources supplied**. This means **no authoritative repository/org governance rules were established by that evaluation**, not that governance requirements are absent or fulfilled. Context selection classified the supplied paths as a proposed read set; it did not read them. No validated canonical governance manifest, route policy, gate or release approval has been established in this document.

The documents here are a proposed engineering baseline for review, not an assertion that Qortara has installed or formally approved governance.

## 9. Case-study informed pipeline analysis (2026-11-23)

**Decision:** add an independent, optional pipeline-to-value *bridge*, not a fifth additive ROI driver. See [Revelry GTM source mapping](case-studies/revelry-gtm.md).

It accepts prospect-specific qualified pipeline value, its observed time period in weeks, expected percent of pipeline dollars converting to closed revenue, existing gross margin, and a separate scenario attribution factor. It calculates projected closed revenue, projected gross profit, and scenario-allocated profit. The amount is **excluded from total modeled ROI**, even when the inputs are complete. The model does **not** annualize or extrapolate 10-week results; projection for another period requires new prospect-specific assumptions.

**Adversarial review:**
- Reusing a reported case-study outcome as default ROI input would falsely imply transferability. **Rejected.**
- Treating reported $3.5M pipeline and $364K closed sales as a general 10.4% pipeline conversion benchmark would assume matching cohorts and time windows not documented. **Rejected.**
- Automatically adding pipeline value to the win-rate and national-account levers would double count overlapping deals. **Rejected.**
- Separate prospect-defined sensitivity with clear source references, independent validity and no additive ROI contribution gives the rep a useful illustration without inflating financial results. **Accepted for the MVP.**

Pipeline is a leading indicator, not revenue. Revenue is not gross profit. Higher AI roleplay scores are a skills measure, not a direct financial benefit. The reported case study does not provide total training cost, verified attributable incremental profit or defensible ROI.


## 10. Cost-scope and source-declaration boundary

**Development status:** Implemented on \`feat/roi-evidence-cost-hardening\`, an independent feature branch based on MVP PR #1. Not merged, not production-certified.

### Investment modes

- **Fee-only** (default, backwards compatible): \`monthlyFee × programMonths + setupFee\`. The UI labels this fee-only and warns that additional costs are excluded.
- **Expanded cost estimate** (explicitly selected): fee cost plus \`participantCount × trainingHoursPerPerson × participantHourlyCost\`, \`additionalMonthlyCost × programMonths\`, and period totals for travel, technology, administration, and other costs.
- Expanded inputs start **blank**, not zero; explicit zero is allowed and missing amounts block cost, net value and ROI.
- Entered expanded costs remain **user-declared**, not independently audited. Time and one-time cost categories must be scoped by the representative to the stated evaluation period.

### Source declarations

The standalone \`src/evidence.mjs\` records a source status and optional reference per baseline input: illustrative, unconfirmed, prospect-reported, document-cited or finance-reviewed (user-declared). The last two require a source label to avoid being presented as supported citations without a reference. **No status independently verifies the source.**

Arithmetic completeness is separate from evidence validity. Editing a numeric input resets its classification to unconfirmed; importing old version-1 JSON defaults to legacy fee-only and unverified declarations; version-2 JSON carries source declarations but does not import a trusted audit status. Exported CSV includes inputs, costs, evidence statuses and an explicit hypothetical-projection label.

### Adversarial decision record

1. Defaulting unexplored indirect cost categories to zero **rejected**: gives artificially favorable return. Blanks block expanded totals.
2. Automatically treating a \`finance-reviewed\` dropdown choice as independent confirmation **rejected**: this is merely the representative's assertion.
3. Breaking existing fee-only scenarios **rejected**: retain legacy arithmetic and expose its cost limitation clearly.
4. Accepting \`calculated\` values or trust flags from imported JSON **rejected**: the engine always recalculates.
5. Starting GitHub Actions while user funding is exhausted **rejected**: commit on a fresh branch without a PR, do not modify workflow or branch requirements.

**Not yet implemented:** independent evidence signing, actual outcomes ledger, complete overlap attribution, monthly cash flow, and fully audited training cost assurance.

## 11. Independent financial-math audit and qualification (2026-11-24)

The early status statements in this document refer to the initial 2026-11-23 MVP/PR #1 and are historical. For the current implementation and review of the deployed formula contract, see [the independent math audit](verification/financial-math-audit-2026-11-24.md).

The audit confirms the arithmetic of the fixed default scenarios against separately computed reference values, and adds an independent 400-case deterministic property comparison. It hardens unsafe aggregate precision, infeasible price-break-even projections and the out-of-horizon payback/overlap presentation.

The existing annual-factor and cross-driver attribution limitations listed in §3 remain unresolved modeling decisions, not solved by passing unit tests. Mathematical correctness of hypothetical scenarios is not real-world financial validation or proof of Sandler causality.

### Optional alternative: proposal efficiency and order value

The scenario may specify future annual proposal count and average closed-won order value. Blank targets retain the corresponding entered baseline; both blank means not modeled. Current expected wins = annual proposals × baseline win rate. Alternative expected wins = target annual proposals × (baseline win rate + proposed win-rate points × modeled realization). Revenue equals expected wins × order value × evaluation years. Signed revenue change and its gross-margin contribution are shown in Present and exported separately. Do not add this alternative to ROI: it overlaps win-rate and pricing value. No labor savings or causal attribution are inferred. Model/Compare retain nonfinancial operating hypotheses; pricing and major-account comparison cards explicitly disclose unavailable baseline rates/counts. Saved files remain backward compatible through optional scenario defaults.

### Marin pilot entry and hosting boundary

`index.html` is the Reserve arrival; `tools/` links to `workbench.html` and `survey/`. The Workbench remains local-first with relative assets and the original financial formulas. Netlify publishes only an explicit runtime allowlist; GitHub Pages is a separate public demo. The existing Netlify project-level visitor gate is the only pilot authentication boundary and must protect direct tool URLs and all deploys. No browser-side password checks, credential collection or customer account promises. External customer access, custom-domain ownership and shared records require separate configuration and authorization. Legacy saved-file schemas remain unchanged.

### Reserve visual refinement

Use deep marine `#102b36`, warm ivory `#fbfaf6`, muted gold `#c9b58b` and readable slate `#53676e` across entry, workspace, survey and financial presentation. Editorial serif titles and thin architectural rules distinguish the brand; keep data-entry controls, figures and accessibility states practical. Avoid decorative dashboards, invented records, fake access controls and unsolicited marketing claims. The landing offers a single primary workspace action, a direct Workbench link and a native access/data disclosure. The workspace highlights the ROI Workbench and offers Discovery as the other actual tool; no future projects are implied available. Preserve the compact four-step journey and reduced-motion preferences. No reliable active-human effort duration was measured; no effort ledger entry is invented.

### Reserve graphic system

Original inline SVG architectural etching and two service illustrations use the established marine/gold palette; no external image requests, font dependencies, active SVG content or simulated customer metrics. The monogram path remains unchanged. Scenario bars retain the original common zero-based scaling and numerical labels. Gold identifies the selected scenario and the outlined reference denotes investment; screen-reader labels include the reference amount. Decorative artwork is hidden from assistive technology. The financial reveal retains its existing numeric semantics. Browser screenshots and route checks are part of consolidated qualification; no measured human effort is recorded for this batch.

### Contemporary Reserve edition

The registered Anthropic Frontend Design skill (snapshot `8a1541c4a3ffa5a20a5a91de0dcf3f0bab1d1ef4`) informed the refinement: eliminate nonfunctional labels, use one local dimensional graphic as the visual signature, and prefer direct action language. The entry uses the existing Marin monogram, deep marine `#102b36`, neutral paper `#f7f8f5`, muted gold `#c9b58b`, ink `#17343f` and slate `#53676e`. Modern system sans-serif typography is consistent across the experience without remote dependencies. The financial model, access protection, tool routes and local-file semantics remain unchanged. The arrival rendering is a local source preview, not production authentication evidence.

### Executive welcome edition

The arrival page replaces decorative sculpture with a clearly labeled, static exhibit of the Workbench's default sample scenarios and investment. The sample does not use client data, imply achieved outcomes, or promise ROI. It uses a common zero-based bar scale and accessible text. Static preflight reconciles the sample against the financial engine and checks proportional bar lengths. The masthead, workspace entry and direct Workbench link retain the same routes; authentication remains a Netlify project concern. No new dependencies, credential fields, customer records or financial-engine changes. Local browser previews use source HTML and CSS with stylesheet inlined solely for visual review; release browser and hosting qualification remain pending.

### Shared executive design system

The accepted executive landing establishes the marine/porcelain visual baseline. `src/marin-executive.css` defines canonical palette, typography, shared lockup, light mastheads, surfaces, focus states and action treatments for every customer-facing document. Page-specific CSS retains responsive behavior, Discover tab geometry and print rules. The workspace illustrations describe discovery and modeled analysis rather than architectural ornament; they are decorative, not actual customer metrics. The existing business-case paragraph now appears immediately after the financial reveal, ahead of detailed comparison tables. It is not the completed executive-summary requirement. No financial engine or file-format changes. The design gallery is historical, excluded from Netlify. Full browser and deployed access acceptance are pending.

### Conservative outlook and inaction (pilot candidate)

`calculateConservativeOutlook` independently evaluates the conservative scenario for a 12-month reference contribution using zero fee-only cost solely to isolate contribution. It is not the selected-period ROI, does not require or reuse its investment, and does not modify its totals. Each year requires explicitly entered total investment and 0–100% share of the already realization- and overlap-adjusted annual reference. No second-year renewal, cohort expansion, repeat setup cost or persistence of ramp/major-account gains is inferred. The user must determine whether any annual reference share is applicable. Cumulative totals sum each complete year, with ROI = total net / total investment; zero cost yields undefined ROI. Unknown or invalid inputs suppress affected horizon results. Under the proposed unchanged-performance counterfactual, foregone contribution equals the hypothetical annual contribution, not historical loss or net savings. It is not added to ROI. All outlook assumptions are user-entered and not independently verified. The optional challenges/objectives and four horizon inputs persist through existing JSON input allowlisting and appear in CSV report exports; CSV baseline imports leave the new fields blank. Imported calculated outlook is ignored. Separate sensitivities and existing sample calculations are unchanged. This is a proposed model definition for John's review, not his approval. Print-specific one-page executive acceptance is pending.

### Quick business case mode

`modelConfiguration` is a pure, reversible view of the same customer inputs and selected scenario. Quick mode includes proposal win-rate contribution only; pricing, major accounts and ramp are excluded, renewal is suppressed, and cross-driver overlap is zero because no second core driver is included. Proposal volume/order-value sensitivity remains optional and non-additive. Cost mode and evidence requirements still apply to the actual included inputs; expanded cost is never silently converted to fees-only. The existing annual horizon uses the same effective driver boundary. Switching mode preserves all baseline values, scenario assumptions and comprehensive driver choices. A separately confirmed blank-case action clears the customer and win-rate assumptions, never infers customer numbers. Snapshots retain original active flags and scenario assumptions plus optional `modelMode`; calculations are recomputed on import, not trusted. Legacy files default to comprehensive; older releases do not recognize the new view mode and will open the underlying comprehensive assumptions. Reports identify the current mode and effective overlap. Quick mode is an intentionally limited first pilot, not a replacement for the requested reviewed order-value integration. Full native and browser qualification pending.

### Questionnaire-aligned operating context

Q09–11: four mutually exclusive aggregate open pipeline dollar values with fixed 10/30/60/85% weights, no individual deal records. Confirmed meeting with qualified opportunity, next stage (name to confirm), proposal delivered, verbal received. Missing stage suppresses aggregate; explicit zero is valid. Weighted snapshot is separate from legacy conversion sensitivity and never included in ROI. Weights are John's choices, not verified Salesforce statistics. Q20: percentage of reps hitting quota is an editable 0–100% baseline with source, period and definition in Evidence; no implied financial uplift. Q12/14–17: conservative estimate is a distinct source status requiring rationale for declaration completeness; estimates remain user-declared, not confirmed measurements. New fields default blank and persist via existing JSON/CSV baseline contracts. No customer numbers or source claims invented.

### Guided intake and parchment

Survey → review → local handoff → confirm → missing investment and figures. Saved JSON → confirm → restore and recalculate. CSV → choose columns and row → confirm → review. Manual → blank quick/detailed case → enter known figures → model → review → present. The explicit routes `?start=manual`, `?start=full`, `?start=import` start blank; direct Workbench route remains labeled example for legacy links. New cases clear all numeric scenario assumptions. The start dialog preserves current work until confirmation. Parchment and subtle embedded grain are local-only, with clean inputs and print surfaces. Reading-level and full browser acceptance pending.
