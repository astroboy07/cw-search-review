# All-Sky Continuous-Wave Search

Review site and summary tables for fully coherent all-sky searches for continuous gravitational waves in public LIGO data. The program targets the 20–1500 Hz regime across full O4a and longer (>1 year) LIGO datasets; current tables cover the completed 20–110 Hz O4a run (Hanford H1 and Livingston L1, 246 days).

**Review site:** [cw-search-review.cw-search.workers.dev](https://cw-search-review.cw-search.workers.dev)

*This is work in progress and has not been peer reviewed.*

---

## Current run (O4a, 20–110 Hz)

| | |
| --- | --- |
| Data | Public LIGO strain data from GWOSC: Hanford (H1) and Livingston (L1), all of observing run O4a (246 days) |
| Range | 20 to 110 Hz; spin-down −3×10⁻¹⁰ to +1×10⁻¹¹ Hz/s (Solar System barycentre, GPS 1378822604) |
| Coverage | 538 frequency bands and 4,728,176 overlapping sky patches (0 failed, no gaps) |
| First look | 505 bands have no candidate at or above *2F* = 143; in the remaining 33 bands, the loud candidates look like detector noise lines |
| Follow-up | Both follow-up checks have been run (two-detector comparison, and backwards-time search on 76 of 538 bands); numbers in review |
| Compute | 2,301 GPU-hours; 17.2 hours wall-clock on NVIDIA L40S and H200 GPUs (26–27 December 2026) |
| Software | [`strainer`](https://github.com/astroboy07/strainer) (data cleaning and band splitting) and `rustyprune` (Rust and CUDA pruning search) |

At first look all loud candidates in the 20–110 Hz run look like detector noise. The checks that would confirm this are not finished, and no sensitivity in strain has been worked out yet.

---

## Repository layout

This repository contains the static HTML/CSS/JS review site and its summary tables, with no build step or external dependencies. All figures, totals, and tables on the site read directly from `data/`.

| Path | Contents |
| --- | --- |
| `index.html` | Overview of the search, current status, and run parameters |
| `status.html` | Search stages, update number/date, and run totals |
| `method.html` | Four-step overview of the search, pruning schematic, and definitions |
| `results.html` | Interactive band scatter plot, logarithmic patch *2F* histogram, limits, and sortable 538-band table |
| `tests.html` | Recovery of LIGO's four hardware injections in 20–110 Hz and the hidden weak-signal test in real data |
| `credits.html` | GWOSC acknowledgement, open-data references, software links, and data downloads |
| `assets/` | Stylesheet (`style.css`) and client-side plotting/table script (`app.js`) |

### Summary tables (`data/`)

| File | Description |
| --- | --- |
| `data/status.json` | Current update number, date, headline, and search stages |
| `data/pilot_totals.json` | Overall totals for the completed 20–110 Hz O4a run |
| `data/bands.csv` | Per-band summary across all 538 frequency bands (ranges, sky patches, loudest candidate, full-buffer counts, subtracted hardware injection, notes) |
| `data/patch_histogram.csv` | Loudest-*2F* histogram across sky patches in steps of 1, separating the 505 quiet bands and 33 loud bands (858,794 patches kept no candidate and are omitted) |
| `data/hardware_injections.csv` | Blind-in-patch recovery of the four in-range LIGO hardware injections (`P10`, `P11`, `P05`, `P03`); searched only the one or two sky patches around each signal, not all-sky |
| `data/hidden_signals_by_strength.csv` | Recovery counts grouped by expected *2F* bin for 1,010 artificial weak signals hidden in real raw O4a data before cleaning across 26 bands |
| `data/hidden_signals.csv` | Per-signal outcomes for the 1,010 hidden weak test signals (many bands were chosen near lines or raised noise, so this is not an average over the 20–110 Hz search; searched blind inside the patch around each signal, not all-sky) |

---

## Viewing locally

Because the site loads the CSV and JSON tables via `fetch()`, serve the repository root over HTTP:

```sh
python3 -m http.server 8000
```

Then open `http://127.0.0.1:8000/`.

---

## Data acknowledgement

> This research has made use of data or software obtained from the Gravitational Wave Open Science Center (gwosc.org), a service of the LIGO Scientific Collaboration, the Virgo Collaboration, and KAGRA. This material is based upon work supported by NSF's LIGO Laboratory which is a major facility fully funded by the National Science Foundation, as well as the Science and Technology Facilities Council (STFC) of the United Kingdom, the Max-Planck-Society (MPS), and the State of Niedersachsen/Germany for support of the construction of Advanced LIGO and construction and operation of the GEO600 detector. Additional support for Advanced LIGO was provided by the Australian Research Council.

- A. G. Abac et al. (LIGO Scientific Collaboration, Virgo Collaboration, and KAGRA Collaboration), *Open Data from LIGO, Virgo, and KAGRA through the First Part of the Fourth Observing Run*, The Astrophysical Journal, 1004, 232 (2026), [doi:10.3847/1538-4357/ae2113](https://doi.org/10.3847/1538-4357/ae2113), [arXiv:2508.18079](https://arxiv.org/abs/2508.18079).
- R. Abbott et al. (LIGO Scientific Collaboration, Virgo Collaboration, and KAGRA Collaboration), *Open data from the third observing run of LIGO, Virgo, KAGRA and GEO*, The Astrophysical Journal Supplement Series, 267, 29 (2023), [doi:10.3847/1538-4365/acdc9f](https://doi.org/10.3847/1538-4365/acdc9f).
