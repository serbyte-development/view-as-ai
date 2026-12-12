---
summary: "Observed extraction and pruning differences across ChatGPT web.run, Claude URL crawl, and Gemini URL view."
paths:
  - packages/calibration-site/src/fixtures/claude-pruning.tsx
  - packages/calibration-site/src/fixtures/breadcrumb-context.tsx
  - src/view_as_ai/pruner.py
  - src/view_as_ai/parser.py
  - tests/test_pruner.py
  - tests/test_parser.py
---

# Provider Extraction Behavior

## Scope

View as AI runtime is calibrated against ChatGPT `web.run`. Provider pruning is not portable.
Claude and Gemini were manually probed against
`https://view-as-ai.vercel.app/experiments/claude-pruning/` in November 2026, before the
fixture site was archived. Restore the diagnostic route before repeating this experiment.

Treat these as observed extraction models, not permanent API contracts. Revalidate before adding a
provider-specific runtime mode.

## ChatGPT web.run

ChatGPT applies provider-specific semantic and boilerplate pruning before formatting.

Current confirmed examples:

- `role="navigation"`, `role="menu"`, `role="menubar"`, `role="complementary"`, and
  `role="contentinfo"` can remove their regions.
- Exact visibility/provider class signals such as `hidden`, `hide`, `d-none`, responsive
  `hidden-*`, `breadcrumb`, social/share classes, and selected ad/banner patterns can remove
  content.
- `aria-label="Breadcrumb"` is currently preserved. November 2026 retesting reversed the older
  September outcome for that signal.
- HTML `hidden`, `aria-hidden="true"`, `style="display:none"`, `visibility:hidden`,
  `opacity:0`, `class="invisible"`, and `class="opacity-0"` can remain model-visible.
- Script, style, template, MathML, and inline SVG subtrees are omitted.

This mix is why the runtime uses explicit calibrated heuristics instead of computed CSS visibility.

## Claude URL crawl

Manual exact output from the same diagnostic page showed almost no semantic or boilerplate
pruning.

Observed removals:

- `<script>`
- `<style>`
- `<template>`
- content under the HTML `hidden` attribute

Observed keeps included ChatGPT pruning roles/classes, `aria-hidden`, CSS-hidden content,
breadcrumbs, ads, social/share widgets, MathML, and SVG text.

Practical implication: content visually hidden by CSS still reached Claude in this capture.
Source-level omission or the HTML `hidden` attribute had materially different behavior.

## Gemini URL view

Gemini returned sanitized HTML rather than Markdown for this probe. It preserved most semantic
roles, pruning classes, ARIA signals, the HTML `hidden` attribute, and CSS-hidden text.

Observed subtree removals:

- `<script>`
- `<style>`
- `<template>`
- MathML
- SVG

Gemini also removed the form contents in the navbar-search case. That single case is insufficient
to infer a general form/control pruning rule; isolate forms, inputs, buttons, selects, textareas,
and labels before encoding one.

Returned HTML commonly stripped `class`, `id`, and `style` attributes while preserving useful
content. Some semantic attributes such as `role`, `aria-label`, `aria-hidden`, and `hidden`
remained.

## Working comparison

| Signal | ChatGPT | Claude | Gemini |
| --- | --- | --- | --- |
| `class="hidden"` | prune | keep | keep |
| HTML `hidden` | keep | prune | keep |
| `style="display:none"` | keep | keep | keep |
| `role="navigation"` | prune | keep | keep |
| `class="breadcrumb"` | prune | keep | keep |
| inline SVG subtree | prune | keep | prune |
| MathML subtree | prune | keep | prune |
| script/style/template | prune | prune | prune |

Do not infer broad provider behavior from formatting differences. Track content presence,
references, control serialization, and subtree omission.
