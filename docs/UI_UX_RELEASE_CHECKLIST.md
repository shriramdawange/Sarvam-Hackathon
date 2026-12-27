# DARK — UI/UX Polish & Release Checklist

## Visual direction

Preserve the merged reference-led DARK visual system:
- warm ivory canvas, charcoal text and deep neutral surfaces;
- restrained orange as the primary action/earnings accent;
- compact icon rail and pill navigation;
- rounded white/neutral cards with light borders;
- consistent financial typography with tabular numerals;
- responsive desktop, tablet and mobile layouts.

Avoid gratuitous gradients, oversized dashboards, excessive motion and decorative AI chrome. Financial clarity and fast task completion come first.

## Motion and interaction layer added on readiness branch

The latest UI polish commit adds:
- consistent motion timing tokens;
- eased color, border, shadow and transform transitions;
- subtle hover lift for interactive cards on pointer devices;
- active-state feedback utility;
- a short fade/raise entrance for the existing `animate-fade-in` class;
- visible keyboard focus treatment;
- reduced-motion support that disables non-essential animation and smooth scrolling.

Motion should clarify state changes, not slow down data entry. Avoid parallax, continuous looping animation and movement on financial figures.

## Screen-by-screen review

- [ ] Overview: period switcher, month navigation, safe-to-spend caveat, empty states, charts and responsive account cards.
- [ ] Transactions: filters, sorting, pagination, edit/delete confirmation, empty/error/loading states.
- [ ] Income and expenses: create/edit forms, category validation and totals.
- [ ] Loans and lending: principal, repayment direction and outstanding amount clarity.
- [ ] EMIs and bills: due date, status, recurring amount and reminder state.
- [ ] Budgets: limit, spent, remaining and progress labels.
- [ ] Goals: target, saved amount, remaining amount and progress.
- [ ] Reports: date range, source coverage, comparison baseline, export and no-data states.
- [ ] AI companion: streaming/loading state, error retry, citations, transcript review, voice permission, stop playback and pending-action approval.
- [ ] Content Studio: upload validation, progress, retry, export expiry and permission confirmation.
- [ ] Settings: profile, security, privacy, language, data export and account deletion.
- [ ] Auth: registration, login, reset, validation and redirect failures.
- [ ] Mobile companion: navigation, keyboard avoidance, loading/error states and API session expiry.

## Accessibility and usability gates

- [ ] All interactive controls have accessible names.
- [ ] Keyboard users can reach and operate every action.
- [ ] Focus is visible and not hidden behind sticky UI.
- [ ] Text and chart contrast meet WCAG AA where applicable.
- [ ] Charts have textual summaries or accessible data alternatives.
- [ ] Errors explain what happened and how to recover.
- [ ] Destructive actions require confirmation.
- [ ] Reduced-motion preference is respected.
- [ ] Touch targets are comfortably usable on small screens.
- [ ] Currency, dates and percentages are formatted consistently for India.
- [ ] Loading states prevent duplicate submissions without blocking navigation unnecessarily.

## Required validation

The motion CSS and TypeScript correction are code changes, not a completed visual QA sign-off. Run screenshot-based checks at common desktop/mobile breakpoints, keyboard-only walkthroughs, screen-reader spot checks, and full browser interaction tests before calling the UI finished.
