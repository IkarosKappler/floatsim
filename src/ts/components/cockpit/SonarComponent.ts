import * as THREE from "three";
import { HUDData, ISceneContainer, Size3Immutable, SonarContact, SonarMode, TweakParams } from "../interfaces";
import { bounds2size, rotateVertY, rotateVertZ } from "../../utils/Helpers";
import { CockpitScene } from "./CockpitScene";
import { TAU } from "../constants";

/**
 * A sonar component for the cockpit.
 * This is not a HUD component.
 *
 * Two modes:
 *  - Sonar on (tweakParams.sonarEnabled): shows a miniature of the surrounding sea floor.
 *    A square grid of `sonarDensity x sonarDensity` points with half edge length `sonarRange`
 *    (world units) around the submarine is sampled from the terrain and scaled into the
 *    sonar box. The miniature is rotated with the ship's heading (forward = away from the
 *    viewer) and tilted, so it is seen from above at an angle. Points are colored by their
 *    height relative to the submarine; ground above the sub's level is shown in red.
 *    The sea floor is re-measured progressively, depending on `sonarMode`:
 *     - "sweep": a rotating beam; each frame only the points inside the sector the beam
 *       passed since the last frame are re-measured. One full turn takes `sonarSweepTime` seconds.
 *     - "ping": a ring expanding from the sub to the corners of the range; each frame only the
 *       points the ring passed since the last frame are re-measured. One ping takes
 *       `sonarPingTime` seconds, then the next ping starts at the center.
 *    Both are time-based (independent of the frame rate). Points light up when they are
 *    measured and fade until the next pass. Each measured point keeps its world position,
 *    so it moves correctly with the sub between two passes.
 *    Contacts (other submarines, `sceneContainer.sonarContacts`) are detected the same way: when
 *    the beam/ping passes them, their position and heading are taken. They are shown there as a
 *    magenta marker pointing in their heading, with a line down (or up) to the sub's level, and
 *    fade until the next pass.
 *  - Sonar off: the points are arranged on an idle sphere.
 *
 * @author   Ikaros Kappler
 * @date     2023-04-14
 * @modified 2026-12-29 Added the sea floor miniature (sonarRange, sonarDensity) and the on/off mode.
 * @modified 2026-12-29 Added the rotating scan beam (sonarScanFrames).
 * @modified 2026-12-29 The sweep is time-based now (sonarSweepTime in seconds).
 * @modified 2026-12-29 Added the "ping" mode (sonarMode, sonarPingTime).
 * @modified 2026-12-30 Added sonar contacts (other submarines).
 * @version  1.5.0
 */

/** The display of one sonar contact and its last detected state. */
interface ContactMarker {
  group: THREE.Group;
  head: THREE.LineLoop;
  stalk: THREE.Line;
  /** World position and heading at the last detection. */
  position: THREE.Vector3;
  yaw: number;
  /** Elapsed time of the last detection (-1 = never detected). */
  scanTime: number;
}

export class SonarComponent {
  private readonly cockpitScene: CockpitScene;
  private readonly sonarGroup: THREE.Group;
  /** Holds the points and the sub marker; rotated by the heading in sonar mode. */
  private readonly contentGroup: THREE.Group;
  private readonly containingBox: THREE.Box3;
  private readonly containingBoxSize: Size3Immutable;
  private readonly pointsMaterial: THREE.PointsMaterial;
  private readonly points: THREE.Points;
  private readonly subMarker: THREE.LineLoop;
  private readonly sweepLine: THREE.Line;
  private readonly pingRing: THREE.LineLoop;
  /** One marker per sonar contact (created on demand). */
  private readonly contactMarkers: Array<ContactMarker> = [];
  private pointsGeometry: THREE.BufferGeometry;
  /** Number of points the current geometry can hold. */
  private capacity: number = 0;

  // Measured samples, one slot per grid cell (world coordinates; scan time -1 = not measured yet)
  private slotDensity: number = 0;
  private slotWorldX: Float32Array = new Float32Array(0);
  private slotWorldZ: Float32Array = new Float32Array(0);
  private slotGroundY: Float32Array = new Float32Array(0);
  private slotScanTime: Float64Array = new Float64Array(0);
  /** Current beam angle (radians, in the world x-z plane, measured from +x towards +z). */
  private sweepAngle: number = 0;
  /** Current radius of the ping ring (world units). */
  private pingRadius: number = 0;
  private static readonly PING_RING_SEGMENTS = 72;
  /** Elapsed time (seconds) of the last scan, null before the first scan. */
  private lastScanTime: number | null = null;

