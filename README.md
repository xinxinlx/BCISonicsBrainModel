# BCISonics Brain Model

Interactive 3D LIFU (Low-Intensity Focused Ultrasound) brain atlas with a more anatomically realistic cortex.

Built on the original LIFU atlas, this version improves the cerebral surface with better overall proportions (temporal lobes, frontal/occipital poles, longitudinal fissure) and multi-octave procedural folds that approximate gyri and sulci.

## Features
- Realistic procedural brain shell (cortex + cerebellum + brainstem)
- 3D target localization (MNI152)
- Acoustic window, path, and insertion-loss estimates
- Focal-volume selectivity ratios
- Dose / safety margin checks (ITRUSST-informed)
- Circuit diagrams and parameter sandbox
- Single-file static deploy (Three.js from CDN)

## Quick start
```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy
Push to GitHub and enable Pages on the `main` branch root, or drop `index.html` onto Netlify / Cloudflare Pages.

## Build
```bash
./build.sh   # inlines src/ into index.html
```

**For research and engineering reference only. Not a clinical tool.**
