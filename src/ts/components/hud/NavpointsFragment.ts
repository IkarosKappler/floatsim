import * as THREE from "three";
import { HudComponent } from "./HudComponent";
import { HUDData, ISceneContainer, NavPointType, Navpoint, RenderableComponent, Triple, Tuple, TweakParams } from "../interfaces";
import { Bounds2Immutable, getColorStyle } from "../../utils/Helpers";

export class NavpointsFragment implements RenderableComponent {
  private hudComponent: HudComponent;
  private currentFragmentBounds: Bounds2Immutable;

  constructor(hudComponent: HudComponent) {
    this.hudComponent = hudComponent;

    this.updateSize(this.hudComponent.hudCanvas.width, this.hudComponent.hudCanvas.height);
  }

  // Reused temp vector (avoid allocations each frame)
  private readonly tmpVector: THREE.Vector3 = new THREE.Vector3();

  /**
   * Compute the HUD position of a navpoint.
   *
   * The position is transformed into camera space first (camera looks along -z there),
   * so points behind the camera can be detected reliably. (A plain `Vector3.project` mirrors
   * points behind the camera through the screen center, which made them appear in front.)
   *
   *  - In front of the camera and inside the HUD fragment bounds: the projected screen position.
   *  - Otherwise: the point where the ray from the screen center towards the object hits the
   *    border of the HUD fragment bounds; it shows the direction to turn to.
   */
  private toScreenPosition(
    _sceneContainer: ISceneContainer,
    navPointPosition: Triple<number>,
    camera: THREE.PerspectiveCamera
  ): { x: number; y: number; isVisible: boolean; direction: Tuple<number> } {
    // Use the HUD canvas size (the markers are drawn there, in canvas pixels)
    const widthHalf = 0.5 * this.hudComponent.hudCanvas.width;
    const heightHalf = 0.5 * this.hudComponent.hudCanvas.height;
    const bounds = this.currentFragmentBounds;
    const center = bounds.getCenter();

    // Into camera space: x = right, y = up, -z = forward
    camera.updateMatrixWorld();
    const p = this.tmpVector.set(navPointPosition.x, navPointPosition.y, navPointPosition.z);
    p.applyMatrix4(camera.matrixWorldInverse);

    // Perspective scale factors of the projection matrix (x: 1/(aspect*tan(fov/2)), y: 1/tan(fov/2))
    const projX = camera.projectionMatrix.elements[0];
    const projY = camera.projectionMatrix.elements[5];

    // Direction from the screen center towards the object, in screen pixels (canvas y points down).
    // For points in front this is the direction to the projected position (scaled by 1/depth);
    // for points behind it is NOT mirrored, so it still points the way we have to turn.
    let dirX = p.x * projX * widthHalf;
    let dirY = -p.y * projY * heightHalf;

    const depth = -p.z; // > 0 means in front of the camera
    if (depth > camera.near) {
      const screenX = center.x + dirX / depth;
      const screenY = center.y + dirY / depth;
      if (screenX >= bounds.min.x && screenX <= bounds.max.x && screenY >= bounds.min.y && screenY <= bounds.max.y) {
        return { x: screenX, y: screenY, isVisible: true, direction: { x: dirX, y: dirY } };
      }
    }

    // Outside the view (or behind): project onto the border of the fragment bounds.
    const length = Math.hypot(dirX, dirY);
    if (length < 1e-6) {
      // Exactly behind us: no preferred side, show it at the bottom border.
      dirX = 0;
      dirY = 1;
    } else {
      dirX /= length;
      dirY /= length;
    }
    const halfW = bounds.width / 2;
    const halfH = bounds.height / 2;
    const t = Math.min(
      Math.abs(dirX) > 1e-9 ? halfW / Math.abs(dirX) : Number.POSITIVE_INFINITY,
      Math.abs(dirY) > 1e-9 ? halfH / Math.abs(dirY) : Number.POSITIVE_INFINITY
    );
    return { x: center.x + dirX * t, y: center.y + dirY * t, isVisible: false, direction: { x: dirX, y: dirY } };
  }

  private drawNavpoint(sceneContainer: ISceneContainer, navpoint: Navpoint) {
    if (navpoint.isDisabled) {
      return;
    }

    const camera = sceneContainer.camera;
    // Distances are measured from the boat; the screen position is projected with the camera.
    const subPosition = sceneContainer.submarine.position;
    const distance = Math.sqrt(
      (navpoint.position.x - subPosition.x) ** 2 +
        (navpoint.position.y - subPosition.y) ** 2 +
        (navpoint.position.z - subPosition.z) ** 2
    );
    const difference = navpoint.position.y - subPosition.y;

    const screenPos = this.toScreenPosition(sceneContainer, navpoint.position, camera);
    const label = `${navpoint.label} (${distance.toFixed(1)}m)`;
    const heightLabel = ` (${difference < 0 ? "﹀" : "︿"} ${difference.toFixed(1)}m)`;

    if (screenPos.isVisible) {
      // Navpoint is in visible area: mark the object itself
      this.drawMarkerAt(screenPos, getColorStyle(this.hudComponent.primaryColor, 1.0), navpoint.type);
      this.drawLabelAt(screenPos.x, screenPos.y, label);
      this.drawLabelAt(screenPos.x, screenPos.y + 12, heightLabel);
    } else {
      // Navpoint is outside the view: mark the screen border in the direction to turn to
      const color = "red";
      this.drawMarkerAt(screenPos, color, navpoint.type);
      this.drawDirectionArrow(screenPos, screenPos.direction, color);
      // Keep the labels inside the fragment (text is drawn to the right of the marker)
      const labelWidth = this.hudComponent.hudBitmap.measureText(label).width + 20;
      const labelX = Math.min(screenPos.x, this.currentFragmentBounds.max.x - labelWidth);
      const labelY = Math.min(Math.max(screenPos.y, this.currentFragmentBounds.min.y + 16), this.currentFragmentBounds.max.y - 12);
      this.drawLabelAt(labelX, labelY, label);
      this.drawLabelAt(labelX, labelY + 12, heightLabel);
    }
  }

