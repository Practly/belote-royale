// ═══════════════════════════════════════════════════════════════
// SCÈNE THREE.JS — Casino immersif v2 (bloom, reflets, animations)
// ═══════════════════════════════════════════════════════════════
import * as THREE from 'three';
import { GLTFLoader }      from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer }  from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass }      from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass }      from 'three/addons/postprocessing/OutputPass.js';

const NAMES       = ['Fabienne', 'Serge', 'Sylvain', 'Linda'];
const CHAR_COLORS = [0x9A38EC, 0x2A70D0, 0x28AA58, 0xDC7820]; // améthyste, saphir, émeraude, ambre
const SKIN_COLORS = [0xFFCE9E, 0xCA8B52, 0xD4956A, 0xD4956A];
const HAIR_COLORS = [0x3A1800, 0x100800, 0x100800, 0xC89040]; // Fabienne brun, Serge noir, Linda blonde

function _bright(hex, a) {
  const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  const cl = v => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${cl(r+a)},${cl(g+a)},${cl(b+a)})`;
}

export class CasinoScene {
  constructor(canvas) {
    this.canvas       = canvas;
    this.characters   = {};    // playerIndex → group
    this.cards3D      = [];    // cartes sur la table (pli courant)
    this.flyingCards  = [];    // animations de vol
    this.nameSprites  = {};    // playerIndex → sprite
    this.mixers       = [];
    this.clock        = new THREE.Clock();
    this.activePlayer = -1;
    this.particleSystems = [];
    this._init();
  }

  _init() {
    // ── Renderer ──────────────────────────────────────────────
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.6;

    // ── Scène ──────────────────────────────────────────────────
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x2A1408);
    this.scene.fog = new THREE.FogExp2(0x2A1408, 0.013);

    // ── Caméra première personne ───────────────────────────────
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 50);
    this.camera.position.set(0, 1.20, 1.95);
    this.camera.lookAt(0, 0.88, 0);

    // ── Post-processing (Bloom cinéma) ─────────────────────────
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      1.4,   // force bloom
      0.5,   // rayon
      0.78   // seuil (seuls les éléments très lumineux blooment)
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // ── Build de la scène ──────────────────────────────────────
    this._buildRoom();
    this._buildSlotMachines();
    this._buildTable();
    this._buildLights();
    this._buildChandeliers();
    this._buildHumanArms();
    this._buildCharacter(0, new THREE.Vector3( 0,    0, -1.55), 0);
    this._buildCharacter(1, new THREE.Vector3( 1.80, 0,  0   ), -Math.PI / 2);
    this._buildCharacter(3, new THREE.Vector3(-1.80, 0,  0   ),  Math.PI / 2);

    // ── Resize ─────────────────────────────────────────────────
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  // ═══════════════════════════════════════════════════════════
  // SALLE — Casino style Best Belote
  // ═══════════════════════════════════════════════════════════
  _buildRoom() {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xCFAA2A, metalness: 0.92, roughness: 0.18,
      emissive: 0xCFAA2A, emissiveIntensity: 0.18,
    });

    // ── Moquette casino (canvas losanges dorés sur bordeaux) ──
    const cW = 512, cH = 512;
    const carpetCanvas = document.createElement('canvas');
    carpetCanvas.width = cW; carpetCanvas.height = cH;
    const cc = carpetCanvas.getContext('2d');
    cc.fillStyle = '#4A0812'; cc.fillRect(0, 0, cW, cH);
    // Motif losanges
    const step = 64;
    cc.strokeStyle = 'rgba(207,170,42,0.45)'; cc.lineWidth = 1.4;
    for (let i = -cH; i < cW + cH; i += step) {
      cc.beginPath(); cc.moveTo(i, 0); cc.lineTo(i + cH, cH); cc.stroke();
      cc.beginPath(); cc.moveTo(i, 0); cc.lineTo(i - cH, cH); cc.stroke();
    }
    // Petits diamants aux intersections
    cc.fillStyle = 'rgba(207,170,42,0.35)';
    for (let row = 0; row < cH / (step/2) + 1; row++) {
      for (let col = 0; col < cW / step + 1; col++) {
        const px = col * step + (row % 2) * (step / 2);
        const py = row * (step / 2);
        cc.beginPath(); cc.arc(px % cW, py % cH, 3.5, 0, Math.PI * 2); cc.fill();
      }
    }
    // Bordure dorée
    cc.strokeStyle = 'rgba(207,170,42,0.65)'; cc.lineWidth = 7;
    cc.strokeRect(12, 12, cW - 24, cH - 24);
    cc.lineWidth = 2.5; cc.strokeRect(22, 22, cW - 44, cH - 44);
    const carpetTex = new THREE.CanvasTexture(carpetCanvas);
    carpetTex.wrapS = carpetTex.wrapT = THREE.RepeatWrapping;
    carpetTex.repeat.set(5, 5);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(9.5, 64),
      new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.92, metalness: 0.02 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // ── Murs crème dorés (style casino chaud) ────────────────
    const wallGeo = new THREE.CylinderGeometry(9.2, 9.2, 7.2, 48, 1, true);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xC8A060, roughness: 0.80, side: THREE.BackSide,
      emissive: 0x201008, emissiveIntensity: 0.10,
    });
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.y = 2.8;
    this.scene.add(wall);

    // Lambris bois sombre (1.4m du sol)
    const lambrisGeo = new THREE.CylinderGeometry(9.18, 9.18, 1.45, 48, 1, true);
    const lamMat = new THREE.MeshStandardMaterial({
      color: 0x2C1206, roughness: 0.70, metalness: 0.10, side: THREE.BackSide,
    });
    const lambris = new THREE.Mesh(lambrisGeo, lamMat);
    lambris.position.y = 0.73;
    this.scene.add(lambris);

    // ── Plafond crème clair ────────────────────────────────────
    const ceilMat = new THREE.MeshStandardMaterial({
      color: 0xEEE0C0, roughness: 0.88,
      emissive: 0xDDD0B0, emissiveIntensity: 0.12,
    });
    const ceil = new THREE.Mesh(new THREE.CircleGeometry(9.2, 48), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = 6.2;
    this.scene.add(ceil);

    // Rosace dorée (cercles concentriques) au centre du plafond
    for (const [r, ei] of [[0.55, 0.30],[1.05, 0.22],[1.60, 0.18],[2.30, 0.14]]) {
      const rosace = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.028, 6, 72),
        new THREE.MeshStandardMaterial({
          color: 0xCFAA2A, metalness: 0.90, roughness: 0.15,
          emissive: 0xCFAA2A, emissiveIntensity: ei,
        })
      );
      rosace.rotation.x = Math.PI / 2;
      rosace.position.y = 6.17;
      this.scene.add(rosace);
    }

    // Spots plafond (disques lumineux emissifs) — 3 anneaux
    const spotDiskMat = new THREE.MeshStandardMaterial({
      color: 0xFFF8CC, emissive: 0xFFF8CC, emissiveIntensity: 5.0,
    });
    const diskRings = [{ r: 0, n: 1 }, { r: 2.8, n: 6 }, { r: 5.6, n: 10 }];
    for (const { r, n } of diskRings) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const disk = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), spotDiskMat);
        disk.rotation.x = Math.PI / 2;
        disk.position.set(Math.cos(a) * r, 6.17, Math.sin(a) * r);
        this.scene.add(disk);
      }
    }

    // ── Corniches dorées (3 niveaux) ─────────────────────────
    for (const [y, th] of [[6.05, 0.11],[4.60, 0.075],[1.45, 0.065]]) {
      const corn = new THREE.Mesh(new THREE.TorusGeometry(9.12, th, 8, 88), goldMat);
      corn.rotation.x = Math.PI / 2;
      corn.position.y = y;
      this.scene.add(corn);
    }
    // Liseré doré bas de lambris
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(9.12, 0.044, 6, 88), goldMat);
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.004;
    this.scene.add(baseRing);

    // ── Pilastres dorés (12) avec chapiteaux ─────────────────
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const px = Math.sin(a) * 9.0, pz = Math.cos(a) * 9.0;
      // Fût
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.5, 0.09), goldMat);
      pillar.position.set(px, 3.1, pz);
      this.scene.add(pillar);
      // Chapiteau haut
      const capH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.18), goldMat);
      capH.position.set(px, 5.45, pz);
      this.scene.add(capH);
      // Base basse
      const capL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.16), goldMat);
      capL.position.set(px, 1.45, pz);
      this.scene.add(capL);
    }
  }

  // ═══════════════════════════════════════════════════════════
  // TABLE — style casino professionnel (inspiré Best Belote)
  // ═══════════════════════════════════════════════════════════
  _buildTable() {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xCFAA2A, metalness: 0.92, roughness: 0.18,
      emissive: 0xCFAA2A, emissiveIntensity: 0.07,
    });
    const mahoMat = new THREE.MeshStandardMaterial({ color: 0x180802, roughness: 0.68, metalness: 0.10 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x1C0806, roughness: 0.84, metalness: 0.06 });

    // ── Pieds (pied central + 4 petits) ─────────────────────
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.78, 20), mahoMat);
    ped.position.set(0, 0.39, 0); ped.castShadow = true; this.scene.add(ped);
    const capGeo = new THREE.CylinderGeometry(0.22, 0.14, 0.06, 20);
    const cap = new THREE.Mesh(capGeo, mahoMat);
    cap.position.set(0, 0.80, 0); this.scene.add(cap);
    for (const [x,z] of [[-0.55,-0.35],[0.55,-0.35],[-0.55,0.35],[0.55,0.35]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.70, 8), mahoMat);
      foot.position.set(x, 0.35, z); foot.castShadow = true; this.scene.add(foot);
    }

    // ── Rail rembourré (aspect cuir capitonné) ───────────────
    const outerS = new THREE.Shape();
    outerS.absellipse(0, 0, 1.26, 0.84, 0, Math.PI * 2);
    const innerH = new THREE.Path();
    innerH.absellipse(0, 0, 1.11, 0.72, 0, Math.PI * 2);
    outerS.holes.push(innerH);
    const railGeo = new THREE.ExtrudeGeometry(outerS, {
      depth: 0.095, bevelEnabled: true,
      bevelSize: 0.028, bevelThickness: 0.022, bevelSegments: 5,
    });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.rotation.x = -Math.PI / 2;
    rail.position.set(0, 0.762, 0);
    rail.castShadow = true; rail.receiveShadow = true;
    this.scene.add(rail);

    // Lisière acajou intérieure
    const innerS = new THREE.Shape();
    innerS.absellipse(0, 0, 1.105, 0.715, 0, Math.PI * 2);
    const innerH2 = new THREE.Path();
    innerH2.absellipse(0, 0, 1.00, 0.635, 0, Math.PI * 2);
    innerS.holes.push(innerH2);
    const innerRail = new THREE.Mesh(
      new THREE.ExtrudeGeometry(innerS, { depth: 0.045, bevelEnabled: false }),
      mahoMat
    );
    innerRail.rotation.x = -Math.PI / 2;
    innerRail.position.set(0, 0.860, 0);
    this.scene.add(innerRail);

    // ── Filets dorés (ellipse TubeGeometry) ──────────────────
    for (const [rx, rz, y] of [[1.06, 0.676, 0.878],[1.045, 0.665, 0.881]]) {
      const pts = Array.from({ length: 65 }, (_, i) => {
        const t = (i / 64) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(t) * rx, 0, Math.sin(t) * rz);
      });
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const trim  = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.007, 6, true), goldMat);
      trim.position.y = y; this.scene.add(trim);
    }

    // ── Feutre vert (texture canvas riche) ───────────────────
    const W = 1280, H = 836;
    const feltCanvas = document.createElement('canvas');
    feltCanvas.width = W; feltCanvas.height = H;
    const fc = feltCanvas.getContext('2d');

    // Fond radial (vert casino comme Best Belote)
    const grd = fc.createRadialGradient(W/2, H/2, 30, W/2, H/2, 650);
    grd.addColorStop(0,   '#42D896');
    grd.addColorStop(0.35,'#2BB878');
    grd.addColorStop(0.70,'#1E9060');
    grd.addColorStop(1,   '#0E4830');
    fc.ellipse(W/2, H/2, W/2-2, H/2-2, 0, 0, Math.PI*2);
    fc.fillStyle = grd; fc.fill();

    // Texture tissu (hachures diagonales subtiles)
    fc.globalAlpha = 0.045;
    for (let i = -H; i < W+H; i += 10) {
      fc.strokeStyle = '#000'; fc.lineWidth = 0.7;
      fc.beginPath(); fc.moveTo(i, 0); fc.lineTo(i+H, H); fc.stroke();
    }
    fc.globalAlpha = 1;

    // Ellipse décorative centrale
    fc.beginPath(); fc.ellipse(W/2, H/2, 195, 128, 0, 0, Math.PI*2);
    fc.strokeStyle = 'rgba(207,170,42,0.30)'; fc.lineWidth = 2.5; fc.stroke();
    fc.beginPath(); fc.ellipse(W/2, H/2, 188, 121, 0, 0, Math.PI*2);
    fc.strokeStyle = 'rgba(207,170,42,0.15)'; fc.lineWidth = 1.2; fc.stroke();

    // Texte principal
    fc.font = 'bold 76px Georgia, "Times New Roman", serif';
    fc.fillStyle = 'rgba(207,170,42,0.42)';
    fc.textAlign = 'center'; fc.letterSpacing = '6px';
    fc.fillText('BELOTE COINCHÉE', W/2, H/2 + 26);

    // Sous-titre
    fc.font = '28px Georgia, serif';
    fc.fillStyle = 'rgba(207,170,42,0.22)';
    fc.letterSpacing = '12px';
    fc.fillText('★  COINCHÉE  ★', W/2, H/2 + 64);

    // Symboles aux 4 coins du feutre
    fc.font = '54px serif';
    fc.fillStyle = 'rgba(207,170,42,0.25)';
    for (const [x, y, s] of [
      [180, 195,'♠'], [W-180, 195,'♥'],
      [180, H-145,'♣'], [W-180, H-145,'♦'],
    ]) fc.fillText(s, x, y);

    // Zones de pose de cartes (4 cercles discrets)
    fc.globalAlpha = 0.22;
    for (const [cx, cy] of [
      [W/2, 195],        // Fabienne (nord)
      [W-195, H/2],      // Serge (est)
      [W/2, H-165],      // Humain (sud) — visible par le joueur
      [195, H/2],        // Linda (ouest)
    ]) {
      fc.beginPath(); fc.ellipse(cx, cy, 55, 36, 0, 0, Math.PI*2);
      fc.strokeStyle = 'rgba(255,255,255,0.6)'; fc.lineWidth = 1.8; fc.stroke();
    }
    fc.globalAlpha = 1;

    const feltTex = new THREE.CanvasTexture(feltCanvas);
    const feltShape = new THREE.Shape();
    feltShape.absellipse(0, 0, 1.00, 0.63, 0, Math.PI*2);
    const felt = new THREE.Mesh(
      new THREE.ShapeGeometry(feltShape, 80),
      new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.93, metalness: 0 })
    );
    felt.rotation.x = -Math.PI / 2;
    felt.position.set(0, 0.877, 0);
    felt.receiveShadow = true;
    this.scene.add(felt);
    this.feltTop = 0.881;

    // ── Chips décoratifs ──────────────────────────────────────
    this._addChipStack(-0.86,  0.00, [0xFF3333,0xFFCC00,0xFFFFFF,0x3366FF,0x33CC33], 8);
    this._addChipStack( 0.86,  0.00, [0xFFCC00,0xFF3333,0x3366FF,0xFFFFFF], 6);
    this._addChipStack( 0.00, -0.52, [0x33CC33,0xFF3333,0xFFCC00,0xFFFFFF,0x3366FF], 5);
    this._addChipStack( 0.55, -0.44, [0xFF3333,0xFFCC00,0xFFFFFF], 4);
    this._addChipStack(-0.55, -0.44, [0x3366FF,0xFFCC00,0xFF3333], 4);
  }

  _addChipStack(x, z, colors, count) {
    for (let i = 0; i < count; i++) {
      const chip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.008, 20),
        new THREE.MeshStandardMaterial({
          color: colors[i % colors.length], roughness: 0.35, metalness: 0.18,
        })
      );
      chip.position.set(x, this.feltTop + 0.008 + i * 0.009, z);
      chip.castShadow = true;
      this.scene.add(chip);
      // Bague blanche
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.018, 0.003, 4, 22),
        new THREE.MeshStandardMaterial({ color: 0xEEEEEE, roughness: 0.75 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, this.feltTop + 0.013 + i * 0.009, z);
      this.scene.add(ring);
    }
  }

  // ═══════════════════════════════════════════════════════════
  // LUMIÈRES — Casino chaud et lumineux
  // ═══════════════════════════════════════════════════════════
  _buildLights() {
    // Ambiance générale chaude (casino bien éclairé)
    this.scene.add(new THREE.AmbientLight(0xFFE8CC, 2.2));

    // Spot principal (lustre central → table)
    const spot = new THREE.SpotLight(0xFFF4CC, 12, 8, Math.PI / 4.2, 0.40, 1.6);
    spot.position.set(0, 4.2, 0);
    spot.target.position.set(0, 0.88, 0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(4096, 4096);
    spot.shadow.bias = -0.0004;
    this.scene.add(spot); this.scene.add(spot.target);

    // Spot côté joueur humain
    const spot2 = new THREE.SpotLight(0xFFEEAA, 5, 5, Math.PI / 5, 0.55, 2);
    spot2.position.set(0, 3.0, 1.2);
    spot2.target.position.set(0, 0.88, 0);
    this.scene.add(spot2); this.scene.add(spot2.target);

    // Spots plafond (simulent les disques emissifs)
    for (const [x, z] of [[2.8,0],[-2.8,0],[0,2.8],[0,-2.8],[2.0,2.0],[-2.0,-2.0],[2.0,-2.0],[-2.0,2.0]]) {
      const pl = new THREE.PointLight(0xFFEED0, 1.8, 8);
      pl.position.set(x, 5.8, z);
      this.scene.add(pl);
    }

    // Fills latéraux chauds (joueurs)
    for (const [x, z, c, i] of [
      [-2.5, 0.2, 0xFFB060, 2.0],
      [ 2.5, 0.2, 0xFFB060, 2.0],
      [  0, -1.0, 0xFFCC80, 1.8],
    ]) {
      const pl = new THREE.PointLight(c, i, 6);
      pl.position.set(x, 2.6, z);
      this.scene.add(pl);
    }

    // Lueur verte rebond du feutre
    const bounce = new THREE.PointLight(0x22B870, 2.8, 3.2);
    bounce.position.set(0, 0.92, 0);
    this.scene.add(bounce);
  }

  // ═══════════════════════════════════════════════════════════
  // LUSTRES (bloom-ready = emissiveIntensity élevée)
  // ═══════════════════════════════════════════════════════════
  _buildChandeliers() {
    this._makeChandelier( 0,    4.1,  1.0);
    this._makeChandelier(-3.4,  3.7,  0.55);
    this._makeChandelier( 3.4,  3.7,  0.55);
    this._makeChandelier(-6.2,  3.5,  0.38);
    this._makeChandelier( 6.2,  3.5,  0.38);
  }

  _makeChandelier(x, y, s) {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xCFAA2A, metalness: 0.92, roughness: 0.18,
      emissive: 0xCFAA2A, emissiveIntensity: 0.08 * s,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xFFE860, emissive: 0xFFE860, emissiveIntensity: 6.0,
      transparent: true, opacity: 0.95,
    });

    // Chaîne (hauteur toujours positive)
    const chainH = Math.abs(6.2 - y);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.007*s, 0.007*s, chainH, 6), goldMat);
    chain.position.set(x, y + chainH / 2, 0);
    this.scene.add(chain);

    // Corps trapèze
    const pts = [new THREE.Vector2(0.04*s, 0), new THREE.Vector2(0.10*s, 0),
                 new THREE.Vector2(0.14*s, -0.14*s), new THREE.Vector2(0.04*s, -0.14*s)];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), goldMat);
    body.position.set(x, y, 0);
    this.scene.add(body);

    // Bras rayonnants
    const armOffsets = s > 0.7
      ? [[-0.32,0],[-0.20,-0.24],[0,-0.32],[0.20,-0.24],[0.32,0],[0.20,0.24],[-0.20,0.24]]
      : [[-0.22,0],[0,-0.22],[0.22,0],[0,0.22]];

    for (const [bx,bz] of armOffsets) {
      // Ampoule (bloom source)
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045*s, 8, 6), glowMat);
      bulb.position.set(x + bx*s, y - 0.20*s, bz*s);
      this.scene.add(bulb);

      // Point light par ampoule (faible, nombreux)
      if (s > 0.6) {
        const pl = new THREE.PointLight(0xFFE060, 0.8*s, 3.5);
        pl.position.copy(bulb.position);
        this.scene.add(pl);
      }
    }

    // Pendentifs cristal
    if (s > 0.7) {
      const crystMat = new THREE.MeshStandardMaterial({
        color: 0xFFECA0, transparent: true, opacity: 0.72,
        metalness: 0.85, roughness: 0.05,
        emissive: 0xFFE8A0, emissiveIntensity: 0.3,
      });
      for (let i = -3; i <= 3; i++) {
        for (let row = 0; row < 2; row++) {
          const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.022 - row*0.006), crystMat);
          cr.position.set(x + i*0.055, y - 0.32 - row*0.065, 0);
          cr.rotation.y = i * 0.3;
          this.scene.add(cr);
        }
      }
    }

    // Particules de lumière dans le faisceau (poussière dorée)
    this._addLightBeam(x, y - 0.25*s, s);
  }

  // ═══════════════════════════════════════════════════════════
  // MACHINES À SOUS — décor casino arrière-plan
  // ═══════════════════════════════════════════════════════════
  _buildSlotMachines() {
    // Rangée derrière Fabienne (nord)
    this._makeSlotMachine(-2.6, -6.0,  0.08);
    this._makeSlotMachine( 0.0, -6.4,  0.00);
    this._makeSlotMachine( 2.6, -6.0, -0.08);
    // Côtés Est / Ouest
    this._makeSlotMachine( 6.2, -1.8, -Math.PI / 2 + 0.05);
    this._makeSlotMachine(-6.2, -1.8,  Math.PI / 2 - 0.05);
    this._makeSlotMachine( 6.2,  1.8, -Math.PI / 2 - 0.05);
    this._makeSlotMachine(-6.2,  1.8,  Math.PI / 2 + 0.05);
  }

  _makeSlotMachine(x, z, rotY) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xB8B8C8, metalness: 0.88, roughness: 0.14 });
    const darkMat   = new THREE.MeshStandardMaterial({ color: 0x0A0808, roughness: 0.55, metalness: 0.10 });
    const goldSlot  = new THREE.MeshStandardMaterial({
      color: 0xCFAA2A, metalness: 0.88, roughness: 0.20,
      emissive: 0xCFAA2A, emissiveIntensity: 0.22,
    });

    // Corps principal
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.68, 0.52), darkMat);
    body.position.set(0, 0.84, 0);
    g.add(body);

    // Toit bombé chromé (demi-cylindre)
    const topMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41, 0.41, 0.20, 16, 1, false, 0, Math.PI), chromeMat
    );
    topMesh.position.set(0, 1.78, 0); topMesh.rotation.z = Math.PI;
    g.add(topMesh);

    // Panneau enseigne doré (haut de la machine)
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.30, 0.04), goldSlot);
    sign.position.set(0, 1.60, 0.26);
    g.add(sign);

    // Écran (canvas avec rouleaux)
    const sw = 256, sh = 192;
    const sc2 = document.createElement('canvas');
    sc2.width = sw; sc2.height = sh;
    const sctx = sc2.getContext('2d');
    const sGrd = sctx.createLinearGradient(0, 0, 0, sh);
    sGrd.addColorStop(0, '#08082A'); sGrd.addColorStop(1, '#180840');
    sctx.fillStyle = sGrd; sctx.fillRect(0, 0, sw, sh);
    // Séparateurs rouleaux
    sctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let col = 0; col < 3; col++) {
      sctx.fillRect(8 + col * 82, 8, 72, sh - 16);
    }
    // Symboles casino (ASCII pour éviter les problèmes d'encodage)
    const syms = ['7', 'BAR', 'A', 'J', '*'];
    sctx.textAlign = 'center';
    for (let col = 0; col < 3; col++) {
      const cx = 44 + col * 82;
      const sym1 = syms[Math.floor(Math.random() * syms.length)];
      const sym2 = syms[Math.floor(Math.random() * syms.length)];
      const sym3 = syms[Math.floor(Math.random() * syms.length)];
      sctx.font = sym1.length > 1 ? '24px sans-serif' : '44px serif';
      sctx.globalAlpha = 0.38; sctx.fillStyle = '#FFFFFF';
      sctx.fillText(sym1, cx, 52);
      sctx.font = sym2.length > 1 ? '24px sans-serif' : '44px serif';
      sctx.globalAlpha = 1.00; sctx.fillStyle = '#FFE040';
      sctx.fillText(sym2, cx, 106);
      sctx.font = sym3.length > 1 ? '24px sans-serif' : '44px serif';
      sctx.globalAlpha = 0.38; sctx.fillStyle = '#FFFFFF';
      sctx.fillText(sym3, cx, 160);
      sctx.globalAlpha = 1.00;
    }
    // Ligne gagnante
    sctx.strokeStyle = 'rgba(255,220,0,0.85)'; sctx.lineWidth = 3;
    sctx.beginPath(); sctx.moveTo(0, 96); sctx.lineTo(sw, 96); sctx.stroke();
    const screenTex = new THREE.CanvasTexture(sc2);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.43),
      new THREE.MeshStandardMaterial({
        map: screenTex, emissive: 0x2820A0, emissiveIntensity: 0.55, roughness: 0.4,
      })
    );
    screen.position.set(0, 1.16, 0.262);
    g.add(screen);

    // Bandes LED colorées
    const ledC = [0xFF2244, 0xFFAA00, 0x00FF88];
    for (let li = 0; li < 3; li++) {
      const led = new THREE.Mesh(
        new THREE.BoxGeometry(0.78, 0.026, 0.022),
        new THREE.MeshStandardMaterial({
          color: ledC[li], emissive: ledC[li], emissiveIntensity: 3.0, roughness: 0.2,
        })
      );
      led.position.set(0, 0.65 + li * 0.058, 0.262);
      g.add(led);
    }

    // Boutons de jeu (rangée basse)
    const btnC = [0xFF3333, 0xFFAA00, 0x33FF88, 0x3388FF];
    for (let bi = 0; bi < 4; bi++) {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.030, 0.030, 0.020, 10),
        new THREE.MeshStandardMaterial({
          color: btnC[bi], emissive: btnC[bi], emissiveIntensity: 1.5, roughness: 0.35,
        })
      );
      btn.position.set(-0.15 + bi * 0.10, 0.50, 0.262);
      btn.rotation.x = Math.PI / 2;
      g.add(btn);
    }

    // Manette latérale
    const handleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.065, 8), chromeMat);
    handleBase.position.set(0.44, 0.86, 0); handleBase.rotation.z = Math.PI / 2;
    g.add(handleBase);
    const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), chromeMat);
    handleBar.position.set(0.54, 1.02, 0);
    g.add(handleBar);
    const handleKnob = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xFF1111, emissive: 0xFF0000, emissiveIntensity: 0.6 })
    );
    handleKnob.position.set(0.54, 1.22, 0);
    g.add(handleKnob);

    // Pieds chromés (4 angles)
    for (const [fx, fz] of [[-0.30,-0.18],[0.30,-0.18],[-0.30,0.18],[0.30,0.18]]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.038, 0.09, 8), chromeMat);
      foot.position.set(fx, 0.045, fz);
      g.add(foot);
    }

    // Lueur machine (halo coloré)
    const hue = [0x6040FF, 0xFF4020, 0x20FF80][Math.floor(Math.random() * 3)];
    const glow = new THREE.PointLight(hue, 1.4, 3.0);
    glow.position.set(0, 1.2, 0.35);
    g.add(glow);

    this.scene.add(g);
  }

  _addLightBeam(cx, topY, s) {
    if (s < 0.7) return; // seulement le grand lustre
    const count = 180;
    const positions = new Float32Array(count * 3);
    const rng = Math.random;
    for (let i = 0; i < count; i++) {
      const t  = rng();
      const r  = (0.05 + t * 0.55) * s; // rayon conique
      const a  = rng() * Math.PI * 2;
      positions[i*3]   = cx + Math.cos(a) * r;
      positions[i*3+1] = topY - t * (topY - 0.87); // de haut en bas
      positions[i*3+2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xFFE890, size: 0.018, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.userData.topY  = topY;
    pts.userData.botY  = 0.87;
    pts.userData.scale = s;
    pts.userData.cx    = cx;
    this.scene.add(pts);
    this.particleSystems.push(pts);
  }

  // ═══════════════════════════════════════════════════════════
  // BRAS HUMAIN (première personne)
  // ═══════════════════════════════════════════════════════════
  _buildHumanArms() {
    const skinMat   = new THREE.MeshStandardMaterial({ color: 0xE8B08A, roughness: 0.58 });
    const suitMat   = new THREE.MeshStandardMaterial({ color: 0x100A0E, roughness: 0.76, metalness: 0.14 });
    const shirtMat  = new THREE.MeshStandardMaterial({ color: 0xFAF2E2, roughness: 0.82 });
    const goldBMat  = new THREE.MeshStandardMaterial({
      color: 0xCFAA2A, metalness: 0.90, roughness: 0.16,
      emissive: 0xCFAA2A, emissiveIntensity: 0.12,
    });

    const makeArm = (side) => {
      // Manche veste (tube courbé)
      const pts = [
        new THREE.Vector3(side * 0.42, 1.07, 1.72),
        new THREE.Vector3(side * 0.44, 1.02, 1.52),
        new THREE.Vector3(side * 0.41, 0.97, 1.28),
        new THREE.Vector3(side * 0.33, 0.934, 1.06),
      ];
      const curve   = new THREE.CatmullRomCurve3(pts);
      const sleeve  = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.063, 10, false), suitMat);
      sleeve.castShadow = true;
      this.scene.add(sleeve);

      // Manchette chemise (blanc visible)
      const cuffGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.045, 12);
      const cuff    = new THREE.Mesh(cuffGeo, shirtMat);
      cuff.position.set(side * 0.33, 0.938, 1.08);
      cuff.rotation.x = 0.22;
      this.scene.add(cuff);

      // Bouton manchette or
      const btn = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 16), goldBMat);
      btn.position.set(side * 0.33, 0.942, 1.04);
      btn.rotation.z = Math.PI / 2;
      this.scene.add(btn);

      // Main (sphère aplatie)
      const handGeo = new THREE.SphereGeometry(0.052, 12, 8);
      handGeo.scale(1.55, 0.52, 1.05);
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(side * 0.31, 0.916, 0.98);
      hand.castShadow = true;
      this.scene.add(hand);

      // 4 doigts
      const fingerGeo = new THREE.CapsuleGeometry(0.011, 0.065, 4, 6);
      for (let f = 0; f < 4; f++) {
        const fo  = (f - 1.5) * 0.028 * side;
        const fnr = new THREE.Mesh(fingerGeo, skinMat);
        fnr.position.set(side * 0.31 + fo, 0.905, 0.930);
        fnr.rotation.x = -0.28;
        this.scene.add(fnr);
      }
      // Pouce
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.048, 4, 6), skinMat);
      thumb.position.set(side * 0.35, 0.910, 0.975);
      thumb.rotation.z = side * 0.5;
      this.scene.add(thumb);
    };

    makeArm(-1);
    makeArm(1);
  }

  // ═══════════════════════════════════════════════════════════
  // PERSONNAGES BOTS
  // ═══════════════════════════════════════════════════════════
  _buildCharacter(playerIndex, position, rotY) {
    // Portraits canvas — modèles GLB désactivés (Soldier militaire inadapté)
    this._buildSimpleCharacter(playerIndex, position, rotY);
  }

  _buildSimpleCharacter(playerIndex, pos, rotY) {
    const skinHex = ['#D4946A','#8B5530','#FAD0A5','#C48B5A'][playerIndex];
    const hairHex = ['#3A1800','#0E0806','#0E0806','#C09030'][playerIndex];
    const isWoman = (playerIndex === 0 || playerIndex === 3);

    const suitMat  = new THREE.MeshStandardMaterial({ color: 0x09070D, roughness: 0.72, metalness: 0.10 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xF2EAD8, roughness: 0.85 });
    const skinMat  = new THREE.MeshStandardMaterial({ color: new THREE.Color(skinHex), roughness: 0.65 });
    const hairMat  = new THREE.MeshStandardMaterial({ color: new THREE.Color(hairHex), roughness: 0.88 });

    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = rotY + Math.PI;
    g.userData.breathing = { period: 3.2 + playerIndex * 0.45, amplitude: 0.013, offset: playerIndex * 1.3 };

    // Jambes
    for (const lx of [-0.105, 0.105]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.090, 0.48, 4, 8), suitMat);
      leg.position.set(lx, 0.29, 0); g.add(leg);
    }

    // Torse (veste)
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.195, 0.56, 8, 18), suitMat);
    torso.position.set(0, 0.975, 0); torso.scale.set(1, 1, 0.86); torso.castShadow = true; g.add(torso);

    // Chemise (devant)
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.50, 12), shirtMat);
    shirt.position.set(0, 0.975, 0.105); g.add(shirt);

    // Cravate (hommes)
    if (!isWoman) {
      const ts = new THREE.Shape();
      ts.moveTo(-0.018,0); ts.lineTo(0.018,0); ts.lineTo(0.030,-0.28);
      ts.lineTo(0,-0.34); ts.lineTo(-0.030,-0.28); ts.closePath();
      const tie = new THREE.Mesh(new THREE.ShapeGeometry(ts),
        new THREE.MeshStandardMaterial({ color: 0x7A1218, roughness: 0.75 }));
      tie.position.set(0, 1.22, 0.128); tie.rotation.x = -0.08; g.add(tie);
    }

    // Épaules + bras
    for (const sx of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.106, 12, 8), suitMat);
      sh.position.set(sx*0.26, 1.32, 0); sh.scale.set(1.05, 0.85, 0.88); g.add(sh);

      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.34, 6, 10), suitMat);
      arm.position.set(sx*0.362, 1.08, 0.05); arm.rotation.set(0.20, 0, sx*-0.24); g.add(arm);

      const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.30, 6, 10), suitMat);
      fore.position.set(sx*0.405, 0.80, 0.22); fore.rotation.x = 0.52; g.add(fore);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.060, 0.044, 12), shirtMat);
      cuff.position.set(sx*0.42, 0.64, 0.38); cuff.rotation.x = 0.45; g.add(cuff);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 8), skinMat);
      hand.scale.set(1.45, 0.56, 1.05); hand.position.set(sx*0.43, 0.60, 0.415); g.add(hand);
    }

    // Cou
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.19, 12), skinMat);
    neck.position.y = 1.635; g.add(neck);

    // Tête (sphère chair — les côtés restent visibles)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 24, 18), skinMat);
    head.position.y = 1.840; head.castShadow = true; g.add(head);

    // Portrait canvas (face peinte sur plan en avant de la tête)
    const faceTex  = this._makeFaceTexture(playerIndex);
    const facePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.36),
      new THREE.MeshStandardMaterial({
        map: faceTex, transparent: true, alphaTest: 0.04,
        roughness: 0.62, metalness: 0,
      })
    );
    facePlane.position.set(0, 1.840, 0.182); g.add(facePlane);

    // Cheveux 3D (volume)
    if (isWoman) {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.182, 16, 10, 0, Math.PI*2, 0, Math.PI*0.55), hairMat);
      dome.position.y = 1.858; g.add(dome);
      for (const sx of [-1, 1]) {
        const sideLock = new THREE.Mesh(
          new THREE.SphereGeometry(0.10, 10, 10, 0, Math.PI*2, 0, Math.PI*0.72), hairMat);
        sideLock.position.set(sx*0.185, 1.72, -0.03); sideLock.rotation.z = sx*0.55; g.add(sideLock);
      }
    } else {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.178, 14, 8, 0, Math.PI*2, 0, Math.PI*0.44), hairMat);
      cap.position.y = 1.856; g.add(cap);
    }

    this.scene.add(g);
    this.characters[playerIndex] = g;
    this._addNameSprite(playerIndex, pos);
  }

  // ═══════════════════════════════════════════════════════════
  // PORTRAIT CANVAS — visage réaliste peint
  // ═══════════════════════════════════════════════════════════
  _makeFaceTexture(playerIndex) {
    const W = 512, H = 512;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const skins    = ['#D4946A','#8B5530','#FAD0A5','#C48B5A'];
    const eyeClrs  = ['#5030A0','#203080','#203080','#305020'];
    const hairClrs = ['#3A1800','#0E0806','#0E0806','#C09030'];
    const lipClrs  = ['#C84055','#984858','#984858','#C84055'];
    const isWoman  = (playerIndex === 0 || playerIndex === 3);
    const skin = skins[playerIndex], eyeC = eyeClrs[playerIndex];
    const hairC = hairClrs[playerIndex], lipC = lipClrs[playerIndex];

    // ── Cheveux (derrière visage) ──────────────────────────────
    ctx.save();
    ctx.beginPath();
    if (isWoman) {
      ctx.ellipse(W/2, 162, 175, 178, 0, 0, Math.PI*2);
    } else {
      ctx.ellipse(W/2, 172, 150, 140, 0, Math.PI, Math.PI*2);
      ctx.rect(W/2-150, 0, 300, 172);
    }
    ctx.fillStyle = hairC; ctx.fill();
    ctx.restore();

    // Mèches latérales longues (femmes)
    if (isWoman) {
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(W/2 + sx*162, 370, 52, 148, sx*0.22, 0, Math.PI*2);
        ctx.fillStyle = hairC; ctx.fill();
      }
    }

    // ── Visage (ellipse chair) ─────────────────────────────────
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(W/2, 305, 148, 168, 0, 0, Math.PI*2);
    const faceGrd = ctx.createRadialGradient(W/2-22, 262, 18, W/2, 305, 158);
    faceGrd.addColorStop(0,   _bright(skin, +30));
    faceGrd.addColorStop(0.4, _bright(skin, +12));
    faceGrd.addColorStop(0.8, skin);
    faceGrd.addColorStop(1,   _bright(skin, -40));
    ctx.fillStyle = faceGrd; ctx.fill();
    ctx.restore();

    // Oreilles
    for (const [ex, s] of [[W/2-152, -1],[W/2+152, 1]]) {
      ctx.beginPath(); ctx.ellipse(ex, 316, 20, 30, s*0.2, 0, Math.PI*2);
      ctx.fillStyle = _bright(skin,-12); ctx.fill();
      ctx.beginPath(); ctx.ellipse(ex, 316, 11, 18, s*0.2, 0, Math.PI*2);
      ctx.fillStyle = _bright(skin,-24); ctx.fill();
    }

    // ── Sourcils ──────────────────────────────────────────────
    const browC = playerIndex===3 ? '#9A7018' : (isWoman ? '#2A1008' : _bright(hairC,+20));
    for (const [bx, curve] of [[W/2-78, -0.20],[W/2+78, 0.20]]) {
      ctx.save();
      ctx.translate(bx, 234); ctx.rotate(curve);
      ctx.beginPath(); ctx.roundRect(-34,-6, 68, isWoman?8:11, 4);
      ctx.fillStyle = browC; ctx.fill();
      ctx.restore();
    }

    // ── Yeux ──────────────────────────────────────────────────
    for (const ex of [W/2-78, W/2+78]) {
      const ey = 270;
      // Ombre sous l'œil
      ctx.beginPath(); ctx.ellipse(ex, ey+4, 35, 24, 0, 0, Math.PI*2);
      ctx.fillStyle = _bright(skin,-20); ctx.fill();
      // Blanc
      ctx.beginPath(); ctx.ellipse(ex, ey, 31, 21, 0, 0, Math.PI*2);
      ctx.fillStyle = '#F0ECE8'; ctx.fill();
      // Iris (gradient radial)
      const irisGrd = ctx.createRadialGradient(ex, ey-2, 2, ex, ey, 16);
      irisGrd.addColorStop(0, _bright(eyeC,+58)); irisGrd.addColorStop(1, eyeC);
      ctx.beginPath(); ctx.arc(ex, ey, 16, 0, Math.PI*2);
      ctx.fillStyle = irisGrd; ctx.fill();
      // Pupille
      ctx.beginPath(); ctx.arc(ex, ey, 8, 0, Math.PI*2);
      ctx.fillStyle = '#06040A'; ctx.fill();
      // Reflets
      ctx.beginPath(); ctx.arc(ex-5, ey-5, 5, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,255,255,0.80)'; ctx.fill();
      ctx.beginPath(); ctx.arc(ex+8, ey+4, 2, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.fill();
      // Paupière sup (skin overlay)
      ctx.beginPath(); ctx.ellipse(ex, ey-11, 33, 14, 0, Math.PI, Math.PI*2);
      ctx.fillStyle = _bright(skin,-8); ctx.fill();
      // Cils
      ctx.beginPath(); ctx.ellipse(ex, ey-10, 32, 12, 0, Math.PI, Math.PI*2);
      ctx.strokeStyle = '#0C0608'; ctx.lineWidth = isWoman ? 3.5 : 2; ctx.stroke();
    }

    // ── Nez ───────────────────────────────────────────────────
    ctx.strokeStyle = _bright(skin,-26); ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(W/2-8, 288); ctx.quadraticCurveTo(W/2-13, 338, W/2-9, 358);
    ctx.quadraticCurveTo(W/2, 368, W/2+9, 358);
    ctx.quadraticCurveTo(W/2+13, 338, W/2+8, 288);
    ctx.stroke();
    for (const nx of [W/2-20, W/2+20]) {
      ctx.beginPath(); ctx.ellipse(nx, 367, 11, 9, 0, 0, Math.PI*2);
      ctx.fillStyle = _bright(skin,-30); ctx.fill();
    }

    // ── Bouche ────────────────────────────────────────────────
    const ly = 416;
    // Lèvre sup
    ctx.beginPath();
    ctx.moveTo(W/2-52, ly);
    ctx.bezierCurveTo(W/2-34, ly-17, W/2-15, ly-21, W/2, ly-15);
    ctx.bezierCurveTo(W/2+15, ly-21, W/2+34, ly-17, W/2+52, ly);
    ctx.bezierCurveTo(W/2+34, ly+5, W/2-34, ly+5, W/2-52, ly);
    ctx.closePath(); ctx.fillStyle = lipC; ctx.fill();
    // Cupide
    ctx.beginPath();
    ctx.moveTo(W/2-18, ly-10); ctx.quadraticCurveTo(W/2, ly-25, W/2+18, ly-10);
    ctx.strokeStyle = _bright(lipC,-28); ctx.lineWidth = 1.5; ctx.stroke();
    // Lèvre inf
    ctx.beginPath();
    ctx.moveTo(W/2-50, ly+3);
    ctx.bezierCurveTo(W/2-28, ly+23, W/2+28, ly+23, W/2+50, ly+3);
    ctx.bezierCurveTo(W/2+28, ly+17, W/2-28, ly+17, W/2-50, ly+3);
    ctx.closePath(); ctx.fillStyle = _bright(lipC,-15); ctx.fill();
    // Reflet lèvre inf
    ctx.beginPath(); ctx.ellipse(W/2, ly+14, 17, 5, 0, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
    // Ligne médiane
    ctx.beginPath();
    ctx.moveTo(W/2-50, ly+3); ctx.bezierCurveTo(W/2-26, ly+8, W/2+26, ly+8, W/2+50, ly+3);
    ctx.strokeStyle = _bright(lipC,-40); ctx.lineWidth = 1.5; ctx.stroke();

    // ── Fard joues (femmes) ────────────────────────────────────
    if (isWoman) {
      ctx.save(); ctx.globalAlpha = 0.16;
      for (const bx of [W/2-106, W/2+106]) {
        const rd = ctx.createRadialGradient(bx, 338, 4, bx, 338, 50);
        rd.addColorStop(0,'#E06080'); rd.addColorStop(1,'rgba(220,80,100,0)');
        ctx.fillStyle = rd; ctx.beginPath();
        ctx.ellipse(bx, 338, 50, 36, 0, 0, Math.PI*2); ctx.fill();
      }
      ctx.restore();
    }

    // ── Brillance frontale (peau) ──────────────────────────────
    ctx.save(); ctx.globalAlpha = 0.11;
    const shine = ctx.createRadialGradient(W/2-20, 235, 8, W/2-20, 235, 88);
    shine.addColorStop(0,'#FFFFFF'); shine.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle = shine; ctx.beginPath();
    ctx.ellipse(W/2-20, 235, 88, 68, 0, 0, Math.PI*2); ctx.fill();
    ctx.restore();

    return new THREE.CanvasTexture(c);
  }

  // ── Sprite nom flottant ──────────────────────────────────────
  _addNameSprite(playerIndex, pos) {
    const c = document.createElement('canvas');
    c.width = 300; c.height = 70;
    const ctx = c.getContext('2d');

    const isActive = false;
    this._drawNameCanvas(ctx, c, NAMES[playerIndex], isActive, CHAR_COLORS[playerIndex]);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(0.65, 0.15, 1);
    sprite.position.set(pos.x, pos.y + 2.22, pos.z - 0.05);
    this.scene.add(sprite);
    this.nameSprites[playerIndex] = { sprite, mat, canvas: c, ctx };
  }

  _drawNameCanvas(ctx, c, name, isActive, color) {
    ctx.clearRect(0, 0, c.width, c.height);
    const r = 14;
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(c.width-r, 0);
    ctx.quadraticCurveTo(c.width, 0, c.width, r);
    ctx.lineTo(c.width, c.height-r);
    ctx.quadraticCurveTo(c.width, c.height, c.width-r, c.height);
    ctx.lineTo(r, c.height);
    ctx.quadraticCurveTo(0, c.height, 0, c.height-r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();

    if (isActive) {
      const hexColor = '#' + color.toString(16).padStart(6, '0');
      const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
      grad.addColorStop(0, hexColor + 'EE');
      grad.addColorStop(1, 'rgba(0,0,0,0.85)');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
    }
    ctx.fill();

    ctx.strokeStyle = isActive ? '#CFAA2A' : 'rgba(207,170,42,0.50)';
    ctx.lineWidth = isActive ? 2.5 : 1.5;
    ctx.stroke();

    ctx.font = 'bold 28px Manrope, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, c.width/2, c.height/2);
  }

  updateNameSprite(playerIndex, isActive) {
    const ns = this.nameSprites[playerIndex];
    if (!ns) return;
    this._drawNameCanvas(ns.ctx, ns.canvas, NAMES[playerIndex], isActive, CHAR_COLORS[playerIndex]);
    ns.mat.map.needsUpdate = true;
  }

  // ═══════════════════════════════════════════════════════════
  // CARTE 3D
  // ═══════════════════════════════════════════════════════════
  makeCard3D(cardData, faceUp = true) {
    const w = 0.070, h = 0.104, d = 0.003;
    const geo = new THREE.BoxGeometry(w, d, h);

    // Canvas face
    const fc = document.createElement('canvas');
    fc.width = 256; fc.height = 384;
    const ctx = fc.getContext('2d');
    const isRed = cardData.suit === '♥' || cardData.suit === '♦';

    // Fond ivoire
    ctx.fillStyle = '#FAF4E0'; ctx.roundRect(0, 0, 256, 384, 16); ctx.fill();
    ctx.strokeStyle = '#C8C0A0'; ctx.lineWidth = 3;
    ctx.roundRect(2, 2, 252, 380, 14); ctx.stroke();
    // Coin TL
    ctx.fillStyle = isRed ? '#CC1122' : '#0D0D22';
    ctx.font = 'bold 52px serif'; ctx.textAlign = 'center';
    ctx.fillText(cardData.value, 46, 72);
    ctx.font = '50px serif'; ctx.fillText(cardData.suit, 46, 126);
    // Centre
    ctx.font = '100px serif'; ctx.fillText(cardData.suit, 128, 232);
    // Coin BR (inversé)
    ctx.save(); ctx.translate(256,384); ctx.rotate(Math.PI);
    ctx.font = 'bold 52px serif'; ctx.fillText(cardData.value, 46, 72);
    ctx.font = '50px serif'; ctx.fillText(cardData.suit, 46, 126);
    ctx.restore();
    const faceTex = new THREE.CanvasTexture(fc);

    // Canvas dos
    const bc = document.createElement('canvas');
    bc.width = 256; bc.height = 384;
    const bctx = bc.getContext('2d');
    const bg = bctx.createLinearGradient(0, 0, 256, 384);
    bg.addColorStop(0, '#1E2868'); bg.addColorStop(0.5, '#0C1448'); bg.addColorStop(1, '#1E2868');
    bctx.fillStyle = bg; bctx.roundRect(0, 0, 256, 384, 16); bctx.fill();
    bctx.strokeStyle = 'rgba(207,170,42,0.75)'; bctx.lineWidth = 2.5;
    bctx.roundRect(8, 8, 240, 368, 12); bctx.stroke();
    bctx.roundRect(14, 14, 228, 356, 10); bctx.stroke();
    // Motif Art Déco
    bctx.globalAlpha = 0.3;
    for (let i = 20; i < 236; i += 20) {
      bctx.beginPath(); bctx.moveTo(i, 0); bctx.lineTo(i, 384); bctx.stroke();
    }
    for (let j = 20; j < 364; j += 20) {
      bctx.beginPath(); bctx.moveTo(0, j); bctx.lineTo(256, j); bctx.stroke();
    }
    bctx.globalAlpha = 1;
    const backTex = new THREE.CanvasTexture(bc);

    const mats = [
      new THREE.MeshStandardMaterial({ color: 0xE8E0CC }),
      new THREE.MeshStandardMaterial({ color: 0xE8E0CC }),
      new THREE.MeshStandardMaterial({ map: faceUp ? faceTex : backTex, roughness: 0.35, metalness: 0.05 }),
      new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.35, metalness: 0.05 }),
      new THREE.MeshStandardMaterial({ color: 0xE8E0CC }),
      new THREE.MeshStandardMaterial({ color: 0xE8E0CC }),
    ];
    const mesh = new THREE.Mesh(geo, mats);
    mesh.castShadow = true;
    mesh.userData.cardData = cardData;
    return mesh;
  }

  // ═══════════════════════════════════════════════════════════
  // ANIMATION CARTE QUI VOLE
  // ═══════════════════════════════════════════════════════════
  animateCardPlay(playerIndex, card) {
    const startPositions = {
      0: new THREE.Vector3(  0,    1.20, -1.35),
      1: new THREE.Vector3(  1.65, 1.15,  0   ),
      2: new THREE.Vector3(  0.08, 1.00,  1.25),
      3: new THREE.Vector3(-1.65, 1.15,  0   ),
    };
    const tablePositions = {
      0: new THREE.Vector3(  0,    this.feltTop, -0.23),
      1: new THREE.Vector3(  0.23, this.feltTop,  0   ),
      2: new THREE.Vector3(  0,    this.feltTop,  0.23),
      3: new THREE.Vector3(-0.23, this.feltTop,  0   ),
    };
    const tableRots = { 0:0, 1:-Math.PI/2, 2:Math.PI, 3:Math.PI/2 };

    const mesh = this.makeCard3D(card, true); // toujours face visible pendant le vol
    mesh.position.copy(startPositions[playerIndex] ?? new THREE.Vector3(0, 1.2, 0));
    mesh.rotation.y = Math.random() * 0.4 - 0.2;
    this.scene.add(mesh);

    const endPos  = tablePositions[playerIndex] ?? new THREE.Vector3(0, this.feltTop, 0);
    const endRotY = tableRots[playerIndex] ?? 0;
    const startTime = this.clock.getElapsedTime();
    const duration  = 0.42;

    this.flyingCards.push({
      mesh, playerIndex, card, endPos, endRotY,
      startPos: mesh.position.clone(), startTime, duration,
    });
  }

  _updateFlyingCards(elapsed) {
    for (let i = this.flyingCards.length - 1; i >= 0; i--) {
      const anim = this.flyingCards[i];
      const t    = Math.min((elapsed - anim.startTime) / anim.duration, 1);
      const ease = t < 0.5 ? 2*t*t : -1+(4-2*t)*t;

      anim.mesh.position.lerpVectors(anim.startPos, anim.endPos, ease);
      anim.mesh.position.y += Math.sin(t * Math.PI) * 0.26; // arc parabolique
      anim.mesh.rotation.y += 0.06;                         // rotation en vol

      if (t >= 1) {
        // Poser la carte définitivement sur la table
        anim.mesh.position.copy(anim.endPos);
        anim.mesh.rotation.set(0, anim.endRotY, 0);
        this.cards3D.push(anim.mesh); // intègre dans les statiques
        this.flyingCards.splice(i, 1);
      }
    }
  }

  // ═══════════════════════════════════════════════════════════
  // CARTES PLIE SUR LA TABLE (statiques)
  // ═══════════════════════════════════════════════════════════
  setTrickCards(plays) {
    // Garder les cartes actuellement en animation de vol (elles se poseront elles-mêmes)
    const flyingPlayers = new Set(this.flyingCards.map(f => f.playerIndex));

    // Retirer uniquement les cartes statiques (pas les volantes)
    for (const c of this.cards3D) this.scene.remove(c);
    this.cards3D = [];

    if (plays.length === 0) {
      // Fin de pli : annuler aussi les cartes encore en vol
      for (const f of this.flyingCards) this.scene.remove(f.mesh);
      this.flyingCards = [];
      return;
    }

    const offs = [[0,0,-0.22],[0.22,0,0],[0,0,0.22],[-0.22,0,0]];
    const rots = [0,-Math.PI/2,Math.PI,Math.PI/2];
    for (const { playerIndex, card } of plays) {
      if (flyingPlayers.has(playerIndex)) continue; // pas de doublon avec la carte en vol
      const mesh = this.makeCard3D(card, true);
      const [ox,,oz] = offs[playerIndex];
      mesh.position.set(ox, this.feltTop + 0.003, oz);
      mesh.rotation.y = rots[playerIndex] + (Math.random()-0.5)*0.12;
      this.scene.add(mesh);
      this.cards3D.push(mesh);
    }
  }

  // ═══════════════════════════════════════════════════════════
  // JOUEUR ACTIF
  // ═══════════════════════════════════════════════════════════
  setActivePlayer(playerIndex) {
    this.activePlayer = playerIndex;
    for (const [idx, spr] of Object.entries(this.nameSprites)) {
      this.updateNameSprite(parseInt(idx), parseInt(idx) === playerIndex);
    }
  }

  // ═══════════════════════════════════════════════════════════
  // BOUCLE D'ANIMATION
  // ═══════════════════════════════════════════════════════════
  render() {
    const delta   = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();

    // Mixers Mixamo
    for (const m of this.mixers) m.update(delta);

    // Respiration personnages simples
    for (const ch of Object.values(this.characters)) {
      if (ch?.userData?.breathing) {
        const b = ch.userData.breathing;
        ch.position.y = Math.sin(elapsed * (Math.PI * 2) / b.period + b.offset) * b.amplitude;
      }
    }

    // Respiration caméra (très subtile)
    this.camera.position.y = 1.20 + Math.sin(elapsed * 0.75) * 0.004;

    // Particules (flottement)
    for (const pts of this.particleSystems) {
      const pos = pts.geometry.attributes.position;
      const count = pos.count;
      for (let i = 0; i < count; i++) {
        pos.setY(i, pos.getY(i) + 0.0004);
        if (pos.getY(i) > pts.userData.topY + 0.05) {
          pos.setY(i, pts.userData.botY);
        }
      }
      pos.needsUpdate = true;
    }

    // Cartes en vol
    this._updateFlyingCards(elapsed);

    // Rendu avec bloom
    this.composer.render();
  }
}
