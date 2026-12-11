// ------------------------------------------------------------------
// effets3d.js : effets en vraie 3D (Three.js) par-dessus la video
// - nuee de corbeaux (ailes qui battent, yeux rouges)
// - boule de feu (shader de flammes)
// - sphere tourbillon (shader + 1500 particules en orbite)
// ------------------------------------------------------------------
import * as THREE from 'three';

const hasard = function (a, b) { return a + Math.random() * (b - a); };

// bruit 3D + fbm en GLSL, partage par les deux shaders
const GLSL_BRUIT = `
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float bruit(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
                       mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
                       mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
    }
    float fbm(vec3 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { v += a * bruit(p); p *= 2.0; a *= 0.5; } return v; }
`;

const VERTEX = `
    uniform float temps;
    uniform float agitation;
    varying vec3 vNormale;
    varying vec3 vPos;
    void main() {
        vNormale = normalize(normalMatrix * normal);
        vPos = position;
        float n = sin(position.x * 6.0 + temps * 8.0) * sin(position.y * 5.0 + temps * 7.0) * sin(position.z * 7.0 + temps * 9.0);
        vec3 p = position + normal * n * agitation;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
`;

const FRAGMENT_FEU = GLSL_BRUIT + `
    uniform float temps;
    uniform float intensite;
    varying vec3 vNormale;
    varying vec3 vPos;
    void main() {
        float n = fbm(vPos * 2.5 + vec3(0.0, -temps * 2.5, temps * 0.7));
        float bord = pow(1.0 - abs(dot(vNormale, vec3(0.0, 0.0, 1.0))), 1.5);
        float chaleur = clamp(n * 1.5 - bord * 0.5 + 0.15, 0.0, 1.0);
        vec3 c = mix(vec3(0.6, 0.05, 0.0), vec3(1.0, 0.45, 0.05), smoothstep(0.2, 0.6, chaleur));
        c = mix(c, vec3(1.0, 0.95, 0.7), smoothstep(0.65, 0.95, chaleur));
        float a = clamp(chaleur * 1.4, 0.0, 1.0) * intensite;
        gl_FragColor = vec4(c * a, a);
    }
`;

const FRAGMENT_SPHERE = GLSL_BRUIT + `
    uniform float temps;
    uniform float intensite;
    varying vec3 vNormale;
    varying vec3 vPos;
    void main() {
        float bord = pow(1.0 - abs(dot(vNormale, vec3(0.0, 0.0, 1.0))), 2.0);
        // tourbillon : on fait tourner les coordonnees avant le bruit
        float a = temps * 4.0;
        vec3 p = vec3(vPos.x * cos(a) - vPos.z * sin(a), vPos.y, vPos.x * sin(a) + vPos.z * cos(a));
        float n = fbm(p * 4.0 + vec3(0.0, temps * 3.0, 0.0));
        vec3 c = mix(vec3(0.15, 0.55, 1.0), vec3(0.85, 0.97, 1.0), smoothstep(0.35, 0.75, n));
        float alpha = clamp(bord * 1.6 + n * 0.6, 0.0, 1.0) * intensite;
        gl_FragColor = vec4(c * alpha, alpha);
    }
`;

function textureLueur() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    d.addColorStop(0, 'rgba(255,255,255,1)');
    d.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
}

