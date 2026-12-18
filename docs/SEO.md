# Search visibility

The public HTML contains the title, description, social cards, canonical link, language links and structured data before JavaScript runs. Express and the GitHub Pages exporter use the same metadata in [server/seo.js](../server/seo.js) and [server/pages.js](../server/pages.js).

## Which URLs appear in search

| Content | Express | GitHub Pages |
| --- | --- | --- |
| English home | `/` | Project root |
| Georgian home | `/?lang=ka` | `ka/` under the project root |
| Homepage alias | `/v2` remains accessible and points to the home canonical | The root serves the animated v2 design. The `v2/` alias points to the root in the same language |
| Webinar and module catalogs, public details and instructor biography | Clean URLs under `/webinars`, `/modules` and `/about` | The same paths as directories with trailing slashes, under the appropriate language root |
| Second webinar page | `/webinars?page=2` and `/webinars?page=2&lang=ka` | `webinars/page/2/` and `ka/webinars/page/2/` |
| Services alias | Permanent redirect to the webinar catalog | `services/` points to the webinar catalog canonical |
| Webinar group filters | `noindex,follow` | Same rule for `webinars/group/…/` |
| Legal drafts, sign-in, registration, recovery, checkout | `noindex,nofollow` | Same rule on exported pages |
| Personal account, administration, payment status, token pages, APIs and errors | `X-Robots-Tag: noindex, nofollow`. HTML also carries the robots meta tag | Private routes and server endpoints are excluded from the export |

Each English and Georgian page links to both language versions and to English as `x-default`. Language selectors retain the existing preference cookie on Express. A visitor without a cookie sees English by default. Explicit language selection takes precedence. The canonical URL describes the displayed locale and page, with tracking, slide, token and unknown filter parameters omitted. The Pages builder converts absolute metadata links independently of the current page language.

The current catalog produces **38 canonical URLs** for each host across two languages. It includes the two homepage URLs, both biography pages, six catalog pages, 24 webinar pages and four module pages. The static build also writes the alias, filter and preview files, for 60 HTML documents in total. Changes to the catalog can change these counts.

## Host configuration and launch checks

1. Set `BASE_URL` to the public HTTPS origin of the Express app. `PAGES_URL` should include the exact project path and capitalization. The Pages workflow supplies it from the configured Pages deployment. The two builds currently point to their own hosts. If both hosts stay public after launch, choose one production host, then redirect or retire the secondary copy.
2. Review the proposed dates, prices, copy, instructor details, legal drafts and social links before launch. The legal pages remain excluded until the drafts are approved and the indexing settings are changed in both [legal.js](../server/legal.js) and [index.js](../server/index.js).
3. Verify `/robots.txt` and `/sitemap.xml` on the deployed Express origin. On Pages, use the sitemap under the project root, for example [the default project sitemap](https://earendilm83.github.io/Elizbar-tvildiani/sitemap.xml). The exporter also writes a robots file. Crawlers look for [robots.txt at the host root](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec), so a project subdirectory cannot set host policy. Submit the project sitemap in Search Console or add its address to robots.txt on the root host you control.
4. Inspect representative URLs in Search Console in both languages. Compare the declared and selected canonical URLs. Confirm that the social images load. Check a webinar, a module and the profile in the [Schema.org validator](https://validator.schema.org/) and Google's [Rich Results Test](https://search.google.com/test/rich-results).

The sitemap lists canonical URLs only. HTML provides [reciprocal language links](https://developers.google.com/search/docs/specialty/international/localized-versions). Each valid [catalog page has its own canonical URL](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading). The robots file allows crawling so crawlers can read [the noindex instructions](https://developers.google.com/search/docs/crawling-indexing/block-indexing). Authorization still protects private information.

## Structured data

- The homepage describes the website and its publisher. The profile page identifies the instructor and links to the public profiles.
- Catalogs list the visible entries on the current page. Detail pages include breadcrumbs. Modules describe an online course instance with dated sessions, and webinars describe an online education event.
- The location URL points to the public information page. Private meeting links, checkout tokens, individual entitlements and third-party review scores stay out of the schema. Translating a page does not change the spoken language of the event.
- The live site and static preview first show prices at checkout. Public cards, webinar and module pages, curriculum, social cards and JSON-LD omit prices and purchase offers. Checkout stays out of search. Order history and receipts keep the actual amounts.
- Google [excludes online-only events from its event experience](https://developers.google.com/search/docs/appearance/structured-data/event). Valid structured data does not guarantee a rich result or indexing.

## Tests

Use Node 22 and the installed dependencies.

```sh
node --disable-warning=ExperimentalWarning --test test/seo.test.js
npm run build:pages
npm run test:pages
```

The SEO suite starts a temporary Express server against an in-memory database. It also builds a separate static site under a case-sensitive project path and inspects all HTML files, schema links, social image paths, robots directives and sitemap entries. The Pages browser test checks navigation and resources under the GitHub project path. Neither test submits URLs to a search engine.
