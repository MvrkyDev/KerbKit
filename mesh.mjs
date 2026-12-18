import { deflateSync } from 'node:zlib';
export function build({
  points,
  width,
  stripe
}) {
  if (!Array.isArray(points) || points.length < 2 || points.length > 150 || !points.every(p => Array.isArray(p) && p.length === 2 && p.every(x => Number.isFinite(x) && Math.abs(x) <= 10000))) throw Error('Use 2 to 150 X, Z pairs between −10000 and 10000.');
  if (!Number.isFinite(width) || width < 2 || width > 100 || !Number.isFinite(stripe) || stripe < 1 || stripe > 30) throw Error('Choose a width from 2 to 100 and a stripe length from 1 to 30.');
  const source = {
    rails: [],
    kerbs: []
  };
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1];
    const dx = points[i][0] - x,
      dz = points[i][1] - z,
      d = Math.hypot(dx, dz);
    if (d < .1) throw Error('Move neighbouring points at least 0.1 units apart.');
    length += d;
    if (length > 2000) throw Error('Try a shorter section, up to 2000 units.');
    const u = dx / d,
      v = dz / d,
      count = Math.ceil(d / stripe);
    function box(offset, t, y, w, h, l, color) {
      return [x + u * t - v * offset, y, z + v * t + u * offset, u, 0, -v, 0, 1, 0, v, 0, u, w, h, l, color];
    }
    for (const side of [-1, 1]) {
      source.rails.push(box(side * (width / 2 + 1.4), d / 2, 1.1, d, .6, .18));
      for (let j = 0; j < count; j++) source.kerbs.push(box(side * (width / 2 + .5), d * (j + .5) / count, .08, d / count, .16, 1, j % 2 ? 'ffffff' : 'ff0000'));
    }
  }
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const area = p => p.reduce((s, a, i) => {
    let b = p[(i + 1) % p.length];
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function clean(p) {
    let q = [];
    for (let a of p) if (!q.length || dist(a, q.at(-1)) > 1e-8) q.push(a);
    if (q.length > 1 && dist(q[0], q.at(-1)) < 1e-8) q.pop();
    return q.length >= 3 && Math.abs(area(q)) > 1e-9 ? q : [];
  }
  function clip(p, a, b, inside = true) {
    let out = [];
    if (!p.length) return out;
    for (let i = 0; i < p.length; i++) {
      let v = p[i],
        w = p[(i + 1) % p.length],
        dv = cross(a, b, v) * (inside ? 1 : -1),
        dw = cross(a, b, w) * (inside ? 1 : -1),
        iv = dv >= -1e-10,
        iw = dw >= -1e-10;
      if (iv) out.push(v);
      if (iv !== iw) {
        let t = dv / (dv - dw);
        out.push([v[0] + t * (w[0] - v[0]), v[1] + t * (w[1] - v[1])]);
      }
    }
    return clean(out);
  }
  function subtract(p, q) {
    let rest = p,
      out = [];
    for (let i = 0; i < q.length && rest.length; i++) {
      let a = q[i],
        b = q[(i + 1) % q.length],
        outside = clip(rest, a, b, false);
      if (outside.length) out.push(outside);
      rest = clip(rest, a, b, true);
    }
    return out;
  }
  function transform(row, x, y, z) {
    return [row[0] + row[3] * x + row[4] * y + row[5] * z, row[1] + row[6] * x + row[7] * y + row[8] * z, row[2] + row[9] * x + row[10] * y + row[11] * z];
  }
  const vsub = (a, b) => a.map((x, i) => x - b[i]);
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => {
    let n = Math.hypot(...a);
    return a.map(x => x / n);
  };
  const groups = new Map();
  function group(kind, x, z) {
    let key = kind + '_' + Math.floor(x / 256) + '_' + Math.floor(z / 256);
    if (!groups.has(key)) groups.set(key, {
      key,
      kind,
      positions: [],
      normals: [],
      uv: [],
      triangles: 0
    });
    return groups.get(key);
  }
  function tri(g, a, b, c, color = 'ffffff', normal) {
    let n = normal || norm(vcross(vsub(b, a), vsub(c, a)));
    if (!n.every(Number.isFinite)) throw Error('Degenerate 3D face');
    for (let p of [a, b, c]) {
      g.positions.push(...p);
      g.normals.push(...n);
      g.uv.push(color === 'ff0000' ? .25 : .75, .5);
    }
    g.triangles++;
  }
  const corners = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    boxFaces = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]];
  for (let r of source.rails) {
    let g = group('Rail', r[0], r[2]);
    let vertices = corners.map(v => transform(r, v[0] * r[12] / 2, v[1] * r[13] / 2, v[2] * r[14] / 2));
    for (let f of boxFaces) tri(g, ...f.map(i => vertices[i]));
  }
  let rectangles = source.kerbs.map((r, id) => {
    let p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(v => {
      let q = transform(r, v[0] * r[12] / 2, 0, v[1] * r[14] / 2);
      return [q[0], q[2]];
    });
    if (area(p) < 0) p.reverse();
    let xs = p.map(v => v[0]),
      zs = p.map(v => v[1]);
    return {
      id,
      row: r,
      p,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
      color: r[15],
      edge: r[18]
    };
  });
  rectangles.sort((a, b) => a.color.localeCompare(b.color) || a.id - b.id);
  rectangles.forEach((r, i) => r.order = i);
  const spatial = new Map(),
    cell = 16;
  for (let r of rectangles) for (let x = Math.floor(r.minX / cell); x <= Math.floor(r.maxX / cell); x++) for (let z = Math.floor(r.minZ / cell); z <= Math.floor(r.maxZ / cell); z++) {
    let key = x + ',' + z;
    if (!spatial.has(key)) spatial.set(key, []);
    spatial.get(key).push(r);
  }
  function neighbors(r) {
    let set = new Set();
    for (let x = Math.floor(r.minX / cell); x <= Math.floor(r.maxX / cell); x++) for (let z = Math.floor(r.minZ / cell); z <= Math.floor(r.maxZ / cell); z++) for (let q of spatial.get(x + ',' + z) || []) if (q.id !== r.id && q.maxX >= r.minX - 1e-6 && q.minX <= r.maxX + 1e-6 && q.maxZ >= r.minZ - 1e-6 && q.minZ <= r.maxZ + 1e-6) set.add(q);
    return [...set].sort((a, b) => a.order - b.order);
  }
  const tops = rectangles.map(r => r.row[1] + r.row[13] / 2),
    bottoms = rectangles.map(r => r.row[1] - r.row[13] / 2),
    top = Math.max(...tops),
    bottom = Math.min(...bottoms);
  const contains = (r, p, eps = 1e-9) => r.p.every((a, i) => cross(a, r.p[(i + 1) % 4], p) >= -eps);
  let pieces = 0,
    paintedArea = 0,
    sourceArea = 0,
    wallCount = 0,
    discardedArea = 0;
  const visible = [];
  for (let r of rectangles) {
    let list = neighbors(r),
      fragments = [r.p];
    sourceArea += area(r.p);
    for (let q of list) if (q.order < r.order) {
      let next = [];
      for (let p of fragments) next.push(...subtract(p, q.p));
      fragments = next;
      if (!fragments.length) break;
    }
    for (let p of fragments) {
      let a = area(p);
      if (a <= 1e-8) {
        discardedArea += a;
        continue;
      }
      pieces++;
      paintedArea += a;
      visible.push({
        r,
        p
      });
      let center = p.reduce((s, v) => [s[0] + v[0] / p.length, s[1] + v[1] / p.length], [0, 0]),
        g = group('Kerb', ...center);
      for (let i = 1; i < p.length - 1; i++) {
        tri(g, [p[0][0], top, p[0][1]], [p[i + 1][0], top, p[i + 1][1]], [p[i][0], top, p[i][1]], r.color, [0, 1, 0]);
        tri(g, [p[0][0], bottom, p[0][1]], [p[i][0], bottom, p[i][1]], [p[i + 1][0], bottom, p[i + 1][1]], r.color, [0, -1, 0]);
      }
    }
  }
  function edgeParameters(a, b, c, d) {
    let ab = [b[0] - a[0], b[1] - a[1]],
      cd = [d[0] - c[0], d[1] - c[1]],
      den = ab[0] * cd[1] - ab[1] * cd[0],
      ca = [c[0] - a[0], c[1] - a[1]];
    if (Math.abs(den) < 1e-12) {
      if (Math.abs(cross(a, b, c)) > 1e-7) return [];
      let dd = ab[0] ** 2 + ab[1] ** 2;
      return [c, d].map(v => ((v[0] - a[0]) * ab[0] + (v[1] - a[1]) * ab[1]) / dd).filter(t => t > 1e-9 && t < 1 - 1e-9);
    }
    let t = (ca[0] * cd[1] - ca[1] * cd[0]) / den,
      u = (ca[0] * ab[1] - ca[1] * ab[0]) / den;
    return t > 1e-9 && t < 1 - 1e-9 && u >= -1e-9 && u <= 1 + 1e-9 ? [t] : [];
  }
  const walls = new Set();
  for (let r of rectangles) {
    let near = neighbors(r);
    for (let i = 0; i < 4; i++) {
      let a = r.p[i],
        b = r.p[(i + 1) % 4],
        ts = [0, 1];
      for (let q of near) for (let j = 0; j < 4; j++) ts.push(...edgeParameters(a, b, q.p[j], q.p[(j + 1) % 4]));
      ts.sort((a, b) => a - b);
      ts = ts.filter((v, i) => i === 0 || v - ts[i - 1] > 1e-8);
      let len = dist(a, b),
        out = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
      for (let j = 0; j < ts.length - 1; j++) {
        let t0 = ts[j],
          t1 = ts[j + 1];
        if ((t1 - t0) * len < 1e-7) continue;
        let t = (t0 + t1) / 2,
          mid = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])],
          outside = [mid[0] + out[0] * 1e-6, mid[1] + out[1] * 1e-6];
        if (near.some(q => contains(q, outside, 1e-10))) continue;
        let p = [a[0] + t0 * (b[0] - a[0]), a[1] + t0 * (b[1] - a[1])],
          q = [a[0] + t1 * (b[0] - a[0]), a[1] + t1 * (b[1] - a[1])],
          key = [p, q].map(v => v.map(x => Math.round(x * 1e6)).join(',')).sort().join('/');
        if (walls.has(key)) continue;
        walls.add(key);
        let inside = [mid[0] - out[0] * 1e-6, mid[1] - out[1] * 1e-6],
          owner = [r, ...near].filter(v => contains(v, inside, 1e-10)).sort((a, b) => a.order - b.order)[0] || r,
          g = group('Kerb', ...mid),
          n = [out[0], 0, out[1]];
        tri(g, [p[0], bottom, p[1]], [p[0], top, p[1]], [q[0], top, q[1]], owner.color, n);
        tri(g, [p[0], bottom, p[1]], [q[0], top, q[1]], [q[0], bottom, q[1]], owner.color, n);
        wallCount++;
      }
    }
  }
  // Independent containment/paint-coverage checks at each source centre, corner, and deterministic interior samples.
  let samples = 0,
    uncovered = 0,
    doublePaint = 0;
  const failureSamples = [];
  const coverageGrid = new Map();
  for (let v of visible) {
    let xs = v.p.map(p => p[0]),
      zs = v.p.map(p => p[1]);
    for (let x = Math.floor(Math.min(...xs) / cell); x <= Math.floor(Math.max(...xs) / cell); x++) for (let z = Math.floor(Math.min(...zs) / cell); z <= Math.floor(Math.max(...zs) / cell); z++) {
      let k = x + ',' + z;
      if (!coverageGrid.has(k)) coverageGrid.set(k, []);
      coverageGrid.get(k).push(v);
    }
  }
  for (let r of rectangles) for (let k = 0; k < 9; k++) {
    let u = (k * 37 + 13) % 101 / 101 * .96 - .48,
      v = (k * 61 + 29) % 103 / 103 * .96 - .48;
    let point = transform(r.row, u * r.row[12], 0, v * r.row[14]),
      p = [point[0], point[2]],
      list = coverageGrid.get(Math.floor(p[0] / cell) + ',' + Math.floor(p[1] / cell)) || [],
      count = list.filter(v => v.p.every((a, i) => cross(a, v.p[(i + 1) % v.p.length], p) > -1e-8)).length;
    samples++;
    if (count === 0) {
      uncovered++;
      if (failureSamples.length < 10) failureSamples.push(p);
    }
    if (count > 1) doublePaint++;
  }
  if (uncovered || doublePaint) throw Error(JSON.stringify({
    uncovered,
    doublePaint,
    samples,
    failureSamples
  }));
  const crcTable = Array.from({
    length: 256
  }, (_, i) => {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
    return c >>> 0;
  });
  function pngChunk(type, data) {
    let t = Buffer.from(type),
      crc = 0xffffffff;
    for (let b of Buffer.concat([t, data])) crc = crcTable[(crc ^ b) & 255] ^ crc >>> 8;
    let out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length);
    t.copy(out, 4);
    data.copy(out, 8);
    out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, out.length - 4);
    return out;
  }
  let ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(8);
  ihdr.writeUInt32BE(4, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  let pixels = Buffer.alloc(4 * (1 + 8 * 3));
  for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
    let offset = y * 25 + 1 + x * 3;
    pixels[offset] = 255;
    pixels[offset + 1] = pixels[offset + 2] = x < 4 ? 0 : 255;
  }
  let png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(pixels)), pngChunk('IEND', Buffer.alloc(0))]);
  const meshes = [];
  let railNo = 0,
    kerbNo = 0;
  for (let g of [...groups.values()].sort((a, b) => a.key.localeCompare(b.key))) {
    for (let start = 0; start < g.triangles; start += 15000) {
      let end = Math.min(start + 15000, g.triangles),
        p = g.positions.slice(start * 9, end * 9),
        n = g.normals.slice(start * 9, end * 9),
        uv = g.uv.slice(start * 6, end * 6),
        lo = [Infinity, Infinity, Infinity],
        hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.length; i++) {
        let j = i % 3;
        lo[j] = Math.min(lo[j], p[i]);
        hi[j] = Math.max(hi[j], p[i]);
      }
      let center = lo.map((x, i) => (x + hi[i]) / 2),
        local = p.map((x, i) => x - center[i % 3]),
        name = g.kind === 'Rail' ? 'Rail_' + String(++railNo).padStart(3, '0') : 'Kerb_' + String(++kerbNo).padStart(3, '0');
      meshes.push({
        name,
        kind: g.kind,
        positions: local,
        normals: n,
        uv,
        center,
        size: lo.map((x, i) => hi[i] - x),
        triangles: end - start,
        sourceGroup: g.key
      });
    }
  }
  function glb(list) {
    let blocks = [],
      offset = 0,
      j = {
        asset: {
          version: '2.0',
          generator: 'KerbKit'
        },
        scene: 0,
        scenes: [{
          nodes: []
        }],
        nodes: [],
        meshes: [],
        materials: [{
          name: 'Metal Rails',
          pbrMetallicRoughness: {
            baseColorFactor: [91 / 255, 93 / 255, 105 / 255, 1],
            metallicFactor: .7,
            roughnessFactor: .7
          }
        }, {
          name: 'Red White Kerbs',
          pbrMetallicRoughness: {
            baseColorTexture: {
              index: 0
            },
            metallicFactor: 0,
            roughnessFactor: 1
          }
        }],
        textures: [{
          sampler: 0,
          source: 0
        }],
        samplers: [{
          magFilter: 9728,
          minFilter: 9728,
          wrapS: 33071,
          wrapT: 33071
        }],
        images: [],
        buffers: [{}],
        bufferViews: [],
        accessors: []
      };
    function block(data, target) {
      let pad = (4 - offset % 4) % 4;
      if (pad) {
        blocks.push(Buffer.alloc(pad));
        offset += pad;
      }
      let id = j.bufferViews.length;
      j.bufferViews.push({
        buffer: 0,
        byteOffset: offset,
        byteLength: data.length,
        ...(target ? {
          target
        } : {})
      });
      blocks.push(data);
      offset += data.length;
      return id;
    }
    function accessor(values, width, type) {
      let b = Buffer.alloc(values.length * 4);
      values.forEach((v, i) => b.writeFloatLE(v, i * 4));
      let view = block(b, 34962),
        id = j.accessors.length,
        a = {
          bufferView: view,
          componentType: 5126,
          count: values.length / width,
          type
        };
      if (type === 'VEC3') {
        a.min = Array.from({
          length: 3
        }, (_, k) => Math.min(...Array.from({
          length: values.length / 3
        }, (_, i) => values[i * 3 + k])));
        a.max = Array.from({
          length: 3
        }, (_, k) => Math.max(...Array.from({
          length: values.length / 3
        }, (_, i) => values[i * 3 + k])));
      }
      j.accessors.push(a);
      return id;
    }
    for (let m of list) {
      const lookup = new Map(),
        positions = [],
        normals = [],
        uv = [],
        indices = [];
      for (let i = 0; i < m.positions.length / 3; i++) {
        const p = m.positions.slice(3 * i, 3 * i + 3),
          n = m.normals.slice(3 * i, 3 * i + 3),
          t = m.uv.slice(2 * i, 2 * i + 2);
        const key = [...p, ...n, ...t].join(',');
        if (!lookup.has(key)) {
          lookup.set(key, lookup.size);
          positions.push(...p);
          normals.push(...n);
          uv.push(...t);
        }
        indices.push(lookup.get(key));
      }
      const ib = Buffer.alloc(indices.length * 2);
      indices.forEach((id, i) => ib.writeUInt16LE(id, i * 2));
      const index = j.accessors.length;
      j.accessors.push({
        bufferView: block(ib, 34963),
        componentType: 5123,
        count: indices.length,
        type: 'SCALAR'
      });
      let attributes = {
        POSITION: accessor(positions, 3, 'VEC3'),
        NORMAL: accessor(normals, 3, 'VEC3')
      };
      if (m.kind === 'Kerb') attributes.TEXCOORD_0 = accessor(uv, 2, 'VEC2');
      let mesh = j.meshes.length;
      j.meshes.push({
        name: m.name,
        primitives: [{
          indices: index,
          attributes,
          material: m.kind === 'Rail' ? 0 : 1,
          mode: 4
        }]
      });
      let node = j.nodes.length;
      j.nodes.push({
        name: m.name,
        mesh,
        translation: m.center
      });
      j.scenes[0].nodes.push(node);
    }
    j.images.push({
      bufferView: block(png),
      mimeType: 'image/png',
      name: 'KerbAtlas'
    });
    j.buffers[0].byteLength = offset;
    let json = Buffer.from(JSON.stringify(j));
    json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
    let bin = Buffer.concat(blocks);
    bin = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]);
    let header = Buffer.alloc(12),
      jh = Buffer.alloc(8),
      bh = Buffer.alloc(8);
    header.write('glTF');
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
    jh.writeUInt32LE(json.length);
    jh.writeUInt32LE(0x4e4f534a, 4);
    bh.writeUInt32LE(bin.length);
    bh.writeUInt32LE(0x004e4942, 4);
    return Buffer.concat([header, jh, json, bh, bin]);
  }
  return {
    glb: glb(meshes).toString('base64'),
    triangles: meshes.reduce((sum, m) => sum + m.triangles, 0),
    meshes: meshes.length
  };
}
