import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import type { AvatarEmotion, AvatarGesture, SceneTheme } from "../types";

export interface VowelWeights {
  aa: number;
  ih: number;
  ou: number;
  ee: number;
  oh: number;
}

export interface MarinSceneState {
  emotion: AvatarEmotion;
  gesture: AvatarGesture;
  mouthOpen: number;
  vowels: VowelWeights;
  isSpeaking: boolean;
  isListening: boolean;
  lookTargetX: number;
  lookTargetY: number;
  gestureIntensity: number;
  theme: SceneTheme;
}

function createBackdropTexture(theme: SceneTheme): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (theme === "park") {
    grad.addColorStop(0, "#D9E8D2");
    grad.addColorStop(0.45, "#F2EFE4");
    grad.addColorStop(0.76, "#DCE4CA");
    grad.addColorStop(1, "#B8C7A5");
  } else if (theme === "sunset") {
    grad.addColorStop(0, "#4B3B6B");
    grad.addColorStop(0.42, "#D98A7C");
    grad.addColorStop(0.76, "#F7C59F");
    grad.addColorStop(1, "#E3A587");
  } else {
    grad.addColorStop(0, "#080711");
    grad.addColorStop(0.5, "#100D1D");
    grad.addColorStop(0.85, "#171225");
    grad.addColorStop(1, "#0B0913");
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const bokehColors =
    theme === "park"
      ? ["rgba(255,252,235,0.36)", "rgba(182,208,154,0.28)", "rgba(255,230,196,0.28)"]
      : theme === "sunset"
      ? ["rgba(255,222,186,0.28)", "rgba(255,168,150,0.22)", "rgba(255,244,214,0.24)"]
      : ["rgba(255,176,120,0.06)", "rgba(148,156,238,0.07)", "rgba(220,160,210,0.05)"];

  for (let i = 0; i < 24; i++) {
    const bx = (i * 97) % 512;
    const by = (i * 61 + 40) % 440;
    const br = 20 + ((i * 19) % 46);
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = bokehColors[i % bokehColors.length];
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDarkWoodFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#1E1515";
  ctx.fillRect(0, 0, 512, 512);

  const plankHeight = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankHeight;
    const shade = (row % 3) * 4;
    ctx.fillStyle = `rgb(${29 + shade}, ${20 + shade}, ${21 + shade})`;
    ctx.fillRect(0, y + 2, 512, plankHeight - 3);

    // Subtle wood grain streaks
    ctx.strokeStyle = "rgba(12, 8, 9, 0.35)";
    ctx.lineWidth = 1.5;
    for (let g = 0; g < 6; g++) {
      const gy = y + 8 + g * 9;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + ((row + g) % 3) - 1, 340, gy - ((row + g) % 2), 512, gy);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = "#100B0B";
    ctx.fillRect(0, y, 512, 2);
    const splitX = ((row * 173 + 90) % 420) + 45;
    ctx.fillRect(splitX, y, 2, plankHeight);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function createNightWindowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 320);
  grad.addColorStop(0, "#050816");
  grad.addColorStop(0.55, "#0D1530");
  grad.addColorStop(1, "#182144");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 320);

  // Soft moonlight halo
  const halo = ctx.createRadialGradient(178, 76, 8, 178, 76, 95);
  halo.addColorStop(0, "rgba(220, 232, 255, 0.36)");
  halo.addColorStop(0.45, "rgba(130, 155, 235, 0.12)");
  halo.addColorStop(1, "rgba(15, 22, 50, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 256, 320);

  // Crescent moon
  ctx.fillStyle = "#F4F6FF";
  ctx.beginPath();
  ctx.arc(178, 76, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0A1024";
  ctx.beginPath();
  ctx.arc(186, 70, 18, 0, Math.PI * 2);
  ctx.fill();

  // Twinkling stars
  for (let i = 0; i < 42; i++) {
    const sx = (i * 59 + 19) % 244 + 6;
    const sy = (i * 41 + 13) % 210 + 8;
    const sr = i % 5 === 0 ? 1.8 : 1.0;
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.85)" : "rgba(195,212,255,0.55)";
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant dark city roofline silhouette at bottom
  ctx.fillStyle = "#060913";
  ctx.fillRect(0, 272, 256, 48);
  const heights = [24, 38, 18, 44, 28, 52, 20, 34];
  for (let i = 0; i < heights.length; i++) {
    ctx.fillRect(i * 32, 272 - heights[i], 30, heights[i]);
  }
  ctx.fillStyle = "rgba(255, 214, 145, 0.5)";
  ctx.fillRect(42, 246, 3, 4);
  ctx.fillRect(108, 238, 3, 4);
  ctx.fillRect(170, 230, 3, 4);
  ctx.fillRect(177, 230, 3, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPosterTexture(variant: "anime" | "moon"): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (variant === "anime") {
    grad.addColorStop(0, "#2B1E3E");
    grad.addColorStop(0.5, "#6E355C");
    grad.addColorStop(1, "#D67B8A");
  } else {
    grad.addColorStop(0, "#151936");
    grad.addColorStop(0.6, "#2E2754");
    grad.addColorStop(1, "#573C6A");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 192, 256);

  ctx.fillStyle = variant === "anime" ? "rgba(255,220,200,0.85)" : "rgba(220,230,255,0.85)";
  ctx.beginPath();
  ctx.arc(96, 98, variant === "anime" ? 36 : 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#161120";
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(0, 178);
  ctx.lineTo(54, 152);
  ctx.lineTo(118, 185);
  ctx.lineTo(192, 146);
  ctx.lineTo(192, 256);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheekBlushTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 80;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createRadialGradient(64, 40, 6, 64, 40, 56);
  grad.addColorStop(0, "rgba(255, 86, 128, 0.88)");
  grad.addColorStop(0.55, "rgba(255, 118, 152, 0.45)");
  grad.addColorStop(1, "rgba(255, 130, 165, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 80);

  // Delicate anime blush diagonal hatch lines
  ctx.strokeStyle = "rgba(255, 58, 108, 0.55)";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    const cx = 64 + i * 16;
    ctx.beginPath();
    ctx.moveTo(cx - 5, 50);
    ctx.lineTo(cx + 5, 29);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class MarinVrmScene {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;
  public readonly isSoftwareGl: boolean;

  private vrm: VRM | null = null;
  private genericModel: THREE.Object3D | null = null;
  private readonly lookAtTarget = new THREE.Object3D();

  private readonly backdropMesh: THREE.Mesh;
  private readonly backdropMat: THREE.MeshBasicMaterial;
  private readonly floorMesh: THREE.Mesh;
  private readonly floorMat: THREE.MeshStandardMaterial;
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleSeeds: Array<{
    x: number;
    y: number;
    z: number;
    speed: number;
    phase: number;
    scale: number;
  }> = [];

  private readonly keyLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly bedroomGroup: THREE.Group;
  private readonly lampLight: THREE.PointLight;
  private readonly moonAccentLight: THREE.PointLight;
  private readonly fairyMesh: THREE.InstancedMesh;
  private readonly fairyBasePositions: THREE.Vector3[] = [];
  private readonly darkWoodTex: THREE.CanvasTexture;
  private readonly petalMat: THREE.MeshBasicMaterial;
  private readonly blushTex: THREE.CanvasTexture;
  private readonly blushMat: THREE.MeshBasicMaterial;
  private blushGroup: THREE.Group | null = null;
  private hasVroidFaceMorphs = false;
  private isVrm0 = true;
  private headRestY = 1.46;
  private faceMorphTargets: Array<{
    mesh: THREE.SkinnedMesh;
    dict: Record<string, number>;
  }> = [];

  private readonly tempMatrix = new THREE.Matrix4();
  private readonly tempEuler = new THREE.Euler();
  private readonly tempScale = new THREE.Vector3();
  private readonly tempVec = new THREE.Vector3();

  private timer = new THREE.Timer();
  private frameId = 0;
  private disposed = false;
  private currentTheme: SceneTheme;

  // Blink & damped animation states
  private blinkTimer = 2.4;
  private blinkPhase = 0;
  private smoothMouth = 0;
  private blushWeight = 0;
  private shyBrowWeight = 0;
  private wideEyeWeight = 0;
  private shyMouthWeight = 0;
  private smileLipWeight = 0;
  private closeLipWeight = 0;
  private eyeJoyWeight = 0;
  private eyeFunWeight = 0;
  private eyeSorrowWeight = 0;
  private browJoyWeight = 0;
  private browSurprisedWeight = 0;
  private exprWeights: Record<string, number> = {
    happy: 0,
    angry: 0,
    sad: 0,
    relaxed: 0,
    surprised: 0,
    aa: 0,
    ih: 0,
    ou: 0,
    ee: 0,
    oh: 0,
    blink: 0,
  };

  private state: MarinSceneState = {
    emotion: "happy",
    gesture: "idle",
    mouthOpen: 0,
    vowels: { aa: 0, ih: 0, ou: 0, ee: 0, oh: 0 },
    isSpeaking: false,
    isListening: false,
    lookTargetX: 0,
    lookTargetY: 0,
    gestureIntensity: 1,
    theme: "bedroom",
  };

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(container: HTMLElement, initialTheme: SceneTheme = "bedroom") {
    this.currentTheme = initialTheme;
    this.state.theme = initialTheme;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement("canvas").getContext("webgl2");
        if (!probe) return true;
        const ext = probe.getExtension("WEBGL_debug_renderer_info");
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension("WEBGL_lose_context")?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xe2ebd5, 0.045);

    this.camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 40);
    this.camera.position.set(0, 1.32, 1.35);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    // OrbitControls for smooth inspection & zoom
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 1.24, 0);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 0.55;
    this.controls.maxDistance = 3.2;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.minPolarAngle = Math.PI * 0.25;
    this.controls.enablePan = true;
    this.controls.update();

    // Environment Map
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmremGenerator.dispose();

    // Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xfff7eb, 0xb6c4a8, 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff3e4, 1.35);
    this.keyLight.position.set(1.5, 2.6, 2.2);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -1.5;
    this.keyLight.shadow.camera.right = 1.5;
    this.keyLight.shadow.camera.top = 2.4;
    this.keyLight.shadow.camera.bottom = -0.2;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xffd7e6, 0.7);
    this.rimLight.position.set(-1.6, 2.0, -1.5);
    this.scene.add(this.rimLight);

    // LookAt target placed in front of avatar
    this.lookAtTarget.position.set(0, 1.45, 2.0);
    this.scene.add(this.lookAtTarget);

    // Scenic backdrop dome
    const backdropGeo = new THREE.SphereGeometry(14, 32, 24);
    const backdropTex = createBackdropTexture(initialTheme);
    this.backdropMat = new THREE.MeshBasicMaterial({
      map: backdropTex,
      side: THREE.BackSide,
      fog: false,
    });
    this.backdropMesh = new THREE.Mesh(backdropGeo, this.backdropMat);
    this.scene.add(this.backdropMesh);
    this.disposables.push(backdropGeo, backdropTex, this.backdropMat);

    // Ground disc / floor
    const floorGeo = new THREE.CircleGeometry(5.2, 48);
    floorGeo.rotateX(-Math.PI / 2);
    this.darkWoodTex = createDarkWoodFloorTexture();
    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.darkWoodTex,
      roughness: 0.78,
      metalness: 0.04,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);
    this.disposables.push(floorGeo, this.darkWoodTex, this.floorMat);

    // Dark Bedroom 3D Environment Group
    this.bedroomGroup = new THREE.Group();
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x151220,
      roughness: 0.94,
      metalness: 0.02,
    });
    const trimWoodMat = new THREE.MeshStandardMaterial({
      color: 0x1b1315,
      roughness: 0.65,
      metalness: 0.06,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0x0c0a12,
      roughness: 0.96,
    });
    this.disposables.push(wallMat, trimWoodMat, ceilingMat);

    // Walls & Ceiling (front stays open for unobstructed camera orbit)
    const backWallGeo = new THREE.PlaneGeometry(6.2, 3.6);
    const backWall = new THREE.Mesh(backWallGeo, wallMat);
    backWall.position.set(0, 1.8, -1.95);
    backWall.receiveShadow = true;
    this.bedroomGroup.add(backWall);

    const sideWallGeo = new THREE.PlaneGeometry(4.8, 3.6);
    const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.position.set(-2.9, 1.8, 0.45);
    this.bedroomGroup.add(leftWall);

    const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
    rightWall.rotation.y = -Math.PI / 2;
    rightWall.position.set(2.9, 1.8, 0.45);
    this.bedroomGroup.add(rightWall);

    const ceilingGeo = new THREE.PlaneGeometry(6.2, 4.8);
    const ceiling = new THREE.Mesh(ceilingGeo, ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 3.55, 0.45);
    this.bedroomGroup.add(ceiling);

    const baseboardGeo = new THREE.BoxGeometry(6.2, 0.11, 0.04);
    const baseboard = new THREE.Mesh(baseboardGeo, trimWoodMat);
    baseboard.position.set(0, 0.055, -1.93);
    this.bedroomGroup.add(baseboard);
    this.disposables.push(backWallGeo, sideWallGeo, ceilingGeo, baseboardGeo);

    // Plush circular bedside rug under Marin
    const rugGeo = new THREE.CylinderGeometry(0.95, 0.97, 0.012, 48);
    const rugMat = new THREE.MeshStandardMaterial({
      color: 0x261c2c,
      roughness: 0.96,
      metalness: 0.0,
    });
    const rugRimGeo = new THREE.TorusGeometry(0.94, 0.014, 10, 48);
    rugRimGeo.rotateX(Math.PI / 2);
    const rugRimMat = new THREE.MeshStandardMaterial({
      color: 0x4b314b,
      roughness: 0.92,
    });
    const rugMesh = new THREE.Mesh(rugGeo, rugMat);
    rugMesh.position.y = 0.006;
    rugMesh.receiveShadow = true;
    const rugRim = new THREE.Mesh(rugRimGeo, rugRimMat);
    rugRim.position.y = 0.01;
    this.bedroomGroup.add(rugMesh, rugRim);
    this.disposables.push(rugGeo, rugMat, rugRimGeo, rugRimMat);

    // Moonlit Night Window (back-left)
    const windowGroup = new THREE.Group();
    windowGroup.position.set(-0.68, 1.48, -1.93);
    const nightTex = createNightWindowTexture();
    const skyPaneGeo = new THREE.PlaneGeometry(0.96, 1.18);
    const skyPaneMat = new THREE.MeshStandardMaterial({
      map: nightTex,
      emissiveMap: nightTex,
      emissive: new THREE.Color(0xdde6ff),
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const skyPane = new THREE.Mesh(skyPaneGeo, skyPaneMat);
    windowGroup.add(skyPane);

    const winFrameVGeo = new THREE.BoxGeometry(0.05, 1.24, 0.06);
    const winFrameHGeo = new THREE.BoxGeometry(1.06, 0.05, 0.06);
    const mullionVGeo = new THREE.BoxGeometry(0.025, 1.18, 0.035);
    const mullionHGeo = new THREE.BoxGeometry(0.96, 0.025, 0.035);
    const sillGeo = new THREE.BoxGeometry(1.14, 0.04, 0.14);

    const fLeft = new THREE.Mesh(winFrameVGeo, trimWoodMat);
    fLeft.position.set(-0.505, 0, 0.02);
    const fRight = new THREE.Mesh(winFrameVGeo, trimWoodMat);
    fRight.position.set(0.505, 0, 0.02);
    const fTop = new THREE.Mesh(winFrameHGeo, trimWoodMat);
    fTop.position.set(0, 0.605, 0.02);
    const fBot = new THREE.Mesh(sillGeo, trimWoodMat);
    fBot.position.set(0, -0.605, 0.045);
    const mulV = new THREE.Mesh(mullionVGeo, trimWoodMat);
    mulV.position.set(0, 0, 0.015);
    const mulH = new THREE.Mesh(mullionHGeo, trimWoodMat);
    mulH.position.set(0, 0.05, 0.015);
    windowGroup.add(fLeft, fRight, fTop, fBot, mulV, mulH);

    // Draped bedroom curtains
    const curtainMat = new THREE.MeshStandardMaterial({
      color: 0x1e1930,
      roughness: 0.9,
      metalness: 0.02,
    });
    const curtainPanelGeo = new THREE.CylinderGeometry(0.05, 0.065, 1.42, 10);
    for (let side of [-1, 1]) {
      for (let p = 0; p < 3; p++) {
        const fold = new THREE.Mesh(curtainPanelGeo, curtainMat);
        fold.position.set(side * (0.48 + p * 0.07), -0.02, 0.06 + (p % 2) * 0.012);
        windowGroup.add(fold);
      }
    }
    const rodGeo = new THREE.CylinderGeometry(0.014, 0.014, 1.38, 12);
    rodGeo.rotateZ(Math.PI / 2);
    const rod = new THREE.Mesh(rodGeo, trimWoodMat);
    rod.position.set(0, 0.69, 0.06);
    windowGroup.add(rod);
    this.bedroomGroup.add(windowGroup);
    this.disposables.push(
      nightTex,
      skyPaneGeo,
      skyPaneMat,
      winFrameVGeo,
      winFrameHGeo,
      mullionVGeo,
      mullionHGeo,
      sillGeo,
      curtainMat,
      curtainPanelGeo,
      rodGeo
    );

    // Cozy Bed (back-right corner)
    const bedGroup = new THREE.Group();
    bedGroup.position.set(1.42, 0, -1.16);
    const headboardGeo = new THREE.BoxGeometry(1.48, 0.96, 0.08);
    const headboardMat = new THREE.MeshStandardMaterial({
      color: 0x241c2c,
      roughness: 0.85,
    });
    const headboard = new THREE.Mesh(headboardGeo, headboardMat);
    headboard.position.set(0, 0.48, -0.71);
    bedGroup.add(headboard);

    const bedBaseGeo = new THREE.BoxGeometry(1.46, 0.14, 1.46);
    const bedBase = new THREE.Mesh(bedBaseGeo, trimWoodMat);
    bedBase.position.set(0, 0.14, 0);
    bedGroup.add(bedBase);

    const mattressGeo = new THREE.BoxGeometry(1.4, 0.2, 1.4);
    const mattressMat = new THREE.MeshStandardMaterial({
      color: 0x2e283b,
      roughness: 0.88,
    });
    const mattress = new THREE.Mesh(mattressGeo, mattressMat);
    mattress.position.set(0, 0.3, 0);
    bedGroup.add(mattress);

    const duvetGeo = new THREE.BoxGeometry(1.44, 0.11, 1.02);
    const duvetMat = new THREE.MeshStandardMaterial({
      color: 0x251c33,
      roughness: 0.92,
    });
    const duvet = new THREE.Mesh(duvetGeo, duvetMat);
    duvet.position.set(0, 0.37, 0.2);
    bedGroup.add(duvet);

    const throwGeo = new THREE.BoxGeometry(1.46, 0.07, 0.36);
    const throwMat = new THREE.MeshStandardMaterial({
      color: 0x5c3048,
      roughness: 0.9,
    });
    const throwBlanket = new THREE.Mesh(throwGeo, throwMat);
    throwBlanket.position.set(0, 0.41, 0.52);
    bedGroup.add(throwBlanket);

    const pillowGeo = new THREE.BoxGeometry(0.46, 0.12, 0.28);
    const pillowMat = new THREE.MeshStandardMaterial({
      color: 0xc2b2cb,
      roughness: 0.88,
    });
    const pillowL = new THREE.Mesh(pillowGeo, pillowMat);
    pillowL.position.set(-0.32, 0.46, -0.5);
    pillowL.rotation.x = 0.22;
    const pillowR = new THREE.Mesh(pillowGeo, pillowMat);
    pillowR.position.set(0.32, 0.46, -0.5);
    pillowR.rotation.x = 0.22;
    bedGroup.add(pillowL, pillowR);
    this.bedroomGroup.add(bedGroup);
    this.disposables.push(
      headboardGeo,
      headboardMat,
      bedBaseGeo,
      mattressGeo,
      mattressMat,
      duvetGeo,
      duvetMat,
      throwGeo,
      throwMat,
      pillowGeo,
      pillowMat
    );

    // Nightstand & Glowing Bedside Lamp (positioned at x = 0.46 so it frames Marin even on mobile)
    const nightstandGroup = new THREE.Group();
    nightstandGroup.position.set(0.46, 0, -1.62);
    const tableBodyGeo = new THREE.BoxGeometry(0.42, 0.44, 0.36);
    const tableBody = new THREE.Mesh(tableBodyGeo, trimWoodMat);
    tableBody.position.set(0, 0.26, 0);
    nightstandGroup.add(tableBody);

    const tableLegGeo = new THREE.CylinderGeometry(0.018, 0.012, 0.06, 8);
    for (const lx of [-0.17, 0.17]) {
      for (const lz of [-0.14, 0.14]) {
        const leg = new THREE.Mesh(tableLegGeo, trimWoodMat);
        leg.position.set(lx, 0.03, lz);
        nightstandGroup.add(leg);
      }
    }

    const lampBaseGeo = new THREE.CylinderGeometry(0.045, 0.065, 0.08, 16);
    const lampBaseMat = new THREE.MeshStandardMaterial({
      color: 0x33273d,
      roughness: 0.4,
      metalness: 0.2,
    });
    const lampBase = new THREE.Mesh(lampBaseGeo, lampBaseMat);
    lampBase.position.set(0, 0.52, 0);

    const lampStemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.16, 10);
    const lampStem = new THREE.Mesh(lampStemGeo, trimWoodMat);
    lampStem.position.set(0, 0.62, 0);

    const shadeGeo = new THREE.CylinderGeometry(0.095, 0.145, 0.17, 20);
    const shadeMat = new THREE.MeshStandardMaterial({
      color: 0xffdfbe,
      emissive: new THREE.Color(0xff9d54),
      emissiveIntensity: 0.85,
      roughness: 0.8,
    });
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.set(0, 0.74, 0);
    nightstandGroup.add(lampBase, lampStem, shade);
    this.bedroomGroup.add(nightstandGroup);
    this.disposables.push(
      tableBodyGeo,
      tableLegGeo,
      lampBaseGeo,
      lampBaseMat,
      lampStemGeo,
      shadeGeo,
      shadeMat
    );

    // Framed Posters + Floating Manga Shelf on Back Wall
    const animePosterTex = createPosterTexture("anime");
    const moonPosterTex = createPosterTexture("moon");
    const poster1Geo = new THREE.PlaneGeometry(0.34, 0.46);
    const poster1Mat = new THREE.MeshStandardMaterial({
      map: animePosterTex,
      emissiveMap: animePosterTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.16,
      roughness: 0.6,
    });
    const frame1Geo = new THREE.BoxGeometry(0.38, 0.5, 0.02);
    const frame1 = new THREE.Mesh(frame1Geo, trimWoodMat);
    frame1.position.set(0.38, 1.56, -1.94);
    const poster1 = new THREE.Mesh(poster1Geo, poster1Mat);
    poster1.position.set(0.38, 1.56, -1.928);
    this.bedroomGroup.add(frame1, poster1);

    const poster2Geo = new THREE.PlaneGeometry(0.46, 0.34);
    const poster2Mat = new THREE.MeshStandardMaterial({
      map: moonPosterTex,
      emissiveMap: moonPosterTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.16,
      roughness: 0.6,
    });
    const frame2Geo = new THREE.BoxGeometry(0.5, 0.38, 0.02);
    const frame2 = new THREE.Mesh(frame2Geo, trimWoodMat);
    frame2.position.set(1.42, 1.48, -1.94);
    const poster2 = new THREE.Mesh(poster2Geo, poster2Mat);
    poster2.position.set(1.42, 1.48, -1.928);
    this.bedroomGroup.add(frame2, poster2);

    const shelfGeo = new THREE.BoxGeometry(0.58, 0.03, 0.15);
    const shelf = new THREE.Mesh(shelfGeo, trimWoodMat);
    shelf.position.set(0.38, 1.15, -1.87);
    this.bedroomGroup.add(shelf);

    // Manga books on shelf
    const bookGeo = new THREE.BoxGeometry(0.032, 0.15, 0.11);
    const bookColors = [0xd66886, 0x678fd1, 0xd4a96a, 0x9b74c9];
    bookColors.forEach((col, idx) => {
      const bMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 });
      const book = new THREE.Mesh(bookGeo, bMat);
      book.position.set(0.2 + idx * 0.036, 1.24, -1.86);
      this.bedroomGroup.add(book);
      this.disposables.push(bMat);
    });

    // Small glowing rose crystal accent on shelf
    const crystalGeo = new THREE.OctahedronGeometry(0.042, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xffa7cb,
      emissive: new THREE.Color(0xff5b9e),
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    const crystal = new THREE.Mesh(crystalGeo, crystalMat);
    crystal.position.set(0.54, 1.21, -1.85);
    this.bedroomGroup.add(crystal);

    this.disposables.push(
      animePosterTex,
      moonPosterTex,
      poster1Geo,
      poster1Mat,
      frame1Geo,
      poster2Geo,
      poster2Mat,
      frame2Geo,
      shelfGeo,
      bookGeo,
      crystalGeo,
      crystalMat
    );

    // Warm Fairy String Lights draped across the back wall
    const fairyCount = 26;
    const fairyGeo = new THREE.SphereGeometry(0.015, 8, 8);
    const fairyMat = new THREE.MeshBasicMaterial({ color: 0xffd599 });
    this.fairyMesh = new THREE.InstancedMesh(fairyGeo, fairyMat, fairyCount);
    this.fairyMesh.frustumCulled = false;
    for (let i = 0; i < fairyCount; i++) {
      const u = i / (fairyCount - 1);
      const fx = -1.75 + u * 3.6;
      const arch = Math.sin(u * Math.PI * 2);
      const fy = 1.92 - Math.abs(arch) * 0.16;
      const pos = new THREE.Vector3(fx, fy, -1.89);
      this.fairyBasePositions.push(pos);
      this.tempMatrix.makeTranslation(pos.x, pos.y, pos.z);
      this.fairyMesh.setMatrixAt(i, this.tempMatrix);
    }
    this.fairyMesh.instanceMatrix.needsUpdate = true;
    this.bedroomGroup.add(this.fairyMesh);
    this.disposables.push(fairyGeo, fairyMat);

    // Warm bedside lamp PointLight + soft cool moonlight PointLight (no shadow maps to keep <=1 shadow caster)
    this.lampLight = new THREE.PointLight(0xff9e58, 1.75, 4.6, 1.7);
    this.lampLight.position.set(0.46, 0.85, -1.52);
    this.bedroomGroup.add(this.lampLight);

    this.moonAccentLight = new THREE.PointLight(0x88a4ff, 0.95, 4.2, 1.6);
    this.moonAccentLight.position.set(-0.68, 1.52, -1.45);
    this.bedroomGroup.add(this.moonAccentLight);

    this.scene.add(this.bedroomGroup);

    // Subtle floating petals / warm dust motes
    const petalGeo = new THREE.PlaneGeometry(0.02, 0.014);
    this.petalMat = new THREE.MeshBasicMaterial({
      color: 0xffd9e2,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const petalCount = 30;
    this.particleMesh = new THREE.InstancedMesh(petalGeo, this.petalMat, petalCount);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < petalCount; i++) {
      this.particleSeeds.push({
        x: (Math.random() - 0.5) * 3.0,
        y: 0.3 + Math.random() * 1.9,
        z: -0.7 + Math.random() * 1.4,
        speed: 0.14 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
        scale: 0.6 + Math.random() * 0.85,
      });
    }
    this.scene.add(this.particleMesh);
    this.disposables.push(petalGeo, this.petalMat);

    this.blushTex = createCheekBlushTexture();
    this.blushMat = new THREE.MeshBasicMaterial({
      map: this.blushTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.disposables.push(this.blushTex, this.blushMat);

    this.applySceneTheme(initialTheme);
  }

  public async loadModel(
    url: string,
    onProgress?: (percent: number) => void
  ): Promise<void> {
    const loadOnce = () => {
      const loader = new GLTFLoader();
      loader.crossOrigin = "anonymous";
      loader.register((parser) => new VRMLoaderPlugin(parser));
      return new Promise<{
        scene: THREE.Group;
        userData: { vrm?: VRM };
      }>((resolve, reject) => {
        loader.load(
          url,
          (loaded) =>
            resolve(
              loaded as unknown as { scene: THREE.Group; userData: { vrm?: VRM } }
            ),
          (xhr) => {
            if (xhr.total > 0 && onProgress) {
              onProgress(Math.min(99, Math.round((xhr.loaded / xhr.total) * 100)));
            }
          },
          (err) => reject(err)
        );
      });
    };

    let gltf: { scene: THREE.Group; userData: { vrm?: VRM } } | null = null;
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (this.disposed) return;
      try {
        gltf = await loadOnce();
        break;
      } catch (err) {
        lastError = err;
        if (this.disposed || attempt === 2) break;
        await new Promise((r) => window.setTimeout(r, 700 * (attempt + 1)));
      }
    }

    if (this.disposed) return;
    if (!gltf) {
      throw lastError instanceof Error
        ? lastError
        : new Error("Failed to fetch 3D model.");
    }

    // Clear previous model if any
    if (this.blushGroup) {
      this.blushGroup.parent?.remove(this.blushGroup);
      this.blushGroup.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          (c as THREE.Mesh).geometry.dispose();
        }
      });
      this.blushGroup = null;
    }
    this.faceMorphTargets = [];
    this.hasVroidFaceMorphs = false;

    if (this.vrm) {
      this.scene.remove(this.vrm.scene);
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
    }
    if (this.genericModel) {
      this.scene.remove(this.genericModel);
      VRMUtils.deepDispose(this.genericModel);
      this.genericModel = null;
    }

    const vrm = gltf.userData.vrm;
    if (vrm) {
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
      VRMUtils.rotateVRM0(vrm);
      this.isVrm0 = vrm.meta?.metaVersion === "0" || Math.abs(vrm.scene.rotation.y) > 0.5;

      // Some VRM0 exports put numeric indices ("0".."56") on mesh.extras.targetNames
      // while storing actual VRoid morph names (e.g. "Fcl_MTH_Up", "Fcl_EYE_Joy") on primitives.
      const gltfJson = (
        gltf as unknown as {
          parser?: {
            json?: {
              meshes?: Array<{
                primitives?: Array<{ extras?: { targetNames?: string[] } }>;
              }>;
            };
          };
        }
      ).parser?.json;
      const fallbackTargetNames: string[] = [];
      for (const m of gltfJson?.meshes ?? []) {
        for (const p of m.primitives ?? []) {
          if (p.extras?.targetNames && p.extras.targetNames.length > fallbackTargetNames.length) {
            fallbackTargetNames.splice(0, fallbackTargetNames.length, ...p.extras.targetNames);
          }
        }
      }

      vrm.scene.traverse((obj) => {
        obj.frustumCulled = false;
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const skinned = obj as THREE.SkinnedMesh;
          if (skinned.morphTargetDictionary && skinned.morphTargetInfluences) {
            const resolvedDict: Record<string, number> = {
              ...skinned.morphTargetDictionary,
            };
            if (fallbackTargetNames.length > 0) {
              for (let i = 0; i < fallbackTargetNames.length; i++) {
                const name = fallbackTargetNames[i];
                if (name && resolvedDict[name] === undefined && i < skinned.morphTargetInfluences.length) {
                  resolvedDict[name] = i;
                }
              }
            }
            if (
              resolvedDict["Fcl_MTH_Up"] !== undefined ||
              resolvedDict["Fcl_EYE_Joy"] !== undefined
            ) {
              this.hasVroidFaceMorphs = true;
            }
            this.faceMorphTargets.push({
              mesh: skinned,
              dict: resolvedDict,
            });
          }
        }
      });

      this.vrm = vrm;
      if (vrm.lookAt) {
        vrm.lookAt.target = this.lookAtTarget;
      }

      // Attach subtle 3D cheek blush decals directly onto the normalized head bone
      const headNode = vrm.humanoid?.getNormalizedBoneNode("head");
      if (headNode) {
        const blushGroup = new THREE.Group();
        const blushGeo = new THREE.PlaneGeometry(0.036, 0.022);
        const leftBlush = new THREE.Mesh(blushGeo, this.blushMat);
        leftBlush.position.set(0.032, 0.043, 0.094);
        leftBlush.rotation.y = 0.34;
        leftBlush.renderOrder = 2;

        const rightBlush = new THREE.Mesh(blushGeo, this.blushMat);
        rightBlush.position.set(-0.032, 0.043, 0.094);
        rightBlush.rotation.y = -0.34;
        rightBlush.renderOrder = 2;

        blushGroup.add(leftBlush, rightBlush);
        headNode.add(blushGroup);
        this.blushGroup = blushGroup;
      }

      this.scene.add(vrm.scene);
      this.frameLoadedAvatar(vrm);
    } else {
      // Fallback for plain GLB models without VRM metadata
      gltf.scene.traverse((obj) => {
        obj.frustumCulled = false;
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      this.genericModel = gltf.scene;
      this.scene.add(gltf.scene);
      this.frameGenericModel(gltf.scene);
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    onProgress?.(100);
  }

  private frameLoadedAvatar(vrm: VRM): void {
    vrm.scene.updateMatrixWorld(true);
    const headNode = vrm.humanoid?.getNormalizedBoneNode("head");
    if (headNode) {
      headNode.getWorldPosition(this.tempVec);
      this.headRestY = this.tempVec.y;
      const focusY = this.tempVec.y - 0.14;
      this.controls.target.set(0, focusY, 0);
      this.camera.position.set(0, focusY + 0.08, 1.32);
      this.lookAtTarget.position.set(0, this.headRestY, 1.65);
      this.controls.update();
      return;
    }
    this.frameGenericModel(vrm.scene);
  }

  private frameGenericModel(root: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    if (size.y > 0) {
      // Ground at y = 0 and scale to ~1.6m height if needed
      if (size.y > 4 || size.y < 0.5) {
        const scale = 1.6 / size.y;
        root.scale.setScalar(scale);
        box.setFromObject(root);
        box.getSize(size);
        box.getCenter(center);
      }
      root.position.y -= box.min.y;
      root.position.x -= center.x;
      root.position.z -= center.z;
      const focusY = size.y * 0.72;
      this.controls.target.set(0, focusY, 0);
      this.camera.position.set(0, focusY + 0.08, size.y * 0.92);
      this.controls.update();
    }
  }

  public applySceneTheme(theme: SceneTheme): void {
    this.currentTheme = theme;
    const oldTex = this.backdropMat.map;
    const newTex = createBackdropTexture(theme);
    this.backdropMat.map = newTex;
    this.backdropMat.needsUpdate = true;
    this.disposables.push(newTex);
    oldTex?.dispose();

    const isBedroom = theme === "bedroom";
    this.bedroomGroup.visible = isBedroom;
    this.controls.minAzimuthAngle = isBedroom ? -Math.PI * 0.42 : -Infinity;
    this.controls.maxAzimuthAngle = isBedroom ? Math.PI * 0.42 : Infinity;

    if (theme === "park") {
      this.scene.fog = new THREE.FogExp2(0xe2ebd5, 0.045);
      this.scene.environmentIntensity = 0.95;
      this.renderer.toneMappingExposure = 1.02;
      this.hemiLight.color.setHex(0xfff7eb);
      this.hemiLight.groundColor.setHex(0xb4c6a2);
      this.hemiLight.intensity = 1.15;
      this.keyLight.color.setHex(0xfff3e4);
      this.keyLight.intensity = 1.35;
      this.rimLight.color.setHex(0xffd7e5);
      this.rimLight.intensity = 0.7;
      this.floorMat.map = null;
      this.floorMat.color.setHex(0xd4dec4);
      this.floorMat.roughness = 0.9;
      this.floorMat.needsUpdate = true;
      this.petalMat.color.setHex(0xffd9e2);
      this.petalMat.opacity = 0.65;
    } else if (theme === "sunset") {
      this.scene.fog = new THREE.FogExp2(0xe8a590, 0.05);
      this.scene.environmentIntensity = 0.85;
      this.renderer.toneMappingExposure = 1.0;
      this.hemiLight.color.setHex(0xffd7ba);
      this.hemiLight.groundColor.setHex(0x7d586e);
      this.hemiLight.intensity = 1.05;
      this.keyLight.color.setHex(0xffbe88);
      this.keyLight.intensity = 1.3;
      this.rimLight.color.setHex(0xff94b2);
      this.rimLight.intensity = 0.8;
      this.floorMat.map = null;
      this.floorMat.color.setHex(0xc99382);
      this.floorMat.roughness = 0.9;
      this.floorMat.needsUpdate = true;
      this.petalMat.color.setHex(0xffd6ba);
      this.petalMat.opacity = 0.6;
    } else {
      this.scene.fog = new THREE.FogExp2(0x100d1a, 0.065);
      this.scene.environmentIntensity = 0.34;
      this.renderer.toneMappingExposure = 0.95;
      this.hemiLight.color.setHex(0x6c6896);
      this.hemiLight.groundColor.setHex(0x1a1322);
      this.hemiLight.intensity = 0.56;
      this.keyLight.color.setHex(0xffdfc2);
      this.keyLight.intensity = 0.92;
      this.rimLight.color.setHex(0x98b2ff);
      this.rimLight.intensity = 0.64;
      this.floorMat.map = this.darkWoodTex;
      this.floorMat.color.setHex(0xffffff);
      this.floorMat.roughness = 0.78;
      this.floorMat.needsUpdate = true;
      this.petalMat.color.setHex(0xffd8a8);
      this.petalMat.opacity = 0.32;
    }
  }

  public updateState(partial: Partial<MarinSceneState>): void {
    Object.assign(this.state, partial);
    if (partial.theme && partial.theme !== this.currentTheme) {
      this.applySceneTheme(partial.theme);
    }
  }

  public resetCamera(): void {
    if (this.vrm) {
      this.frameLoadedAvatar(this.vrm);
    } else if (this.genericModel) {
      this.frameGenericModel(this.genericModel);
    }
  }

  public resize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private setBoneRotation(
    boneName: Parameters<NonNullable<VRM["humanoid"]>["getNormalizedBoneNode"]>[0],
    rx: number,
    ry: number,
    rz: number,
    lambda: number,
    dt: number
  ): void {
    const node = this.vrm?.humanoid?.getNormalizedBoneNode(boneName);
    if (!node) return;
    node.rotation.x = THREE.MathUtils.damp(node.rotation.x, rx, lambda, dt);
    node.rotation.y = THREE.MathUtils.damp(node.rotation.y, ry, lambda, dt);
    node.rotation.z = THREE.MathUtils.damp(node.rotation.z, rz, lambda, dt);
  }

  private updateVrmExpressions(_t: number, dt: number): void {
    const em = this.vrm?.expressionManager;
    if (!em) return;

    const { emotion, gesture, mouthOpen, vowels } = this.state;
    const isShy = emotion === "blushing" || gesture === "hide_face" || gesture === "shy";
    const isLaughing = emotion === "laughing" || gesture === "laugh";
    const isSurprised = emotion === "surprised" || gesture === "surprised";
    const isCurious = emotion === "curious" || gesture === "curious";
    const isSad = emotion === "sad";

    // Only open mouth when Marin actually has audible voice output
    const isAudible = mouthOpen > 0.02;
    const targetMouth = isAudible ? THREE.MathUtils.clamp(mouthOpen, 0, 0.96) : 0;
    const mouthDamp = targetMouth > this.smoothMouth ? 42 : 28;
    this.smoothMouth = THREE.MathUtils.damp(this.smoothMouth, targetMouth, mouthDamp, dt);
    if (!isAudible && this.smoothMouth < 0.008) {
      this.smoothMouth = 0;
    }
    const mouthIsClosed = !isAudible && this.smoothMouth < 0.02;

    // Blinking
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0 && this.blinkPhase === 0) {
      this.blinkPhase = 0.001;
    }
    let blinkVal = 0;
    if (this.blinkPhase > 0) {
      this.blinkPhase += dt * 8.0;
      if (this.blinkPhase >= Math.PI) {
        this.blinkPhase = 0;
        this.blinkTimer = 2.1 + Math.random() * 3.4;
      } else {
        blinkVal = Math.sin(this.blinkPhase);
      }
    }

    // Suppress blink only when laughing eyes are squinted shut
    const effectiveBlink = isLaughing ? 0 : blinkVal;

    // On VRoid models (like marin_kitagawa.vrm), VRM0 presets "happy"/"relaxed"/"sad"/"Surprised"
    // map to Fcl_ALL_* which forcefully drop the lower jaw and open the mouth even when silent.
    // Keep those at 0 and instead drive eyes/brows + closed-lip smile morphs cleanly.
    const targetHappy = this.hasVroidFaceMorphs
      ? 0
      : isAudible && (isLaughing || gesture === "wave" || emotion === "loving" || emotion === "happy")
      ? 0.35
      : 0;
    const targetRelaxed = this.hasVroidFaceMorphs ? 0 : isAudible && (emotion === "loving" || isShy) ? 0.25 : 0;
    const targetSad = this.hasVroidFaceMorphs ? 0 : isSad && isAudible ? 0.6 : 0;
    const targetSurprised = this.hasVroidFaceMorphs ? 0 : isSurprised && isAudible ? 0.6 : 0;
    const targetAngry = 0;

    this.exprWeights.happy = THREE.MathUtils.damp(this.exprWeights.happy, targetHappy, 12, dt);
    this.exprWeights.relaxed = THREE.MathUtils.damp(this.exprWeights.relaxed, targetRelaxed, 12, dt);
    this.exprWeights.sad = THREE.MathUtils.damp(this.exprWeights.sad, targetSad, 12, dt);
    this.exprWeights.surprised = THREE.MathUtils.damp(this.exprWeights.surprised, targetSurprised, 12, dt);
    this.exprWeights.angry = THREE.MathUtils.damp(this.exprWeights.angry, targetAngry, 12, dt);
    this.exprWeights.blink = effectiveBlink;

    // 3D Cheek Blush opacity
    const targetBlush =
      gesture === "hide_face"
        ? 0.9
        : emotion === "blushing"
        ? 0.78
        : gesture === "shy" || emotion === "loving"
        ? 0.52
        : 0;
    this.blushWeight = THREE.MathUtils.damp(this.blushWeight, targetBlush, 8, dt);
    this.blushMat.opacity = this.blushWeight;

    // Clean eye, brow, and closed-lip morph weights
    const targetEyeJoy = isLaughing
      ? 0.9
      : gesture === "wave"
      ? 0.52
      : emotion === "loving"
      ? 0.36
      : emotion === "happy"
      ? 0.22
      : isShy
      ? 0.2
      : 0;
    const targetEyeFun = emotion === "loving" ? 0.35 : isShy ? 0.25 : 0;
    const targetEyeSorrow = isSad ? 0.75 : 0;
    const targetBrowJoy =
      isLaughing || gesture === "wave" || emotion === "loving" || emotion === "happy"
        ? 0.4
        : 0;
    const targetBrowSurprised = isSurprised ? 0.75 : isCurious ? 0.28 : 0;
    const targetShyBrow = isSad ? 0.75 : isShy ? 0.48 : 0;
    const targetWideEye = isSurprised ? 0.72 : isCurious ? 0.35 : 0;

    // Closed-mouth expressions ONLY when Marin is not speaking
    const targetSmileLip = mouthIsClosed
      ? isLaughing
        ? 0.58
        : gesture === "wave"
        ? 0.48
        : emotion === "loving"
        ? 0.42
        : emotion === "happy"
        ? 0.32
        : isShy
        ? 0.16
        : 0
      : 0;
    const targetCloseLip = mouthIsClosed ? 0.35 : 0;
    const targetShyMouth = isShy && mouthIsClosed ? 0.36 : 0;

    this.eyeJoyWeight = THREE.MathUtils.damp(this.eyeJoyWeight, targetEyeJoy, 10, dt);
    this.eyeFunWeight = THREE.MathUtils.damp(this.eyeFunWeight, targetEyeFun, 10, dt);
    this.eyeSorrowWeight = THREE.MathUtils.damp(this.eyeSorrowWeight, targetEyeSorrow, 10, dt);
    this.browJoyWeight = THREE.MathUtils.damp(this.browJoyWeight, targetBrowJoy, 10, dt);
    this.browSurprisedWeight = THREE.MathUtils.damp(this.browSurprisedWeight, targetBrowSurprised, 10, dt);
    this.shyBrowWeight = THREE.MathUtils.damp(this.shyBrowWeight, targetShyBrow, 9, dt);
    this.wideEyeWeight = THREE.MathUtils.damp(this.wideEyeWeight, targetWideEye, 10, dt);
    this.smileLipWeight = isAudible
      ? 0
      : THREE.MathUtils.damp(this.smileLipWeight, targetSmileLip, 18, dt);
    this.closeLipWeight = isAudible
      ? 0
      : THREE.MathUtils.damp(this.closeLipWeight, targetCloseLip, 24, dt);
    this.shyMouthWeight = isAudible
      ? 0
      : THREE.MathUtils.damp(this.shyMouthWeight, targetShyMouth, 16, dt);

    // Lip-sync visemes: strictly 0 when silent, expressive & clearly open when speaking
    const smileDamp = 1 - this.exprWeights.happy * 0.2;
    const scale = this.smoothMouth * smileDamp;

    let targetAa = isAudible ? vowels.aa * scale : 0;
    let targetIh = isAudible ? vowels.ih * scale : 0;
    let targetOu = isAudible ? vowels.ou * scale : 0;
    let targetEe = isAudible ? vowels.ee * scale : 0;
    let targetOh = isAudible ? vowels.oh * scale : 0;

    const visemeSum = targetAa + targetIh + targetOu + targetEe + targetOh;
    if (visemeSum > 1.12) {
      const k = 1.12 / visemeSum;
      targetAa *= k;
      targetIh *= k;
      targetOu *= k;
      targetEe *= k;
      targetOh *= k;
    }

    const visemeDamp = 36;
    this.exprWeights.aa = THREE.MathUtils.damp(this.exprWeights.aa, targetAa, visemeDamp, dt);
    this.exprWeights.ih = THREE.MathUtils.damp(this.exprWeights.ih, targetIh, visemeDamp, dt);
    this.exprWeights.ou = THREE.MathUtils.damp(this.exprWeights.ou, targetOu, visemeDamp, dt);
    this.exprWeights.ee = THREE.MathUtils.damp(this.exprWeights.ee, targetEe, visemeDamp, dt);
    this.exprWeights.oh = THREE.MathUtils.damp(this.exprWeights.oh, targetOh, visemeDamp, dt);

    if (!isAudible) {
      if (this.exprWeights.aa < 0.005) this.exprWeights.aa = 0;
      if (this.exprWeights.ih < 0.005) this.exprWeights.ih = 0;
      if (this.exprWeights.ou < 0.005) this.exprWeights.ou = 0;
      if (this.exprWeights.ee < 0.005) this.exprWeights.ee = 0;
      if (this.exprWeights.oh < 0.005) this.exprWeights.oh = 0;
    }

    em.setValue("happy", this.exprWeights.happy);
    em.setValue("relaxed", this.exprWeights.relaxed);
    em.setValue("sad", this.exprWeights.sad);
    em.setValue("Surprised", this.exprWeights.surprised);
    em.setValue("surprised", this.exprWeights.surprised);
    em.setValue("angry", this.exprWeights.angry);
    em.setValue("blink", this.exprWeights.blink);
    em.setValue("aa", this.exprWeights.aa);
    em.setValue("ih", this.exprWeights.ih);
    em.setValue("ou", this.exprWeights.ou);
    em.setValue("ee", this.exprWeights.ee);
    em.setValue("oh", this.exprWeights.oh);
  }

  private applyExtraFaceMorphs(): void {
    if (this.faceMorphTargets.length === 0) return;
    for (const { mesh, dict } of this.faceMorphTargets) {
      const inf = mesh.morphTargetInfluences;
      if (!inf) continue;

      const setMorph = (name: string, val: number) => {
        const idx = dict[name];
        if (idx !== undefined && idx < inf.length) {
          inf[idx] = val;
        }
      };

      setMorph("Fcl_EYE_Joy", this.eyeJoyWeight);
      setMorph("Fcl_EYE_Fun", this.eyeFunWeight);
      setMorph("Fcl_EYE_Sorrow", this.eyeSorrowWeight);
      setMorph("Fcl_EYE_Spread", this.wideEyeWeight);
      setMorph("Fcl_BRW_Joy", this.browJoyWeight);
      setMorph("Fcl_BRW_Surprised", this.browSurprisedWeight);
      setMorph("Fcl_BRW_Sorrow", this.shyBrowWeight);
      setMorph("Fcl_MTH_Up", this.smileLipWeight);
      setMorph("Fcl_MTH_Close", this.closeLipWeight);
      setMorph("Fcl_MTH_Small", this.shyMouthWeight);
    }
  }

  private updateVrmPose(t: number, dt: number): void {
    if (!this.vrm?.humanoid) return;

    const {
      emotion,
      gesture,
      mouthOpen,
      isSpeaking,
      isListening,
      lookTargetX,
      lookTargetY,
      gestureIntensity,
    } = this.state;
    const gi = gestureIntensity;
    const breath = Math.sin(t * 1.85);
    const sway = Math.sin(t * 0.72);
    const isHidingFace = gesture === "hide_face";
    const isShyPose = isHidingFace || gesture === "shy" || emotion === "blushing";
    const pitchSign = this.isVrm0 ? 1 : -1;

    // LookAt target follows user (camera face or pointer); glances shyly aside only when hiding face
    const clampedLookX = THREE.MathUtils.clamp(lookTargetX, -1, 1);
    const clampedLookY = THREE.MathUtils.clamp(lookTargetY, -1, 1);
    const targetLookX = isHidingFace ? -0.35 : clampedLookX * 0.95;
    const targetLookY = isHidingFace
      ? this.headRestY - 0.24
      : this.headRestY + clampedLookY * 0.55;
    this.lookAtTarget.position.x = THREE.MathUtils.damp(
      this.lookAtTarget.position.x,
      targetLookX,
      10,
      dt
    );
    this.lookAtTarget.position.y = THREE.MathUtils.damp(
      this.lookAtTarget.position.y,
      targetLookY,
      10,
      dt
    );

    // Spine & Chest breathing + gentle torso orientation toward the user
    const laughBounce =
      emotion === "laughing" || gesture === "laugh"
        ? Math.abs(Math.sin(t * 7.5)) * 0.04 * gi
        : 0;
    const spineLeanX =
      emotion === "surprised" || gesture === "surprised"
        ? 0.04 * gi * pitchSign
        : isHidingFace
        ? -0.05 * gi * pitchSign
        : emotion === "sad"
        ? -0.06 * gi * pitchSign
        : breath * 0.015;
    const followTorsoY = isHidingFace ? -0.08 : clampedLookX * 0.14 + sway * 0.035;

    this.setBoneRotation(
      "spine",
      spineLeanX,
      followTorsoY,
      sway * 0.02,
      7,
      dt
    );
    this.setBoneRotation("chest", breath * 0.022 + laughBounce, clampedLookX * 0.08 + sway * 0.025, 0, 8, dt);

    // Head & Neck expressive motion — rotates directly to look at the user
    const followYaw = clampedLookX * 0.5;
    const followPitch = clampedLookY * 0.26 * pitchSign;
    const followRoll = clampedLookX * 0.055;

    let headZ = sway * 0.025 + followRoll;
    let headX = Math.sin(t * 1.1) * 0.018 + followPitch;
    let headY = followYaw;

    if (isHidingFace) {
      headZ = 0.14 * gi + Math.sin(t * 3.8) * 0.025;
      headX = -0.14 * pitchSign;
      headY = -0.14;
    } else if (gesture === "wave") {
      headZ = -0.08 * gi + followRoll;
      headX = 0.03 * pitchSign + followPitch;
      headY = followYaw;
    } else if (gesture === "nod") {
      headX = Math.sin(t * 7.2) * 0.12 * gi + followPitch;
      headZ = 0.04 + followRoll;
    } else if (emotion === "curious" || gesture === "curious") {
      headZ = 0.2 * gi + followRoll;
      headX = 0.03 * pitchSign + followPitch;
    } else if (isShyPose || emotion === "loving") {
      headZ = 0.11 * gi + followRoll;
      headX = -0.08 * pitchSign + followPitch * 0.65;
      headY = followYaw * 0.75;
    } else if (emotion === "sad") {
      headX = -0.13 * pitchSign + followPitch * 0.5;
      headZ = -0.05;
    } else if (emotion === "surprised" || gesture === "surprised") {
      headX = 0.08 * pitchSign + followPitch;
    } else if (isListening) {
      headZ = 0.06 + followRoll;
      headX = -0.02 * pitchSign + followPitch;
    }

    if (isSpeaking && !isHidingFace) {
      headX += Math.sin(t * 5.2) * 0.035 * mouthOpen * pitchSign;
      headY += Math.cos(t * 3.1) * 0.035;
    }

    this.setBoneRotation("neck", headX * 0.36, headY * 0.36, headZ * 0.36, 9, dt);
    this.setBoneRotation("head", headX * 0.68, headY * 0.68, headZ * 0.68, 9, dt);

    // Anatomically verified, collision-free arm/shoulder poses (verified in VRM world-space!)
    const talkLift = isSpeaking ? Math.sin(t * 5.6) * 0.1 * mouthOpen * gi : 0;
    const idleBreath = breath * 0.02;

    // Default relaxed arms at sides, slight natural elbow forward bend (no torso/skirt clipping)
    let lShZ = 0;
    let rShZ = 0;
    let lUX = 0.06;
    let lUY = -0.08 - talkLift * 0.4;
    let lUZ = 1.18 + idleBreath;
    let lLX = 0;
    let lLY = -0.28 - Math.abs(talkLift) * 0.6;
    let lLZ = 0.08;

    let rUX = 0.06;
    let rUY = 0.08 + talkLift * 0.3;
    let rUZ = -1.18 - idleBreath;
    let rLX = 0;
    let rLY = 0.28 + Math.abs(talkLift) * 0.5;
    let rLZ = -0.08;

    let lHandX = 0;
    let lHandY = 0;
    let lHandZ = 0;
    let rHandX = 0;
    let rHandY = 0;
    let rHandZ = 0;
    let fingerCurl = -0.22;

    if (gesture === "wave") {
      // Right hand raised cleanly beside head (world ~ [-0.30, 1.57, +0.12]) waving warmly
      const waveOsc = Math.sin(t * 7.2);
      rShZ = -0.08;
      rUX = 1.22;
      rUY = 0.15;
      rUZ = -0.25;
      rLX = 0;
      rLY = 1.58 + waveOsc * 0.24 * gi;
      rLZ = 0;
      rHandY = Math.sin(t * 7.2 - 0.5) * 0.22 * gi;
      rHandZ = -0.08;
      fingerCurl = -0.08;
    } else if (isHidingFace) {
      // Shyly cover/hide blushing face with both hands hovering cleanly in front of cheeks (~ z = +0.236, 9cm clear of face)
      const shyTremble = Math.sin(t * 4.4) * 0.03 * gi;
      lShZ = 0.07;
      rShZ = -0.07;

      lUX = 0.65;
      lUY = -0.82;
      lUZ = 0.36 + shyTremble;
      lLY = -1.82;
      lLZ = 0;

      rUX = 0.65;
      rUY = 0.82;
      rUZ = -0.36 - shyTremble;
      rLY = 1.82;
      rLZ = 0;

      lHandY = -0.18;
      lHandZ = 0.15;
      rHandY = 0.18;
      rHandZ = -0.15;
      fingerCurl = -0.26;
    } else if (gesture === "shy" || emotion === "blushing" || emotion === "loving") {
      // Bashful clasped hands hovering cleanly in front of waist (~ z = +0.288)
      const fidget = Math.sin(t * 2.6) * 0.025 * gi;
      lUX = 0.22;
      lUY = -0.62;
      lUZ = 1.02 + fidget;
      lLY = -1.42;
      lLZ = 0;

      rUX = 0.22;
      rUY = 0.62;
      rUZ = -1.02 - fidget;
      rLY = 1.42;
      rLZ = 0;
      fingerCurl = -0.32;
    } else if (gesture === "curious" || emotion === "curious") {
      // Thoughtful right hand raised softly near chin (~ [-0.07, 1.38, +0.26], zero chin clipping)
      rUX = 0.48;
      rUY = 0.75;
      rUZ = -0.58;
      rLY = 1.82;
      rLZ = 0;
      rHandY = 0.15;
    } else if (gesture === "surprised" || emotion === "surprised") {
      // Both hands raised cleanly in front of upper chest/shoulders (~ [±0.146, 1.315, +0.308])
      lUX = 0.45;
      lUY = -0.52;
      lUZ = 0.78;
      lLY = -1.55;
      lLZ = 0;

      rUX = 0.45;
      rUY = 0.52;
      rUZ = -0.78;
      rLY = 1.55;
      rLZ = 0;
      fingerCurl = -0.06;
    } else if (gesture === "laugh" || emotion === "laughing") {
      // Cheerful hands raised lightly while giggling
      const giggle = Math.sin(t * 7.5) * 0.06 * gi;
      lUX = 0.36;
      lUY = -0.58;
      lUZ = 0.86 + giggle;
      lLY = -1.48;
      lLZ = 0;

      rUX = 0.36;
      rUY = 0.58;
      rUZ = -0.86 - giggle;
      rLY = 1.48;
      rLZ = 0;
      fingerCurl = -0.18;
    }

    const dampSpeed = gesture === "wave" || gesture === "surprised" ? 10 : 7;
    this.setBoneRotation("leftShoulder", 0, 0, lShZ, dampSpeed, dt);
    this.setBoneRotation("rightShoulder", 0, 0, rShZ, dampSpeed, dt);

    this.setBoneRotation("leftUpperArm", lUX, lUY, lUZ, dampSpeed, dt);
    this.setBoneRotation("leftLowerArm", lLX, lLY, lLZ, dampSpeed, dt);
    this.setBoneRotation("leftHand", lHandX, lHandY, lHandZ, dampSpeed, dt);

    this.setBoneRotation("rightUpperArm", rUX, rUY, rUZ, dampSpeed, dt);
    this.setBoneRotation("rightLowerArm", rLX, rLY, rLZ, dampSpeed, dt);
    this.setBoneRotation("rightHand", rHandX, rHandY, rHandZ, dampSpeed, dt);

    // Gentle relaxed finger curl
    this.setBoneRotation("leftIndexProximal", 0, 0, -fingerCurl, 7, dt);
    this.setBoneRotation("leftMiddleProximal", 0, 0, -fingerCurl * 1.15, 7, dt);
    this.setBoneRotation("leftRingProximal", 0, 0, -fingerCurl * 1.2, 7, dt);
    this.setBoneRotation("leftLittleProximal", 0, 0, -fingerCurl * 1.25, 7, dt);
    this.setBoneRotation("rightIndexProximal", 0, 0, fingerCurl, 7, dt);
    this.setBoneRotation("rightMiddleProximal", 0, 0, fingerCurl * 1.15, 7, dt);
    this.setBoneRotation("rightRingProximal", 0, 0, fingerCurl * 1.2, 7, dt);
    this.setBoneRotation("rightLittleProximal", 0, 0, fingerCurl * 1.25, 7, dt);
  }

  public start(): void {
    const tick = () => {
      if (this.disposed) return;

      this.timer.update();
      const dt = Math.min(this.timer.getDelta(), 0.05);
      const t = this.timer.getElapsed();

      if (this.vrm) {
        this.updateVrmExpressions(t, dt);
        this.updateVrmPose(t, dt);
        this.vrm.update(dt);
        this.applyExtraFaceMorphs();
      }

      // Gentle fairy light twinkle & warm bedside lamp pulse in dark bedroom
      if (this.bedroomGroup.visible) {
        this.lampLight.intensity = 1.65 + Math.sin(t * 2.1) * 0.12;
        for (let i = 0; i < this.fairyBasePositions.length; i++) {
          const base = this.fairyBasePositions[i];
          const pulse = 0.85 + 0.3 * Math.sin(t * 2.4 + i * 0.7);
          this.tempMatrix.makeScale(pulse, pulse, pulse);
          this.tempMatrix.setPosition(base);
          this.fairyMesh.setMatrixAt(i, this.tempMatrix);
        }
        this.fairyMesh.instanceMatrix.needsUpdate = true;
      }

      // Floating petals / warm dust motes
      for (let i = 0; i < this.particleSeeds.length; i++) {
        const s = this.particleSeeds[i];
        const py = ((s.y - t * s.speed * 0.35 + 2.3) % 2.0) + 0.25;
        const px = s.x + Math.sin(t * 0.6 + s.phase) * 0.16;
        const pz = s.z + Math.cos(t * 0.5 + s.phase) * 0.1;

        this.tempVec.set(px, py, pz);
        this.tempMatrix.makeRotationFromEuler(
          this.tempEuler.set(t * 0.6 + s.phase, t * 0.8 + s.phase, s.phase)
        );
        this.tempMatrix.scale(this.tempScale.setScalar(s.scale));
        this.tempMatrix.setPosition(this.tempVec);
        this.particleMesh.setMatrixAt(i, this.tempMatrix);
      }
      this.particleMesh.instanceMatrix.needsUpdate = true;

      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    tick();
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  public dispose(): void {
    this.disposed = true;
    this.timer.dispose();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.controls.dispose();
    if (this.vrm) {
      this.scene.remove(this.vrm.scene);
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
    }
    if (this.genericModel) {
      this.scene.remove(this.genericModel);
      VRMUtils.deepDispose(this.genericModel);
      this.genericModel = null;
    }
    for (const item of this.disposables) {
      item.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
