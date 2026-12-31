import * as THREE from "three";
import type { AccessoryType, HairStyleType, PlayerConfig } from "../types";
import { createHeadTexture } from "./textures";

export type Chibi3DPose =
  | "sit"
  | "sleep"
  | "walk"
  | "idle"
  | "runup"
  | "kick"
  | "dive-left"
  | "dive-right"
  | "jump"
  | "sad";

export class Chibi3DCharacter {
  public readonly root = new THREE.Group();

  private readonly bodyGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly hairGroup = new THREE.Group();
  private readonly accessoryGroup = new THREE.Group();

  private headMesh: THREE.Mesh;
  private headMat: THREE.MeshStandardMaterial;
  private shortsMat: THREE.MeshStandardMaterial;
  private outfitPanels = new THREE.Group();
  private jerseyMat: THREE.MeshStandardMaterial;
  private shoeMat: THREE.MeshStandardMaterial;
  private skinMat: THREE.MeshStandardMaterial;
  private hairMat: THREE.MeshStandardMaterial;

  private role: "shooter" | "keeper" | "resident";
  private lastConfigKey = "";

  constructor(role: "shooter" | "keeper" | "resident") {
    this.role = role;

    this.skinMat = new THREE.MeshStandardMaterial({
      color: "#ffe2d4",
      roughness: 0.62,
      metalness: 0.02,
    });
    this.jerseyMat = new THREE.MeshStandardMaterial({
      color: "#f25f82",
      roughness: 0.44,
      metalness: 0.06,
    });
    this.shoeMat = new THREE.MeshStandardMaterial({
      color: "#f25f82",
      roughness: 0.38,
      metalness: 0.1,
    });
    this.hairMat = new THREE.MeshStandardMaterial({
      color: "#654738",
      roughness: 0.68,
    });
    this.headMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.56,
      metalness: 0.02,
    });

    this.shortsMat = new THREE.MeshStandardMaterial({
      color: role === "resident" ? "#bd986c" : "#382f3b",
      roughness: 0.58,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.42,
    });

    // --- Thân áo đấu 3D thon gọn cân đối ---
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.27, 0.44, 24),
      this.jerseyMat,
    );
    torso.position.y = 0.84;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyGroup.add(torso);

    // Sọc trắng thể thao trên ngực
    const chestStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.244, 0.258, 0.09, 24),
      whiteMat,
    );
    chestStripe.position.y = 0.87;
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(.244, .275, .42, 12, 1, true, -.36, .72), whiteMat);
    shirt.position.y = .84;
    this.outfitPanels.add(shirt);
    this.bodyGroup.add(this.outfitPanels);
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(.095, .14, .032), this.jerseyMat);
      lapel.position.set(side * .092, 1.015, .227);
      lapel.rotation.z = side * -.45;
      this.outfitPanels.add(lapel);
    }


    // Huy hiệu nhỏ ở mặt trước áo, dùng chung cho các trò chơi.
    const badgeMat = new THREE.MeshStandardMaterial({ color: "#ffb6c9", roughness: 0.55 });
    for (const side of [-1, 1]) {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), badgeMat);
      lobe.position.set(side * 0.027, 0.92, 0.242);
      this.bodyGroup.add(lobe);
    }
    const badgeTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.085, 4), badgeMat);
    badgeTip.rotation.z = Math.PI;
    badgeTip.position.set(0, 0.875, 0.242);
    this.bodyGroup.add(badgeTip);

    // Cổ áo V / tròn trắng + Cổ nhân vật
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.145, 0.036, 10, 22),
      whiteMat,
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.07;
    this.bodyGroup.add(collar);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.12, 0.14, 16),
      this.skinMat,
    );
    neck.position.y = 1.12;
    this.bodyGroup.add(neck);

    // Quần đùi thể thao
    const shorts = new THREE.Mesh(
      new THREE.CylinderGeometry(0.265, 0.24, 0.2, 22),
      this.shortsMat,
    );
    shorts.position.y = 0.54;
    shorts.castShadow = true;
    this.bodyGroup.add(shorts);

    // --- Đầu 3D + Tai dễ thương ---
    this.headGroup.position.set(0, 1.5, 0);
    this.headMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 36, 28),
      this.headMat,
    );
    this.headMesh.rotation.y = -Math.PI / 2;
    this.headMesh.castShadow = true;
    this.headMesh.receiveShadow = true;
    this.headGroup.add(this.headMesh);

    // Đôi tai 3D nhỏ xinh hai bên
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 14, 12),
        this.skinMat,
      );
      ear.scale.set(0.65, 1, 0.75);
      ear.position.set(side * 0.39, -0.02, 0);
      ear.castShadow = true;
      this.headGroup.add(ear);
    }

    this.headGroup.add(this.hairGroup);
    this.headGroup.add(this.accessoryGroup);
    this.bodyGroup.add(this.headGroup);

    // --- Tay trái & Tay phải có khớp vai tròn ---
    const buildArm = (side: -1 | 1) => {
      const pivot = side === -1 ? this.leftArmPivot : this.rightArmPivot;
      pivot.position.set(side * 0.31, 1.0, 0);

      const shoulder = new THREE.Mesh(
        new THREE.SphereGeometry(0.105, 14, 12),
        this.jerseyMat,
      );
      shoulder.castShadow = true;
      pivot.add(shoulder);

      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.085, 0.16, 14),
        this.jerseyMat,
      );
      sleeve.position.y = -0.08;
      sleeve.castShadow = true;
      pivot.add(sleeve);

      const arm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.068, 0.24, 8, 12),
        this.skinMat,
      );
      arm.position.y = -0.22;
      arm.castShadow = true;
      pivot.add(arm);

      if (this.role === "keeper") {
        const glove = new THREE.Mesh(
          new THREE.SphereGeometry(0.135, 16, 14),
          whiteMat,
        );
        glove.scale.set(1.05, 1.2, 0.82);
        glove.position.y = -0.4;
        glove.castShadow = true;
        pivot.add(glove);

        const cuff = new THREE.Mesh(
          new THREE.TorusGeometry(0.088, 0.026, 8, 16),
          this.jerseyMat,
        );
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = -0.31;
        pivot.add(cuff);
      } else {
        const hand = new THREE.Mesh(
          new THREE.SphereGeometry(0.078, 12, 10),
          this.skinMat,
        );
        hand.position.y = -0.38;
        hand.castShadow = true;
        pivot.add(hand);
      }

      this.bodyGroup.add(pivot);
    };

    buildArm(-1);
    buildArm(1);

    // --- Chân trái & Chân phải cân đối ---
    const buildLeg = (side: -1 | 1) => {
      const pivot = side === -1 ? this.leftLegPivot : this.rightLegPivot;
      pivot.position.set(side * 0.13, 0.46, 0);

      const leg = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.082, 0.24, 8, 12),
        this.skinMat,
      );
      leg.position.y = -0.17;
      leg.castShadow = true;
      pivot.add(leg);

      // Tất dài thể thao
      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.086, 0.082, 0.18, 14),
        whiteMat,
      );
      sock.position.y = -0.28;
      pivot.add(sock);

      // Giày đá bóng 3D + đế trắng
      const shoe = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.092, 0.15, 8, 14),
        this.shoeMat,
      );
      shoe.rotation.x = Math.PI / 2;
      shoe.position.set(0, -0.4, 0.055);
      shoe.castShadow = true;
      pivot.add(shoe);

      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.012, 0.025), whiteMat);
      lace.position.set(0, -0.32, 0.095);
      pivot.add(lace);

      const sole = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.035, 0.29),
        whiteMat,
      );
      sole.position.set(0, -0.46, 0.055);
      pivot.add(sole);

      this.bodyGroup.add(pivot);
    };

    buildLeg(-1);
    buildLeg(1);

    this.root.add(this.bodyGroup);
  }

  public async applyConfig(config: PlayerConfig) {
    const hairStyle = config.hairStyle ?? "short";
    const key = JSON.stringify({
      imageUrl: config.imageUrl,
      crop: config.crop,
      jerseyColor: config.jerseyColor,
      accessory: config.accessory,
      hairStyle,
      outfit: config.outfit,
      skinTone: config.skinTone,
    });
    if (key === this.lastConfigKey) return;
    this.lastConfigKey = key;

    const outfit = config.outfit ?? (this.role === "resident" ? "casual" : "sport");
    this.outfitPanels.visible = outfit === "casual" || outfit === "denim";
    this.jerseyMat.color.set(config.jerseyColor || "#f25f82");
    this.shortsMat.color.set({ casual: "#bd986c", sport: "#382f3b", denim: "#486884", garden: "#667648" }[outfit] ?? "#382f3b");
    this.shoeMat.color.set(this.role === "resident" ? "#f8edd8" : config.jerseyColor || "#f25f82");
    this.skinMat.color.set(config.skinTone || "#ffe2d4");

    this.rebuildHair(hairStyle);
    this.rebuildAccessory(config.accessory);

    const tex = await createHeadTexture(
      config.imageUrl,
      config.crop,
      config.skinTone,
    );
    if (key !== this.lastConfigKey) { tex.dispose(); return; }
    if (this.headMat.map) {
      this.headMat.map.dispose();
    }
    this.headMat.map = tex;
    this.headMat.needsUpdate = true;
  }

  private rebuildHair(style: HairStyleType) {
    while (this.hairGroup.children.length > 0) {
      this.hairGroup.remove(this.hairGroup.children[0]);
    }
    if (style === "none") return;

    // Phần tóc ôm phía sau & đỉnh đầu (không che mặt)
    const backCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.415, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.55),
      this.hairMat,
    );
    backCap.rotation.x = -0.62;
    backCap.castShadow = true;
    this.hairGroup.add(backCap);
    for (let i = 0; i < 3; i++) {
      const lock = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), this.hairMat);
      lock.scale.set(.105, .18 - i * .018, .082);
      lock.rotation.z = -.68;
      lock.position.set(-.19 + i * .12, .21 + i * .035, .26);
      this.hairGroup.add(lock);
    }

    if (style === "short") {
      // Mái tóc bồng bềnh năng động
      for (const [x, y, z, r] of [
        [0, 0.34, 0.16, 0.16],
        [-0.16, 0.3, 0.16, 0.14],
        [0.16, 0.3, 0.16, 0.14],
        [0, 0.4, 0.02, 0.17],
      ]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), this.hairMat);
        puff.position.set(x, y, z);
        puff.scale.set(1.15, 0.78, 0.9);
        this.hairGroup.add(puff);
      }
    } else if (style === "bob") {
      // Tóc bob ôm hai bên má dễ thương
      for (const side of [-1, 1]) {
        const sideLock = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.11, 0.24, 8, 12),
          this.hairMat,
        );
        sideLock.position.set(side * 0.34, 0.04, -0.05);
        sideLock.rotation.z = side * 0.14;
        sideLock.castShadow = true;
        this.hairGroup.add(sideLock);
      }
      const bang = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), this.hairMat);
      bang.position.set(0, 0.34, 0.15);
      bang.scale.set(1.6, 0.65, 0.85);
      this.hairGroup.add(bang);
    } else if (style === "ponytail") {
      // Tóc buộc đuôi ngựa phía sau
      const bun = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, 0.28, 8, 12),
        this.hairMat,
      );
      bun.position.set(0, 0.16, -0.44);
      bun.rotation.x = 0.48;
      bun.castShadow = true;
      this.hairGroup.add(bun);

      const tie = new THREE.Mesh(
        new THREE.TorusGeometry(0.09, 0.03, 8, 16),
        new THREE.MeshStandardMaterial({ color: "#f25f82", roughness: 0.4 }),
      );
      tie.position.set(0, 0.26, -0.37);
      tie.rotation.x = 0.6;
      this.hairGroup.add(tie);
    }
  }

  private rebuildAccessory(type: AccessoryType) {
    while (this.accessoryGroup.children.length > 0) {
      this.accessoryGroup.remove(this.accessoryGroup.children[0]);
    }
    if (type === "none") return;

    const pinkMat = new THREE.MeshStandardMaterial({ color: "#ff9bb5", roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: "#fff5f8", roughness: 0.45 });
    const roseMat = new THREE.MeshStandardMaterial({ color: "#f25f82", roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: "#ffd166",
      roughness: 0.25,
      metalness: 0.65,
    });

    if (type === "bunny") {
      for (const side of [-1, 1]) {
        const earGroup = new THREE.Group();
        earGroup.position.set(side * 0.19, 0.4, 0);
        earGroup.rotation.z = -side * 0.16;

        const outer = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.08, 0.3, 8, 12),
          whiteMat,
        );
        outer.scale.set(1, 1, 0.55);
        outer.position.y = 0.17;
        outer.castShadow = true;
        earGroup.add(outer);

        const inner = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.045, 0.2, 8, 10),
          pinkMat,
        );
        inner.scale.set(1, 1, 0.4);
        inner.position.set(0, 0.17, 0.03);
        earGroup.add(inner);

        this.accessoryGroup.add(earGroup);
      }
    } else if (type === "cat") {
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 4), whiteMat);
        ear.position.set(side * 0.23, 0.4, 0.02);
        ear.rotation.z = -side * 0.34;
        ear.rotation.y = Math.PI / 4;
        ear.castShadow = true;
        this.accessoryGroup.add(ear);
      }
    } else if (type === "crown") {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.16, 0.14, 6),
        goldMat,
      );
      base.position.y = 0.46;
      base.castShadow = true;
      this.accessoryGroup.add(base);

      const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), roseMat);
      jewel.position.set(0, 0.47, 0.17);
      this.accessoryGroup.add(jewel);
    } else if (type === "heart") {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.395, 0.032, 10, 26, Math.PI),
        roseMat,
      );
      band.position.y = 0.1;
      this.accessoryGroup.add(band);

      const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), roseMat);
      h1.position.set(-0.055, 0.54, 0);
      const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), roseMat);
      h2.position.set(0.055, 0.54, 0);
      const hTip = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.17, 12), roseMat);
      hTip.rotation.x = Math.PI;
      hTip.position.set(0, 0.43, 0);
      this.accessoryGroup.add(h1, h2, hTip);
    }
  }

  public updatePose(pose: Chibi3DPose, progress: number, timeSec: number) {
    this.bodyGroup.position.set(0, 0, 0);
    this.bodyGroup.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.leftArmPivot.rotation.set(0, 0, 0.24);
    this.rightArmPivot.rotation.set(0, 0, -0.24);
    this.leftLegPivot.rotation.set(0, 0, 0);
    this.rightLegPivot.rotation.set(0, 0, 0);

    if (pose === "sit") {
      this.leftLegPivot.rotation.x = -1.36;
      this.rightLegPivot.rotation.x = -1.36;
      this.leftArmPivot.rotation.x = -.24;
      this.rightArmPivot.rotation.x = -.24;
    } else if (pose === "sleep") {
      this.bodyGroup.rotation.x = -Math.PI / 2;
      this.bodyGroup.position.y = .39 + Math.sin(timeSec * 2) * .012;
      this.leftArmPivot.rotation.z = .08;
      this.rightArmPivot.rotation.z = -.08;
    } else if (pose === "idle") {
      const breath = Math.sin(timeSec * 3.2);
      this.bodyGroup.position.y = Math.abs(breath) * 0.03;
      this.headGroup.rotation.z = Math.sin(timeSec * 1.8) * 0.04;
      if (this.role === "keeper") {
        this.leftArmPivot.rotation.z = 0.85 + breath * 0.08;
        this.rightArmPivot.rotation.z = -0.85 - breath * 0.08;
        this.leftArmPivot.rotation.x = -0.45;
        this.rightArmPivot.rotation.x = -0.45;
      } else {
        this.leftArmPivot.rotation.z = 0.22 + breath * 0.05;
        this.rightArmPivot.rotation.z = -0.22 - breath * 0.05;
      }
    } else if (pose === "walk") {
      const step = Math.sin(timeSec * 9);
      this.bodyGroup.position.y = Math.abs(step) * .035;
      this.leftLegPivot.rotation.x = step * .48;
      this.rightLegPivot.rotation.x = -step * .48;
      this.leftArmPivot.rotation.x = -step * .32;
      this.rightArmPivot.rotation.x = step * .32;
    } else if (pose === "runup") {
      const stride = Math.sin(progress * Math.PI * 6);
      this.bodyGroup.position.y = Math.abs(stride) * 0.09;
      this.bodyGroup.rotation.x = 0.14;
      this.leftLegPivot.rotation.x = stride * 0.75;
      this.rightLegPivot.rotation.x = -stride * 0.75;
      this.leftArmPivot.rotation.x = -stride * 0.65;
      this.rightArmPivot.rotation.x = stride * 0.65;
    } else if (pose === "kick") {
      const swing = Math.sin(progress * Math.PI);
      this.bodyGroup.rotation.x = -0.16 * swing;
      this.bodyGroup.rotation.z = 0.14 * swing;
      this.rightLegPivot.rotation.x = -1.25 * swing;
      this.leftLegPivot.rotation.x = 0.25 * swing;
      this.leftArmPivot.rotation.z = 0.9 * swing;
      this.rightArmPivot.rotation.x = 0.5 * swing;
    } else if (pose === "dive-left" || pose === "dive-right") {
      const dir = pose === "dive-left" ? -1 : 1;
      const arc = Math.sin(Math.min(1, progress) * Math.PI);
      this.bodyGroup.position.y = arc * 0.68;
      this.bodyGroup.rotation.z = -dir * 1.18 * Math.min(1, progress * 1.3);
      this.leftArmPivot.rotation.z = 2.4;
      this.rightArmPivot.rotation.z = -2.4;
      this.leftLegPivot.rotation.z = -dir * 0.25;
      this.rightLegPivot.rotation.z = -dir * 0.15;
    } else if (pose === "jump") {
      const hop = Math.abs(Math.sin(timeSec * 8));
      this.bodyGroup.position.y = hop * 0.42;
      this.leftArmPivot.rotation.z = 2.55;
      this.rightArmPivot.rotation.z = -2.55;
      this.headGroup.rotation.x = -0.1;
    } else if (pose === "sad") {
      this.bodyGroup.rotation.x = 0.18;
      this.headGroup.rotation.x = 0.28;
      this.leftArmPivot.rotation.z = 0.1;
      this.rightArmPivot.rotation.z = -0.1;
    }
  }

  public dispose() {
    if (this.headMat.map) this.headMat.map.dispose();
  }
}
