import { isExplosive } from "@blitzkit/core";
import { useEffect, useMemo } from "react";
import { MeshBasicMaterial, ShaderMaterial } from "three";
import { degToRad } from "three/src/math/MathUtils.js";
import type { ArmorPlate } from "../../hooks/useArmorPlates";
import { getDuelModules } from "../../hooks/useDuelModules";
import { hasEquipment } from "../../hooks/useEquipment";
import { usePlateItems } from "../../hooks/usePlateItems";
import { Tankopedia } from "../../stores/tankopedia";
import { Batch } from "../Batch";
import {
  ArmorPass,
  armorBufferUniforms,
  armorSumBlending,
} from "../PrimaryArmorRenderTarget";
import fragmentShader from "./shaders/fragment.glsl?raw";
import vertexShader from "./shaders/vertex.glsl?raw";

interface SpacedArmorSubSpacedProps {
  plates: ArmorPlate[];
}

const SPACED_PASS = [ArmorPass.Spaced];
const FIRST_SURFACE_PASS = [ArmorPass.FirstSurface];

const depthWriteMaterial = new MeshBasicMaterial({
  depthWrite: true,
  colorWrite: false,
});

export function SpacedArmorSubSpaced({ plates }: SpacedArmorSubSpacedProps) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        fragmentShader,
        vertexShader,

        depthTest: true,
        depthWrite: false,
        ...armorSumBlending,

        uniforms: {
          ...armorBufferUniforms,
          thicknessCoefficient: { value: null },
          caliber: { value: null },
          ricochet: { value: null },
          normalization: { value: null },
        },
      }),
    [],
  );

  useEffect(() => {
    function handleShellChange() {
      const tankopediaEphemeral = Tankopedia.state;
      const shell =
        tankopediaEphemeral.customShell ?? getDuelModules("antagonist").shell;

      material.uniforms.caliber.value = shell.caliber;
      material.uniforms.ricochet.value = degToRad(
        isExplosive(shell.type) ? 90 : shell.ricochet!,
      );
      material.uniforms.normalization.value = degToRad(
        shell.normalization ?? 0,
      );
    }
    function handleProtagonistEquipmentChange() {
      const protagonist = getDuelModules("protagonist").tank;

      const hasEnhancedArmor = hasEquipment(
        110,
        protagonist.equipment_preset,
        Tankopedia.state.protagonist.equipment,
      );
      const equalizer =
        (Tankopedia.state.environment.equalize
          ? protagonist.equalizer?.armor
          : undefined) ?? 1;

      material.uniforms.thicknessCoefficient.value =
        (hasEnhancedArmor ? 1.04 : 1) * equalizer;
    }

    handleShellChange();
    handleProtagonistEquipmentChange();

    const unsubscribes = [
      Tankopedia.on((state) => state.antagonist.shell, handleShellChange),
      Tankopedia.on((state) => state.customShell, handleShellChange),
      Tankopedia.on(
        (state) => state.protagonist.equipment,
        handleProtagonistEquipmentChange,
      ),
      Tankopedia.on(
        (state) => state.environment.equalize,
        handleProtagonistEquipmentChange,
      ),
    ];

    return () => {
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [material]);

  const items = usePlateItems(plates);

  return (
    <>
      <Batch
        items={items}
        material={material}
        renderOrder={2}
        renderLayers={SPACED_PASS}
      />
      <Batch
        items={items}
        material={depthWriteMaterial}
        renderOrder={5}
        renderLayers={FIRST_SURFACE_PASS}
      />
    </>
  );
}
