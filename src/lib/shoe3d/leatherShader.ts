import * as THREE from 'three';
import type { ThreadUniforms } from './thread';

/**
 * How the leather photo colours the material (material.color is the leather's colour):
 * - "grain":   smooth leathers (Vitello, Nappa): only the photo's brightness around its average modulates the
 *              colour, so Nero, Bordeaux … keep their exact tone.
 * - "relief":  napped leathers (Velour, Nubuk, Hirsch): the photo's light and dark at full strength.
 * - "pattern": printed / woven materials (Kroko, Python, Mesh): colour × photo, like the swatch.
 */
export type TextureMode = 'grain' | 'relief' | 'pattern';

/** Tiles per scene unit and per `repeat`. Every shoe is 2.2 units long, so 1 unit ≈ 12.7 cm. */
const TILE_DENSITY = 1.4;

/** How much of the baked shade is shown (the full one makes hollows darker than on a photo). */
const AO_STRENGTH = 0.45;

const MAP_FRAGMENT: Record<TextureMode, string> = {
  grain: `
	float grainLum = dot( sampledDiffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
	// the 1x1 mip level is the photo's average: around it, the leather is on average exactly its colour
	float grainAvg = dot( textureLod( map, vec2( 0.5 ), 16.0 ).rgb, vec3( 0.299, 0.587, 0.114 ) );
	diffuseColor.rgb *= 1.0 + 0.28 * uTextureContrast * ( grainLum - grainAvg );`,
  pattern: `
	diffuseColor.rgb *= sampledDiffuseColor.rgb;`,
  relief: `
	float avgLum = max( dot( textureLod( map, vec2( 0.5 ), 16.0 ).rgb, vec3( 0.299, 0.587, 0.114 ) ), 0.02 );
	float texLum = dot( sampledDiffuseColor.rgb, vec3( 0.299, 0.587, 0.114 ) );
	diffuseColor.rgb *= clamp( pow( texLum / avgLum, uTextureContrast ), 0.15, 2.2 );`,
};

type ShaderPatch = (shader: THREE.WebGLProgramParametersWithUniforms) => void;

// ---------------------------------------------------------------------------
// Baked ambient occlusion (vertex attribute `_ao` in the model file)
// ---------------------------------------------------------------------------

const AO_MAP_VALUE =
  'float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;';
const AO_DIFFUSE = 'reflectedLight.indirectDiffuse *= ambientOcclusion;';

/** three's own aoMap code, reading the vertices' shade instead of a map. Null: chunk of another three version. */
const AO_FRAGMENT = (() => {
  const chunk = THREE.ShaderChunk.aomap_fragment;
  if (!chunk.trimStart().startsWith('#ifdef USE_AOMAP') || !chunk.includes(AO_MAP_VALUE) || !chunk.includes(AO_DIFFUSE)) {
    return null;
  }
  return chunk
    .replace('#ifdef USE_AOMAP', '#if 1')
    .replace(AO_MAP_VALUE, `float ambientOcclusion = mix( 1.0, vShoeAo, ${AO_STRENGTH.toFixed(2)} );`)
    .replace(AO_DIFFUSE, 'reflectedLight.indirectDiffuse *= shoeMultiBounce( ambientOcclusion, material.diffuseColor );');
})();

const patchAo: ShaderPatch = (shader) => {
  if (!AO_FRAGMENT) return;
  shader.vertexShader = shader.vertexShader
    .replace('#include <color_pars_vertex>', '#include <color_pars_vertex>\nattribute float _ao;\nvarying float vShoeAo;')
    .replace('#include <color_vertex>', '#include <color_vertex>\nvShoeAo = _ao;');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <aomap_pars_fragment>',
      `varying float vShoeAo;
	// Light bounces around inside a hollow, the more the lighter its surface (Jimenez et al. 2016). By the
	// albedo's brightness, not per channel: per channel every hollow turned more saturated than its leather.
	float shoeMultiBounce( const in float visibility, const in vec3 albedo ) {
		float l = dot( albedo, vec3( 0.2126, 0.7152, 0.0722 ) );
		float a = 2.0404 * l - 0.3324;
		float b = - 4.7951 * l + 0.6417;
		float c = 2.7552 * l + 0.6903;
		return max( visibility, ( ( visibility * a + b ) * visibility + c ) * visibility );
	}`
    )
    .replace('#include <aomap_fragment>', AO_FRAGMENT);
};

// ---------------------------------------------------------------------------
// Thread of the seams
// ---------------------------------------------------------------------------

const patchThread =
  (thread: ThreadUniforms): ShaderPatch =>
  (shader) => {
    Object.assign(shader.uniforms, thread);
    shader.vertexShader = shader.vertexShader
      .replace('#include <uv_pars_vertex>', '#include <uv_pars_vertex>\nvarying vec2 vThreadUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvThreadUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <uv_pars_fragment>',
        `#include <uv_pars_fragment>
	varying vec2 vThreadUv;
	uniform sampler2D uThreadMap;
	uniform vec3 uThread;
	uniform float uThreadOn;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
	diffuseColor.rgb = mix( diffuseColor.rgb, uThread, uThreadOn * texture2D( uThreadMap, vThreadUv ).r );`
      );
  };

