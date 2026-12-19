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

Links share the article’s excerpt and cover by default. Set `description:`
or `share_image:` to override them. Articles without a cover use the site’s
default card.
