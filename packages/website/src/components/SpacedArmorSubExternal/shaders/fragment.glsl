varying vec3 vViewPosition;

uniform float thickness;

uniform vec2 resolution;
uniform mat4 inverseProjectionMatrix;
uniform highp sampler2D firstSurfaceDepth;
uniform vec3 armorBufferScale;
uniform float layerUnit;

#include <clipping_planes_pars_fragment>

float getDistance(vec2 coord, float depth) {
  vec4 clipPos = vec4(coord * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 eyePos = inverseProjectionMatrix * clipPos;
  return length(eyePos.xyz / eyePos.w);
}

void main() {
  #include <clipping_planes_fragment>

  vec2 screenCoord = gl_FragCoord.xy / resolution;
  float firstDistance = getDistance(
    screenCoord,
    texture2D(firstSurfaceDepth, screenCoord).r
  );
  float behindFirst = max(0.0, length(vViewPosition) - firstDistance);

  gl_FragColor = vec4(
    vec3(
      thickness,
      thickness * behindFirst,
      thickness * behindFirst * behindFirst
    ) / armorBufferScale,
    layerUnit
  );
}
