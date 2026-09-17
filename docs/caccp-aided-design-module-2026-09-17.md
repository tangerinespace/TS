# CACCP-Aided Design (CAAD) — module plan

**Date:** 2026-09-17 · **Status:** plan, for owner decision. Nothing here is built.

Inputs this plan was written against, both read in full:

- `Architectural_AI_Master_Plan_v1.1.docx` — the wider Architectural AI programme (terrain, BIM,
  parametric massing, construction documents, supertall).
- `tangerinespace/caccp-prototype` @ `857334c` — the CACCP codebase, read directly: the engine
  (`backend/app/engine/`), the rule corpus (`backend/app/rules_data/`), the extraction modules,
  `services.run_assessment`, `code_parts.py`, `rule_scope.py`, `building_form.py`, and
  `CLAUDE.md`.

---

## 1. The idea, stated precisely

CACCP today answers **"does this drawing comply?"** A design module answers **"what may be built
here?"** — and then **"does what I just drew comply?"**, using the same rules, the same evaluator
and the same citations.

The analogy to CAD is exact and worth taking literally. CAD did not design buildings; it made
geometry precise, editable and machine-readable, and a human designed within it. CAAD should not
design buildings either. It should make the *regulatory envelope* precise, editable and
machine-readable — a set of hard, cited boundaries a designer works inside — and keep the design
judgement with the designer.

That framing is not modesty. It is the only version of this that CACCP's own architecture can
support honestly, for the reason in §3.

---

## 2. What already exists, and what genuinely does not

Verified by inspection of the repo, not assumed.

### Already built, reusable as-is

| Asset | Where | Why it matters to design |
|---|---|---|
| Closed, declarative rule grammar | `engine/expr_schema.py` | Rules are **data**, walkable without executing them. This is what makes a constraint compiler possible at all. |
| Pure deterministic evaluator, Kleene tri-state | `engine/evaluator.py` | Same rule + same facts → same verdict, always. A design tool can call it thousands of times in a search loop with no side effects. |
| `ENGINE_VERSION` + versioned rule rows | `engine/__init__.py` | A generated design can record exactly which semantics produced its envelope. |
| Code-table lookup with per-axis `match` modes | `engine/tables.py`, `rules_data/tables/` | `WHZB2025-ZONE-SETBACK-MIN` already holds real setback numbers for all 21 Whitehorse zones. The envelope is *already in the corpus*. |
| `EvalTrace.table_hits` | `engine/evaluator.py` | Every resolved table cell is recorded. This is the citation trail a dimensioned envelope needs. |
| ~125 approved-track Part 9 rules + 6 Whitehorse zoning rules | `rules_data/` | The substrate. |
| Jurisdiction scoping that refuses to default | `rule_scope.py` | A bylaw cannot leak into another municipality. Design must inherit this unchanged. |
| Geometry→fact extraction, suggest-only | `ifc_extraction.py`, `cad_extraction.py` | The **inverse channel already exists**. IFC elements → typed facts, each carrying its `GlobalId`. |
| Derived facts that beat declared facts | `building_form.py` | The precedent, and the discipline, for §5.2. |
| BCF round-trip | `bcf_export.py` | Findings can already point a BIM tool at a specific element. |
| Four-state honesty, findings, review workflow, PDF export | throughout | Design output inherits all of it. |

### Does not exist, and is real work

- **No geometry library.** `backend/requirements.txt` has `ifcopenshell`, `ezdxf`, `pymupdf`,
  `reportlab`. No `shapely`, no `pyproj`, no GDAL, no OpenCascade. There is no polygon offset, no
  boolean op, no solid modelling anywhere in the codebase.
- **No spatial data.** SQLite on live; Postgres-ready but no PostGIS. No parcel geometry, no
  terrain, no CRS handling.
- **No 3D or map front end.** `frontend/package.json` is React + react-router + axios. That is
  all. No Three.js, no MapLibre.
- **No design representation.** Nothing in `models.py` describes a building as geometry; a project
  is a set of typed facts and uploaded documents.
- **No generator of any kind.**

The gap between the Master Plan v1.1 and the codebase is therefore not small, and the plan below
is sized to that reality rather than to the document.

---

## 3. The central finding: rules check, they do not generate

This is the thing to get right, and it decides the whole architecture.

`evaluate_rule_version(rule, facts) → {meets | does_not_meet | information_not_available |
uncertain}`. It is a **boolean-valued function of facts**. The grammar is deliberately
single-sorted — `expr_schema.py` says so explicitly, and `docs/rule-grammar-extension-x2.md`
records the rejected two-sorted alternative. An expression evaluates to a truth value, never to a
number.

