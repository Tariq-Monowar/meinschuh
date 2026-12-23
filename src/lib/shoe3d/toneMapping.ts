import * as THREE from 'three';

/**
 * Tone mapping of the 3D shoe: Khronos PBR Neutral with a softer toe (from the 3D configurator).
 *
 * A leather has to look on the shoe like its swatch. ACES shifts hues and brightens mid tones; Neutral keeps
 * base colours and only compresses highlights, but takes 0.04 off every colour, which pushed near-blacks
 * (Nero, Testa di Moro) into pure black. Here the toe is gentler: f(x) = a·x + b·x² up to t, joined smoothly
 * to x − 0.04 above it.
 */
const TOE_SLOPE = 0.45;
const TOE_END = 0.08 / (1 - TOE_SLOPE);
const TOE_CURVE = (1 - TOE_SLOPE) / (2 * TOE_END);

const glsl = (n: number) => n.toFixed(6);

const SOFT_NEUTRAL = /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < ${glsl(TOE_END)}
		? x - ( ${glsl(TOE_SLOPE)} * x + ${glsl(TOE_CURVE)} * x * x )
		: 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
`;

const PLACEHOLDER = 'vec3 CustomToneMapping( vec3 color ) { return color; }';

/**
 * Installs the curve as three's CustomToneMapping and returns it. Other 3D views of the app are not touched:
 * only a renderer set to CustomToneMapping uses it.
 */
export function softNeutralToneMapping(): THREE.ToneMapping {
  const chunk = THREE.ShaderChunk.tonemapping_pars_fragment;
  if (chunk.includes(PLACEHOLDER)) {
    THREE.ShaderChunk.tonemapping_pars_fragment = chunk.replace(PLACEHOLDER, SOFT_NEUTRAL);
    return THREE.CustomToneMapping;
  }
  // installed before, or a three version with another chunk (plain Neutral is the closest)
  return chunk.includes('float offset = x < ') && chunk.includes('CustomToneMapping')
    ? THREE.CustomToneMapping
    : THREE.NeutralToneMapping;
}
