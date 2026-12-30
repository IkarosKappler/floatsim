/**
 * Global interfaces.
 */

import type preact from "preact";
import type { SubmarineBody } from "../submarine/SubmarineBody";
import type axios from "axios";
import { PerlinTerrain } from "../environment/PerlinTerrain";
import { SceneContainer } from "../SceneContainer";

export interface DirectionalRotation {
  upAngle: number;
  /** Left/right inclination (bank) in radians. Positive = right side up (rolled counter-clockwise). */
  rollAngle: number;
}

export interface SpeedInfo {
  /** Current speed along the heading on the set speed scale (negative = reverse). */
  current: number;
  /** The requested (telegraph) speed. */
  set: number;
  /** Lower bound of the scale (negative = reverse). */
  min: number;
  /** Upper bound of the scale. */
  max: number;
}

export interface HUDData {
  depth: number;
  groundDepth: number;
  shipRotation: DirectionalRotation; // Triple<number>;
  speed: SpeedInfo;
  pressure: number;
  temperature: number;
  isThermometerDamaged: boolean;
  batteryCharge: number;
  isBatteryDamaged: boolean;
  isDockingPossible: boolean;
  isRadiationDanger: boolean;
  isCorrosionDanger: boolean;
}

export interface Tuple<T> {
  x: T;
  y: T;
}

export interface TupleImmutable<T> {
  readonly x: T;
  readonly y: T;
}

export interface TripleImmutable<T> {
  readonly x: T;
  readonly y: T;
  readonly z: T;
}

export interface Triple<T> {
  x: T;
  y: T;
  z: T;
}

export type SonarMode = "sweep" | "ping";

export interface TweakParams {
  compassX: number; // currently not visible
  compassY: number; // currently not visible
  compassZ: number;
  sonarX: number; // currently not visible
  sonarY: number; // currently not visible
  sonarZ: number;
  /** If false the sonar shows its idle sphere instead of the sea floor. */
  sonarEnabled: boolean;
  /** Sonar range in world units: the sonar shows the sea floor up to this distance from the sub (half the edge length of the scanned square). */
  sonarRange: number;
  /** Number of scan points along each axis of the scanned square (total points = sonarDensity^2). */
  sonarDensity: number;
  /** How the sonar re-measures the sea floor: a rotating beam ("sweep") or an expanding ring ("ping"). */
  sonarMode: SonarMode;
  /** Seconds the sonar beam needs for one full sweep (0 = re-scan everything each frame, no beam). */
  sonarSweepTime: number;
  /** Seconds a ping needs to expand from the sub to the corners of the sonar range (0 = re-scan everything each frame, no ring). */
  sonarPingTime: number;
  isRendering: boolean;
  highlightHudFragments: boolean;
  // Must be in [0.0..1.0]
  cutsceneShutterValue: number;
  lineHeight: number;
  fontSize: number;
  maxShipUpAngle: number;
  minShipUpAngle: number;
  cameraFov: number;
  fogDensity: number;
}

export interface IDimension2 {
  width: number;
  height: number;
}

export interface IDimension2Immutable {
  readonly width: number;
  readonly height: number;
}

export interface MinMax {
  min: number;
  max: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IBounds2Immutable {
  readonly min: TupleImmutable<number>;
  readonly max: TupleImmutable<number>;
  readonly width: number;
  readonly height: number;
  contains(point: Tuple<number>): boolean;
}

export interface SceneData {
  initialDepth: number;
  deepFogDepth: MinMax;
  highFogDepth: MinMax;
}

export interface Size2Immutable {
  readonly width: number;
  readonly height: number;
}

export interface Size3Immutable {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
}

export interface IHeightMap {
  readonly widthSegments: number;
  readonly depthSegments: number;
  readonly minHeightValue: number;
  readonly maxHeightValue: number;
  readonly computationalMin: number;
  readonly computationalMax: number;
  data: Float32Array;
  /** Optional margin (in grid cells) around `data` that was computed from the same noise field. */
  readonly padding?: number;
  /**
   * Optional height values including the margin: (widthSegments + 2*padding) x (depthSegments + 2*padding).
   * Used to calculate seamless normals/shading at the borders of adjacent terrain tiles.
   */
  readonly paddedData?: Float32Array;
  /**
   * Convert a position on the heightmap's x-y-grid to an offset inside the
   * underlying data array.
   *
   * @param {number} x - The x position in 0 <= x < widthSegments.
   * @param {number} z - The z position in 0 <= z < depthSegments.
   * @returns {number} The array offset (index) of the grid value in the data array.
   */
  getOffset(x: number, z: number): number;
}

export interface TextureData {
  readonly imageData: ImageData;
  readonly imageDataArray: Uint8ClampedArray;
  readonly imageCanvas: HTMLCanvasElement;
}

export type NavPointType = "default" | "nav";

export interface Navpoint {
  id: string;
  position: Triple<number>;
  label: string;
  detectionDistance: number;
  isDisabled: boolean;
  type: NavPointType;
  userData: { isCurrentlyInRange: boolean };
  object3D: THREE.Object3D; // Required to properly render the 2D position
  onEnter?: (navPoint: Navpoint) => void;
  onLeave?: (navPoint: Navpoint) => void;
}

/** Something the sonar can detect (e.g. another submarine). SubmarineBody fits this. */
export interface SonarContact {
  readonly position: THREE.Vector3;
  /** Heading in radians (the object looks along -Z rotated by yaw around Y). */
  readonly yaw: number;
}

export interface ISceneContainer {
  readonly rendererSize: Size2Immutable;
  readonly camera: THREE.PerspectiveCamera;
  /** The player's submarine; use `submarine.position` as the boat's position (the camera may be offset). */
  readonly submarine: SubmarineBody;
  readonly clock: THREE.Clock;
  readonly collidableMeshes: Array<THREE.Object3D>;
  readonly terrainSegments: Array<PerlinTerrain>;
  readonly navpoints: Array<Navpoint>;
  /** Objects shown on the sonar (other submarines). */
  readonly sonarContacts: ReadonlyArray<SonarContact>;
  /**
   * Get the absolute ground height at the given world position.
   * @returns The height or NEGATIVE_INFINITY if there is no terrain at this position (yet).
   */
  getGroundDepthAt(xPosAbs: number, zPosAbs: number): number;
}

export interface UpdateableComponent {
  update(elapsedTime: number, deltaTime: number);
}

export interface RenderableComponent {
  beforeRender(sceneContainer: ISceneContainer, hudData: HUDData, tweakParams: TweakParams): void;
  renderFragment(renderer: THREE.WebGLRenderer): void;
  updateSize(width: number, height: number): void;
}

export interface NavigationEventListener {
  onNavpointEntered: (navpoint: Navpoint) => void;
  onNavpointExited: (navpoint: Navpoint) => void;
}

export type GameRunningListener = (isRunning: boolean, isPaused: boolean) => void;

export type GameReadyListener = () => void;

export type DockedAtStationListener = (station: StationData, dockingInProgress: boolean) => void;

export interface StationData {
  id: string;
  name: string;
}

export interface IGlobalLibs {
  axios: typeof axios;
  preact: typeof preact;
}
