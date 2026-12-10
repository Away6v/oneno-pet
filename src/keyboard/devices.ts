import * as THREE from 'three';
import { roundedRectangle } from './geometry';
import { getKeyboardSize, keyUnit, type KeyboardLayout } from './keyboard-layout';

// 按键动画沿用 KuroCat 的反馈方式。
const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const capHeight = 0.056;
const capBase = 0.12;
const hitColor = new THREE.Color('#d4f044');
const white = new THREE.Color('#ffffff');
const sideColors = { normal: '#ded9ce', mod: '#bdbab1', orange: '#bc702d' };
const topColors = { normal: '#f1ede3', mod: '#dbd7cc', orange: '#e3984a' };

function roundedSlab(width: number, depth: number, height: number, radius: number, y: number, color: string) {
  const bevel = Math.min(0.012, height * 0.24);
  const shape = roundedRectangle(width - 2 * bevel, depth - 2 * bevel, radius);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8,
  });
  geometry.rotateX(-Math.PI / 2).translate(0, y + bevel, 0);
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.12 }));
}

function texture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// 接触阴影只落在设备底部，桌面后沿保持清晰。
function contactShadow(parent: THREE.Group, map: THREE.Texture, width: number, depth: number, x: number, z: number) {
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  shadow.position.set(x, 0.002, z);
  parent.add(shadow);
  return shadow;
}

