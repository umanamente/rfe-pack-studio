import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert, expand, programs } from '../library/build/shaders.mjs';

const shader = files => name => files[name];

test('includes keep the original file and line for errors', () => {
  const { text, sources } = expand('a.frag.glsl', shader({ 'a.frag.glsl': 'one\n#include "b.glsl"\nthree', 'b.glsl': 'two' }));
  assert.equal(text, 'one\n#line 1 1\ntwo\n#line 3 0\nthree');
  assert.deepEqual(sources, ['a.frag.glsl', 'b.glsl']);
  assert.throws(() => expand('a.glsl', shader({ 'a.glsl': '#include "a.glsl"' })), /cycle/);
  assert.throws(() => expand('a.glsl', shader({ 'a.glsl': '#include "no.glsl"' })), /not found/);
});

test('bindings, instances and numbers become GLSL ES 3.00', () => {
  const source = `#version 450
layout(std430,set=2,binding=2) readonly buffer _Data { vec4 info[]; };
layout(set=2,binding=0) uniform MaterialUniforms { float _Speed; // @default = 2.0
} u;
layout(set=2,binding=1) uniform sampler2D _MainTex;
layout(location=0) in vec3 inPosition; // @vertex Position required
layout(location=1) flat out float tier;
void main() { float a[2] = float[2](1, 2); gl_Position = info[gl_InstanceIndex]; }`;
  const { code, interfaces, stage } = convert('x.vert.glsl', shader({ 'x.vert.glsl': source }));
  assert.equal(stage, 'vertex');
  assert.match(code, /^#version 300 es\n/);
  assert.match(code, /layout\(std140\) uniform _Data \{ vec4 info\[960\]; \}/);
  assert.match(code, /\nuniform sampler2D _MainTex;/);
  assert.match(code, /layout\(location=0\) in vec3 inPosition;/);
  assert.match(code, /\nflat out float tier;/);
  assert.match(code, /float\[2\]\(1\.0, 2\.0\)/);
  assert.match(code, /info\[gl_InstanceID\]/);
  assert.deepEqual(interfaces.blocks[1].fields, [{ type: 'float', name: '_Speed', default: '2.0' }]);
  assert.deepEqual(interfaces.attributes, [{ location: 0, type: 'vec3', name: 'inPosition', semantic: 'Position' }]);
});

test('unsupported storage images are refused, comments are not', () => {
  assert.throws(() => convert('x.frag.glsl', shader({ 'x.frag.glsl': '#version 450\nvoid main(){ imageStore(a,b,c); }' })), /imageStore/);
  convert('x.frag.glsl', shader({ 'x.frag.glsl': '#version 450\n// shared by both\nvoid main(){}' }));
});

test('a program without a vertex stage uses the engine stage', () => {
  const [program] = programs('<Defs><ShaderDef><defName>A</defName><shaderProgram><fragmentShaderFileName>A.frag.glsl</fragmentShaderFileName><transparent>true</transparent></shaderProgram></ShaderDef></Defs>', 'a.xml');
  assert.deepEqual(program, { defName: 'A', vertex: null, fragment: 'A.frag.glsl', state: { transparent: 'true' }, file: 'a.xml' });
});
