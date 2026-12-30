
## Prompt
Please add the NPC submarine to the sonar to I can see where it is.


>>
The NPC submarine now shows on the sonar as a magenta arrow marker. I checked in headless Chrome that it's detected and drawn in the right place. The build passes; nothing is committed.

**How it works**
- **Detection:** the NPC is picked up the same way as the seabed, when the ping ring or sweep beam passes over it. The marker then stays at that spot and fades until the next pass. With your settings (ping mode, 5 seconds) it moves in jumps every few seconds, like a real sonar. If you'd rather see it move continuously, that's a small change.
- **Marker:** an arrow pointing in the NPC's direction of travel. A thin vertical line runs from it to your own depth level, so you can see whether it's above or below you.
- **Range:** the marker only shows while the NPC is within the sonar range. It's hidden when the sonar is off.

**Changes**
- [SonarComponent.ts](src/ts/components/cockpit/SonarComponent.ts): the "did the beam or ring pass this point" check is now shared between the seabed and contacts. Markers are created as needed, one per contact.
- [interfaces/index.ts](src/ts/components/interfaces/index.ts): a new `SonarContact` type (position and heading) and a `sonarContacts` list on `ISceneContainer`. The submarine physics object already has both fields, so later NPC boats only need to be added to that list.
- [SceneContainer.ts](src/ts/components/SceneContainer.ts) adds every NPC to `sonarContacts`.

**Test result:** I placed the player about 60 units from the NPC. After a ping, the marker was where the NPC actually was 3.4 seconds earlier, at the last detection. In the first screenshot the arrow was hard to spot at that size, so I made it about 1.6× bigger.


## Prompt
Commit the sonar contacts

>> 
You can see the rays now: soft, pale blue shafts slanting down from above, visible through the window and the side panes. The build passes. They're subtle by design, and the new "light rays" slider in the Tweakpane (Environment folder, 0 to 3) makes them brighter or turns them off. Nothing is committed.

**How it works** ([LightRays.ts](src/ts/components/environment/LightRays.ts), new)
- **Shape:** 48 long, soft ribbons, all drawn in a single draw call. Each one turns around its own axis to face the camera, so from any side it looks like a shaft of light.
- **Direction:** they come from the same direction as the scene's sunlight, but steeper, because light bends when it enters the water (about 34° from vertical instead of 45°).
- **Placement:** they fill a square of 280 units around you and wrap around as you move, so the water seems full of rays everywhere. This happens on the graphics card and costs no per-frame work in JavaScript.
- **Fading:** they fade in at the top and out towards the bottom, at their edges, with distance, and near the edge of the square, so they don't pop in or out. They also flicker and sway slowly, as if the waves above were moving the light.

**No effect on the world:** the rays aren't colliders, aren't in the list of collidable objects and can't be hit by raycasts. They don't cast or receive shadows and don't hide anything behind them; only the seabed and objects in front of them hide them. I checked in headless Chrome: the collider count stayed at 14 and a raycast never hits them.

**Other changes**
- [GameWorld.ts](src/ts/components/GameWorld.ts) creates the rays from the sun's direction and updates them each frame with your position.
- [main.ts](src/ts/main.ts) adds the Environment folder with the brightness slider.

**Tuning:** my first default brightness was so low the rays barely changed any pixels, so it's now 0.9 and they fade out more slowly with distance. Further settings (number of rays, width, length, colour, area) are in the `LightRays` constructor options.

Realistically, almost no sunlight reaches 900 m deep, so this is an artistic choice. If you prefer, the rays could get weaker the deeper you dive.
