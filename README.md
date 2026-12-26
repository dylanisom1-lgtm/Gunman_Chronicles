# Gunman Chronicles · Field Manual

[Open the field manual](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/) · [Design guide](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide) · [Milestones](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#milestones) · [Updates](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#updates)

An independent fan project exploring the colonial sci-fi Western identity of Gunman Chronicles. This repository hosts the design document and its progress record. It contains no playable build or original game assets. The cover is original AI-generated concept art for the manual.

## How to read it

- **Confirmed** records a decision. **Proposed** describes an idea to test. **Open** identifies a decision to make.
- Each milestone has a checklist and a completion test. Published counts describe checklist items, with no estimate of overall game completion.
- Search with the magnifying glass, `/` or `Ctrl/Cmd + K`. Section links open the same topic on desktop and mobile.
- Use **Discuss on GitHub** to propose a change in a public issue. Include the observed behavior and a way to test the proposal.

## Publish a progress update

1. Open **Update progress** or **Log an update**. Choose a milestone and set the checklist, status, headline and note.
2. Select **Review update**. Check the result, copy the record and open the GitHub editor. Drafts exist only in the open dialog.
3. Replace the contents of [docs/progress.json](docs/progress.json) with the copied JSON. Review the diff for competing edits, private information or unrelated changes. If someone else has updated the file, reapply your changes to the latest record.
4. Commit to `main` with repository write access, or submit a pull request. Pages publishes the committed changes to all devices. Reload the site after deployment to see them.

## Maintain the guide

- Edit [docs/chapters.json](docs/chapters.json) for design decisions. Each section uses the order status, heading and prose. Keep section headings stable when possible because their names form section links.
- Edit [docs/progress.json](docs/progress.json) to set the phase, change the roadmap or add dated evidence. Keep IDs stable, put newer entries first and link decisions to their chapter. State which test passed when closing a milestone.
- GitHub Pages serves `main` from `/docs`. No separate build, analytics service or client credentials are needed.
- For a local preview, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` at the repository root. Visit [the local preview](http://127.0.0.1:8000/). Run `node tests/check.mjs` with Node 18 or later to check the record and links.
- All committed files and issue comments are public. Keep installation files, licensed assets, keys, account information and machine-specific details outside this repository.
