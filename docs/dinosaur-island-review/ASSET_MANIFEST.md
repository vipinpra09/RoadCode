# Dinosaur Island — Asset & License Manifest

All visual and audio assets introduced by the **Dinosaur Island** expansion are **100% original procedural creations** authored specifically for RoadCode Garden. Zero external models, textures, audio files, or proprietary franchise assets were downloaded, copied, or embedded.

| Asset Category | Source File | Method / Format | License / Attribution |
| --- | --- | --- | --- |
| Brachiosaurus rig & hide texture | `client/src/garden/engine/dinosaurRigs.ts` | Procedural Three.js geometry (`buildTaperedTube`, `CapsuleGeometry`, `safeMerge`) + Canvas2D speckled hide | Original (MIT / RoadCode) |
| Triceratops rig, scalloped frill & horns | `client/src/garden/engine/dinosaurRigs.ts` | Procedural Three.js geometry + Canvas2D hide | Original (MIT / RoadCode) |
| Stegosaurus rig, amber dorsal plates & spikes | `client/src/garden/engine/dinosaurRigs.ts` | Procedural Three.js geometry + Canvas2D hide | Original (MIT / RoadCode) |
| Tyrannosaurus rex rig & articulated jaw | `client/src/garden/engine/dinosaurRigs.ts` | Procedural Three.js geometry + Canvas2D hide | Original (MIT / RoadCode) |
| Velociraptor feathered rig & tail fan | `client/src/garden/engine/dinosaurRigs.ts` | Procedural Three.js geometry + soft Canvas2D plumage | Original (MIT / RoadCode) |
| Pteranodon rig (flying prehistoric reptile) | `client/src/garden/engine/dinosaurRigs.ts` | Procedural `ShapeGeometry` wing membranes + crest | Original (MIT / RoadCode) |
| Prehistoric flora (giant fern, cycad, fallen log, basalt column) | `client/src/garden/engine/chunkManager.ts` | Procedural instanced geometry with vertical AO colors | Original (MIT / RoadCode) |
| Ferry docks, rafts, custom sails, signs, observation deck, fossil skeleton, crystal cave, excavation pedestals, discovery relics | `client/src/garden/engine/dinosaurIslandWorld.ts` | Procedural Three.js meshes + Canvas2D signage/sail textures | Original (MIT / RoadCode) |
| Sea strait & Waterfall Lagoon water shader | `client/src/garden/engine/waterAndWaterfall.ts` | Reused lightweight GLSL shader (zero extra render targets) | Original (MIT / RoadCode) |
| Prehistoric ambience & ferry crossing cues | `client/src/garden/audio/gardenAudio.ts` | Web Audio API synthesized oscillators/filters (respects mute/volume) | Original (MIT / RoadCode) |
| Zuno `amber_band` scarf, `fossil_pack` backpack, `amber_fossil` home decor | `client/src/garden/engine/zunoRig.ts`, `adventureWorld.ts` | Procedural Three.js meshes | Original (MIT / RoadCode) |
| Existing sanctuary textures/primitives reused | `textures.ts`, `geometryBuilders.ts` | Procedural Canvas2D & geometry builders from PR #8 | Original (MIT / RoadCode) |

No third-party CC0/external assets were added. No proprietary Jurassic Park/World marks, audio, or designs are used.
