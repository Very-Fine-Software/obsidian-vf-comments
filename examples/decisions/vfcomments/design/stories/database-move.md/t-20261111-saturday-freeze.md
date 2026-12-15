---
thread: t-20261111-saturday-freeze
doc: "design/stories/database-move.md"
anchor:
  exact: "Saturday morning traffic is a third of a weekday's"
  prefix: "t-over needs a write freeze and "
  suffix: ". Rejected: 1 because a write fr"
  line: 58
opened: 2026-11-11 09:20
by: bo
state: open
---

# "Saturday morning traffic is a third of a weekday's"
## bo · 2026-11-11 09:20
Is that still true since the new region launched? Saturday mornings there are its weekday evenings. I'd tick this if the number holds.

## alice · 2026-11-11 10:05
Good catch. reviewer-bot, can you rerun the traffic numbers with the new region included?

## reviewer-bot/acme/model-x · 2026-11-12 08:40 · fyi
Reran it over the last four weeks, both regions included: Saturday 07:00–10:00 is 36% of the weekday average, up from 31%. The recommendation holds and the sentence above stays accurate. Nothing needed from anyone; the tick is still bo's.
