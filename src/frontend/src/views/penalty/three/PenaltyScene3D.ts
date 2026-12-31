import * as THREE from "three";
import type { BallConfig, PlayerConfig, ShotTargetIndex } from "../types";
import { Chibi3DCharacter, type Chibi3DPose } from "./Chibi3DCharacter";
import {
  createBallTexture,
  createBannerTexture,
  createPitchTexture,
} from "./textures";

export const GOAL_Z = -4.2;
export const BALL_START = new THREE.Vector3(0, 0.27, 4.4);
export const SHOOTER_START = new THREE.Vector3(-0.62, 0, 5.65);
export const KEEPER_START = new THREE.Vector3(0, 0, -3.65);

export const ZONE_POSITIONS: Record<ShotTargetIndex, THREE.Vector3> = {
  0: new THREE.Vector3(-2.1, 2.02, -4.0),
  1: new THREE.Vector3(-2.1, 0.68, -4.0),
  2: new THREE.Vector3(0, 1.42, -4.0),
  3: new THREE.Vector3(2.1, 0.68, -4.0),
  4: new THREE.Vector3(2.1, 2.02, -4.0),
};

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export class PenaltyScene3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();

  public readonly shooter = new Chibi3DCharacter("shooter");
  public readonly keeper = new Chibi3DCharacter("keeper");

  private ballMesh: THREE.Mesh;
  private ballMat: THREE.MeshStandardMaterial;
  private lastBallKey = "";

  private bannerMat: THREE.MeshStandardMaterial;
  private lastBannerText = "";

  private targetRings: THREE.Mesh[] = [];
  private targetHitboxes: THREE.Mesh[] = [];
  private aimLine: THREE.Line;
  private trailMeshes: THREE.Mesh[] = [];
  private crowdMeshes: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
  private netGroup = new THREE.Group();
  private particles: Particle3D[] = [];

  private interactiveMode: "none" | "shoot" | "keep" = "none";
  private hoveredZone: ShotTargetIndex | null = null;
  private netShake = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene.background = new THREE.Color("#ffdce7");
    this.scene.fog = new THREE.Fog("#ffdce7", 18, 36);

    this.camera = new THREE.PerspectiveCamera(42, 760 / 470, 0.1, 60);
    this.camera.position.set(0, 3.25, 10.6);
    this.camera.lookAt(0, 1.35, -3.2);

    this.setupLights();
    this.bannerMat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
    this.buildStadium();
    this.buildGoal();

    // Bóng 3D
    this.ballMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.35,
      metalness: 0.05,
    });
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 32, 26),
      this.ballMat,
    );
    this.ballMesh.castShadow = true;
    this.ballMesh.position.copy(BALL_START);
    // Xoay nhẹ để mặt trên bóng hướng về camera
    this.ballMesh.rotation.y = -Math.PI / 2;
    this.scene.add(this.ballMesh);

    // Nhân vật 3D
    this.shooter.root.position.copy(SHOOTER_START);
    this.shooter.root.rotation.y = Math.PI; // Quay lưng về camera, hướng về khung thành
    this.scene.add(this.shooter.root);

    this.keeper.root.position.copy(KEEPER_START);
    this.keeper.root.rotation.y = 0; // Hướng về camera & người sút
    this.scene.add(this.keeper.root);

    // Các vòng tròn mục tiêu 3D trong khung thành
    const ringGeo = new THREE.TorusGeometry(0.38, 0.055, 12, 28);
    const hitGeo = new THREE.CircleGeometry(0.56, 20);
    const hitMat = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide,
    });

    for (let i = 0; i < 5; i++) {
      const idx = i as ShotTargetIndex;
      const pos = ZONE_POSITIONS[idx];

      const ringMat = new THREE.MeshBasicMaterial({
        color: "#f25f82",
        transparent: true,
        opacity: 0.85,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(pos);
      ring.visible = false;
      this.scene.add(ring);
      this.targetRings.push(ring);

      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.copy(pos);
      hit.userData.zoneIndex = idx;
      this.scene.add(hit);
      this.targetHitboxes.push(hit);
    }

    // Đường ngắm 3D nét đứt
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      BALL_START.clone(),
      ZONE_POSITIONS[2].clone(),
    ]);
    const lineMat = new THREE.LineDashedMaterial({
      color: "#f25f82",
      dashSize: 0.35,
      gapSize: 0.22,
      transparent: true,
      opacity: 0.85,
    });
    this.aimLine = new THREE.Line(lineGeo, lineMat);
    this.aimLine.visible = false;
    this.scene.add(this.aimLine);

    // Vệt bóng bay 3D
    const trailGeo = new THREE.SphereGeometry(0.14, 10, 10);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: "#ff8fab",
        transparent: true,
        opacity: 0,
      });
      const m = new THREE.Mesh(trailGeo, mat);
      m.visible = false;
      this.scene.add(m);
      this.trailMeshes.push(m);
    }

    this.resize(760, 470);
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight("#fff4f8", "#7bd39b", 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight("#fffaf0", 1.55);
    sun.position.set(6, 11, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 30;
    sun.shadow.camera.left = -8;
    sun.shadow.camera.right = 8;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight("#ffd1e0", 0.65);
    rim.position.set(-5, 6, -8);
    this.scene.add(rim);
  }

  private buildStadium() {
    // Mặt sân cỏ 3D
    const pitchTex = createPitchTexture();
    const pitchMat = new THREE.MeshStandardMaterial({
      map: pitchTex,
      roughness: 0.88,
      metalness: 0.02,
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0, 1.5);
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // Biển quảng cáo sân vận động phía sau gôn
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(15, 1.15, 0.25),
      this.bannerMat,
    );
    banner.position.set(0, 0.58, -7.2);
    banner.receiveShadow = true;
    this.scene.add(banner);

    // Khán đài & khán giả 3D nhún nhảy
    const standMat = new THREE.MeshStandardMaterial({ color: "#ffc9d9", roughness: 0.8 });
    const stand = new THREE.Mesh(new THREE.BoxGeometry(18, 0.8, 2.4), standMat);
    stand.position.set(0, 0.4, -8.7);
    this.scene.add(stand);

    const crowdColors = ["#f25f82", "#ffd166", "#9d79ec", "#65bf88", "#ffffff"];
    const headGeo = new THREE.SphereGeometry(0.22, 12, 10);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: crowdColors[i % crowdColors.length],
        roughness: 0.5,
      });
      const mesh = new THREE.Mesh(headGeo, mat);
      const x = -7.6 + (i * 15.2) / 23;
      const baseY = 1.05 + (i % 2) * 0.25;
      mesh.position.set(x, baseY, -8.3 - (i % 2) * 0.55);
      this.scene.add(mesh);
      this.crowdMeshes.push({ mesh, baseY, phase: i * 0.65 });
    }

    // Mây 3D bồng bềnh
    const cloudMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 });
    for (const [cx, cy, cz] of [
      [-5.5, 6.2, -13],
      [4.8, 5.6, -14],
    ]) {
      const cg = new THREE.Group();
      for (const [ox, oy, r] of [
        [0, 0, 0.85],
        [0.8, -0.1, 0.65],
        [-0.75, -0.12, 0.6],
      ]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), cloudMat);
        puff.position.set(ox, oy, 0);
        cg.add(puff);
      }
      cg.position.set(cx, cy, cz);
      this.scene.add(cg);
    }
  }

  private buildGoal() {
    const postMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.3,
      metalness: 0.1,
    });

    const goalW = 6.4;
    const goalH = 2.65;
    const depth = 1.65;
    const r = 0.085;

    // 2 cột dọc + 1 xà ngang
    const leftPost = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, goalH, 16),
      postMat,
    );
    leftPost.position.set(-goalW / 2, goalH / 2, GOAL_Z);
    leftPost.castShadow = true;

    const rightPost = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, goalH, 16),
      postMat,
    );
    rightPost.position.set(goalW / 2, goalH / 2, GOAL_Z);
    rightPost.castShadow = true;

    const crossbar = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, goalW + r * 2, 16),
      postMat,
    );
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, goalH, GOAL_Z);
    crossbar.castShadow = true;

    this.scene.add(leftPost, rightPost, crossbar);

    // Khung phụ phía sau
    const backBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, goalW, 12),
      postMat,
    );
    backBar.rotation.z = Math.PI / 2;
    backBar.position.set(0, 0.05, GOAL_Z - depth);
    this.scene.add(backBar);

    for (const sx of [-1, 1]) {
      const topSide = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, depth, 10),
        postMat,
      );
      topSide.rotation.x = Math.PI / 2;
      topSide.position.set((sx * goalW) / 2, goalH, GOAL_Z - depth / 2);

      const backPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, goalH, 10),
        postMat,
      );
      backPost.position.set((sx * goalW) / 2, goalH / 2, GOAL_Z - depth);

      this.scene.add(topSide, backPost);
    }

    // Lưới 3D bán trong suốt có họa tiết mắt lưới
    const netMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });
    const backNet = new THREE.Mesh(
      new THREE.PlaneGeometry(goalW, goalH, 18, 9),
      netMat,
    );
    backNet.position.set(0, goalH / 2, GOAL_Z - depth);
    this.netGroup.add(backNet);

    const topNet = new THREE.Mesh(
      new THREE.PlaneGeometry(goalW, depth, 18, 5),
      netMat,
    );
    topNet.rotation.x = Math.PI / 2;
    topNet.position.set(0, goalH, GOAL_Z - depth / 2);
    this.netGroup.add(topNet);

    for (const sx of [-1, 1]) {
      const sideNet = new THREE.Mesh(
        new THREE.PlaneGeometry(depth, goalH, 5, 9),
        netMat,
      );
      sideNet.rotation.y = Math.PI / 2;
      sideNet.position.set((sx * goalW) / 2, goalH / 2, GOAL_Z - depth / 2);
      this.netGroup.add(sideNet);
    }

    this.scene.add(this.netGroup);
  }

  public resize(width: number, height: number) {
    if (width <= 0 || height <= 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  public setBannerText(text: string) {
    if (text === this.lastBannerText) return;
    this.lastBannerText = text;
    if (this.bannerMat.map) this.bannerMat.map.dispose();
    this.bannerMat.map = createBannerTexture(text);
    this.bannerMat.needsUpdate = true;
  }

  public async setPlayers(shooterCfg: PlayerConfig, keeperCfg: PlayerConfig) {
    await Promise.all([
      this.shooter.applyConfig(shooterCfg),
      this.keeper.applyConfig(keeperCfg),
    ]);
  }

  public async setBallConfig(ballCfg: BallConfig) {
    const key = JSON.stringify(ballCfg);
    if (key === this.lastBallKey) return;
    this.lastBallKey = key;

    const tex = await createBallTexture(ballCfg);
    if (this.ballMat.map) this.ballMat.map.dispose();
    this.ballMat.map = tex;
    this.ballMat.needsUpdate = true;
  }

  public setInteraction(mode: "none" | "shoot" | "keep", hovered: ShotTargetIndex | null) {
    this.interactiveMode = mode;
    this.hoveredZone = hovered;

    const show = mode !== "none";
    const color = mode === "shoot" ? "#f25f82" : "#3a86ff";

    for (let i = 0; i < this.targetRings.length; i++) {
      const ring = this.targetRings[i];
      ring.visible = show;
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.color.set(color);
      mat.opacity = hovered === i ? 1 : 0.72;
    }

    if (show && hovered !== null) {
      const from =
        mode === "shoot"
          ? BALL_START.clone()
          : this.keeper.root.position.clone().add(new THREE.Vector3(0, 1.0, 0));
      const to = ZONE_POSITIONS[hovered];
      const mid = from.clone().lerp(to, 0.5);
      mid.y += 1.05;
      const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
      this.aimLine.geometry.dispose();
      this.aimLine.geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(20));
      this.aimLine.computeLineDistances();
      (this.aimLine.material as THREE.LineDashedMaterial).color.set(color);
      this.aimLine.visible = true;
    } else {
      this.aimLine.visible = false;
    }
  }

  public pickZoneAtNdc(ndcX: number, ndcY: number): ShotTargetIndex | null {
    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObjects(this.targetHitboxes, false);
    if (hits.length === 0) return null;
    return hits[0].object.userData.zoneIndex as ShotTargetIndex;
  }

  public spawnGoalBurst(pos: THREE.Vector3) {
    this.netShake = 1;
    const colors = ["#f25f82", "#ffd166", "#ff8fab", "#65bf88", "#9d79ec"];
    const geo = new THREE.SphereGeometry(0.085, 8, 8);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 0.18,
        vy: Math.random() * 0.16 + 0.04,
        vz: (Math.random() - 0.5) * 0.14,
        life: 1,
      });
    }
  }

  public triggerSaveShake() {
    this.netShake = 0.25;
  }

  public resetTransforms() {
    this.shooter.root.position.copy(SHOOTER_START);
    this.keeper.root.position.copy(KEEPER_START);
    this.ballMesh.position.copy(BALL_START);
    this.ballMesh.rotation.set(0, -Math.PI / 2, 0);
    for (const m of this.trailMeshes) m.visible = false;
  }

  public setBallTransform(pos: THREE.Vector3, rotXDelta: number, rotZDelta: number, showTrail: boolean) {
    this.ballMesh.position.copy(pos);
    this.ballMesh.rotation.x += rotXDelta;
    this.ballMesh.rotation.z += rotZDelta;

    if (showTrail) {
      // Dịch chuyển vệt đuôi bóng
      for (let i = this.trailMeshes.length - 1; i > 0; i--) {
        const prev = this.trailMeshes[i - 1];
        const cur = this.trailMeshes[i];
        cur.visible = prev.visible;
        cur.position.copy(prev.position);
      }
      this.trailMeshes[0].visible = true;
      this.trailMeshes[0].position.copy(pos);
      for (let i = 0; i < this.trailMeshes.length; i++) {
        const m = this.trailMeshes[i];
        const ratio = 1 - i / this.trailMeshes.length;
        m.scale.setScalar(0.35 + ratio * 0.75);
        (m.material as THREE.MeshBasicMaterial).opacity = ratio * 0.42;
      }
    } else {
      for (const m of this.trailMeshes) m.visible = false;
    }
  }

  public projectToPercent(worldPos: THREE.Vector3): { left: number; top: number } {
    const v = worldPos.clone().project(this.camera);
    return {
      left: ((v.x + 1) / 2) * 100,
      top: ((1 - v.y) / 2) * 100,
    };
  }

  public render(
    timeSec: number,
    shooterPose: Chibi3DPose,
    shooterProg: number,
    keeperPose: Chibi3DPose,
    keeperProg: number,
  ) {
    // Khán giả nhún nhảy
    for (const c of this.crowdMeshes) {
      c.mesh.position.y = c.baseY + Math.abs(Math.sin(timeSec * 3.5 + c.phase)) * 0.14;
    }

    // Nhịp thở vòng mục tiêu
    if (this.interactiveMode !== "none") {
      const pulse = 0.92 + Math.sin(timeSec * 5.2) * 0.12;
      for (let i = 0; i < this.targetRings.length; i++) {
        const s = this.hoveredZone === i ? pulse * 1.24 : pulse;
        this.targetRings[i].scale.setScalar(s);
      }
    }

    // Rung lưới khi ghi bàn
    if (this.netShake > 0) {
      this.netGroup.position.z = Math.sin(timeSec * 45) * this.netShake * 0.16;
      this.netShake = Math.max(0, this.netShake - 0.025);
    } else {
      this.netGroup.position.z = 0;
    }

    // Hạt confetti 3D
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.mesh.position.x += pt.vx;
      pt.mesh.position.y += pt.vy;
      pt.mesh.position.z += pt.vz;
      pt.vy -= 0.006;
      pt.life -= 0.018;
      (pt.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, pt.life);

      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        (pt.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }

    this.shooter.updatePose(shooterPose, shooterProg, timeSec);
    this.keeper.updatePose(keeperPose, keeperProg, timeSec);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.shooter.dispose();
    this.keeper.dispose();
    if (this.ballMat.map) this.ballMat.map.dispose();
    if (this.bannerMat.map) this.bannerMat.map.dispose();
    this.renderer.dispose();
  }
}
