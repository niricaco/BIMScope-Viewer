// Generates tests/fixtures/red-box.glb: a 2 x 1 x 1 m box with a plain red material (own-generated, no third-party data).
import fs from 'node:fs';
const P = [[0,0,0],[2,0,0],[2,1,0],[0,1,0],[0,0,1],[2,0,1],[2,1,1],[0,1,1]];
const I = [0,2,1,0,3,2, 4,5,6,4,6,7, 0,1,5,0,5,4, 2,3,7,2,7,6, 1,2,6,1,6,5, 3,0,4,3,4,7];
const pos = Buffer.alloc(P.length * 12);
P.forEach((v, i) => v.forEach((c, k) => pos.writeFloatLE(c, i * 12 + k * 4)));
const idx = Buffer.alloc(I.length * 2);
I.forEach((v, i) => idx.writeUInt16LE(v, i * 2));
const bin = Buffer.concat([pos, idx, Buffer.alloc((4 - ((pos.length + idx.length) % 4)) % 4)]);
const json = {
  asset: { version: '2.0' },
  scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'RedBox' }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.8, 0.1, 0.1, 1] } }],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 8, type: 'VEC3', min: [0,0,0], max: [2,1,1] },
    { bufferView: 1, componentType: 5123, count: I.length, type: 'SCALAR' },
  ],
  bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pos.length }, { buffer: 0, byteOffset: pos.length, byteLength: idx.length }],
  buffers: [{ byteLength: bin.length }],
};
let j = Buffer.from(JSON.stringify(json));
j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(12);
head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + bin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.write(type, 4, 'latin1'); return b; };
fs.mkdirSync('tests/fixtures', { recursive: true });
fs.writeFileSync('tests/fixtures/red-box.glb', Buffer.concat([head, ch(j.length, 'JSON'), j, ch(bin.length, 'BIN\0'), bin]));
console.log('wrote tests/fixtures/red-box.glb');

// tests/fixtures/annotated.dxf: own-generated 2D drawing with the entity kinds a plan usually has
// (text, mtext, point, hatch, solid without Z, dimension block, block insert with attribute).
const g = (code, v) => `${code}\n${v}\n`;
const dxf = [];
const add = (...pairs) => pairs.forEach(([c, v]) => dxf.push(g(c, v)));
add([0, 'SECTION'], [2, 'HEADER'], [9, '$INSUNITS'], [70, 4], [0, 'ENDSEC']);
add([0, 'SECTION'], [2, 'TABLES'], [0, 'TABLE'], [2, 'LAYER'], [70, 2],
  [0, 'LAYER'], [2, 'PLAN'], [70, 0], [62, 3], [6, 'CONTINUOUS'],
  [0, 'LAYER'], [2, 'NOTES'], [70, 0], [62, 1], [6, 'CONTINUOUS'], [0, 'ENDTAB'], [0, 'ENDSEC']);
add([0, 'SECTION'], [2, 'BLOCKS']);
add([0, 'BLOCK'], [8, 0], [2, 'SPR'], [70, 0], [10, 0], [20, 0], [30, 0], [3, 'SPR'],
  [0, 'CIRCLE'], [8, 0], [10, 0], [20, 0], [30, 0], [40, 100],
  [0, 'ATTDEF'], [8, 0], [10, 150], [20, 0], [30, 0], [40, 80], [1, 'K'], [3, 'Prompt'], [2, 'TAG'], [70, 0],
  [0, 'ENDBLK'], [8, 0]);
add([0, 'BLOCK'], [8, 0], [2, '*D1'], [70, 1], [10, 0], [20, 0], [30, 0], [3, '*D1'],
  [0, 'LINE'], [8, 'NOTES'], [10, 0], [20, 3000], [30, 0], [11, 2000], [21, 3000], [31, 0],
  [0, 'MTEXT'], [8, 'NOTES'], [10, 1000], [20, 3050], [30, 0], [40, 120], [71, 1], [1, '2000'],
  [0, 'ENDBLK'], [8, 0]);