function createKeyboard(desk: THREE.Group, scene: THREE.Scene, layout: KeyboardLayout, z: number, devicesFacePet: boolean) {
  const board = new THREE.Group();
  // 键盘底壳与桌面平行，倾斜只由镜头产生。
  board.position.set(0.24, 0.001, z);
  board.rotation.y = devicesFacePet ? 0 : Math.PI;
  desk.add(board);
  const { keys, columns, rows } = layout;
  const { width, depth } = getKeyboardSize(layout);
  const shadowMap = texture(256, 128, ctx => {
    ctx.filter = 'blur(6px)';
    ctx.fillStyle = 'rgba(19,21,24,0.52)';
    ctx.beginPath();
    ctx.roundRect(13, 15, 230, 98, 12);
    ctx.fill();
  });
  contactShadow(desk, shadowMap, width + 0.20, depth + 0.16, board.position.x, board.position.z);
  board.add(
    roundedSlab(width - 0.038, depth - 0.030, 0.021, 0.030, 0, '#24272b'),
    roundedSlab(width, depth, 0.090, 0.030, 0.016, '#42464a'),
    roundedSlab(width - 0.022, depth - 0.022, 0.016, 0.029, 0.104, '#505459'),
    roundedSlab(width - 0.078, depth - 0.078, 0.008, 0.027, 0.116, '#26292b'),
  );
  const capOutline = roundedRectangle(0.82, 0.82, 0.065);
  const sideGeo = new THREE.ExtrudeGeometry(capOutline, {
    depth: 0.74, bevelSize: 0.077, bevelThickness: 0.13, bevelSegments: 3, curveSegments: 4,
  }).rotateX(-Math.PI / 2).translate(0, 0.13, 0);
  const topGeo = new THREE.ShapeGeometry(capOutline, 4);
  const position = topGeo.attributes.position;
  const uv = topGeo.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / 0.82 + 0.5, position.getY(i) / 0.82 + 0.5);
  }
  topGeo.rotateX(-Math.PI / 2).translate(0, 1.002, 0);
  const cell = 128;
  const padding = 16;
  const cols = 8;
  const atlasWidth = cols * cell, atlasHeight = Math.ceil(keys.length / cols) * cell;
  const rects = new Float32Array(keys.length * 4);
  const atlas = texture(atlasWidth, atlasHeight, ctx => {
    keys.forEach((key, index) => {
      const x = index % cols * cell, y = Math.floor(index / cols) * cell;
      const accent = key.accent ?? 'normal';
      ctx.fillStyle = topColors[accent];
      ctx.fillRect(x, y, cell, cell);
      const gradient = ctx.createLinearGradient(0, y, 0, y + cell);
      gradient.addColorStop(0, 'rgba(255,255,255,0.23)');
      gradient.addColorStop(0.38, 'rgba(255,255,255,0.03)');
      gradient.addColorStop(1, 'rgba(42,37,29,0.15)');
      ctx.fillStyle = gradient;
      ctx.fillRect(x, y, cell, cell);
      if (key.id !== 'space') {
        const label = key.label;
        ctx.save();
        ctx.translate(x + cell / 2, y + cell / 2);
        ctx.rotate(Math.PI);
        const capAspect = (key.width - 0.13) / (key.height - 0.13);
        ctx.scale(1 / capAspect, 1);
        ctx.font = `700 ${(label.length > 2 ? 49 : 68) / key.height}px Verdana, "Segoe UI Symbol", sans-serif`;
        ctx.fillStyle = '#181a19';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 0, (cell - 2 * padding - 12) * capAspect);
        ctx.restore();
      }
      rects.set([(x + padding) / atlasWidth, 1 - (y + cell - padding) / atlasHeight,
        (cell - 2 * padding) / atlasWidth, (cell - 2 * padding) / atlasHeight], index * 4);
    });
  });
  // 斜视缩小时按两个方向采样，减少键帽字样闪烁或糊成一点。
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.anisotropy = 8;
  const tints = new THREE.InstancedBufferAttribute(new Float32Array(keys.length * 3).fill(1), 3);
  tints.setUsage(THREE.DynamicDrawUsage);
  topGeo.setAttribute('keyUv', new THREE.InstancedBufferAttribute(rects, 4));
  topGeo.setAttribute('keyTint', tints);
  const topMaterial = new THREE.ShaderMaterial({
    uniforms: { atlas: { value: atlas } },
    vertexShader: `
      attribute vec4 keyUv;
      attribute vec3 keyTint;
      varying vec2 atlasUv;
      varying vec3 tint;
      void main() {
        atlasUv = keyUv.xy + uv * keyUv.zw;
        tint = keyTint;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec2 atlasUv;
      varying vec3 tint;
      void main() {
        gl_FragColor = vec4(texture2D(atlas, atlasUv).rgb * tint, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const side = new THREE.InstancedMesh(sideGeo, new THREE.MeshStandardMaterial({ roughness: 0.72 }), keys.length);
  const top = new THREE.InstancedMesh(topGeo, topMaterial, keys.length);
  side.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  top.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  side.frustumCulled = top.frustumCulled = false;
  board.add(side, top);
  const cap = new THREE.Object3D();
  const tint = new THREE.Color();
  const entries = keys.map((key, index) => ({
    key, index,
    x: (columns / 2 - key.x - key.width / 2) * keyUnit,
    z: (rows / 2 - key.y - key.height / 2) * keyUnit,
    width: (key.width - 0.13) * keyUnit, length: (key.height - 0.13) * keyUnit,
    down: false, until: 0, depth: 0, glow: 0,
  }));
  type Entry = typeof entries[number];
  const byCode = new Map<number, Entry>();
  const active = new Set<Entry>();
  const popups: { sprite: THREE.Sprite; y: number; start: number }[] = [];
  function placeKey(entry: Entry) {
    cap.position.set(entry.x, capBase - entry.depth, entry.z);
    cap.scale.set(entry.width, capHeight, entry.length);
    cap.updateMatrix();
    side.setMatrixAt(entry.index, cap.matrix);
    top.setMatrixAt(entry.index, cap.matrix);
  }
  for (const entry of entries) {
    placeKey(entry);
    side.setColorAt(entry.index, tint.set(sideColors[entry.key.accent ?? 'normal']));
    if (entry.key.code !== undefined) byCode.set(entry.key.code, entry);
  }

  function removePopup(index: number) {
    const [{ sprite }] = popups.splice(index, 1);
    scene.remove(sprite);
    sprite.material.map?.dispose();
    sprite.material.dispose();
  }

  function showPopup(entry: Entry, now: number) {
    const label = entry.key.label || '␣';
    const width = Math.max(114, label.length * 28 + 44);
    const map = texture(width, 110, ctx => {
      ctx.beginPath();
      ctx.roundRect(4, 5, width - 8, 100, 24);
      ctx.fillStyle = topColors[entry.key.accent ?? 'normal'];
      ctx.fill();
      ctx.strokeStyle = '#24262e';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.font = '700 48px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#181a20';
      ctx.fillText(label, width / 2, 57, width - 24);
    });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, depthWrite: false }));
    sprite.renderOrder = 40;
    sprite.scale.set(0.25 * width / 110, 0.25, 1);
    sprite.position.copy(board.localToWorld(new THREE.Vector3(entry.x, capBase + capHeight + 0.14, entry.z)));
    if (popups.length === 5) removePopup(0);
    popups.push({ sprite, y: sprite.position.y, start: now });
    scene.add(sprite);
  }

  return {
    clearProjections() {
      while (popups.length) removePopup(popups.length - 1);
    },
    releaseInput() {
      for (const entry of active) {
        entry.down = false;
        entry.until = 0;
      }
    },
    pickKey(ray: THREE.Raycaster) {
      const hit = ray.intersectObject(side)[0];
      return hit?.instanceId === undefined ? undefined : entries[hit.instanceId].key.code;
    },
    handleKey(code: number, down: boolean, now: number, showLabel = true) {
      const key = byCode.get(code);
      if (!key) return;
      if (down) {
        if (!key.down) {
          if (showLabel) showPopup(key, now);
          active.delete(key);
        }
        key.until = now + 65;
      }
      // Pause 键在部分键盘上没有松开事件，始终使用短按动画。
      key.down = down && code !== 0x13;
      active.add(key);
    },
    update(now: number, dt: number) {
      for (let i = popups.length - 1; i >= 0; i--) {
        const popup = popups[i];
        const age = now - popup.start;
        if (age >= 550) {
          removePopup(i);
        } else {
          popup.sprite.position.y = popup.y + Math.min(1, age / 550) * 0.12;
          popup.sprite.material.opacity = 1 - THREE.MathUtils.smoothstep(age, 180, 550);
        }
      }
      if (!active.size) return;
      for (const entry of active) {
        const pressed = entry.down || now < entry.until;
        entry.depth += ((pressed ? 0.032 : 0) - entry.depth) * approach(pressed ? 62 : 24, dt);
        entry.glow += ((pressed ? 1 : 0) - entry.glow) * approach(pressed ? 44 : 6.5, dt);
        if (!pressed && entry.depth < 0.00025 && entry.glow < 0.002) {
          entry.depth = entry.glow = 0;
          active.delete(entry);
        }
        placeKey(entry);
        tint.copy(white).lerp(hitColor, entry.glow * 0.9);
        tints.setXYZ(entry.index, tint.r, tint.g, tint.b);
      }
      side.instanceMatrix.needsUpdate = top.instanceMatrix.needsUpdate = tints.needsUpdate = true;
    },
  };
}

function createMouse(desk: THREE.Group, shadowMap: THREE.Texture, x: number, z: number, devicesFacePet: boolean) {
  const home = new THREE.Vector3(x, 0.001, z);
  const mouse = new THREE.Group();
  const shape = new THREE.Group();
  shape.rotation.y = -0.05 + (devicesFacePet ? 0 : Math.PI);
  mouse.position.copy(home);
  mouse.add(shape);
  desk.add(mouse);
  const width = 0.157, height = 0.105, length = 0.253;
  const shellBase = 0.020;
  // 让两端比椭圆更饱满，外壳、底座和按键都沿同一个圆角轮廓。
  const widthAt = (z: number) => THREE.MathUtils.lerp(1, Math.sqrt(1 + z * z), 0.9) * (1 - 0.02 * z);
  const heightAt = (z: number) => 1 - 0.15 * z;
  const shadow = contactShadow(desk, shadowMap, width * 2.9, length * 2.75, home.x, home.z);
  const geometry = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const vertices = geometry.attributes.position;
  const colors: number[] = [];
  const top = new THREE.Color('#e8e5dd'), side = new THREE.Color('#c3c1b9'), mixed = new THREE.Color();
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    vertices.setXYZ(i, x * widthAt(z), y * heightAt(z), z);
    mixed.copy(side).lerp(top, THREE.MathUtils.smoothstep(y, 0.08, 0.76));
    colors.push(mixed.r, mixed.g, mixed.b);
  }
  geometry.computeVertexNormals();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
  dome.scale.set(width, height, length);
  dome.position.y = shellBase;
  const skirtGeometry = new THREE.CylinderGeometry(1, 0.92, shellBase, 48);
  const skirtPositions = skirtGeometry.attributes.position;
  for (let i = 0; i < skirtPositions.count; i++) {
    const z = skirtPositions.getZ(i);
    skirtPositions.setXYZ(i, skirtPositions.getX(i) * widthAt(z) * width, skirtPositions.getY(i), z * length);
  }
  skirtGeometry.computeVertexNormals();
  const skirt = new THREE.Mesh(skirtGeometry, new THREE.MeshStandardMaterial({ color: '#55595c', roughness: 0.67 }));
  skirt.position.y = shellBase / 2;
  shape.add(skirt, dome);
  function onTop(x: number, z: number) {
    const dz = z / length;
    return shellBase + height * heightAt(dz) *
      Math.sqrt(Math.max(0, 1 - (x / (width * widthAt(dz))) ** 2 - dz ** 2));
  }
  const seamMaterial = new THREE.MeshBasicMaterial({ color: '#676965' });
  function seam(point: (t: number) => [number, number], radius: number) {
    const points = Array.from({ length: 15 }, (_, index) => {
      const [x, z] = point(index / 14);
      return new THREE.Vector3(x, onTop(x, z) + 0.0015, z);
    });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 18, radius, 4), seamMaterial);
    mesh.renderOrder = 6;
    shape.add(mesh);
  }
  seam(t => [0, THREE.MathUtils.lerp(0.035, length * 0.96, t)], 0.0027);
  seam(t => [THREE.MathUtils.lerp(-width * 0.83, width * 0.83, t), 0.031 + 0.012 * Math.sin(Math.PI * t)], 0.0023);
  const wheelIdle = new THREE.Color('#484b4b');
  const ribIdle = new THREE.Color('#747674');
  const scrollColor = new THREE.Color('#6cd5f2');
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: wheelIdle, roughness: 0.76 });
  const wheel = new THREE.Group();
  const wheelZ = length * 0.46;
  wheel.position.set(0, onTop(0, wheelZ) - 0.015, wheelZ);
  wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.034, 24).rotateZ(Math.PI / 2), wheelMaterial));
  const ribGeometry = new THREE.BoxGeometry(0.034, 0.003, 0.005);
  const ribMaterial = new THREE.MeshStandardMaterial({ color: ribIdle, roughness: 0.83 });
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    const rib = new THREE.Mesh(ribGeometry, ribMaterial);
    rib.position.set(0, Math.cos(angle) * 0.034, Math.sin(angle) * 0.034);
    rib.rotation.x = angle;
    wheel.add(rib);
  }
  shape.add(wheel);
  const scrollMap = texture(72, 72, ctx => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(17, 46);
    ctx.lineTo(36, 26);
    ctx.lineTo(55, 46);
    ctx.strokeStyle = '#16343f';
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.strokeStyle = '#88e2ff';
    ctx.lineWidth = 6;
    ctx.stroke();
  });
  const scrollMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: scrollMap, depthTest: false, depthWrite: false }));
  scrollMark.scale.set(0.18, 0.18, 1);
  scrollMark.renderOrder = 16;
  scrollMark.visible = false;
  shape.add(scrollMark);
  const buttons = [1, -1].map(sign => {
    const plateGeo = new THREE.PlaneGeometry(1, 1, 8, 8);
    const pos = plateGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const angle = (0.5 - pos.getY(i)) * Math.PI * 0.46;
      const radius = 0.05 + (pos.getX(i) + 0.5) * 0.94;
      const x = sign * Math.max(0.010, Math.cos(angle) * radius * width * 0.94);
      const z = Math.max(0.004, Math.sin(angle) * radius * length * 0.94);
      pos.setXYZ(i, x, onTop(x, z) + 0.004, z);
    }
    const plate = new THREE.Mesh(plateGeo, new THREE.MeshBasicMaterial({
      color: sign > 0 ? '#b8ed50' : '#ff8054', transparent: true,
      opacity: 0, depthWrite: false, side: THREE.DoubleSide,
    }));
    plate.visible = false;
    plate.renderOrder = 5;
    shape.add(plate);
    return { plate, down: false, until: 0, press: 0 };
  });
  const target = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const velocity = new THREE.Vector3();
  const force = new THREE.Vector3();
  let lastPointer: [number, number] | undefined;
  let wheelTravel = 0;
  let lastScroll = -Infinity;
  let middleDown = false;
  return {
    releaseInput() {
      lastPointer = undefined;
      target.set(0, 0, 0);
      middleDown = false;
      wheelTravel = 0;
      lastScroll = -Infinity;
      for (const button of buttons) {
        button.down = false;
        button.until = 0;
      }
    },
    move(x: number, y: number, viewAngle: number) {
      if (lastPointer) {
        // 从屏幕方向换算到斜放的桌面，鼠标外壳的朝向不参与计算。
        const angle = THREE.MathUtils.degToRad(viewAngle);
        const across = Math.cos(angle);
        const depth = Math.sin(angle);
        const dx = (x - lastPointer[0]) * 0.001;
        const dy = (y - lastPointer[1]) * 0.001;
        target.x = THREE.MathUtils.clamp(target.x + dx * across + dy * depth, -0.09, 0.075);
        target.z = THREE.MathUtils.clamp(target.z - dx * depth + dy * across, -0.07, 0.07);
      }
      lastPointer = [x, y];
    },
    button(code: number, down: boolean, now: number) {
      if (code === 3) middleDown = down;
      const button = buttons[code - 1];
      if (!button) return;
      button.down = down;
      if (down) button.until = now + 155;
    },
    scroll(delta: number, now: number) {
      if (delta === 0) return;
      wheelTravel += THREE.MathUtils.clamp(delta / 120, -3, 3) * Math.PI / 3;
      lastScroll = now;
      scrollMark.material.rotation = delta > 0 ? 0 : Math.PI;
    },
    update(now: number, dt: number) {
      target.multiplyScalar(Math.exp(-1.6 * dt));
      const steps = Math.max(1, Math.ceil(dt * 240));
      const step = dt / steps, speed = Math.PI * 11;
      for (let i = 0; i < steps; i++) {
        force.subVectors(target, offset).multiplyScalar(speed * speed);
        force.addScaledVector(velocity, -2 * 0.78 * speed);
        velocity.addScaledVector(force, step);
        offset.addScaledVector(velocity, step);
      }
      mouse.position.copy(home).add(offset);
      shadow.position.x = mouse.position.x;
      shadow.position.z = mouse.position.z;
      for (const button of buttons) {
        const pressed = button.down || now < button.until;
        button.press += ((pressed ? 1 : 0) - button.press) * approach(pressed ? 54 : 14, dt);
        button.plate.material.opacity = 0.88 * button.press;
        button.plate.visible = button.press > 0.005;
      }
      const stepAngle = wheelTravel * approach(22, dt);
      wheel.rotation.x = (wheel.rotation.x + stepAngle) % (Math.PI * 2);
      wheelTravel -= stepAngle;
      // 滚轮在小尺寸下只占几像素，用短暂的方向标记补足转动反馈。
      const scrollAge = now - lastScroll;
      const wheelGlow = 1 - THREE.MathUtils.smoothstep(scrollAge, 110, 375);
      wheelMaterial.color.copy(wheelIdle).lerp(middleDown ? hitColor : scrollColor, middleDown ? 1 : wheelGlow);
      ribMaterial.color.copy(ribIdle).lerp(scrollColor, wheelGlow * 0.86);
      scrollMark.visible = wheelGlow > 0;
      if (scrollMark.visible) {
        scrollMark.position.set(0, 0.19 + Math.min(scrollAge / 375, 1) * 0.055, wheelZ);
        scrollMark.material.opacity = wheelGlow;
      }
    },
  };
}

export function createDevices(desk: THREE.Group, scene: THREE.Scene, layout: KeyboardLayout, devicesFacePet: boolean) {
  const shadow = texture(96, 96, ctx => {
    const gradient = ctx.createRadialGradient(48, 48, 10, 48, 48, 48);
    gradient.addColorStop(0, 'rgba(19,21,24,0.53)');
    gradient.addColorStop(0.58, 'rgba(19,21,24,0.24)');
    gradient.addColorStop(1, 'rgba(19,21,24,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 96, 96);
  });
  const { width, depth } = getKeyboardSize(layout);
  const keyboardZ = 1.525 - depth / 2;
  const mouseX = 0.24 - width / 2 - 0.245;
  return {
    keyboard: createKeyboard(desk, scene, layout, keyboardZ, devicesFacePet),
    mouse: createMouse(desk, shadow, mouseX, keyboardZ - 0.12, devicesFacePet),
  };
}
