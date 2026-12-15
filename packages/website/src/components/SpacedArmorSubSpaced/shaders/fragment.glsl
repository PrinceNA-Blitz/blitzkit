varying vec3 vNormal;
varying vec3 vViewPosition;
varying float vThickness;

uniform float thicknessCoefficient;
uniform float caliber;
uniform float ricochet;
uniform float normalization;

uniform vec2 resolution;
uniform mat4 inverseProjectionMatrix;
uniform highp sampler2D firstSurfaceDepth;
uniform vec3 armorBufferScale;
uniform float layerUnit;
uniform float ricochetUnit;

// two plates this close are both the shot's first layer
const float FIRST_SURFACE_TOLERANCE = 0.005;

float getDistance(vec2 coord, float depth) {
  vec4 clipPos = vec4(coord * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 eyePos = inverseProjectionMatrix * clipPos;
  return length(eyePos.xyz / eyePos.w);
}

void main() {
  float thickness = vThickness * thicknessCoefficient;
  float viewDistance = length(vViewPosition);
  vec2 screenCoord = gl_FragCoord.xy / resolution;
  float firstDistance = getDistance(
    screenCoord,
    texture2D(firstSurfaceDepth, screenCoord).r
  );
  bool isFirstLayer = viewDistance <= firstDistance + FIRST_SURFACE_TOLERANCE;
  float angle = acos(clamp(dot(normalize(vNormal), -vViewPosition) / viewDistance, -1.0, 1.0));

  bool threeCalibersRule = caliber > thickness * 3.0 || !isFirstLayer;
  if (!threeCalibersRule && angle >= ricochet) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, ricochetUnit + layerUnit);
    return;
  }

  bool twoCalibersRule = caliber > thickness * 2.0 && thickness > 0.0;
  float finalNormalization = twoCalibersRule ? ((1.4 * normalization * caliber) / (2.0 * thickness)) : normalization;
  float finalThickness = thickness / cos(max(0.0, angle - finalNormalization));
  float behindFirst = max(0.0, viewDistance - firstDistance);

  gl_FragColor = vec4(
    vec3(
      finalThickness,
      finalThickness * behindFirst,
      finalThickness * behindFirst * behindFirst
    ) / armorBufferScale,
    layerUnit
  );
}
