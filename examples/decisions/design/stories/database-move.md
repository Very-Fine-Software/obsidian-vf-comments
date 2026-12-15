# Moving the orders database

_Authored by alice with reviewer-bot · Last updated 2026-11-12._

The orders service has outgrown its single SQLite file. This document holds the three choices the move needs; bo owns it and answers each record.

## Decisions

- **D1. Where backups go** · open · recommended: the provider's managed snapshots plus a nightly off-site copy · [[#D1. Where backups go · open|record]]
- **D2. Which database** · decided 2026-11-10 · PostgreSQL, as recommended · [[#D2. Which database · decided 2026-11-10|record]]
- **D3. When to cut over** · open · recommended: a Saturday morning, with a comment thread on the timing · [[#D3. When to cut over · open|record]]

## Decision records

### D1. Where backups go · open

**Question:** Where do the database backups live, and how far back can we restore?

bo, in the planning call: "I don't want to be the person who restores from a laptop."

**Options:**

1. **Managed snapshots only** — the provider keeps daily snapshots for seven days; nothing to run, but one account holds both the data and its backups.
2. **Managed snapshots plus a nightly off-site copy** — the same snapshots, and a dump copied to a second provider each night; one small job to maintain.
3. **Our own dumps only** — a cron job dumps to object storage; full control, and every restore is ours to script and test.

**Recommended:** option 2, because a single account failure cannot then take the backups with the data. Rejected: 1 because it shares fate with the database account; 3 because it gives up the provider's tested point-in-time restore.

- [ ] do as recommended
- [ ] decline

### D2. Which database · decided 2026-11-10

**Question:** Which database replaces the SQLite file?

**Options:**

1. **PostgreSQL** — mature, the team already knows it, and every host we use offers it managed.
2. **MySQL** — also mature and managed everywhere; nobody on the team has run it.
3. **Keep SQLite with a replication layer** — the least change today, and a second move later when writes grow again.

**Recommended:** option 1, because it is the one the team can run on a bad day. Rejected: 2 because it adds learning for no gain; 3 because it postpones the move rather than making it.

- [x] do as recommended
- [ ] decline

**Decided 2026-11-10:** option 1 (owner: "Postgres. Let's not be clever.") · no deviation.

### D3. When to cut over · open

**Question:** When do we switch the service from SQLite to the new database?

**Options:**

1. **A weekday evening** — the team is around the next morning; traffic is moderate.
2. **A Saturday morning** — the lowest traffic of the week; fewer people around if something breaks.

**Recommended:** option 2, because the cut-over needs a write freeze and Saturday morning traffic is a third of a weekday's[^t-20261111-saturday-freeze]. Rejected: 1 because a write freeze during weekday evenings blocks the batch imports.

- [ ] do as recommended
- [ ] decline

[^t-20261111-saturday-freeze]: [thread: "Saturday morning traffic is a third of a weekday's"](../../vfcomments/design/stories/database-move.md/t-20261111-saturday-freeze.md)