**You cannot run that backwards in general.** `and`/`or`/`not` over arbitrary leaves is not
invertible; asking "what geometry makes this rule true" is a satisfiability problem, and for most
rules the answer is a large, disconnected, partly non-geometric set.

But you do not need to invert the whole corpus. Walking the `logic` tree sorts every rule into one
of three classes, mechanically:

**Class A — dimensional bounds. Invertible, and these are the ones that build geometry.**
A comparison leaf (`gte`/`lte`/`gte_table`/`lte_table`) on a fact that denotes a geometric
quantity, reached along a path whose conditions are already settled by the site and programme.
It yields a hard number the generator can build to. `r005_wh_zone_yard_setbacks.json` on an RSD lot
gives front ≥ 6.0 m (or ≥ 3.0 m if two or more dwelling units), side ≥ 1.5 m, rear ≥ 3.0 m
(1.5 m with rear lane access) — straight out of `WHZB2025-ZONE-SETBACK-MIN`, with a maximum front
yard from `WHZB2025-ZONE-SETBACK-MAX-FRONT` on top.

Note what R005's tree actually looks like: the front-yard bound sits under an `or` with
`lot_is_panhandle_lot` and another `or` with `two_or_more_dwelling_units_provided`. **A bound is
only hard once those branches are settled.** The compiler must resolve site/programme facts first,
then extract. A rule with an unsettled branch above the bound is *not* Class A for this project,
and must not be silently treated as one. This is the single most common way a constraint compiler
would fabricate law.

**Class B — discrete and structural. Enumerable, not invertible.**
Booleans, `in`, `exists`, counts, conditional triggers. These do not produce geometry; they
produce **design decisions the generator must make explicitly and record** — is rear lane access
present, is a secondary suite proposed, how many parking spaces. The generator searches over a
small, declared option space and checks each option. It never guesses one.

**Class C — check-only.**
Everything else: interpretive provisions, `confidence_below` leaves, uncertainty conditions, and
anything turning on facts a generator has no basis whatever to assert — soil bearing, assembly
fire-resistance ratings before assemblies are specified, ventilation capacity before equipment is
selected. These are surfaced as open items on every generated option. They are **never claimed**.

The classifier is derived from the rule JSON by tree-walk. It must not be a hand-maintained list,
for the same reason `rules_data/shared/` carries a superseded hand-curated allow-list with a
1,700-word tombstone explaining how it went wrong: a duplicated list drifts from the thing it
describes and nobody notices.

### What this means in practice

The module is a **generate-and-check loop around the unmodified CACCP evaluator**, with a
constraint compiler in front of it that pre-solves the Class A subset so the search starts inside
the legal envelope instead of stumbling into it.

```
site + programme
      │
      ▼
[1] Constraint compiler ── reads approved rules, Class A only ──▶ buildable envelope
      │                     (every edge carries rule id + table cell + provision)
      ▼
[2] Generator ─── proposes massing / plan within the envelope,
      │           choosing Class B options explicitly
      ▼
[3] Fact projection ── geometry ──▶ typed facts (the mirror of ifc_extraction)
      │
      ▼
[4] evaluate_rule_version(...)  ← UNCHANGED. Full corpus, all four states.
      │
      ▼
[5] Findings per option, with citations, plus every Class C item listed as open
```

Step 4 is the point of the whole thing. The generator gets no special treatment, no softer
verdict, no private rule path. It is assessed by exactly the code that assesses an applicant.

---

## 4. The hazard this plan must be built against

**If the same rules both generate and check a design, every generated design passes by
construction, and the check reports zero failures because it cannot detect any.**

CACCP has already found this exact shape **five separate times** — `CLAUDE.md` records it as
S19-3, S19-4, S18-5, the golden dataset, and R049's evaluator tests. GATE-04's "False Meets = 0"
is not evidence for the rules whose ground truth came from the rules themselves. A design module
is that failure mode at programme scale: a system that grades its own homework and reports 100%.

Three countermeasures, all structural rather than procedural:

1. **The acceptance set must be independently drawn.** Real permitted drawings, real municipal
   review correspondence, real refusals — the same provenance that made the Part 9 set credible
   against the Whitehorse correspondence. Never designs the generator produced.
2. **A generated design carries no assessment of its own.** It carries findings produced by the
   same public path an applicant's submission takes. Step 4 above must not be a private function.
