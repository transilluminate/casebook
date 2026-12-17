# Casebook

Branching clinical scenarios for prescribing students: play a case, see what follows from your choices, then rewind and try another route.
Static, embeddable in Canvas, no accounts or tracking.

**Live:** https://transilluminate.org/casebook/

> An educational simulation, not clinical guidance. All patients are fictional. Content marked `draft` has not been reviewed by a clinician.

## Add a case

```sh
pnpm install
pnpm new:case <topic>/<case-id>   # copies content/_examples/case/
pnpm check                        # tells you what to fix, and how
pnpm dev --drafts                 # preview it
```

## Embed in Canvas

```html
<iframe
  src="https://transilluminate.org/casebook/v1/<course>/<topic>/?case=<id>&tier=core&role=nurse"
  title="Casebook"
  style="width:100%;height:640px;border:0"
  allow="fullscreen; clipboard-write"
></iframe>
```

| Parameter | Values                                                                | Default                     |
| --------- | --------------------------------------------------------------------- | --------------------------- |
| `case`    | a case id in the pathway                                              | the first case for the tier |
| `tier`    | `foundation`, `core`, `advanced`                                      | the case's own tier         |
| `role`    | an id from `content/roles.yaml`                                       | none                        |
| `rewind`  | `end` (once an ending is reached), `anytime` (live group work), `off` | `end`                       |

Code: MIT. Content: CC BY 4.0 (see `content/LICENSE.md`).
