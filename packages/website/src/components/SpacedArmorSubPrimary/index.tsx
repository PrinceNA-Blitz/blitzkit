import { MeshBasicMaterial } from "three";
import type { ArmorPlate } from "../../hooks/useArmorPlates";
import { usePlateItems } from "../../hooks/usePlateItems";
import { Batch } from "../Batch";
import { ArmorPass } from "../PrimaryArmorRenderTarget";

interface SpacedArmorSubPrimaryProps {
  plates: ArmorPlate[];
}

const omitMaterial = new MeshBasicMaterial({
  colorWrite: false,
  depthWrite: true,
});

const PASSES = [
  ArmorPass.FirstSurface,
  ArmorPass.Tracks,
  ArmorPass.Gun,
  ArmorPass.Spaced,
];

export function SpacedArmorSubPrimary({ plates }: SpacedArmorSubPrimaryProps) {
  const items = usePlateItems(plates);

  return (
    <Batch
      items={items}
      material={omitMaterial}
      renderOrder={0}
      renderLayers={PASSES}
    />
  );
}