3. **The error asymmetry inverts, and both directions must be reported.** In checking, a *False
   Meet* is the unforgivable error. In design there are two:
   - a **false permission** — geometry presented as within the envelope that is not. Unforgivable,
     same class as a False Meet.
   - a **false constraint** — telling a designer they cannot do something the bylaw permits. Not
     dangerous, but it quietly destroys the product's value and nothing currently detects it.

   Where a bound is uncertain, the generator should build to the **more restrictive** reading
   *and say so explicitly*, offering the missing fact as a resolvable relaxation. Silently taking
   the restrictive reading is misleading precision; taking the permissive one is a false
   permission.

---

## 5. Architecture

Four new components. **None of them modifies the evaluator, the grammar, the rule corpus, or the
approval workflow.** The design module is a consumer of the rules engine, never an author in it.

### 5.1 Site model (`backend/app/design/site.py`)

The minimum that supports a legal envelope, and deliberately no more:

- Parcel polygon in a projected CRS, with **typed lot lines**: each edge declared front, side,
  rear, or flanking-street.
- Lot flags the bylaw turns on: corner, panhandle, rear lane access.
- Zone district, as the bylaw code (`RSD`, `RCD`, …) — the same axis value
  `WHZB2025-ZONE-SETBACK-MIN` indexes.
- Registered easements and rights-of-way as polygons.
- A single ground reference elevation.

**Lot-line typing is declared, never inferred.** Which edge is "front" is a legal question under
ss. 4.15/4.17/4.18, not a geometric one, and `building_form.py` already states the governing
discipline for this project: *derive a value only where being wrong is impossible, not merely
unlikely.* Inferring front-lot-line from geometry on a corner or panhandle lot would manufacture
setbacks out of a vocabulary ambiguity.

Terrain is **out of scope for this module.** It is the Master Plan's Site Data Broker, a
separate programme — see §7.

### 5.2 Fact projection (`backend/app/design/projection.py`)

Geometry → typed facts. The mirror of `ifc_extraction.py`, and it must inherit that module's three
invariants verbatim:

- **Only facts already in the corpus.** It never invents a fact name. `frontend/src/facts-schema.js`
  and the rules' `required_facts` are the closed vocabulary.
- **No evidence, no guess.** A quantity the geometry does not express is omitted, not estimated.
  Omission yields `information_not_available`, which asks a human. That is the correct outcome.
- **Every projected fact carries its source** — the design element id, exactly as IFC facts carry
  `GlobalId` — so a finding points back at the wall that caused it, and BCF export keeps working.

Origin: a new value, `design_derived`, alongside `applicant_entered`, `ai_extracted`,
`ifc_extracted` and `project_derived`. Provenance only; the evaluator never reads it.

Projectable in the MVP: setback distances, building footprint area, lot coverage, building height,
storey count, gross floor area, parking space count and dimensions, driveway width. Roughly the
zoning corpus plus the dimensional half of Part 9.

**Not projectable, and must never be projected:** assembly fire-resistance ratings, RSI values,
ventilation capacities, drainage design, anything about soils. Geometry does not contain them.

### 5.3 Constraint compiler (`backend/app/design/constraints.py`)

Walks the `logic` tree of every **approved** rule in scope, with site and programme facts already
bound, and emits typed constraints:

```
Constraint(
  kind      = "min_offset" | "max_offset" | "max_height" | "max_area_ratio" | "min_count" | ...,
  subject   = "front_lot_line",
  value     = 6.0, unit = "m",
  rule_id, rule_version_id, code_provision,
  table_hit = {table, series, axes, cell},        # the existing EvalTrace shape
  confidence = "hard" | "conditional",
  unsettled_facts = [...]                          # non-empty ⇒ not hard
)
```

Two hard properties:

- **Approved only.** `CLAUDE.md` §3: approval is a governance act recorded in production, never in
  a file. The compiler must read rule status the same way `run_assessment` does — from the
  database, through `governing_rules`. A draft rule may be shown as *advisory* and clearly marked;
  it may never bind the envelope. Part 3, NFC, NPC and NECB are all draft today.
- **Jurisdiction scope inherited unchanged.** `rule_scope.py` exists because a bylaw reaching
  another municipality is fabricated law applied to someone's property. A design module that
  generates buildings makes that error worse, not better.

### 5.4 Envelope + generator (`backend/app/design/envelope.py`, `generator.py`)

- **Envelope**: 2.5D. Parcel polygon, inward offsets per typed lot line, easements subtracted,
  extruded to the height bound, with coverage and floor-area ratio as scalar constraints on the
  result. `shapely` is the only new geometry dependency this needs — pure wheels, no GDAL.
  Every envelope edge is dimensioned and cited.