  private static readonly DEFAULT_OFFSET = { x: 0, y: 0.0, z: -25.0 };
  /** Tilt of the miniature (radians): 0 = seen from the side, PI/2 = seen from straight above. */
  private static readonly VIEW_TILT = Math.PI * 0.22;

  /** Dimension of the idle sphere (sonar off). */
  private readonly sphereDimension: { vertical: number; horizontal: number };

  // Temp objects (avoid allocations per frame)
  private readonly tmpDirection = new THREE.Vector3();
  private readonly tmpQuatYaw = new THREE.Quaternion();
  private readonly tmpQuatTilt = new THREE.Quaternion();
  private readonly tmpMatrix = new THREE.Matrix4();
  private static readonly AXIS_X = new THREE.Vector3(1, 0, 0);
  private static readonly AXIS_Y = new THREE.Vector3(0, 1, 0);

  // Colors for the height coding
  private static readonly COLOR_NEAR = new THREE.Color(1.0, 0.85, 0.35); // Ground near the sub's level
  private static readonly COLOR_FAR = new THREE.Color(0.0, 0.45, 0.55); // Ground far below
  private static readonly COLOR_ABOVE = new THREE.Color(1.0, 0.25, 0.15); // Ground above the sub's level (obstacle!)
  private static readonly COLOR_IDLE = new THREE.Color(0.75, 0.75, 0.75);
  private static readonly COLOR_CONTACT = new THREE.Color(1.0, 0.35, 1.0);

