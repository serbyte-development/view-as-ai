# Alder & Form indexing study

The production website consists of `/`, `/about/`, and `/contact/`. It presents a fictional
independent design studio through natural service copy and original concept illustrations.
The footer attributes the studio concept to Serbyte. The contact page links to the real Serbyte
contact page and provides a browser-local, downloadable project worksheet.

`Site.tsx` owns the static page content and shared shell. `assets/site.css` owns presentation.
`assets/site.js` handles explicit form, search, and keyboard actions. All study text exists in
origin HTML before JavaScript runs. The worksheet submit button starts disabled and is enabled
after its local handler is installed, so a missing script cannot submit entries through the URL.
There is no hydration, database, or enquiry submission endpoint.

## Build and check

```sh
npm run check:studio --workspace @serbyte/view-as-ai-calibration-site
```

The build emits only the three HTML pages, their assets, `robots.txt`, and a three-URL sitemap.
The old fixture source, API entry points, study map, checker, and evidence files stay outside `dist/`.
The existing Vercel project retains `packages/calibration-site` as its Root Directory and deploys
the default build when `main` is pushed.

## Domain change

`SITE_ORIGIN` is the single build-time origin setting for canonical links, Open Graph URLs,
the WebSite structured-data URL, robots, and sitemap. It defaults to
`https://view-as-ai.vercel.app`. When connecting the real domain, set `SITE_ORIGIN` to its HTTPS
origin and rebuild. Internal links remain root-relative. The homepage email-sharing link uses
the same origin setting. `config.ts` validates and owns that setting.

## Experimental boundaries

Read `study/README.md` for the case map, control design, captured baseline, and later comparisons.
Expected keep/omit values describe the current local View as AI pipeline. Native extraction and
indexed retrieval remain unmeasured until their exact outputs are collected.

Lexical hooks such as `hidden`, `banner`, `breadcrumb`, and `navbar` are intentionally present on
particular elements. The stylesheet does not define these tokens. Keep presentation classes neutral.
Actual visual hiding has separate inline-style, HTML-attribute, and `.archived-note` cases.
Accessibility exceptions in those candidates belong to the experiment and should stay documented.

Treat the initial text as a frozen study version after deployment. A copy edit changes the search
probe and should regenerate the private baseline. Keep probe phrases out of shared boilerplate,
image captions, page metadata, and client-side copies unless that channel itself is being tested.
