# Prompt
I noticed that my old seabed texture is gone and replcaced by the new one.

The old texture had a brightness gradient: dark where it's deeper, light on elevations. Please also use this on top of the loaded texture.



>>
I added a depth gradient over the sand texture: valleys are darker and elevations are brighter. The build passes, but I've only checked it in the headless browser, so please look at it in the game yourself.

**Why it seemed gone:** the old shading wasn't actually removed. The sand texture is multiplied over the old base colour, so the gradient was still in there, but only weakly. Within the short distance you can see through the fog, the heights barely change, so the difference was hard to notice.

**What I changed:**
- In [seabed_detail.glsl.ts](src/ts/utils/texture/shaders/seabed_detail.glsl.ts), each pixel's brightness now goes from **0.55×** at the lowest point of the sea floor to **1.35×** at the highest, based on its height.
- It applies at every distance, not only close up where the sand texture shows, so the floor doesn't change brightness as you approach.
- [GameWorld.ts](src/ts/components/GameWorld.ts) sets the height range from the centre tile's actual lowest and highest points (about −918 to −867). The generated terrain only uses about 60% of the tile's nominal 92-unit height, so with the nominal range the bright end would never be reached.
- The two strengths are settings in [SeabedDetailTextures.ts](src/ts/utils/texture/SeabedDetailTextures.ts): `u_detail_height_dark` and `u_detail_height_light`. Moving them further apart gives more contrast. Setting both to 1 turns the gradient off.

**What I checked:** I compared screenshots with the gradient on and off at one spot. It's a valley, so the floor there turned darker, as intended. I didn't get a test view of a hilltop, so the bright end is unchecked. The fog colour also drifts over time, which makes the before and after shots hard to compare exactly.

If the contrast is too strong or too weak, tell me and I'll change the two values. I can also add them to the Tweakpane so you can tune them live.