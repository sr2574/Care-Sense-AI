# 3D Medical Visualization Assets & Attribution

CARE-SENSE AI uses legitimately licensed, open-science anatomical assets rather than unattributed or proprietary models.

## Human Anatomical Brain Reference Model
- **Local File:** `apps/web/public/models/brain.glb` (`11,977,312` bytes, `283` individual Allen brain structure meshes)
- **Dataset / Entry:** Human Reference Atlas (HRA) — 3D Reference Organ: Male Brain (`v1.3`, `3d-vh-m-allen-brain.glb`)
- **NIH 3D Entry:** `3DPX-020960` — https://3d.nih.gov/models/3DPX-020960
- **Human Reference Atlas Source:** https://humanatlas.io/3d-reference-library · https://cdn.humanatlas.io/digital-objects/ref-organ/brain-male/v1.3/assets/3d-vh-m-allen-brain.glb
- **Original Scientific Attribution:** Human Reference Atlas (HRA) / HuBMAP Consortium, adapted from the *Allen Human Reference Atlas – 3D* (Ding et al., 2016/2020)
- **License:** Creative Commons Attribution 4.0 International (**CC BY 4.0**) — https://creativecommons.org/licenses/by/4.0/
- **Clinical Scope Notice:** This 3D brain asset is an interactive anatomical education & neuroanatomical region reference atlas. It is **not** a patient-specific 3D MRI reconstruction and **not** a diagnostic tool.

## Draco Geometry Decoders
- **Local Directory:** `apps/web/public/draco/`
- **Source:** Bundled from the locally installed `three` package (`three/examples/jsm/libs/draco`, **MIT License** / Apache 2.0 Draco) so 3D decoding runs self-hosted without third-party CDN dependencies.