add([0, 'ENDSEC']);
add([0, 'SECTION'], [2, 'ENTITIES']);
add([0, 'LWPOLYLINE'], [8, 'PLAN'], [90, 4], [70, 1], [10, 0], [20, 0], [10, 2000], [20, 0], [10, 2000], [20, 1500], [10, 0], [20, 1500]);
add([0, 'SOLID'], [8, 'PLAN'], [10, 100], [20, 100], [11, 400], [21, 100], [12, 100], [22, 300], [13, 400], [23, 300]);
add([0, 'TEXT'], [8, 'NOTES'], [10, 100], [20, 1700], [30, 0], [40, 150], [1, 'ROOM 101']);
add([0, 'MTEXT'], [8, 'NOTES'], [10, 1000], [20, 2400], [30, 0], [40, 100], [71, 1], [1, 'Line one\\PLine two']);
add([0, 'POINT'], [8, 'PLAN'], [10, 500], [20, 700], [30, 0]);
add([0, 'HATCH'], [8, 'PLAN'], [10, 0], [20, 0], [30, 0], [210, 0], [220, 0], [230, 1], [2, 'SOLID'], [70, 1], [71, 0], [91, 1],
  [92, 1], [93, 3],
  [72, 1], [10, 1200], [20, 200], [11, 1800], [21, 200],
  [72, 1], [10, 1800], [20, 200], [11, 1500], [21, 600],
  [72, 1], [10, 1500], [20, 600], [11, 1200], [21, 200],
  [97, 0], [75, 0], [76, 1], [98, 0]);
add([0, 'INSERT'], [8, 'PLAN'], [2, 'SPR'], [10, 1000], [20, 800], [30, 0], [66, 1],
  [0, 'ATTRIB'], [8, 'PLAN'], [10, 1150], [20, 800], [30, 0], [40, 80], [1, 'S1'], [2, 'TAG'], [70, 0],
  [0, 'SEQEND'], [8, 'PLAN']);
add([0, 'DIMENSION'], [8, 'NOTES'], [2, '*D1'], [10, 0], [20, 3000], [30, 0], [11, 1000], [21, 3050], [31, 0], [70, 1], [13, 0], [23, 2900], [33, 0], [14, 2000], [24, 2900], [34, 0]);
add([0, 'ENDSEC'], [0, 'EOF']);
fs.writeFileSync('tests/fixtures/annotated.dxf', dxf.join(''));
console.log('wrote tests/fixtures/annotated.dxf');

// tests/fixtures/stray.dxf: a 10 x 10 m grid of lines (mm) plus two stray lines ~700 km away.
const sd = [];
const sadd = (...pairs) => pairs.forEach(([c, v]) => sd.push(g(c, v)));
sadd([0, 'SECTION'], [2, 'ENTITIES']);
for (let i = 0; i <= 20; i++) {
  sadd([0, 'LINE'], [8, 'PLAN'], [10, i * 500], [20, 0], [30, 0], [11, i * 500], [21, 10000], [31, 0]);
  sadd([0, 'LINE'], [8, 'PLAN'], [10, 0], [20, i * 500], [30, 0], [11, 10000], [21, i * 500], [31, 0]);
}
for (let i = 0; i < 400; i++) sadd([0, 'LINE'], [8, 'PLAN'], [10, 100 + i * 20], [20, 5000], [30, 0], [11, 110 + i * 20], [21, 5100], [31, 0]);
sadd([0, 'LINE'], [8, 'PLAN'], [10, 0], [20, 0], [30, 0], [11, 686000000], [21, 686000000], [31, 0]);
sadd([0, 'LINE'], [8, 'PLAN'], [10, 5], [20, 5], [30, 0], [11, 6.8e8], [21, 1000], [31, 0]);
sadd([0, 'ENDSEC'], [0, 'EOF']);
fs.writeFileSync('tests/fixtures/stray.dxf', sd.join(''));
console.log('wrote tests/fixtures/stray.dxf');