  /**
   * Draw a small arrow head next to a border marker, pointing outwards (the direction to turn to).
   */
  private drawDirectionArrow(position: Tuple<number>, direction: Tuple<number>, color: string) {
    const ctx = this.hudComponent.hudBitmap;
    const tipDist = 18;
    const baseDist = 10;
    const halfBase = 5;
    const tipX = position.x + direction.x * tipDist;
    const tipY = position.y + direction.y * tipDist;
    const baseX = position.x + direction.x * baseDist;
    const baseY = position.y + direction.y * baseDist;
    // Perpendicular to the direction
    const perpX = -direction.y;
    const perpY = direction.x;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(baseX + perpX * halfBase, baseY + perpY * halfBase);
    ctx.lineTo(baseX - perpX * halfBase, baseY - perpY * halfBase);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawMarkerAt(center: Tuple<number>, color: string, navPointType: NavPointType) {
    this.hudComponent.hudBitmap.strokeStyle = color;
    this.hudComponent.hudBitmap.beginPath();
    if (navPointType === "nav") {
      this.hudComponent.hudBitmap.moveTo(center.x + 5, center.y - 5);
      this.hudComponent.hudBitmap.lineTo(center.x - 5, center.y - 5);
      this.hudComponent.hudBitmap.lineTo(center.x + 5, center.y + 5);
      this.hudComponent.hudBitmap.lineTo(center.x - 5, center.y + 5);
      this.hudComponent.hudBitmap.lineTo(center.x + 5, center.y - 5);
    } else {
      this.hudComponent.hudBitmap.moveTo(center.x - 5, center.y - 5);
      this.hudComponent.hudBitmap.lineTo(center.x + 5, center.y + 5);
      this.hudComponent.hudBitmap.lineTo(center.x + 5, center.y - 5);
      this.hudComponent.hudBitmap.lineTo(center.x - 5, center.y + 5);
      this.hudComponent.hudBitmap.lineTo(center.x - 5, center.y - 5);
    }
    this.hudComponent.hudBitmap.stroke();
    this.hudComponent.hudBitmap.closePath();
  }

  private drawLabelAt(x: number, y: number, label: string) {
    this.hudComponent.hudBitmap.beginPath();
    this.hudComponent.hudBitmap.fillText(label, x + 10, y - 8);
    // this.hudComponent.hudBitmap.fill();
    this.hudComponent.hudBitmap.closePath();
  }

  /**
   * @implement RenderableComponent.befoRerender
   */
  beforeRender(sceneContainer: ISceneContainer, _data: HUDData, tweakParams: TweakParams) {
    // console.log("[NavpointsFragment] beforeRender");

    this.hudComponent.hudBitmap.save();

    if (tweakParams.highlightHudFragments) {
      const colorStyleBg = getColorStyle(this.hudComponent.primaryColor, 0.25);
      this.hudComponent.hudBitmap.fillStyle = colorStyleBg;
      this.hudComponent.hudBitmap.fillRect(
        this.currentFragmentBounds.min.x,
        this.currentFragmentBounds.min.y,
        this.currentFragmentBounds.width,
        this.currentFragmentBounds.height
      );
    }

    // TODO: buffer color style string in class variable (is rarely changed)
    const colorStrokeStyle = getColorStyle(this.hudComponent.primaryColor, 1.0);
    this.hudComponent.hudBitmap.strokeStyle = colorStrokeStyle;
    const colorFillStyle = getColorStyle(this.hudComponent.primaryColor, 0.5);
    this.hudComponent.hudBitmap.fillStyle = colorFillStyle;

    const center = this.currentFragmentBounds.getCenter();
    this.drawMarkerAt(center, colorStrokeStyle, "default");

    for (var i = 0; i < sceneContainer.navpoints.length; i++) {
      this.drawNavpoint(sceneContainer, sceneContainer.navpoints[i]);
    }

    this.hudComponent.hudBitmap.restore();
  }

  /**
   * @implement RenderableComponent.renderFragment
   */
  renderFragment(_renderer: THREE.WebGLRenderer): void {
    // NOOP
  }

  /**
   * @implement RenderableComponent.updateSize
   */
  updateSize(width: number, height: number) {
    // TODO: use params here
    console.log("[NavpointsFragment] Resized", this.hudComponent.hudCanvas.width);
    // When the viewport sizes changes then then the HUD fragment bounds
    // need to be re-calculated as well.
    // Use 10% safe area from the frame borders
    const safeAreaPct = 0.1;
    this.currentFragmentBounds = new Bounds2Immutable(
      width * safeAreaPct,
      height * safeAreaPct,
      width * (1.0 - 2 * safeAreaPct),
      height * (1.0 - 2 * safeAreaPct)
    );
  }
}
