# Council Room animation

The orbital projection inside the Council Room table renders a perspective-projected 3D holographic globe and gyroscope:

- A 3D-shaded central sphere with rotating meridian rings, volumetric glow, and specular highlight sits above an elliptical hologram emitter base on the table.
- Three tilted, nutating 3D orbital planes (mint, amber, and bright cyan) use perspective foreshortening (`scale = focal / (focal - z)`) so rings, comet trails, and satellites grow larger and brighter in front of the sphere and shrink behind it, with intermittent plasma arcs crackling to front-side satellites.

All effects stay inside the table inset; the table and rim remain stationary.

The projection stays still when the browser requests reduced motion at scene creation. Animation belongs to the Phaser scene and does not affect Council behavior.
