import * as THREE from 'three';
import { roundedRectangle } from './geometry';
import { getKeyboardSize, type KeyboardLayout } from './keyboard-layout';

export function createDeskScene(layout: KeyboardLayout) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#f8fbff', '#8b7d71', 1.45));
  const keyLight = new THREE.DirectionalLight('#fff0db', 2.0);
  keyLight.position.set(-2.5, 5, 3);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight('#dbeaff', 0.48);
  fillLight.position.set(3, 2, -3);
  scene.add(fillLight);
  const desk = new THREE.Group();
  const devices = new THREE.Group();
  devices.position.z = -0.04;
  desk.add(devices);
  scene.add(desk);

  const keyboard = getKeyboardSize(layout);
  const rear = 1.14 - keyboard.depth;
  const front = 1.58;
  const width = keyboard.width + 0.67;
  const thickness = 0.052;
  const bevel = 0.013;
  const depth = front - rear;
  const centerZ = (front + rear) / 2;
  const corner = 0.033;
  const topWidth = width - 2 * bevel;
  const topDepth = depth - 2 * bevel;
  const outline = roundedRectangle(topWidth, topDepth, corner);
  const surfaceMaterial = new THREE.MeshStandardMaterial({ visible: false, roughness: 0.55 });
  const surface = new THREE.Mesh(new THREE.ShapeGeometry(outline, 10).rotateX(-Math.PI / 2), surfaceMaterial);
  surface.position.z = centerZ;
  desk.add(surface);

  function setSurfaceColor(color: THREE.ColorRepresentation | null) {
    if (color !== null) surfaceMaterial.color.set(color);
    surfaceMaterial.visible = color !== null;
  }

  // 顶面默认透明，边缘的厚度和高光来自实体截面与倒角。
  const rimGeometry = new THREE.ExtrudeGeometry(outline, {
    depth: thickness - 2 * bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  rimGeometry.rotateX(-Math.PI / 2);
  const edgeFace = new THREE.MeshPhysicalMaterial({
    color: '#a3b6b9', roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.24,
    transparent: true, opacity: 0.50, depthWrite: false,
  });
  const hiddenFace = new THREE.MeshBasicMaterial({ visible: false });
  const rim = new THREE.Mesh(rimGeometry, [hiddenFace, edgeFace]);
  rim.position.set(0, -thickness + bevel, centerZ);
  rim.renderOrder = 2;
  desk.add(rim);

  // 镜头保持竖直向上，所有物体的消失方向由同一台透视相机决定。
  const camera = new THREE.PerspectiveCamera(33.5, 1, 0.05, 40);
  const elevation = THREE.MathUtils.degToRad(38);
  const distance = 6.4 * width / 3.06;
  const horizontalDistance = Math.cos(elevation) * distance;
  function setAngle(degrees: number) {
    const azimuth = THREE.MathUtils.degToRad(degrees);
    camera.position.set(
      Math.sin(azimuth) * horizontalDistance,
      Math.sin(elevation) * distance,
      centerZ + Math.cos(azimuth) * horizontalDistance,
    );
    camera.lookAt(0, 0.05, centerZ);
  }
  setAngle(0);

  function resize(width: number, height: number) {
    // 保持设备的观察角度和画面位置。
    camera.setViewOffset(width, height, 0, -0.295 * height, width, height);
  }

  return { scene, devices, camera, resize, setSurfaceColor, setAngle };
}
