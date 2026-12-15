varying vec3 vNormal;
varying vec3 vViewPosition;

uniform float opacity;
uniform float thicknessCoefficient;
varying float vThickness;
uniform float penetration;
uniform float caliber;
uniform float ricochet;
uniform float normalization;
uniform bool isExplosive;
uniform bool canSplash;
uniform float damage;
uniform float explosionRadius;
uniform int highlightMode;
uniform bool inverted;
uniform bool opaque;

uniform vec2 resolution;
uniform mat4 inverseProjectionMatrix;
uniform highp sampler2D spacedArmorBuffer;
uniform highp sampler2D firstSurfaceDepth;
uniform vec3 armorBufferScale;
uniform float layerUnit;
uniform float ricochetUnit;

const float EXPLOSION_DAMAGE_FACTOR = 1.1;
const float RANDOMIZATION_FACTOR = 0.05;
const float GREEN_VALUE = 0.392;
// past the roll's whole range, for shots that can never get through
const float UNREACHABLE_ROLL = 2.0;
const float HEAT_DISTANCE_LOSS = 0.5;

// Mirrors HIGHLIGHT_MODE_INDICES in PrimaryArmorSceneComponent
const int HIGHLIGHT_MODE_CLASSIC = 0;
const int HIGHLIGHT_MODE_CONTRAST = 1;
const int HIGHLIGHT_MODE_ADVANCED = 2;

float getDistance(vec2 coord, float depth) {
  vec4 clipPos = vec4(coord * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 eyePos = inverseProjectionMatrix * clipPos;
  return length(eyePos.xyz / eyePos.w);
}

vec3 getPenetrationColor(bool isThreeCalibersRule, bool couldHaveRicochet) {
  if (highlightMode == HIGHLIGHT_MODE_ADVANCED && couldHaveRicochet) {
    return vec3(0.0, 1.0, isThreeCalibersRule ? 1.0 : 0.0);
  }

  return vec3(0.0, 1.0, 0.0);
}

void main() {
  #include <clipping_planes_fragment>

  float thickness = vThickness * thicknessCoefficient;

  vec2 screenCoord = gl_FragCoord.xy / resolution;
  vec4 spacedArmorData = texture2D(spacedArmorBuffer, screenCoord);
  float spacedThickness = spacedArmorData.r * armorBufferScale.r;
  float spacedMoment1 = spacedArmorData.g * armorBufferScale.g;
  float spacedMoment2 = spacedArmorData.b * armorBufferScale.b;
  bool spacedRicochet = spacedArmorData.a >= ricochetUnit - 0.5 * layerUnit;
  float layerCount = floor((spacedArmorData.a - (spacedRicochet ? ricochetUnit : 0.0)) / layerUnit + 0.5);
  bool isUnderSpacedArmor = spacedArmorData.a > 0.5 * layerUnit;

  float viewDistance = length(vViewPosition);
  float angle = acos(clamp(dot(normalize(vNormal), -vViewPosition) / viewDistance, -1.0, 1.0));

  bool threeCalibersRule = caliber > thickness * 3.0 || isUnderSpacedArmor;
  bool couldHaveRicochet = angle >= ricochet;
  float penetrationChance = -1.0;
  float splashChance = 0.0;
  bool didRicochet = false;

  if (spacedRicochet) {
    penetrationChance = 0.0;
    didRicochet = true;
  } else if (!threeCalibersRule && couldHaveRicochet) {
    penetrationChance = 0.0;
    didRicochet = true;
  } else {
    float thicknessRatio = thickness > 0.0 ? caliber / thickness : 0.0;
    bool twoCalibersRule = thicknessRatio > 2.0;
    float finalNorm = twoCalibersRule ? ((1.4 * normalization * caliber) / (2.0 * thickness)) : normalization;
    float finalThickness = thickness / cos(max(0.0, angle - finalNorm));

    // the penetration roll that just gets through, as a share of the shell's
    // own penetration: the roll scales it before any armor takes its share
    float requiredRoll = (finalThickness + spacedThickness) / penetration;

    if (isUnderSpacedArmor && isExplosive) {
      float firstDistance = getDistance(screenCoord, texture2D(firstSurfaceDepth, screenCoord).r);
      float gap = max(0.0, viewDistance - firstDistance);

      if (canSplash) {
        float finalDamage = 0.5 * damage * (1.0 - gap / explosionRadius) - EXPLOSION_DAMAGE_FACTOR * (finalThickness + spacedThickness);
        splashChance = step(0.0, finalDamage);
        penetrationChance = 0.0;
      } else {
        // The layers come summed, not in order, so the gaps between them are
        // taken as equal, which is exact with one layer. Each layer's own loss
        // over the gaps behind it is an exponential fitted to that, expanded
        // to second order in the moments.
        float gapLoss = HEAT_DISTANCE_LOSS * gap / max(layerCount, 1.0);

        if (gapLoss >= 1.0) {
          requiredRoll = UNREACHABLE_ROLL;
        } else {
          float jetFactor = pow(1.0 - gapLoss, max(layerCount, 1.0));
          float decay = gap > 0.0 ? -log(jetFactor) / gap : HEAT_DISTANCE_LOSS;
          float spacedLoss = jetFactor * (spacedThickness + decay * spacedMoment1 + 0.5 * decay * decay * spacedMoment2);

          requiredRoll = (finalThickness + spacedLoss) / (penetration * jetFactor);
        }
      }
    }

    if (penetrationChance < 0.0) {
      penetrationChance = clamp((1.0 + RANDOMIZATION_FACTOR - requiredRoll) / (2.0 * RANDOMIZATION_FACTOR), 0.0, 1.0);

      if (canSplash) {
        float splashDamage = 0.5 * damage - EXPLOSION_DAMAGE_FACTOR * finalThickness;
        splashChance = step(0.0, splashDamage);
      }
    }
  }

  float alpha = opaque ? 1.0 : 0.5;
  vec3 baseColor = vec3(1.0, splashChance * GREEN_VALUE, 0.0);

  if (highlightMode == HIGHLIGHT_MODE_ADVANCED && didRicochet) {
    baseColor = vec3(1.0, baseColor.g, 1.0);
  }

  if (highlightMode != HIGHLIGHT_MODE_CLASSIC) {
    float falling = -penetrationChance * penetrationChance + 1.0;
    float gaining = -(penetrationChance - 1.0) * (penetrationChance - 1.0) + 1.0;
    vec3 penColor = getPenetrationColor(threeCalibersRule, couldHaveRicochet);
    gl_FragColor = vec4(falling * baseColor + gaining * penColor, alpha);

    if (inverted) {
      gl_FragColor.rg = gl_FragColor.gr;
    }
  } else {
    float shown = inverted ? penetrationChance : 1.0 - penetrationChance;
    gl_FragColor = vec4(baseColor, shown * alpha);
  }

  gl_FragColor.a *= opacity;
}