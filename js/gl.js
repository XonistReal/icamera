// Small WebGL2 helper. Every texture has row 0 at the TOP of the picture; uv (0,0) is top-left.
'use strict';
var IC = globalThis.IC || (globalThis.IC = { engines: {}, looks: [] });
IC.GL = function (canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('This browser has no WebGL 2.');
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
  const VS = '#version 300 es\nout vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;in vec2 uv;out vec4 o;\n';
  const vao = gl.createVertexArray(), cache = new Map(), pool = new Map();
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; };
  const g = {
    gl, maxSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    // fs: fragment source WITHOUT #version/precision/in/out lines. Has `in vec2 uv` and `out vec4 o`.
    program(fs) {
      let p = cache.get(fs); if (p) return p;
      const id = gl.createProgram(), f = sh(gl.FRAGMENT_SHADER, HEAD + fs);
      gl.attachShader(id, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(id, f); gl.linkProgram(id);
      if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('Shader: ' + (gl.getShaderInfoLog(f) || gl.getProgramInfoLog(id)));
      const u = {}, n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(id, i), k = a.name.replace('[0]', ''); u[k] = { type: a.type, size: a.size, loc: gl.getUniformLocation(id, a.name) }; }
      cache.set(fs, p = { id, u }); return p;
    },
    // Image from nothing. opt.float: 16-bit float RGBA. opt.nearest, opt.repeat.
    target(w, h, opt = {}) {
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      const tex = gl.createTexture(), fbo = gl.createFramebuffer(), fl = opt.nearest ? gl.NEAREST : gl.LINEAR, wr = opt.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, opt.float ? gl.RGBA16F : gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fl); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, fl);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fbo, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); } };
    },
    // Named scratch image, reused while the size stays the same. Prefix keys with your engine name.
    scratch(key, w, h, opt = {}) {
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      const k = `${w}x${h}${opt.float ? 'f' : ''}${opt.nearest ? 'n' : ''}${opt.repeat ? 'r' : ''}`; let t = pool.get(key);
      if (t && t.k === k) return t; if (t) t.free(); t = g.target(w, h, opt); t.k = k; pool.set(key, t); return t;
    },
    freeScratch(prefix = '') { for (const [k, t] of pool) if (k.startsWith(prefix)) { t.free(); pool.delete(k); } },
    // Lookup table from a Float32Array of RGBA rows (values kept to 16-bit float).
    table(w, h, data) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data);
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      return { tex: t, w, h, free() { gl.deleteTexture(t); } };
    },
    // Copy a canvas, video or ImageData into a reusable texture object (pass the previous one back in).
    upload(source, prev) {
      const w = source.videoWidth || source.width, h = source.videoHeight || source.height;
      const t = prev || { tex: gl.createTexture(), free() { gl.deleteTexture(this.tex); } }; t.w = w; t.h = h;
      gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
      return t;
    },
    // Run a fragment program over the whole of `to` (null = the canvas). Uniforms: numbers, arrays, or {tex} images.
    draw(fs, to, uniforms = {}) {
      const p = g.program(fs); gl.useProgram(p.id); gl.bindVertexArray(vao); let unit = 0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
      for (const k in uniforms) {
        const q = p.u[k], v = uniforms[k]; if (!q) continue;
        switch (q.type) {
          case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex); gl.uniform1i(q.loc, unit++); break;
          case gl.FLOAT: q.size > 1 ? gl.uniform1fv(q.loc, v) : gl.uniform1f(q.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(q.loc, v); break; case gl.FLOAT_VEC3: gl.uniform3fv(q.loc, v); break; case gl.FLOAT_VEC4: gl.uniform4fv(q.loc, v); break;
          case gl.FLOAT_MAT3: gl.uniformMatrix3fv(q.loc, true, v); break; // row-major arrays
          case gl.INT: case gl.BOOL: gl.uniform1i(q.loc, v); break; case gl.UNSIGNED_INT: gl.uniform1ui(q.loc, v); break; case gl.INT_VEC2: gl.uniform2iv(q.loc, v); break;
        }
      }
      gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  return g;
};
// Shared GLSL: paste at the top of a fragment source.
IC.GLSL = `
vec3 toLin(vec3 c){return mix(c/12.92,pow((max(c,0.)+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 toSrgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
uvec3 pcg3(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 rand3(ivec2 p,int s){return vec3(pcg3(uvec3(uint(p.x),uint(p.y),uint(s))))*(1./4294967296.);}
vec3 gauss3(ivec2 p,int s){vec3 a=max(rand3(p,s),1e-7),b=rand3(p,s^0x5bd1e995);return sqrt(-2.*log(a))*cos(6.2831853*b);}
`;