- **Generator**: MVP is deliberately unambitious — footprint placement and massing within the
  envelope against a declared programme (target floor area, storeys, unit count, parking), scored
  on measurable axes only: compliance, floor area achieved, envelope utilisation, and the count of
  unresolved Class C items. Returns several options with their tradeoffs. Room-level plan
  generation is **not** in this plan; it is a much harder problem and it is not what makes CACCP
  distinctive.

### 5.5 Where it attaches

A **design study is not a permit act.** `docs/s33-zoning-bylaws.md` records what happened when two
different legal acts shared one `Submission` table: building routes could operate on a development
row, and approval there would have issued a building permit on the strength of four draft bylaw
rules. Do not repeat that. A design study gets its own table and its own routes, and
`submission_decisions` must refuse it explicitly, the same way it now refuses a development row.

The path from design to permit is a **deliberate, human export**: the design becomes an IFC or DXF,
which is uploaded as an applicant's drawing and goes through intake like any other. No shortcut.

---

## 6. Governance, and one question only the owner can answer

**CACCP is sold to the authority. CAAD serves the applicant.** Today Tangerinespace is building the
municipality's compliance checker. A design module makes the same company the designer whose work
that checker approves — both sides of the counter, with the design tool tuned to pass the checker
the vendor also supplies.

That will surface in the first municipal procurement review that reads the product list, and it is
better raised now than answered under time pressure. The realistic options are separation (distinct
product, distinct brand, disclosed relationship), or a stated policy that CAAD output is treated
identically to any other applicant's and is never fast-tracked. **This is a business decision, not
an engineering one, and this plan does not assume either answer.** It does assume §5.5's rule: no
privileged path from design to permit.

Three further points:

- **Output is a design study, not a permit set.** The platform must not represent generated
  geometry as permit-ready or as professionally certified. The Master Plan's own §1 says it:
  AI-assisted design does not replace regulated professional review. S31 (digital signature and
  seal) is the relevant sprint, and it has not started.
- **Residency.** `CLAUDE.md` §2 is unambiguous that residency must not block development, so it
  does not block this. But `docs/s33-zoning-bylaws.md` still records **Phase 3 (parcel/GIS lookup)
  as HOLD pending the residency decision** — that hold is stale as written and should be corrected
  in that document, because S33 Phase 3 is the most natural source of the parcel geometry §5.1
  needs. Separately, GATE-08/GATE-09 remain open pending implementation, and a design module does
  not change that either way.
- **The rule corpus is read-only to this module.** No design-specific rules, no design-specific
  thresholds, no parallel corpus. One corpus, one evaluator, one approval gate.

---

## 7. Reconciliation with the Architectural AI Master Plan v1.1

The Master Plan is a much larger programme — terrain, LiDAR, Site Digital Twin, BIM round-trip,
construction documents, supertall. This module is **one component of it: §7 (Regulation and
Compliance Engine) and step 2 of §9 (the legal buildable envelope)**.

Worth saying plainly: **CACCP's rules engine is already better than what the Master Plan describes
for that component.** The document specifies a Rule DSL to be built in Phase 2 (weeks 11–16).
It exists, it is deployed, it has ~2,036 tests, versioned semantics, code-table lookup with
per-axis match modes, jurisdiction scoping that refuses to default, amendment overlay, edition
pinning, and a governance model for approval. Nothing in the Master Plan's §7 would improve on it.
Rebuilding it would be a serious and avoidable mistake.

Where the Master Plan is genuinely ahead of CACCP: §21–§26 (Site Data Broker, DTM/DSM/TIN,
terrain intelligence) and §11–§13 (3D pipeline, interoperability, construction documents). None of
that exists in the codebase, and §30's build priority — site model before floor-plan generator — is
right.

**But the cheapest valuable slice is neither.** The Master Plan's §30 puts the Site Data Broker
first because it assumes no regulatory engine exists yet. Given that one does, the first slice with
real value is the **buildable envelope on a declared parcel** — no terrain, no LiDAR, no CRS
pipeline, no data broker. The setback numbers are already in `WHZB2025-ZONE-SETBACK-MIN`, approved
and enforcing. Phase 1 below is that slice.

Divergences from the Master Plan taken deliberately here:

| Master Plan | This plan | Why |
|---|---|---|
| Build a Rule DSL (Phase 2) | Reuse CACCP's | It exists, deployed, tested, governed |
| Site Data Broker first | Declared parcel first | Envelope needs a polygon and a zone code, not terrain |
| LLMs compile regulations into machine rules | Humans author, reviewers approve | CACCP's approval gate is the product; an LLM-authored rule that enforces is the thing GOV-EX exists to prevent |
| Interior generation, construction documents | Out of scope | Not what CACCP is distinctive at |

