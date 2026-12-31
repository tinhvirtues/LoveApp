import * as THREE from "three";
import type { SignDesign } from "../../services/signalr";

const fonts: Record<SignDesign["font"], string> = {
  rounded: '"Trebuchet MS", Arial',
  serif: 'Georgia, "Times New Roman"',
  mono: 'Consolas, "Courier New"',
};

export function makeSignFace(sign: SignDesign) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 384;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#dcb186";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#f7e3bc";
  ctx.fillRect(16, 16, 736, 352);
  ctx.strokeStyle = "#b48559";
  ctx.lineWidth = 3;
  ctx.strokeRect(29, 29, 710, 326);

  const rows = sign.text.trim().split(/\r?\n/).filter(row => row.trim());
  const size = Math.min(76, 260 / Math.max(1, rows.length));
  ctx.font = "700 " + size + "px " + fonts[sign.font] + ', "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  ctx.fillStyle = sign.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  rows.forEach((row, i) => ctx.fillText(row, 384, 192 + (i - (rows.length - 1) / 2) * size, 660));

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.58, .79),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  face.position.set(0, 1.31, .07);
  return face;
}
