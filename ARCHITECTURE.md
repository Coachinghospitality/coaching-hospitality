# Coaching Hospitality — V1 architecture (Stages 1–4)

## Current build

The first product stage is the entry and onboarding experience:

1. Product landing page
2. Business or team workspace setup
3. Initial team-member entry
4. Setup-complete handoff

Training categories are fixed for now and are not part of onboarding.

## Persistence

Onboarding saves automatically in browser `localStorage`. Refreshing or closing
the page does not lose progress. There is no server account in V1, so the page
describes the workspace as private to the current browser instead of presenting
a misleading password login.

## Stage 2: team dashboard

The setup-complete screen now opens a working dashboard. It includes the
customer's workspace identity, team summary cards, the five fixed development
areas, an honest unscored state, and a searchable team directory. Team members
can be added, edited and removed from the dashboard, with every change saved to
the same device-local record created during onboarding.

## Stage 3: employee development records

Every team member now has a persistent development record containing 35 fixed
training topics, five behaviour ratings and manager notes. Each training topic
maps to 0% (Not started), 50% (Working on it) or 100% (Mastered). Category,
employee and whole-team percentages are calculated from those values in real
time. Kitchen & Cooking Skills can be excluded per employee and is then omitted
from their scores. The record also identifies the employee's superpower from
their highest behaviour rating. Existing Stage 1–2 team records remain valid because the new record fields
are added only when first used.

## Stage 4: data portability and recovery

The final V1 stage exports a UTF-8 CSV with one employee per row, category
percentages, all 35 topic statuses, behaviours, superpower and notes. Complete
JSON backup preserves the full workspace, while restore validates and previews
a backup before replacing local data. Workspace reset requires the exact
business name plus a final confirmation.

Framework customisation, cloud accounts and automatic multi-device sync remain
outside the device-local V1 boundary.