  constructor(cockpitScene: CockpitScene, width: number, height: number) {
    this.cockpitScene = cockpitScene;
    this.sphereDimension = { vertical: 16, horizontal: 16 };

    const boxSize = 92.0;
    this.containingBox = new THREE.Box3(
      new THREE.Vector3(-boxSize / 2.0, -boxSize / 2.0, -boxSize / 2.0),
      new THREE.Vector3(boxSize / 2.0, boxSize / 2.0, boxSize / 2.0)
    );
    this.containingBoxSize = bounds2size(this.containingBox);

    this.pointsMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      vertexColors: true, // Uses the 'color' attribute (RGBA: alpha hides points without measure)
      transparent: true,
      // Points without a measure have alpha 0: discard them, so they do not write depth and hide others.
      // (Do not disable depthWrite: the cockpit plane is drawn after the points and would cover them.)
      alphaTest: 0.01,
      side: THREE.DoubleSide,
      size: 2.0
    });
    this.pointsGeometry = new THREE.BufferGeometry();
    this.points = new THREE.Points(this.pointsGeometry, this.pointsMaterial);
    // The point positions change every frame, but three.js computes the bounding sphere only once
    // (and it was computed before any sample was measured). Never cull the sonar points.
    this.points.frustumCulled = false;
    // The cockpit plane is a transparent object attached to the camera, so three.js sorts it as the
    // nearest one and draws it last. Draw the sonar after it.
    this.points.renderOrder = 1;
    this.ensureCapacity(this.sphereDimension.vertical * this.sphereDimension.horizontal);

    this.subMarker = SonarComponent.makeSubMarker();
    this.sweepLine = SonarComponent.makeSweepLine();
    this.pingRing = SonarComponent.makePingRing();

    this.sonarGroup = new THREE.Group();
    this.contentGroup = new THREE.Group();
    this.contentGroup.add(this.points);
    this.contentGroup.add(this.subMarker);
    this.contentGroup.add(this.sweepLine);
    this.contentGroup.add(this.pingRing);
    this.sonarGroup.add(this.contentGroup);
    this.initVisualBox();
    this.cockpitScene.cockpitScene.add(this.sonarGroup);

    this.updatePositionsToSphere();
    this.updateSize(width, height);
  }

  /** A small triangle at the center of the miniature, pointing forward (-z). */
  private static makeSubMarker(): THREE.LineLoop {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -4, 2.5, 0, 3, -2.5, 0, 3], 3));
    return new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({ color: 0x00ff88 }));
  }

  /** The beam: a line from the center to the border of the miniature (updated each frame). */
  private static makeSweepLine(): THREE.Line {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0], 3));
    return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.6 }));
  }

  /** The ping: a ring around the sub (vertices updated each frame). */
  private static makePingRing(): THREE.LineLoop {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(new Float32Array(SonarComponent.PING_RING_SEGMENTS * 3), 3)
    );
    const ring = new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.6 }));
    ring.frustumCulled = false; // Vertices change every frame
    ring.visible = false;
    return ring;
  }

  /**
   * Update the ping ring to the given radius (sonar box units). Parts outside the sonar box are
   * clamped to its border, so the ring turns into a rounded square near the corners.
   */
  private updatePingRing(radius: number, halfBox: number) {
    const attribute = this.pingRing.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < SonarComponent.PING_RING_SEGMENTS; i++) {
      const angle = (TAU * i) / SonarComponent.PING_RING_SEGMENTS;
      const x = THREE.MathUtils.clamp(Math.cos(angle) * radius, -halfBox, halfBox);
      const z = THREE.MathUtils.clamp(Math.sin(angle) * radius, -halfBox, halfBox);
      attribute.setXYZ(i, x, 0, z);
    }
    attribute.needsUpdate = true;
  }

  private initVisualBox() {
    const visualBoxGeometry = new THREE.BoxGeometry(
      this.containingBoxSize.width,
      this.containingBoxSize.height,
      this.containingBoxSize.depth
    );
    const visualBox = new THREE.Mesh(visualBoxGeometry);
    const boxHelper = new THREE.BoxHelper(visualBox, 0x888888);
    // The box is part of the rotated content, so it shows the orientation of the miniature.
    this.contentGroup.add(boxHelper);
  }

  /**
   * Make sure the points geometry can hold `count` points and draws exactly `count` points.
   * A new geometry is created if the capacity is too small (GPU buffers cannot grow).
   */
  private ensureCapacity(count: number) {
    if (count > this.capacity) {
      const oldGeometry = this.pointsGeometry;
      this.pointsGeometry = new THREE.BufferGeometry();
      this.pointsGeometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
      this.pointsGeometry.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(count * 4), 4));
      this.points.geometry = this.pointsGeometry;
      oldGeometry.dispose();
      this.capacity = count;
    }
    this.pointsGeometry.setDrawRange(0, count);
  }

  /** (Re-)allocate the sample slots if the density changed. */
  private ensureSlots(density: number) {
    if (density === this.slotDensity) {
      return;
    }
    const count = density * density;
    this.slotWorldX = new Float32Array(count);
    this.slotWorldZ = new Float32Array(count);
    this.slotGroundY = new Float32Array(count);
    this.slotScanTime = new Float64Array(count).fill(-1);
    this.slotDensity = density;
  }

  /**
   * Advance the scan (beam or ping ring), re-measure the sea floor in the area it passed since
   * the last frame and write the miniature of all measured samples into the points geometry.
   */
  private scanMap(sceneContainer: ISceneContainer, tweakParams: TweakParams) {
    const density = Math.max(2, Math.round(tweakParams.sonarDensity));
    const range = Math.max(1.0, tweakParams.sonarRange);
    const mode: SonarMode = tweakParams.sonarMode === "ping" ? "ping" : "sweep";
    // Seconds for one full pass (one turn of the beam or one ping)
    const passTime = Math.max(0.0, mode === "ping" ? tweakParams.sonarPingTime : tweakParams.sonarSweepTime);
    // Read the clock's time without calling getDelta()/getElapsedTime(): those would
    // reset the clock and steal time from the main render loop.
    const now = sceneContainer.clock.elapsedTime;
    const deltaTime = this.lastScanTime === null ? 0.0 : Math.max(0.0, now - this.lastScanTime);
    this.lastScanTime = now;
    const count = density * density;
    this.ensureCapacity(count);
    this.ensureSlots(density);

    const positions = (this.pointsGeometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const colors = (this.pointsGeometry.attributes.color as THREE.BufferAttribute).array as Float32Array;

    const subPosition = sceneContainer.submarine.position;
    const halfBox = this.containingBoxSize.width / 2.0;
    const halfBoxHeight = this.containingBoxSize.height / 2.0;
    // World units -> sonar box units
    const scale = halfBox / range;
    // Grid step in world units. The grid is snapped to world positions (not to the sub),
    // so the points stay fixed on the ground and scroll smoothly while the sub moves.
    const step = (2.0 * range) / (density - 1);
    const startX = Math.floor((subPosition.x - range) / step) * step;
    const startZ = Math.floor((subPosition.z - range) / step) * step;
    const color = new THREE.Color();

    // A full pass (or more) since the last frame re-scans everything.
    const isFullScan = passTime <= 0.0 || deltaTime >= passTime;
    const passFraction = isFullScan ? 1.0 : deltaTime / passTime;

    // Sweep: the sector the beam passed since the last frame: [sweepStart, sweepStart + sweepDelta)
    const sweepDelta = passFraction * TAU;
    const sweepStart = this.sweepAngle;

    // Ping: the ring the ping passed since the last frame: distances in [pingStart, pingEnd).
    // The ping reaches the corners of the scanned square. If it reaches them during this frame,
    // the next ping starts at the center: then also distances in [0, pingWrapEnd) are scanned.
    const pingReach = range * Math.SQRT2;
    const pingStart = this.pingRadius;
    const pingEndRaw = pingStart + passFraction * pingReach;
    const pingEnd = Math.min(pingEndRaw, pingReach + 1e-6);
    const pingWrapEnd = pingEndRaw >= pingReach ? pingEndRaw - pingReach : -1.0;

    /** Did the beam/ping pass the world position (x, z) since the last frame? */
    const isPassed = (x: number, z: number): boolean => {
      if (isFullScan) {
        return true;
      } else if (mode === "sweep") {
        let angle = Math.atan2(z - subPosition.z, x - subPosition.x) - sweepStart;
        angle = ((angle % TAU) + TAU) % TAU; // Normalize to [0, TAU)
        return angle < sweepDelta;
      } else {
        const distance = Math.hypot(x - subPosition.x, z - subPosition.z);
        return (distance >= pingStart && distance < pingEnd) || distance < pingWrapEnd;
      }
    };

    for (let row = 0; row < density; row++) {
      for (let col = 0; col < density; col++) {
        const index = row * density + col;

        // --- Measure: only the grid cells the beam/ping passed since the last frame ---
        const gridX = startX + col * step;
        const gridZ = startZ + row * step;
        if (isPassed(gridX, gridZ)) {
          this.slotWorldX[index] = gridX;
          this.slotWorldZ[index] = gridZ;
          this.slotGroundY[index] = sceneContainer.getGroundDepthAt(gridX, gridZ);
          this.slotScanTime[index] = now;
        }

        // --- Display: every measured sample, relative to the current sub position ---
        const scanTime = this.slotScanTime[index];
        const groundY = this.slotGroundY[index];
        const relX = this.slotWorldX[index] - subPosition.x;
        const relZ = this.slotWorldZ[index] - subPosition.z;
        const isInRange = Math.abs(relX) <= range && Math.abs(relZ) <= range;
        const hasMeasure = scanTime >= 0 && isInRange && isFinite(groundY);
        const relY = hasMeasure ? groundY - subPosition.y : -range;

        positions[index * 3] = relX * scale;
        positions[index * 3 + 1] = THREE.MathUtils.clamp(relY * scale, -halfBoxHeight, halfBoxHeight);
        positions[index * 3 + 2] = relZ * scale;

        if (relY > 0) {
          color.copy(SonarComponent.COLOR_ABOVE);
        } else {
          // 0 at the sub's level, 1 at (range/2) below
          const t = THREE.MathUtils.clamp(-relY / (range * 0.5), 0.0, 1.0);
          color.copy(SonarComponent.COLOR_NEAR).lerp(SonarComponent.COLOR_FAR, t);
        }
        // Afterglow: bright when the beam/ping just passed, fading until the next pass
        const age = passTime <= 0.0 ? 0.0 : Math.min(1.0, (now - scanTime) / passTime);
        const glow = 1.0 - 0.65 * age;
        // Fade out towards the border of the range a little
        const edge = Math.max(Math.abs(relX), Math.abs(relZ)) / range;
        colors[index * 4] = color.r;
        colors[index * 4 + 1] = color.g;
        colors[index * 4 + 2] = color.b;
        colors[index * 4 + 3] = hasMeasure ? glow * (1.0 - 0.5 * THREE.MathUtils.smoothstep(edge, 0.7, 1.0)) : 0.0;
      }
    }
    this.pointsGeometry.attributes.position.needsUpdate = true;
    this.pointsGeometry.attributes.color.needsUpdate = true;

    this.updateContacts(sceneContainer.sonarContacts, subPosition, isPassed, now, passTime, range, scale, halfBoxHeight);

    if (mode === "sweep") {
      // Advance the beam and draw it at its leading edge
      this.sweepAngle = (sweepStart + sweepDelta) % TAU;
      const sweepPositions = this.sweepLine.geometry.attributes.position as THREE.BufferAttribute;
      sweepPositions.setXYZ(1, Math.cos(this.sweepAngle) * halfBox, 0, Math.sin(this.sweepAngle) * halfBox);
      sweepPositions.needsUpdate = true;
    } else {
      // Advance the ping and draw the ring at its front
      this.pingRadius = isFullScan ? 0.0 : pingWrapEnd >= 0.0 ? pingWrapEnd : pingEnd;
      this.updatePingRing(this.pingRadius * scale, halfBox);
    }
    this.sweepLine.visible = mode === "sweep" && passTime > 0.0;
    this.pingRing.visible = mode === "ping" && passTime > 0.0;
  }

  /**
   * Take the position of each contact the beam/ping passed this frame and show all contacts at
   * their last detected position (relative to the current sub position), fading until the next pass.
   */
  private updateContacts(
    contacts: ReadonlyArray<SonarContact>,
    subPosition: THREE.Vector3,
    isPassed: (x: number, z: number) => boolean,
    now: number,
    passTime: number,
    range: number,
    scale: number,
    halfBoxHeight: number
  ) {
    while (this.contactMarkers.length < contacts.length) {
      const marker = SonarComponent.makeContactMarker();
      this.contactMarkers.push(marker);
      this.contentGroup.add(marker.group);
    }
    this.contactMarkers.forEach((marker, index) => {
      const contact = contacts[index];
      if (!contact) {
        marker.group.visible = false;
        return;
      }
      if (isPassed(contact.position.x, contact.position.z)) {
        marker.position.copy(contact.position);
        marker.yaw = contact.yaw;
        marker.scanTime = now;
      }
      const relX = marker.position.x - subPosition.x;
      const relY = marker.position.y - subPosition.y;
      const relZ = marker.position.z - subPosition.z;
      const isInRange = Math.abs(relX) <= range && Math.abs(relZ) <= range;
      marker.group.visible = marker.scanTime >= 0 && isInRange;
      if (!marker.group.visible) {
        return;
      }
      const y = THREE.MathUtils.clamp(relY * scale, -halfBoxHeight, halfBoxHeight);
      marker.group.position.set(relX * scale, y, relZ * scale);
      marker.head.rotation.y = marker.yaw;
      // The stalk goes from the contact to the sub's level
      const stalk = marker.stalk.geometry.attributes.position as THREE.BufferAttribute;
      stalk.setXYZ(1, 0, -y, 0);
      stalk.needsUpdate = true;
      // Afterglow like the sea floor points, but a bit brighter
      const age = passTime <= 0.0 ? 0.0 : Math.min(1.0, (now - marker.scanTime) / passTime);
      const opacity = 1.0 - 0.6 * age;
      (marker.head.material as THREE.LineBasicMaterial).opacity = opacity;
      (marker.stalk.material as THREE.LineBasicMaterial).opacity = opacity * 0.6;
    });
  }

  /** A contact marker: an arrow head pointing forward (-z) plus a vertical stalk. */
  private static makeContactMarker(): ContactMarker {
    const group = new THREE.Group();
    const headGeometry = new THREE.BufferGeometry();
    headGeometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -5.5, 3.5, 0, 4.0, 0, 0, 1.5, -3.5, 0, 4.0], 3));
    const head = new THREE.LineLoop(
      headGeometry,
      new THREE.LineBasicMaterial({ color: SonarComponent.COLOR_CONTACT, transparent: true, linewidth: 2 })
    );
    const stalkGeometry = new THREE.BufferGeometry();
    stalkGeometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
    const stalk = new THREE.Line(stalkGeometry, new THREE.LineBasicMaterial({ color: SonarComponent.COLOR_CONTACT, transparent: true }));
    stalk.frustumCulled = false; // Vertices change every frame
    head.renderOrder = 1;
    stalk.renderOrder = 1;
    group.add(head);
    group.add(stalk);
    group.visible = false;
    return { group, head, stalk, position: new THREE.Vector3(), yaw: 0, scanTime: -1 };
  }

  /**
   * Idle mode (sonar off): arrange the points on a sphere.
   */
  private updatePositionsToSphere() {
    const count = this.sphereDimension.vertical * this.sphereDimension.horizontal;
    this.ensureCapacity(count);
    const boxCenter = this.containingBox.getCenter(new THREE.Vector3());
    const boxSize = bounds2size(this.containingBox);
    const positions = (this.pointsGeometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
    const colors = (this.pointsGeometry.attributes.color as THREE.BufferAttribute).array as Float32Array;

    const position = new THREE.Vector3();
    // Polar south at -PI/2, polar north at +PI/2
    for (var v = 0; v < this.sphereDimension.vertical; v++) {
      const polar = -Math.PI / 2.0 + Math.PI * (v / this.sphereDimension.vertical);
      for (var h = 0; h < this.sphereDimension.horizontal; h++) {
        const phi = (TAU / this.sphereDimension.horizontal) * h;
        const index = v * this.sphereDimension.horizontal + h;

        position.set(boxCenter.x + boxSize.width / 2.0, boxCenter.y, boxCenter.z);
        rotateVertZ(position, polar, boxCenter);
        rotateVertY(position, phi, boxCenter);

        positions[index * 3] = position.x;
        positions[index * 3 + 1] = position.y;
        positions[index * 3 + 2] = position.z;
        colors[index * 4] = SonarComponent.COLOR_IDLE.r;
        colors[index * 4 + 1] = SonarComponent.COLOR_IDLE.g;
        colors[index * 4 + 2] = SonarComponent.COLOR_IDLE.b;
        colors[index * 4 + 3] = 1.0;
      }
    }
    this.pointsGeometry.attributes.position.needsUpdate = true;
    this.pointsGeometry.attributes.color.needsUpdate = true;
  }

  /**
   * @implement RenderableComponent.befoRerender
   */
  beforeRender(sceneContainer: ISceneContainer, _data: HUDData, tweakParams: TweakParams) {
    // Apply tweak params
    this.sonarGroup.position.x = SonarComponent.DEFAULT_OFFSET.x + tweakParams.sonarX;
    this.sonarGroup.position.y = SonarComponent.DEFAULT_OFFSET.y + tweakParams.sonarY;
    this.sonarGroup.position.z = SonarComponent.DEFAULT_OFFSET.z + tweakParams.sonarZ;

    if (tweakParams.sonarEnabled) {
      // Rotate by the heading only (forward = -z, away from the viewer), then tilt so
      // the miniature is seen from above at an angle.
      sceneContainer.camera.getWorldDirection(this.tmpDirection);
      const yaw = Math.atan2(-this.tmpDirection.x, -this.tmpDirection.z);
      this.tmpQuatYaw.setFromAxisAngle(SonarComponent.AXIS_Y, -yaw);
      this.tmpQuatTilt.setFromAxisAngle(SonarComponent.AXIS_X, SonarComponent.VIEW_TILT);
      this.contentGroup.quaternion.copy(this.tmpQuatTilt).multiply(this.tmpQuatYaw);
      this.subMarker.visible = true;
      // The sub marker always points forward: undo the heading rotation for it.
      this.subMarker.quaternion.setFromAxisAngle(SonarComponent.AXIS_Y, yaw);

      this.scanMap(sceneContainer, tweakParams);
    } else {
      // Idle sphere: rotate like a compass with the full inverse camera rotation
      this.tmpMatrix.copy(sceneContainer.camera.matrixWorld).invert();
      this.contentGroup.setRotationFromMatrix(this.tmpMatrix);
      this.subMarker.visible = false;
      this.sweepLine.visible = false;
      this.pingRing.visible = false;
      this.contactMarkers.forEach(marker => (marker.group.visible = false));
      this.updatePositionsToSphere();
    }
  }

  /**
   * @implement RenderableComponent.renderFragment
   */
  renderFragment(_renderer: THREE.WebGLRenderer): void {
    // NOOP (nothing to render here)
    // The sonar just updates its point matrix
  }

  /**
   * @implement RenderableComponent.updateSize
   */
  updateSize(_width: number, height: number) {
    // Default place sonar 50 pixels from lower border
    SonarComponent.DEFAULT_OFFSET.y = -height / 4.0 - 50;
  }
}
