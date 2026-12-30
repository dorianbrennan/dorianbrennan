# Dorian Brennan website

GitHub Pages builds this Jekyll site from `main`. Publishing dates use Sydney time.

## Publishing blog images

Set `image:` in the post’s front matter to a local image under `/assets/`.
Run the thumbnail generator before committing a new or changed cover. It
creates smaller responsive copies and leaves the original untouched for zoom and sharing.

One-time setup from the repository root:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/blog-previews-requirements.txt
```

For a local inline photo, use the shared include:
```liquid
{% include article-image.html src="/assets/images/blog/example.jpg" alt="Describe the photo" %}
```

Before committing a new or changed cover or inline image:

```sh
.venv/bin/python scripts/blog-previews.py
```

Commit the post, its original cover and the generated changes under
`assets/images/blog/previews/` and `_data/blog_previews.json`, then push as usual.
Unchanged previews are reused. External, animated and unsupported covers
keep using the original image on the index.
Keep historically published image URLs available for cached RSS articles and
external links. Do not delete an original or an old preview solely because
it is no longer referenced in the current HTML.

Links share the article’s excerpt and cover by default. Set `description:`
or `share_image:` to override them. Articles without a cover use the site’s
default card.

## Pre-publication checks

Before publishing, run `scripts/check-site.sh`. It builds into a temporary
folder, validates image/RSS paths and sharing metadata, and runs browser
regressions for the seasonal calendar, appearance, galleries and responsive
layouts. It does not change the site. GitHub also runs these checks on pushes
to main and pull requests.

The local prerequisites are Jekyll 3.10, Python 3, Node and Playwright:
`gem install jekyll -v 3.10.0 --no-document`,
`gem install kramdown-parser-gfm -v 1.1.0 --no-document`,
`npm ci --prefix scripts --ignore-scripts`, then
`scripts/node_modules/.bin/playwright install chromium`.
Use the same image generator for stories containing the article-image include.

## Adding CV projects and photos

The CV is an unlisted, noindex page at `cv/index.html`. Add each project as a
single article in `.project-list`, following an existing project. Give it a
unique ID, a title, space-separated category keys in `data-project-types`,
your full role text, the overview and the cover/gallery. The project index,
numbers, counts and category filters are generated from these articles, so no
separate navigation list needs editing. Keep the first category as the
project's primary category; additional categories are also filterable.

For more images, add them to the matching project folder in
`assets/images/projects/` (see that project's `project-photos.html` include).
The gallery automatically includes new images, and the viewer navigates them
in order. Existing curated captions and supplied aspect ratios are preserved.
Use descriptive filenames for additional images. Run the pre-publication
checks before pushing; review both light and dark layouts.


## Rebuilding the printable portfolio

After updating CV content, build the Jekyll site to a temporary directory, then run
`node scripts/build-portfolio.cjs <built-site-directory> cv/dorian-brennan-portfolio.pdf`.
The generator uses Playwright (the same installation used for website checks), the
rendered CV, local images and local Manrope fonts. It uses one A4 page per project
plus the profile page, and fails if an image is missing or the layout overflows.
Render and visually check every resulting PDF page; update the portfolio download
query version when publishing a replacement PDF.

## Image privacy and publishing security

All published JPEG, PNG and WebP assets are cleaned without recompressing
their pixels. EXIF (including GPS), XMP, IPTC, comments and other descriptive
metadata are removed; decoding information such as ICC colour profiles is
retained. Images with non-default EXIF orientation or unsupported formats
must be normalised before publishing.

The local pre-commit hook cleans and re-stages only the selected image files
automatically. Install it on a new checkout by copying scripts/pre-commit.sh
to .git/hooks/pre-commit and making it executable.
The existing pre-push checks additionally verify the exact committed tree
and generated site, and GitHub Actions repeats these checks. To manually
clean all site images before creating previews, run
python3 scripts/image-privacy.py --clean. Do not bypass the checks.

The site uses a restrictive meta Content Security Policy, hashed inline
scripts, same-origin resources and a no-referrer policy. If changing an inline
script, update its SHA-256 hash in the corresponding layout or CV page.
The security check validates every built HTML page and scans source for
common credential patterns. CI pins its actions and Ruby/Node dependencies and
runs an npm audit; automatic dependency update proposals are enabled.

The CV and PDF remain intentionally unlisted and shareable without login.
Noindex is not access control. GitHub Pages does not provide arbitrary
response headers; meta policies cannot supply HSTS, frame-ancestors,
Permissions-Policy, X-Content-Type-Options or PDF X-Robots-Tag.
