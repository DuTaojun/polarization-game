// 偏振片的物理计算。输入输出都是归一化到入射自然光 I0 = 1 的亮度。
// 角度输入单位是「度」，函数内部转成弧度。

export const INCIDENT_INTENSITY = 1;

// 第一步：自然光过第一片理想偏振片，强度减半，与偏振片角度无关。
export function firstPolarizerIntensity(incident = INCIDENT_INTENSITY) {
  return incident / 2;
}

// 第二步：再过第二片，遵循马吕斯定律，只取决于两片的相对夹角。
export function transmittedIntensity(firstAngleDeg, secondAngleDeg, incident = INCIDENT_INTENSITY) {
  const i1 = firstPolarizerIntensity(incident);
  const deltaRad = ((firstAngleDeg - secondAngleDeg) * Math.PI) / 180;
  const i2 = i1 * Math.cos(deltaRad) ** 2;

  // cos(90°) 在浮点运算里不是精确的 0，消光时直接归零，避免界面出现 3.7e-33。
  return Math.abs(i2) < 1e-12 ? 0 : i2;
}
