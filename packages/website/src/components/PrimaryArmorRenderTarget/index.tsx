import {
  AddEquation,
  CustomBlending,
  DepthTexture,
  HalfFloatType,
  Matrix4,
  OneFactor,
  UnsignedByteType,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";

// camera layers of the spaced armor scene's passes; layer 0 is everything else
export enum ArmorPass {
  FirstSurface = 1,
  Tracks,
  Gun,
  Spaced,
}

export const firstSurfaceRenderTarget = new WebGLRenderTarget(1, 1, {
  depthTexture: new DepthTexture(1, 1),
});

/**
 * Sums over the spaced and external layers in front of the primary armor:
 * r holds the effective thickness t, g holds t·u and b holds t·u², where u is
 * the layer's distance behind the first surface, each as a share of
 * armorBufferScale. a counts the layers, plus ricochetUnit when the first
 * layer ricochets.
 */
export const spacedArmorRenderTarget = new WebGLRenderTarget(1, 1);

// AdditiveBlending would scale each layer by its alpha, the layer count here
export const armorSumBlending = {
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendEquationAlpha: AddEquation,
  blendSrc: OneFactor,
  blendDst: OneFactor,
  blendSrcAlpha: OneFactor,
  blendDstAlpha: OneFactor,
} as const;

export const armorBufferUniforms = {
  resolution: { value: new Vector2(1, 1) },
  inverseProjectionMatrix: { value: new Matrix4() },
  firstSurfaceDepth: { value: firstSurfaceRenderTarget.depthTexture },
  spacedArmorBuffer: { value: spacedArmorRenderTarget.texture },
  armorBufferScale: { value: new Vector3(1, 2, 4) },
  layerUnit: { value: 1 },
  ricochetUnit: { value: 64 },
};

let configured = false;

export function configureArmorBuffers(gl: WebGLRenderer) {
  if (configured) return;

  configured = true;

  const halfFloat =
    gl.extensions.has("EXT_color_buffer_float") ||
    gl.extensions.has("EXT_color_buffer_half_float");

  spacedArmorRenderTarget.texture.type = halfFloat
    ? HalfFloatType
    : UnsignedByteType;
  armorBufferUniforms.layerUnit.value = halfFloat ? 1 : 1 / 255;
  armorBufferUniforms.ricochetUnit.value = halfFloat ? 64 : 128 / 255;
}

/**
 * The sums may saturate where no shot gets through and no splash does damage
 * any more, so that 8 bits still resolve fractions of a millimetre. The
 * moments take the same range per metre, over the 2 m that stop HEAT.
 */
export function setArmorBufferRange(penetration: number, damage: number) {
  const range = Math.max(1.1 * penetration, (0.5 * damage) / 1.1, 1);

  armorBufferUniforms.armorBufferScale.value.set(range, 2 * range, 4 * range);
}

// a depth texture keeps the size it was made with, so a new one replaces it
export function resizeArmorBuffers(size: Vector2) {
  if (
    firstSurfaceRenderTarget.width === size.x &&
    firstSurfaceRenderTarget.height === size.y
  ) {
    return;
  }

  firstSurfaceRenderTarget.depthTexture?.dispose();

  const depthTexture = new DepthTexture(size.x, size.y);

  firstSurfaceRenderTarget.depthTexture = depthTexture;
  armorBufferUniforms.firstSurfaceDepth.value = depthTexture;
  armorBufferUniforms.resolution.value.copy(size);

  firstSurfaceRenderTarget.setSize(size.x, size.y);
  spacedArmorRenderTarget.setSize(size.x, size.y);
}
