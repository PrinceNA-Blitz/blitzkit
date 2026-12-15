import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { memo, useState } from "react";
import { Color, Scene, Vector2 } from "three";
import {
  ArmorPass,
  armorBufferUniforms,
  configureArmorBuffers,
  firstSurfaceRenderTarget,
  resizeArmorBuffers,
  spacedArmorRenderTarget,
} from "../PrimaryArmorRenderTarget";
import { PrimaryArmorScene } from "../PrimaryArmorScene";
import { SpacedArmorScene } from "../SpacedArmorScene";

/**
 * The first surface pass is depth only. The others add into one buffer and
 * clear depth in between, so tracks and the gun each find their own nearest
 * surface, the one the shot counts.
 */
const SPACED_ARMOR_PASSES = [ArmorPass.Tracks, ArmorPass.Gun, ArmorPass.Spaced];

export const TankDynamicArmor = memo(() => {
  const rootScene = useThree((state) => state.scene);
  const [spacedArmorScene] = useState(() => new Scene());
  const [primaryArmorScene] = useState(() => {
    const primaryArmorScene = new Scene();
    primaryArmorScene.fog = rootScene.fog;

    return primaryArmorScene;
  });
  const spacedArmorPortal = createPortal(
    <SpacedArmorScene scene={spacedArmorScene} />,
    spacedArmorScene,
  );
  const primaryArmorPortal = createPortal(
    <PrimaryArmorScene />,
    primaryArmorScene,
  );

  const [renderSize] = useState(() => new Vector2());
  const [clearColor] = useState(() => new Color());

  useFrame(({ gl, camera, scene }) => {
    configureArmorBuffers(gl);
    gl.getDrawingBufferSize(renderSize);
    resizeArmorBuffers(renderSize);
    armorBufferUniforms.inverseProjectionMatrix.value.copy(
      camera.projectionMatrixInverse,
    );

    const layerMask = camera.layers.mask;
    const clearAlpha = gl.getClearAlpha();

    gl.getClearColor(clearColor);
    gl.setClearColor(0x000000, 0);

    gl.autoClear = false;

    camera.layers.set(ArmorPass.FirstSurface);
    gl.setRenderTarget(firstSurfaceRenderTarget);
    gl.clear();
    gl.render(spacedArmorScene, camera);

    gl.setRenderTarget(spacedArmorRenderTarget);
    gl.clear();

    for (const pass of SPACED_ARMOR_PASSES) {
      camera.layers.set(pass);
      gl.clearDepth();
      gl.render(spacedArmorScene, camera);
    }

    camera.layers.mask = layerMask;

    gl.setClearColor(clearColor, clearAlpha);

    gl.setRenderTarget(null);
    gl.render(scene, camera);

    gl.clearDepth();
    gl.render(primaryArmorScene, camera);

    gl.autoClear = true;
  }, 1);

  return (
    <>
      {spacedArmorPortal}
      {primaryArmorPortal}
    </>
  );
});
