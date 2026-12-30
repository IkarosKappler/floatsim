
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

