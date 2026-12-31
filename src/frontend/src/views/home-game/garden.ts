import * as THREE from "three";

// Keep the central 65 × 65 build cells free. Batch repeated plants and stones by geometry.
export function plantGarden(scene: THREE.Scene) {
  const shapes = {
    leaf: new THREE.IcosahedronGeometry(1, 1),
    box: new THREE.BoxGeometry(1, 1, 1),
    rock: new THREE.CylinderGeometry(1, 0.88, 1, 7),
  };
  type Shape = keyof typeof shapes;
  type Piece = { matrix: THREE.Matrix4; color: THREE.Color };
  const batches: Record<Shape, Piece[]> = { leaf: [], box: [], rock: [] };
  const pose = new THREE.Object3D();
  function add(shape: Shape, color: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    pose.position.set(x, y, z);
    pose.scale.set(w, h, d);
    pose.rotation.set(0, yaw, 0);
    pose.updateMatrix();
    batches[shape].push({ matrix: pose.matrix.clone(), color: new THREE.Color(color) });
  }
  const greens = ["#839d52", "#96ae5d", "#b1bf69"];
  function hedge(x: number, z: number, seed: number) {
    add("leaf", greens[seed % 3], x, .62, z, 1.35, .95, 1.22, seed);
    add("leaf", greens[(seed + 1) % 3], x + .52, .95, z, .8, .74, .86);
    if (seed % 3 === 0) add("leaf", "#ffe9bf", x, 1.48, z + .43, .16, .12, .14);
  }
  for (let i = -38; i <= 38; i += 2) {
    const seed = i + 38;
    hedge(i, -38, seed);
    if (Math.abs(i) > 2) hedge(i, 38, seed);
    if (Math.abs(i) < 38) { hedge(-38, i, seed); hedge(38, i, seed); }
  }
  for (const side of [-1, 1]) {
    add("box", "#ac7850", side * 2.6, 1, 38, .45, 2, .45);
    for (let j = 0; j < 4; j++) add("box", "#d9ac78", side * (2.65 + j * .12), .78, 37.7 - j * .34, .22, 1.42, .28);
  }
  for (let i = 0; i < 23; i++) {
    const t = i / 22;
    add("rock", i % 2 ? "#e2c9a0" : "#d3bb93", -33 * t, .04, 37 - 2 * Math.sin(t * Math.PI), .85, .08, .62, i * .7);
  }
  // A flowering tree shades a bench beside the entrance.
  add("rock", "#916449", -34, 2, 35, .62, 4, .59);
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4, r = Math.sqrt(i / 24) * 2.5;
    add("leaf", ["#f2adab", "#ffcbb4", "#e9999b"][i % 3], -34 + r * Math.cos(a), 5.5 - r * .5, 35 + r * Math.sin(a), 1.35, 1.12, 1.29);
  }
  for (const x of [-32, -30]) add("box", "#936945", x, .35, 34.5, .28, .7, .65);
  for (const z of [34.25, 34.65]) add("box", "#d5a270", -31, .76, z, 3.2, .18, .35);
  add("box", "#bd895e", -31, 1.28, 34, 3.2, .62, .19);
  for (let row = 0; row < 3; row++) {
    const z = 34 + row * 1.15;
    add("box", "#916348", 27, .14, z, 8, .28, .92);
    for (let j = 0; j < 9; j++) {
      const x = 23.6 + j * .85;
      add("leaf", greens[(j + row) % 3], x, .55, z, .42, .43, .4);
      if (row !== 1) add("leaf", row ? "#e79a51" : "#e57461", x + .16, .74, z + .18, .19, .22, .18);
    }
  }
  for (const shape of Object.keys(shapes) as Shape[]) {
    const pieces = batches[shape];
    const mesh = new THREE.InstancedMesh(shapes[shape], new THREE.MeshStandardMaterial({ roughness: .92 }), pieces.length);
    pieces.forEach(({ matrix, color }, i) => { mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, color); });
    mesh.castShadow = true;
    scene.add(mesh);
  }
}
