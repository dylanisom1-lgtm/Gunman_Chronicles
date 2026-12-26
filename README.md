# Gunman Chronicles · Field Manual

[Open the field manual](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/) · [Design guide](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide) · [Milestones](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#milestones) · [Updates](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#updates)

An independent fan project exploring the colonial sci-fi Western identity of Gunman Chronicles. This repository hosts the design document and its progress record. It contains no playable build or original game assets. The cover is original AI-generated concept art for the manual.

## Project phases

1. [Understand the original](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#phases/original) and classify the evidence.
2. [Establish the artistic direction](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#phases/art) for the colonial sci-fi Western.
3. [Establish development infrastructure](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#phases/infrastructure) and verify a reproducible private build.
4. [Build a playable prototype](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#phases/prototype) and test it in different ways.

The first phase with unfinished milestones is current. Early work in a later phase can start without changing that order. Each phase has a shareable link, a deliverable and a completion test.

## How to read it

- [Icnus field study](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/icnus) includes the [ambush timing](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/icnus/ambushes), [twelve locations](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/icnus/route) and [playtest plan](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/icnus/playtest). Open a location for its evidence, interpretation and a question to test. Each location has a shareable link.
- **Memory** describes a remembered experience. A location suggested by the project remains a candidate until identified.
- **Evidence** records a finding and its source. **Confirmed** records a decision. **Proposed** describes an idea to test. **Open** identifies a question to resolve.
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
- A study section can add a fourth object with a stable ID, a short label and optional notes, timing, colors or locations. Door timings use tenths of a second. Location counts use the order human fighters, raptors and scorpions combined, then sentries. Include only actors placed directly in the map.
- Edit [docs/progress.json](docs/progress.json) to set the phase, change the roadmap or add dated evidence. Keep IDs stable, put newer entries first and link decisions to their chapter. State which test passed when closing a milestone.
- Maintain the scope, deliverables, chapter links and milestone IDs in [docs/phases.json](docs/phases.json). Assign each milestone to one phase in roadmap order.
- GitHub Pages serves the site from `main`. The root entry opens `/docs/` and preserves deep links. Publishing directly from `/docs` also works.
- For a local preview, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` at the repository root. Visit [the local preview](http://127.0.0.1:8000/). Run `node tests/check.mjs` with Node 18 or later to check the record and links.
- All committed files and issue comments are public. Keep installation files, licensed assets, keys, account information and machine-specific details outside this repository.