---

## 8. Phases, each with a gate that can fail

Sized against the codebase as it actually is. No dates — CACCP's own history (`CLAUDE.md` §1, and
a dependency table falsified by delivery) is a good argument against them.

**Phase 1 — Buildable envelope, Whitehorse, declared parcel.**
Site model, constraint compiler, `shapely` envelope, 2D plan view in the existing React app.
Approved zoning rules only.
*Gate:* for ten real Whitehorse lots across at least four zones, the compiled envelope matches a
hand-calculation by a person reading the bylaw, **and every edge cites its rule and table cell**.
A single unexplained dimension fails the gate. Deliberately includes at least one corner lot and
one panhandle lot, because those are where §5.1's declared-not-inferred rule earns its keep.

**Phase 2 — Fact projection and closed-loop assessment.**
Geometry → facts; run the full approved corpus through the unmodified evaluator; findings UI
reusing the existing components.
*Gate:* a design deliberately built 0.2 m inside a setback produces `does_not_meet` on R005 with
the correct citation — **and** a design whose ventilation is unspecified produces
`information_not_available`, not a pass. Both directions, or the gate fails.

**Phase 3 — Generator and options.**
Massing search within the envelope, Class B options enumerated explicitly, scored comparison.
*Gate:* three options on a sloped or irregular real lot, each with its findings and its open Class
C items, reviewed by a designer who did not build the tool and who agrees the tradeoffs are real.

**Phase 4 — Export and round-trip.**
IFC and DXF export; the exported file re-imported through `ifc_extraction.py` / `cad_extraction.py`.
*Gate:* facts projected from the design and facts extracted from its own export agree. A
disagreement is a defect in one of the two and must be found, not reconciled.

**Phase 5 — Independent validation.**
The §4 acceptance set: real permitted drawings and real review correspondence.
*Gate:* the module's envelope and findings agree with the real outcome on cases it has never seen,
and **false permissions are zero**. False constraints are counted and reported, not hidden.

**Not in this plan:** terrain, LiDAR, the Site Data Broker, room-level plan generation, Part 3
design, construction-document generation, high-rise. Part 3 design in particular must wait —
every Part 3 rule is draft, and generating buildings against an unapproved corpus is exactly the
Master Plan §6 Risk 1 that Stage F exists to contain, one level up.

---

## 9. What would falsify this plan

Honest failure conditions, worth agreeing in advance:

- **Class A turns out to be tiny.** If the tree-walk finds that almost no rule yields a hard bound
  once its branches are settled, the constraint compiler is not worth building and the module
  collapses to generate-and-check. **Phase 1's first week should be exactly this measurement**,
  run over the whole corpus, before any geometry is written.
- **Projection is lossy where it matters.** If most Part 9 rules turn on facts geometry does not
  contain, every generated design carries a long list of open items and the output is not useful.
- **The envelope is the easy part and the designer wanted the hard part.** If designers find the
  envelope trivially obvious and wanted plan generation, the value is in Phase 3 and Phases 1–2 are
  only scaffolding. Worth asking a practising designer before Phase 1, not after Phase 3.

---

## 10. Open decisions for the owner

1. **The conflict-of-interest question in §6.** Separate product, or a stated no-fast-track policy?
   This shapes everything downstream, including where the code lives.
2. **Does this go in `caccp-prototype` or its own repo?** Recommendation: same monorepo,
   `backend/app/design/` plus a frontend area — one rule corpus, one evaluator, no fork. But
   §6's answer may override that.
3. **Sequencing against the existing plan.** CACCP is release-gated, not feature-gated, and
   `CLAUDE.md` is emphatic that no sprint closes v1.0's gates. Does CAAD run in parallel with the
   release track (as Part 3 development now does), or after v1.0?
4. **Correct the stale S33 Phase 3 hold** in `docs/s33-zoning-bylaws.md` — it still reads as
   blocked on residency, which `CLAUDE.md` §2 superseded on 2026-09-12. Phase 1 here would rather
   consume parcel geometry than have it declared by hand.
5. **Who is the designer in the validation loop?** Phase 3 and Phase 5 both need a practising
   designer who did not build the tool. Identifying them early is what keeps §4 from becoming the
   sixth instance of the circularity.

---

## Revision history

| Date | Change |
|---|---|
| 2026-09-17 | Created. Written against `caccp-prototype` @ `857334c` and Architectural AI Master Plan v1.1. |
