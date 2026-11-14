varying vec3 vColor;
varying float vAlpha;
varying float vGlow;

void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  float core = smoothstep(0.5, 0.18, r);
  float halo = smoothstep(0.5, 0.0, r) * 0.55 * (0.4 + vGlow);
  gl_FragColor = vec4(vColor * (core + halo), (core * 0.9 + halo) * vAlpha);
}
