# PRD — Extended Attributes, Detail View & Filtering

This document defines the **product requirements** for extending the Relationships
knowledge-graph application (see [design.md](design.md)) with richer entity
information and ways to explore it. It describes *what* the features do and *why*;
the *how* lives in [design_details_filter.md](design_details_filter.md).

Scope stays **read-only**: these features are about displaying and navigating
richer data, not editing it.

## 1. Motivation

The current prototype shows a card per entity and lines between them. As the graph
grows, two gaps appear:

- Entities carry only name/description/image — there's no room for the richer facts
  a user actually wants (a person's profession and age, an organization's nature, a
  location's kind, and arbitrary extra detail).
- Everything is shown at once with no way to focus — the user can't drill into one
  entity or narrow a busy canvas to what's relevant.

This PRD addresses both: **more data per entity**, a **detail view** to read it,
and **filters** to focus the graph.

## 2. Feature 1 — Extended entity information

### 2.1 A second classification per entity

Today every entity has a **node type**: Person, Organization, or Location (this
drives its color and is unchanged). We add a **second, narrower classification**
that depends on the node type:

| Node type | Classification | Allowed values |
|-----------|----------------|----------------|
| Person | profession | free text (e.g. "Journalist", "Spy") |
| Organization | organization type | a controlled list: **Authority, Secret, Informal** |
| Location | location type | a controlled list: **Place, Village, City** |

- For persons this is open free text.
- For organizations and locations it is chosen from a maintained list of allowed
  values (new values can be added to those lists over time).
- It is optional — an entity may have no classification yet.

Because the word "type" already means node type, this new attribute is referred to
as **sub-type** in the product and `subType` in the data (naming resolved with the
owner).

### 2.2 Age (persons)

Persons may have an **age** (whole number of years). It applies only to persons;
organizations and locations have no age.

### 2.3 Free-form additional attributes

An entity may carry any number of **additional attributes** as labelled values
(e.g. "Nationality: British", "Codename: Sparrow"). These are open-ended — the set
of labels is not fixed and may differ per entity. They are **shown only in the
detail view**, never on the card.

### 2.4 Where each field appears

| Field | On card | In detail view |
|-------|:------:|:--------------:|
| name, image, description | ✓ | ✓ |
| sub-type | ✓ (header, right) | ✓ |
| age (persons) | ✓ (below image) | ✓ |
| additional attributes | — | ✓ |

**Card requirements:**
- The **sub-type** appears at the **right-hand side of the header**, secondary to
  the name; omitted when absent. The name must remain readable (it takes priority
  for space).
- The **age** appears on its own line **directly below the image**; shown only when
  a person has a known age, and takes no space otherwise.
- The card's size and existing layout are otherwise unchanged. Additional
  attributes never appear on the card.

## 3. Feature 2 — Detail view

A panel on the **left-hand side** of the canvas shows full information about the
**currently selected** entity. Selecting an entity is done by clicking its card;
clicking empty canvas clears the selection.

The detail view shows the **same information as the card, plus more room and more
fields**:

1. Name and sub-type.
2. Image (larger than on the card).
3. Age, when present.
4. **Description** — the full text with generous space and scrolling, rather than
   the clipped card version. This is the main reason to open the detail view.
5. **All additional attributes**, as a label/value list — the only place these
   appear.
6. **Relationships** — a list of the entity's relationships to other entities,
   each row reading **`relationship type → other entity`**, **sorted by
   relationship type**. The list reflects the entity's full connectivity (both
   directions), with **one row per stored relationship** (a two-way relationship is
   not collapsed into a single row).

**Requirements:**
- Clicking a relationship row **navigates** to that other entity (it becomes the
  selected entity, updating the panel) — so the detail view doubles as a way to
  walk the graph.
- When nothing is selected the panel is empty (or shows a brief prompt).
- The panel can be collapsed to give the canvas full width.
- Opening the detail view does **not** change which entities are visible on the
  canvas — that is the filter's job (Feature 3).

## 4. Feature 3 — Filtering

A panel on the **right-hand side** offers three filters to narrow what the canvas
shows. Filtering only changes **visibility** — no data is altered, and hidden
entities can be brought back by relaxing the filter. When more than one filter is
active, an entity must satisfy **all** of them to remain visible.

### 4.1 Neighborhood (distance slider)

Show only the **selected entity and its nearest neighbors**, where "nearest" is
controlled by a **slider** setting the maximum number of connection hops:

- distance 0 → only the selected entity,
- distance 1 → the selected entity and everything directly connected to it,
- distance 2 → the above plus their connections,
- distance 3 → one hop further again.

The slider ranges from **0 to 3**. There is no "unlimited" position on the slider:
to see the whole graph regardless of distance, the user simply **leaves this filter
switched off**.

A connection counts regardless of its arrow direction. This filter needs a selected
entity; when nothing is selected it is inactive (and its control indicates so)
rather than emptying the canvas.

### 4.2 Node type

Show only entities of chosen **node types** (any combination of Person,
Organization, Location). When **no** node type is selected, all are shown (an empty
selection means "no node-type restriction," not "hide everything").

### 4.3 Relationship type

Show only entities that are connected by a chosen **relationship type** (one or
more). An entity that has **no** connection of any chosen type is **hidden**, and
lines of other relationship types are also hidden. When **no** relationship type is
selected, all are shown (an empty selection means "no relationship-type
restriction").

### 4.4 Behavior

- Filters narrow the canvas live as they change; cards that remain keep their
  positions (the layout is not reshuffled when filtering).
- A line is shown only when both of its endpoints are visible (and, when the
  relationship-type filter is active, its type is among those chosen).
- Filters and the detail view work together: e.g. select a person, set
  neighborhood to 1 and node type to Person to see just that person's direct
  acquaintances.

## 5. Acceptance criteria

- Entities can carry a sub-type, persons can carry an age, and entities can carry
  any number of additional labelled attributes; existing data without these still
  loads.
- Organization and location sub-types are limited to their maintained lists;
  person professions are free text.
- Cards show the sub-type (header right) and, for persons with an age, the age
  below the image; additional attributes never appear on a card.
- Clicking a card opens a left detail panel with the full description, all
  additional attributes, and a relationship list reading `relationship → entity`
  sorted by relationship type; clicking a relationship row navigates to that
  entity.
- The right filter panel offers neighborhood-distance (slider, from the selected
  entity), node-type, and relationship-type filters that combine with AND and only
  affect visibility.

## 6. Resolved decisions

These were previously open and are now settled:

- **Relationship-type filter strictness** — an entity with no connection of a
  chosen relationship type is **hidden** (not merely stripped of its non-matching
  lines).
- **Empty selection** — for both the node-type and relationship-type filters, an
  empty selection means **show all** (no restriction), never "hide everything."
- **Neighborhood slider range** — **0 to 3 hops**; there is no unlimited setting.
  To view all distances the user leaves the neighborhood filter switched off.
- **Relationship list rows** — **one row per stored relationship**; two-way
  relationships are not collapsed into a single row.
