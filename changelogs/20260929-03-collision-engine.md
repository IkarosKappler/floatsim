

# Prompt
I need advise: for a collision engine I once tried to include Ammo.js, but – except for some test cases – it is not really used.

What is your recommendation to use instead?



>>
## Updated recommendation: with other moving subs planned, I now recommend **Rapier**, after two preparation steps

Moving subs that collide with each other change the picture. It's no longer one body against a static world but several moving bodies against each other: who pushes whom, how hard, does a glancing hit spin a sub, and what happens when three subs meet at once. You could write that yourself, but then you'd be building a small physics engine, and Rapier already does all of it well.

### When writing it yourself would still be enough

The three-mesh-bvh approach would still work if all of these hold:
- Only a handful of subs (say, up to 10–20).
- Collisions are rare bumps: push apart, lose some speed, maybe a sound or damage.
- Subs don't need to spin after a hit, and nothing else in the world moves physically.

Then sphere- or capsule-shaped hulls with a simple impulse (mass, bounciness) are about 300–400 lines.

As soon as you want believable reactions, the effort grows quickly: rotation after hits, subs pushing each other, docking, objects you can move, fast objects that must not pass through each other (continuous collision detection). With "more subs in the future" as the direction, I'd go straight for Rapier.

### Why Rapier fits

- **Dynamic bodies plus your own water physics:** each sub becomes a Rapier body. Every step you apply your forces to it (thrust, buoyancy, currents, and the direction-dependent drag you already calculate) with `addForce` / `addTorque`. Rapier moves the body and resolves all contacts: sub against sub, against terrain, against buildings.
- **Your controls can feel the same:** to start, lock the subs' rotation and keep your own yaw and pitch handling. Then Rapier only handles position contacts, and the controls feel exactly as they do now. Later you can unlock rotation, so a sideways hit can actually turn a sub.
- **Terrain:** one height-field collider per tile. `TerrainManager` already has the `onTileAdded` callback where you'd add it.
- **Buildings:** triangle-mesh colliders built from `collidableMeshes`.
- **Collision events:** an event queue gives you who hit whom and how hard, for damage, sounds and HUD warnings.
- **Ray casts:** built in, so the sonar could detect buildings and other subs as well, not just the terrain.
- **Fast and maintained:** Rust compiled to WASM, actively developed, good TypeScript typings.

Downsides:
- The download is about 2 MB, because the WASM is bundled with the library.
- It practically needs a bundler.

### The two preparation steps you'll need anyway

**1. Bundler migration.** Rapier is an ES module with embedded WASM, which your hand-ordered script tags can't load sensibly. That makes the bundler step I suggested earlier a requirement now.

**2. Separate the submarine from the camera and the keyboard.** This is the most important step, whichever engine you choose. Right now, *the camera is the submarine*: `SubmarineControls` moves `camera.position` directly and reads the keyboard itself. For more subs, that needs to split into three pieces:

```
SubmarineBody         state + water physics: position, velocity, orientation, mass, hull shape,
                      thrust/buoyancy/drag → forces          (one per sub)
SubmarineController   input:  PlayerInput (keyboard/mouse)  or  AIController (NPC route)
Camera rig            follows the player's sub, adds the visual roll/tilt springs and the bob
```

Your existing physics code moves almost unchanged into `SubmarineBody`. An NPC sub is then just a `SubmarineBody` with an `AIController`. Collision code doesn't care whether a human or the AI is steering.

### Order I'd suggest

1. **Remove Ammo.js** (`PhysicsHandler` plus its scripts). Small, and it makes page loading faster.
2. **Bundler migration.**
3. **Split up the submarine** into body, controller and camera rig, without changing behaviour.
4. **Add Rapier** behind a small `PhysicsWorld` class: terrain tiles, buildings, the player's sub as a dynamic body with locked rotation. Collisions run inside the new `GameLoop` with a fixed time step.
5. **First NPC sub** with a simple `AIController` that follows navpoints. Collisions between subs then work automatically.
6. Optional: unlock rotation and add torques, and use collision events for damage and sound.

Steps 1 and 3 are worth doing even without Rapier. Step 3 matters most, because adding the other subs depends on it.

Which should I start with: step 1 (small, done quickly) or step 2 (the bundler, which Rapier needs)?

