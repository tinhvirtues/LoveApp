import type { Group } from "three";

type Vector = [number, number, number];
type AddBox = (group: Group, size: Vector, center: Vector, color: string) => void;

export function addRoomFurniture(kind: string, group: Group, addBox: AddBox, active = false) {
  const part = (size: Vector, center: Vector, color: string) => addBox(group, size, center, color);
  const oak = "#c28c60", walnut = "#926344", ceramic = "#f2ebe6", glass = "#9bc3ca";
  switch (kind) {
    case "coffee-table":
      part([.94, .09, .68], [0, .46, 0], oak);
      for (const x of [-.35, .35]) for (const z of [-.24, .24])
        part([.07, .42, .07], [x, .21, z], walnut);
      break;
    case "tv-console":
    case "nightstand":
    case "dresser":
    case "vanity": {
      const wide = kind !== "nightstand";
      const width = wide ? .94 : .62;
      const height = kind === "dresser" || kind === "vanity" ? .83 : .56;
      part([width, height, .54], [0, height / 2, 0], oak);
      for (const y of [height * .3, height * .72]) {
        part([width - .09, height * .33, .038], [0, y, .27], walnut);
        part([.11, .035, .04], [0, y, .3], "#ecd3a7");
      }
      if (kind === "vanity") {
        part([.62, .63, .08], [0, height + .32, -.22], oak);
        part([.54, .54, .02], [0, height + .32, -.17], glass);
      }
      break;
    }
    case "curtains":
      part([.99, .052, .045], [0, 1.38, 0], walnut);
      for (const side of [-1, 1]) for (let fold = 0; fold < 3; fold++)
        part([.1, 1.25, .08], [side * (active ? .38 + fold * .031 : .06 + fold * .15), .72, fold % 2 * .04], fold % 2 ? "#ba8d92" : "#dbafb2");
      break;
    case "toilet":
      part([.46, .29, .57], [0, .15, .08], ceramic);
      part([.52, .1, .63], [0, .34, .08], ceramic);
      part([.47, .46, .21], [0, .58, -.26], ceramic);
      part([.13, .02, .06], [.12, .82, -.25], "#8d9ea2");
      break;
    case "bathtub":
      part([.96, .17, .76], [0, .085, 0], ceramic);
      for (const x of [-.43, .43]) part([.1, .39, .76], [x, .22, 0], ceramic);
      for (const z of [-.33, .33]) part([.82, .39, .1], [0, .22, z], ceramic);
      part([.74, .035, .53], [0, .17, 0], glass);
      part([.06, .15, .06], [.34, .47, -.29], "#8d9ea2");
      break;
    case "mirror":
      part([.74, .84, .095], [0, .88, -.42], oak);
      part([.64, .74, .02], [0, .88, -.36], glass);
      break;
  }
}
