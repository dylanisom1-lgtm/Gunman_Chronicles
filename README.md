# Gunman Chronicles · Field Manual

[Open the field manual](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/) · [Design guide](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide) · [Milestones](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#milestones) · [Updates](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#updates)

An independent fan project exploring the colonial sci-fi Western identity of Gunman Chronicles. This repository hosts a design document, a progress record and illustrated comparisons. The six reference screenshots show the original game. The new images and cover are AI-generated concept art. No playable build, extracted art, audio or level files are included.

## Project phases

1. [Understand the original](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#phases/original) and classify the evidence.
2. [Establish the artistic direction](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#phases/art) for the colonial sci-fi Western.
3. [Establish development infrastructure](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#phases/infrastructure) and verify a reproducible private build.
4. [Build a playable prototype](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#phases/prototype) and test it in different ways.

The first phase with unfinished milestones is current. Early work in a later phase can start without changing that order. Each phase has a shareable link, a deliverable and a completion test.

## How to read it

The [unified AI architecture · AI-01](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/architecture) defines how actors learn, share, decide and act. Open the [system diagram](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/architecture/owners) or [change a decision](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/architecture/trace/bridge-110). **Copy this case** preserves the selected example and its three conditions.

[Signal Bend · build 01](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/architecture/signal-bend) records the first two-bandit Unreal experiment. Compare the interrupted warning with a completed call and a quiet reversal. The build stays private. The [full acceptance plan](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/architecture/tests) includes the wider squad, factions and Mainframe.

The [faction warfare study](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/alliance) covers 24 staged Ferrin Moon trials in Xash3D FWGS. [Compare targets](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/alliance/clash) at four seconds, then switch to Run B and inspect the end of the fight. The [drawbridge exercise](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/alliance/mainframe) is a proposal for the Mainframe’s behavior.

- [Outpost One encounter specification · OP-01](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/outpost) defines the first squad behavior test. Compare **Call heard** with **Call cut short**, then follow the link to the paired [acceptance tests](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/outpost/tests). These illustrated responses are proposals for a playable blockout. The eight observations from the compatibility engine are kept separately.
- [Concept art](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/concepts) pairs six screenshots with six concepts. Choose a scene, drag the line or use the arrow keys. **Original**, **Split** and **Concept** set exact views. **Enlarge** keeps your divider position. The two images in a pair can differ in framing and pose.
- [Icnus choreography](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/choreography/west4a/e) maps 47 selected sequences. Choose a location, then a letter to see the trigger, related positions, cue order and playtest question. At Outpost One, switch between the overhead map and the trapdoors. Use the clock to inspect each scheduled signal. **Copy link** shares the selected scene or image pair.
- [Outpost One sightlines](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/choreography/west4a/e/sightlines) lets you turn a sample 90° view at three points near the ambush. Try **Between 1 & 4** near the trigger and again in the yard. The study distinguishes scheduled cues, estimated motion and one recorded retreat.
- [Outpost One pursuit trials](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/choreography/west4a/e/trials) compares eight runs in Xash3D FWGS with the original map and bandit code. Switch between **Walk** and **Go deeper** at 12 seconds, then select a bandit to trace. The link button shares the route, repetition, sample and bandit. See the [AI design tests](https://dylanisom1-lgtm.github.io/Gunman_Chronicles/#guide/ai/pursuit) for the proposed response to lost contact.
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

- AI-01 uses the `architecture` chapter of [docs/chapters.json](docs/chapters.json) and the decision examples in [docs/architecture.js](docs/architecture.js). Keep example IDs and the order of each example’s three flags stable. Shared URLs encode checked as 1 and unchecked as 0. Keep acceptance test IDs stable as well. Update the version, examples, automated checks and progress log together when a rule changes. Keep evidence from a playable build separate from the examples.

- The `alliance` chapter separates measured behavior, proposed rules and outstanding tests. [docs/ferrin.json](docs/ferrin.json) holds aggregate observations from the six vent trials. Conditions have two runs each with 101 samples rounded to the nearest tenth of a second. Each row stores elapsed seconds, live Rustbits, live Xenomes, live tube creatures, Xenomes targeting Rustbits, Rustbits targeting Xenomes, Rustbits targeting tubes, actors targeting the player, distinct Rustbits targeted by Xenomes, rounds spent and whether the grate is gone (0 or 1). The clock starts at the first save. Keep game content, captures and raw saves private. [docs/ferrin.js](docs/ferrin.js) renders the comparison, the friendly-fire and hatch summaries and the proposed drawbridge choices.

- The `outpost` chapter of [docs/chapters.json](docs/chapters.json) contains the written specification, situations and tests. [docs/outpost.js](docs/outpost.js) pairs situation IDs with schematic positions. Keep IDs and two-digit test numbers stable for shared links. Append new tests in order. Update the specification version and record material decisions in the progress log. Only mark the prototype task complete after a playable test.
- [docs/pursuit.json](docs/pursuit.json) holds observations from four conditions with two repetitions each. Event lists use bandit order 1–4 and elapsed seconds. `null` means unobserved within 20 seconds. Each frame stores elapsed seconds, player health and five pairs of diagram coordinates in player, 1, 2, 3, 4 order. Use the same sample times in each run so comparisons stay aligned. The porch test covers X from −2416 to −2080 and Y from −1240 to −944. The bend test uses X ≥ −2112 and Y ≥ −910. These are study boundaries in map units. Keep saves, screenshots, logs and game content out of the public data.
- [docs/choreography.json](docs/choreography.json) stores the twelve surveys in the same order as the field study. Keep scene order stable because each index corresponds to a letter in the URL. `at` marks the input or subject and `pin` positions its label. `targets` are related positions, while `track` connects scripted waypoints. All use a 660 × 522 diagram. Contours generalize upward-facing surfaces into a footprint and two higher bands. Overlapping floors, sightlines and navigation require in-game checks. The close-up trap study uses a separate scale and tenths of a second.
- For a comparison, pair the concept section ID in [docs/chapters.json](docs/chapters.json) with `-original.jpg`, `-concept.webp` and `-thumb.webp` files in [docs/assets/studies](docs/assets/studies). Only use images approved for public comparison. Link an illustration to a related study with the map ID and lowercase scene letter.
- Edit [docs/chapters.json](docs/chapters.json) for design decisions. Each section uses the order status, heading and prose. Keep section headings stable when possible because their names form section links.
- A study section can add a fourth object with a stable ID, a short label and optional notes, timing, colors or locations. Door timings use tenths of a second. Location counts use the order human fighters, raptors and scorpions combined, then sentries. Include only actors placed directly in the map.
- Edit [docs/progress.json](docs/progress.json) to set the phase, change the roadmap or add dated evidence. Keep IDs stable, put newer entries first and link decisions to their chapter. State which test passed when closing a milestone.
- Maintain the scope, deliverables, chapter links and milestone IDs in [docs/phases.json](docs/phases.json). Assign each milestone to one phase in roadmap order.
- GitHub Pages serves the site from `main`. The root entry opens `/docs/` and preserves deep links. Publishing directly from `/docs` also works.
- For a local preview, run `python -m http.server 8000 --bind 127.0.0.1 --directory docs` at the repository root. Visit [the local preview](http://127.0.0.1:8000/). Run `node tests/check.mjs` with Node 18 or later to check the record and links.
- All committed files and issue comments are public. Keep installation files, licensed assets, keys, account information and machine-specific details outside this repository.
