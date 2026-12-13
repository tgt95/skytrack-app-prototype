# FPVBuilder model source

This folder contains vendored third-party FPVBuilder generator source. Do not edit the
vendored source locally; make generator and style changes upstream, then regenerate this copy.
The app adapter is `build-blank-drone.ts`. Its callers are
`../drone-geometry.ts` and `../drone-preview.tsx`.

The FPVBuilder generator and its component meshes, materials, procedural textures, and math
helpers were copied from the workspace project
`designs/prototypes/drone-3d-fpvbuilder` at revision
`db2c9be61c464c07cdcffb3f2c0c0f5bb2dee3f0`.

`procedural-drone.ts`, `drone-spec.ts`, `types.ts`, and `math.ts` retain the source visual
implementation. The generator and spec types include a small Mission Studio adapter contract
for body size, motor positions, rotor plane, and Matrice runner dimensions. The adapter in
`build-blank-drone.ts` maps only data already present in Mission Studio. Frame arm diameter,
motor internals, wiring, electronics, RTK mast, lighting, and other source-only details stay at
the FPVBuilder baseline as fixed visual components. Mission payload boxes use Mission Studio's
existing payload geometry.

The preview is self-contained in this standalone app and does not import from the sibling
FPVBuilder checkout at runtime. The blank preview also uses FPVBuilder's RoomEnvironment PMREM
at the source 1.15 intensity for matching metal and carbon reflections; the environment is
created once per viewport and disposed with it.