export class Effets3D {
    constructor(canvas) {
        this.renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
        this.camera.position.set(0, 0, 10);
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.7));
        const soleil = new THREE.DirectionalLight(0xffffff, 1.8);
        soleil.position.set(2, 5, 6);
        this.scene.add(soleil);
        this.lumiereFeu = new THREE.PointLight(0xff6a00, 0, 40);
        this.scene.add(this.lumiereFeu);
        this.lueur = textureLueur();
        this.W = 1;
        this.H = 1;
        this.corbeaux = [];
        this.reserve = [];
        this.boules = [];
        this.temps = 0;
        this.preparerCorbeau();
        this.creerSphere();
    }

    resize(W, H) {
        this.W = W;
        this.H = H;
        this.renderer.setSize(W, H, false);
        this.camera.aspect = W / H;
        this.camera.updateProjectionMatrix();
    }

    // point de l'ecran (pixels) -> point 3D sur le plan de profondeur z
    ecranVersMonde(x, y, z) {
        z = z || 0;
        const v = new THREE.Vector3(x / this.W * 2 - 1, -(y / this.H) * 2 + 1, 0.5).unproject(this.camera);
        const dir = v.sub(this.camera.position).normalize();
        return this.camera.position.clone().add(dir.multiplyScalar((z - this.camera.position.z) / dir.z));
    }
    // taille en pixels -> taille en unites 3D (sur le plan z = 0)
    pixelsVersMonde(px) {
        const hauteurVisible = 2 * this.camera.position.z * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
        return px * hauteurVisible / this.H;
    }

    // ------------------------------------------------------------------
    // corbeaux
    // ------------------------------------------------------------------
    preparerCorbeau() {
        this.matCorbeau = new THREE.MeshStandardMaterial({ color: 0x0c0c12, roughness: 0.4, metalness: 0.4, side: THREE.DoubleSide });
        this.matOeil = new THREE.MeshBasicMaterial({ color: 0xff1a1a });
        this.geoCorps = new THREE.SphereGeometry(1, 12, 8);
        this.geoTete = new THREE.SphereGeometry(0.13, 10, 8);
        this.geoBec = new THREE.ConeGeometry(0.05, 0.22, 6).rotateX(Math.PI / 2);
        this.geoOeil = new THREE.SphereGeometry(0.028, 6, 4);
        // aile en forme de plumes (dessinee a plat puis couchee)
        const aile = new THREE.Shape();
        [[0, 0.12], [0.5, 0.1], [0.95, 0], [1.05, -0.12], [0.85, -0.18], [0.72, -0.13], [0.58, -0.23], [0.42, -0.16], [0.26, -0.25], [0, -0.14]]
            .forEach(function (p, i) { if (i === 0) aile.moveTo(p[0], p[1]); else aile.lineTo(p[0], p[1]); });
        this.geoAile = new THREE.ShapeGeometry(aile).rotateX(Math.PI / 2);
        const queue = new THREE.Shape();
        queue.moveTo(0, 0); queue.lineTo(0.14, -0.32); queue.lineTo(0, -0.27); queue.lineTo(-0.14, -0.32); queue.lineTo(0, 0);
        this.geoQueue = new THREE.ShapeGeometry(queue).rotateX(Math.PI / 2);
    }

    nouveauCorbeau() {
        if (this.reserve.length) return this.reserve.pop();
        const m = this.matCorbeau;
        const g = new THREE.Group();
        const corps = new THREE.Mesh(this.geoCorps, m);
        corps.scale.set(0.14, 0.13, 0.34);
        g.add(corps);
        const tete = new THREE.Mesh(this.geoTete, m);
        tete.position.set(0, 0.07, 0.32);
        g.add(tete);
        const bec = new THREE.Mesh(this.geoBec, m);
        bec.position.set(0, 0.05, 0.48);
        g.add(bec);
        [-1, 1].forEach(function (s) {
            const oeil = new THREE.Mesh(this.geoOeil, this.matOeil);
            oeil.position.set(s * 0.07, 0.11, 0.4);
            g.add(oeil);
        }, this);
        const queue = new THREE.Mesh(this.geoQueue, m);
        queue.position.z = -0.28;
        g.add(queue);
        const ag = new THREE.Group();
        ag.position.set(0.08, 0.04, 0.02);
        ag.add(new THREE.Mesh(this.geoAile, m));
        g.add(ag);
        const ad = new THREE.Group();
        ad.position.set(-0.08, 0.04, 0.02);
        const md = new THREE.Mesh(this.geoAile, m);
        md.scale.x = -1;
        ad.add(md);
        g.add(ad);
        g.userData = { ag: ag, ad: ad };
        return g;
    }

    ajouterCorbeau(c) {
        c.objet = this.nouveauCorbeau();
        c.objet.visible = false;
        c.vie = 0;
        c.phase = hasard(0, 6);
        c.freq = hasard(13, 19);
        this.scene.add(c.objet);
        this.corbeaux.push(c);
    }

    retirerCorbeau(i) {
        const c = this.corbeaux[i];
        this.scene.remove(c.objet);
        this.reserve.push(c.objet);
        this.corbeaux.splice(i, 1);
    }

    // la personne explose en corbeaux qui s'envolent (beaucoup vers l'ecran)
    nueeDepart(points, centre) {
        const c0 = this.ecranVersMonde(centre.x, centre.y, 0);
        points.forEach(function (p) {
            const pos = this.ecranVersMonde(p.x, p.y, hasard(-0.4, 0.4));
            const dir = new THREE.Vector3(pos.x - c0.x, pos.y - c0.y, 0);
            if (dir.lengthSq() < 0.01) dir.set(hasard(-1, 1), hasard(-1, 1), 0);
            dir.normalize();
            const v = hasard(2, 6);
            this.ajouterCorbeau({
                mode: 'depart', pos: pos,
                vel: new THREE.Vector3(dir.x * v, dir.y * v + hasard(0.5, 2.5), hasard(-1.5, 7)),
                taille: hasard(0.7, 1.25), delai: hasard(0, 0.7), max: hasard(2.5, 4)
            });
        }, this);
    }

    // les corbeaux reviennent de partout et se rassemblent au centre
    nueeRetour(centre, n, duree) {
        const cible = this.ecranVersMonde(centre.x, centre.y, 0);
        for (let i = 0; i < n; i++) {
            const a = hasard(0, Math.PI * 2);
            const depart = new THREE.Vector3(cible.x + Math.cos(a) * hasard(7, 12), cible.y + Math.sin(a) * hasard(5, 9), hasard(-6, 8));
            const controle = new THREE.Vector3((depart.x + cible.x) / 2 + hasard(-3, 3), (depart.y + cible.y) / 2 + hasard(-1, 4), hasard(-2, 5));
            this.ajouterCorbeau({
                mode: 'retour', depart: depart, controle: controle,
                cible: cible.clone().add(new THREE.Vector3(hasard(-0.8, 0.8), hasard(-1.2, 1.2), hasard(-0.3, 0.3))),
                pos: depart.clone(), taille: hasard(0.7, 1.2), delai: hasard(0, duree * 0.4), max: duree * hasard(0.55, 0.65)
            });
        }
    }

    // quelques corbeaux qui tournent en rond pendant l'invisibilite
    corbeauxGardiens(centre, actif) {
        this.corbeaux.filter(function (c) { return c.mode === 'garde'; }).forEach(function (c) { c.max = 0; });
        if (!actif) return;
        const c0 = this.ecranVersMonde(centre.x, centre.y, 0);
        for (let i = 0; i < 3; i++) {
            this.ajouterCorbeau({ mode: 'garde', centre: c0, angle: i * 2.1, pos: c0.clone(), taille: 0.9, delai: 0.8 + i * 0.4, max: 9999 });
        }
    }

    majCorbeaux(dt) {
        const devant = new THREE.Vector3();
        for (let i = this.corbeaux.length - 1; i >= 0; i--) {
            const c = this.corbeaux[i];
            if (c.delai > 0) { c.delai -= dt; continue; }
            c.vie += dt;
            if (c.vie > c.max) { this.retirerCorbeau(i); continue; }
            const o = c.objet;
            o.visible = true;
            const apparition = Math.min(1, c.vie * 5);
            o.scale.setScalar(c.taille * (0.3 + 0.7 * apparition));

            if (c.mode === 'depart') {
                c.vel.y += 1.4 * dt;               // ils prennent de la hauteur
                c.vel.multiplyScalar(1 + 0.35 * dt); // et accelerent
                c.pos.addScaledVector(c.vel, dt);
                devant.copy(c.pos).add(c.vel);
                if (c.pos.z > 9.3 || Math.abs(c.pos.x) > 25 || Math.abs(c.pos.y) > 15) { this.retirerCorbeau(i); continue; }
            } else if (c.mode === 'retour') {
                // courbe de Bezier : depart -> controle -> cible
                const s = Math.min(1, c.vie / c.max), u = 1 - s;
                const s2 = Math.min(1, s + 0.05), u2 = 1 - s2;
                c.pos.set(0, 0, 0).addScaledVector(c.depart, u * u).addScaledVector(c.controle, 2 * u * s).addScaledVector(c.cible, s * s);
                devant.set(0, 0, 0).addScaledVector(c.depart, u2 * u2).addScaledVector(c.controle, 2 * u2 * s2).addScaledVector(c.cible, s2 * s2);
                o.scale.multiplyScalar(s > 0.85 ? (1 - s) / 0.15 : 1); // ils "rentrent" dans la personne
                if (s >= 1) { this.retirerCorbeau(i); continue; }
            } else if (c.mode === 'garde') {
                c.angle += dt * 1.3;
                c.pos.set(c.centre.x + Math.cos(c.angle) * 2.6, c.centre.y + 1.8 + Math.sin(c.angle * 2) * 0.4, c.centre.z + Math.sin(c.angle) * 1.6);
                devant.set(c.centre.x + Math.cos(c.angle + 0.1) * 2.6, c.pos.y, c.centre.z + Math.sin(c.angle + 0.1) * 1.6);
            }
            o.position.copy(c.pos);
            o.lookAt(devant);
            const battement = Math.sin(c.vie * c.freq + c.phase) * 0.95;
            o.userData.ag.rotation.z = battement;
            o.userData.ad.rotation.z = -battement;
        }
    }

    // ------------------------------------------------------------------
    // boule de feu
    // ------------------------------------------------------------------
    bouleDeFeu(x, y, surFin) {
        const mat = new THREE.ShaderMaterial({
            uniforms: { temps: { value: 0 }, intensite: { value: 1 }, agitation: { value: 0.12 } },
            vertexShader: VERTEX, fragmentShader: FRAGMENT_FEU,
            transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
        });
        const groupe = new THREE.Group();
        groupe.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), mat));
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.lueur, color: 0xff7a1a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
        halo.scale.setScalar(4);
        groupe.add(halo);
        const depart = this.ecranVersMonde(x, y, 0);
        groupe.position.copy(depart);
        groupe.scale.setScalar(0.2);
        this.scene.add(groupe);
        this.boules.push({ groupe: groupe, mat: mat, vie: 0, duree: 1.4, depart: depart, surFin: surFin });
    }

    majBoules(dt) {
        let lumiere = 0;
        for (let i = this.boules.length - 1; i >= 0; i--) {
            const b = this.boules[i];
            b.vie += dt;
            const s = Math.min(1, b.vie / b.duree);
            const e = s * s; // acceleration vers la camera
            b.groupe.position.set(b.depart.x * (1 - e * 0.8), b.depart.y * (1 - e * 0.8), e * 7.5);
            b.groupe.scale.setScalar(0.25 + s * 2.2);
            b.groupe.rotation.y += dt * 2;
            b.mat.uniforms.temps.value = this.temps;
            lumiere = Math.max(lumiere, 3 + s * 6);
            this.lumiereFeu.position.copy(b.groupe.position);
            if (s >= 1) {
                this.scene.remove(b.groupe);
                b.mat.dispose();
                this.boules.splice(i, 1);
                if (b.surFin) b.surFin();
            }
        }
        this.lumiereFeu.intensity += (lumiere - this.lumiereFeu.intensity) * 0.2;
    }

    // ------------------------------------------------------------------
    // sphere tourbillon
    // ------------------------------------------------------------------
    creerSphere() {
        this.sphere = new THREE.Group();
        this.matSphere = new THREE.ShaderMaterial({
            uniforms: { temps: { value: 0 }, intensite: { value: 1 }, agitation: { value: 0.03 } },
            vertexShader: VERTEX, fragmentShader: FRAGMENT_SPHERE,
            transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
        });
        this.sphere.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 4), this.matSphere));
        const coeur = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.lueur, color: 0x9feaff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
        coeur.scale.setScalar(2.4);
        this.sphere.add(coeur);
        // particules en orbite sur des anneaux inclines au hasard
        const N = 1500;
        this.orbites = [];
        const positions = new Float32Array(N * 3);
        for (let i = 0; i < N; i++) {
            const normale = new THREE.Vector3(hasard(-1, 1), hasard(-1, 1), hasard(-1, 1)).normalize();
            const u = new THREE.Vector3().crossVectors(normale, new THREE.Vector3(0.3, 1, 0.2)).normalize();
            const v = new THREE.Vector3().crossVectors(normale, u);
            this.orbites.push({ u: u, v: v, r: hasard(0.42, 0.75), a: hasard(0, 6.3), vitesse: hasard(3, 9) });
        }
        this.geoOrbites = new THREE.BufferGeometry();
        this.geoOrbites.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        this.sphere.add(new THREE.Points(this.geoOrbites, new THREE.PointsMaterial({
            size: 0.07, map: this.lueur, color: 0x8fe6ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false
        })));
        this.sphere.visible = false;
        this.scene.add(this.sphere);
        this.etatSphere = { actif: false, taille: 0, cible: new THREE.Vector3(), lancee: false, echelle: 1 };
    }

    activerSphere() {
        const e = this.etatSphere;
        e.actif = true;
        e.lancee = false;
        e.taille = 0;
        this.sphere.visible = true;
        this.sphere.position.copy(e.cible);
    }

    placerSphere(x, y, taillePx) {
        this.etatSphere.cible.copy(this.ecranVersMonde(x, y, 0.5));
        this.etatSphere.echelle = Math.max(0.5, this.pixelsVersMonde(taillePx) * 1.1);
    }

    lancerSphere(surFin) {
        this.etatSphere.lancee = true;
        this.etatSphere.surFin = surFin;
    }

    eteindreSphere() {
        this.etatSphere.actif = false;
        this.sphere.visible = false;
    }

    majSphere(dt) {
        const e = this.etatSphere;
        if (!e.actif) return;
        this.matSphere.uniforms.temps.value = this.temps;
        e.taille += (1 - e.taille) * dt * 2.5;
        if (e.lancee) {
            this.sphere.position.z += dt * 9;
            e.echelle *= 1 + dt * 1.5;
            if (this.sphere.position.z > 8.5) {
                this.eteindreSphere();
                if (e.surFin) e.surFin();
                return;
            }
        } else {
            this.sphere.position.lerp(e.cible, 0.35);
        }
        this.sphere.scale.setScalar(e.taille * e.echelle);
        this.sphere.rotation.y += dt * 3;
        const pos = this.geoOrbites.attributes.position.array;
        this.orbites.forEach(function (o, i) {
            o.a += o.vitesse * dt;
            const c = Math.cos(o.a) * o.r, s = Math.sin(o.a) * o.r;
            pos[i * 3] = o.u.x * c + o.v.x * s;
            pos[i * 3 + 1] = o.u.y * c + o.v.y * s;
            pos[i * 3 + 2] = o.u.z * c + o.v.z * s;
        });
        this.geoOrbites.attributes.position.needsUpdate = true;
    }

    // ------------------------------------------------------------------
    maj(dt) {
        this.temps += dt;
        this.majCorbeaux(dt);
        this.majBoules(dt);
        this.majSphere(dt);
        this.renderer.render(this.scene, this.camera);
    }

    toutArreter() {
        for (let i = this.corbeaux.length - 1; i >= 0; i--) this.retirerCorbeau(i);
        this.eteindreSphere();
    }
}