// ---------------------------------------------------------------------------
// Leather photo projected from three sides (triplanar)
// ---------------------------------------------------------------------------

export interface LeatherProjection {
  mode: TextureMode;
  /** The leather's `repeat`. */
  repeat: number;
  /** How strongly the photo's light and dark show ("grain" and "relief"; 1 = as photographed). */
  contrast: number;
  /** The bump map is a height map with a real depth (Kroko scales), not a grain. */
  deepRelief: boolean;
  /**
   * From the world to where the shoe stands as delivered. The photo is read there, so the pattern stays on
   * the leather when other sole heights turn the shoe. Read every frame: the object may change later.
   */
  rest: THREE.Matrix4;
}

/**
 * The model's own texture coordinates are cut into many small islands, so a grain laid with them shows seams
 * and turns from piece to piece. Projected in the shoe's space it runs on over every part at the same size.
 */
const patchProjection =
  ({ mode, repeat, contrast, deepRelief, rest }: LeatherProjection): ShaderPatch =>
  (shader) => {
    // patterns blend the three projections more sharply, so Kroko scales do not ghost on curves
    const sharpness = mode === 'grain' ? '4.0' : '8.0';
    // patterns tile mirrored: half a tile moves the mirror line away from the middle of the toe
    const offset = mode === 'grain' ? '0.0' : '0.5';
    const reliefDepth = deepRelief
      ? `
		// height per pixel -> height per scene unit, faded out where the relief is under a few pixels
		dHdxy /= max( vec2( length( dFdx( shoePos ) ), length( dFdy( shoePos ) ) ), vec2( 1e-6 ) );
		float tilePerPixel = length( fwidth( shoePos ) ) * uTileScale;
		dHdxy *= 1.0 - smoothstep( 1.0 / 70.0, 1.0 / 28.0, tilePerPixel );`
      : '';

    shader.uniforms.uTileScale = { value: repeat * TILE_DENSITY };
    shader.uniforms.uTextureContrast = { value: contrast };
    shader.uniforms.uShoeRest = { value: rest };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShoePos;\nvarying vec3 vShoeNorm;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vShoePos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
vShoeNorm = normalize( mat3( modelMatrix ) * objectNormal );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vShoePos;
varying vec3 vShoeNorm;
uniform float uTileScale;
uniform float uTextureContrast;
uniform mat4 uShoeRest;
vec3 shoePos;
vec3 shoeViewPos;
vec3 shoeRestPos;
vec3 shoeWeights;

const float TILE_OFFSET = ${offset};

vec4 sampleLeather( sampler2D tex ) {
	vec3 p = shoeRestPos * uTileScale + TILE_OFFSET;
	return texture2D( tex, p.zy ) * shoeWeights.x + texture2D( tex, p.xz ) * shoeWeights.y + texture2D( tex, p.xy ) * shoeWeights.z;
}`
      )
      .replace(
        'void main() {',
        `void main() {
	shoePos = vShoePos;
	shoeViewPos = - vViewPosition;
	shoeRestPos = ( uShoeRest * vec4( shoePos, 1.0 ) ).xyz;
	shoeWeights = pow( abs( normalize( mat3( uShoeRest ) * vShoeNorm ) ), vec3( ${sharpness} ) );
	shoeWeights /= max( 0.0001, shoeWeights.x + shoeWeights.y + shoeWeights.z );`
      )
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
	vec4 sampledDiffuseColor = sampleLeather( map );${MAP_FRAGMENT[mode]}
#endif`
      )
      .replace(
        '#include <bumpmap_pars_fragment>',
        `#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		float H = bumpScale * sampleLeather( bumpMap ).r;
		vec2 dHdxy = vec2( dFdx( H ), dFdy( H ) );${reliefDepth}
		return dHdxy;
	}
	vec3 flatStep( vec3 step, vec3 n ) {
		vec3 t = step - dot( step, n ) * n;
		float l = length( t );
		return l > 1e-4 * length( step ) ? t / l : normalize( step );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = flatStep( dFdx( shoeViewPos ), surf_norm );
		vec3 vSigmaY = flatStep( dFdy( shoeViewPos ), surf_norm );
		vec3 R1 = cross( vSigmaY, surf_norm );
		vec3 R2 = cross( surf_norm, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`
      )
      // a lacquer lies on the leather, so it follows the relief (three keeps it flat by default)
      .replace(
        '#include <clearcoat_normal_fragment_begin>',
        `#include <clearcoat_normal_fragment_begin>
#ifdef USE_CLEARCOAT
	clearcoatNormal = normal;
#endif`
      );
  };

/** Gives a material of the shoe its baked shade, the thread of its seams and, with `projection`, a leather photo laid over the shoe. */
export function installShoeShader(material: THREE.Material, thread?: ThreadUniforms, projection?: LeatherProjection) {
  const key = `${projection ? `${projection.mode}${projection.deepRelief ? '-deep' : ''}` : 'own'}${thread ? '-sewn' : ''}`;
  const patches = [patchAo, ...(thread ? [patchThread(thread)] : []), ...(projection ? [patchProjection(projection)] : [])];
  // one program per kind of leather: colour, scale and contrast are uniforms
  material.customProgramCacheKey = () => `shoe-${key}`;
  material.onBeforeCompile = (shader) => patches.forEach((patch) => patch(shader));
}
