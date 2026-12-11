// ------------------------------------------------------------------
// particules.js : effets 2D dessines par-dessus tout (canvas "fx")
// feu, fumee, plumes, etincelles, ondes de choc, foudre
// ------------------------------------------------------------------

// petites images rondes et floues (beaucoup plus rapide qu'un degrade a chaque particule)
function lueur(c1, c2, taille) {
    taille = taille || 128;
    const c = document.createElement('canvas');
    c.width = c.height = taille;
    const g = c.getContext('2d');
    const d = g.createRadialGradient(taille / 2, taille / 2, 0, taille / 2, taille / 2, taille / 2);
    d.addColorStop(0, c1);
    d.addColorStop(0.4, c2);
    d.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, taille, taille);
    return c;
}
const IMAGES = {
    feu: lueur('rgba(255,250,215,1)', 'rgba(255,120,20,0.6)'),
    braise: lueur('rgba(255,210,130,1)', 'rgba(255,60,0,0.5)'),
    bleu: lueur('rgba(235,248,255,1)', 'rgba(70,140,255,0.45)'),
    cyan: lueur('rgba(235,255,255,1)', 'rgba(60,220,255,0.45)'),
    fumee: lueur('rgba(120,120,128,0.5)', 'rgba(90,90,96,0.28)'),
    fumeeNoire: lueur('rgba(25,8,14,0.75)', 'rgba(12,4,8,0.4)'),
    vert: lueur('rgba(230,255,235,1)', 'rgba(80,255,140,0.45)')
};

const hasard = function (a, b) { return a + Math.random() * (b - a); };

// chemin d'eclair par deplacement du point milieu (fractale)
function cheminEclair(x1, y1, x2, y2, rugosite) {
    let pts = [[x1, y1], [x2, y2]];
    for (let niveau = 0; niveau < 5; niveau++) {
        const nouveaux = [];
        for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i], b = pts[i + 1];
            const lg = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const decale = (Math.random() - 0.5) * lg * rugosite;
            nouveaux.push(a, [(a[0] + b[0]) / 2 - (b[1] - a[1]) / lg * decale, (a[1] + b[1]) / 2 + (b[0] - a[0]) / lg * decale]);
        }
        nouveaux.push(pts[pts.length - 1]);
        pts = nouveaux;
    }
    return pts;
}

function tracer(g, pts, largeur, couleur) {
    g.strokeStyle = couleur;
    g.lineWidth = largeur;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
}

export function dessinerEclair(g, x1, y1, x2, y2, epaisseur) {
    epaisseur = epaisseur || 1;
    const pts = cheminEclair(x1, y1, x2, y2, 0.45);
    tracer(g, pts, 12 * epaisseur, 'rgba(70,130,255,0.22)');
    tracer(g, pts, 5 * epaisseur, 'rgba(150,200,255,0.55)');
    tracer(g, pts, 1.6 * epaisseur, '#ffffff');
    // une petite branche
    if (pts.length > 8 && Math.random() < 0.7) {
        const p = pts[Math.floor(hasard(4, pts.length - 4))];
        const lg = Math.hypot(x2 - x1, y2 - y1) * 0.4;
        const a = Math.atan2(y2 - y1, x2 - x1) + hasard(-1, 1);
        const br = cheminEclair(p[0], p[1], p[0] + Math.cos(a) * lg, p[1] + Math.sin(a) * lg, 0.5);
        tracer(g, br, 4 * epaisseur, 'rgba(120,180,255,0.35)');
        tracer(g, br, 1 * epaisseur, '#e8f2ff');
    }
}

export class Particules {
    constructor(canvas) {
        this.canvas = canvas;
        this.g = canvas.getContext('2d');
        this.liste = [];
        this.foudre = { actif: false, x: 0, y: 0, force: 1 };
        this.frappes = []; // gros eclairs qui restent quelques images
        this.flash = { couleur: '255,255,255', alpha: 0 };
        this.sombre = 0;    // vignette noire (corbeaux)
    }

    ajouter(p) {
        p.vie = 0;
        p.rot = p.rot || 0;
        p.vr = p.vr || 0;
        this.liste.push(p);
        if (this.liste.length > 2500) this.liste.shift();
    }

    // --- generateurs ---
    feu(x, y, n, vitesse, angle, ouverture) {
        for (let i = 0; i < n; i++) {
            const a = angle === undefined ? hasard(0, Math.PI * 2) : angle + hasard(-ouverture, ouverture);
            const v = hasard(0.4, 1) * vitesse;
            this.ajouter({ type: 'feu', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: hasard(0.5, 1.1), taille: hasard(30, 80) });
        }
    }
    braises(x, y, n, vitesse) {
        for (let i = 0; i < n; i++) {
            const a = hasard(0, Math.PI * 2), v = hasard(0.2, 1) * vitesse;
            this.ajouter({ type: 'braise', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, max: hasard(1, 2.5), taille: hasard(4, 10) });
        }
    }
    fumee(x, y, n, rayon, noire) {
        for (let i = 0; i < n; i++) {
            const a = hasard(0, Math.PI * 2), v = hasard(20, 160);
            this.ajouter({ type: noire ? 'fumeeNoire' : 'fumee', x: x + Math.cos(a) * hasard(0, rayon), y: y + Math.sin(a) * hasard(0, rayon),
                vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, max: hasard(0.8, 1.8), taille: hasard(60, 150) });
        }
    }
    plumes(points) {
        const self = this;
        points.forEach(function (p) {
            self.ajouter({ type: 'plume', x: p.x, y: p.y, vx: hasard(-120, 120), vy: hasard(-160, 20), max: hasard(2, 4),
                taille: hasard(10, 22), rot: hasard(0, 6), vr: hasard(-4, 4), phase: hasard(0, 6) });
        });
    }
    etincelles(x, y, n, couleur) {
        for (let i = 0; i < n; i++) {
            const a = hasard(0, Math.PI * 2), v = hasard(200, 900);
            this.ajouter({ type: 'etincelle', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: hasard(0.3, 0.9), taille: 2, couleur: couleur || '255,190,90' });
        }
    }
    onde(x, y, couleur, taille) {
        this.ajouter({ type: 'onde', x: x, y: y, vx: 0, vy: 0, max: 0.7, taille: taille || 500, couleur: couleur || '255,255,255' });
    }
    lueurs(x, y, n, image, rayon) {
        for (let i = 0; i < n; i++) {
            const a = hasard(0, Math.PI * 2), v = hasard(30, 250);
            this.ajouter({ type: 'lueur', image: image, x: x + Math.cos(a) * hasard(0, rayon), y: y + Math.sin(a) * hasard(0, rayon),
                vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: hasard(0.4, 1), taille: hasard(20, 60) });
        }
    }
    explosion(x, y) {
        this.feu(x, y, 160, 1400);
        this.braises(x, y, 80, 700);
        this.etincelles(x, y, 60);
        this.fumee(x, y, 30, 200);
        this.onde(x, y, '255,170,80', Math.max(this.canvas.width, this.canvas.height));
    }
    frappe(x1, y1, x2, y2) {
        this.frappes.push({ x1: x1, y1: y1, x2: x2, y2: y2, vie: 0, max: 0.35 });
    }
    flasher(couleur, alpha) {
        this.flash.couleur = couleur;
        this.flash.alpha = Math.max(this.flash.alpha, alpha);
    }

    // --- animation ---
    maj(dt) {
        for (let i = this.liste.length - 1; i >= 0; i--) {
            const p = this.liste[i];
            p.vie += dt;
            if (p.vie >= p.max) { this.liste.splice(i, 1); continue; }
            const frein = p.type === 'etincelle' ? 0.6 : p.type === 'plume' ? 0.4 : 0.08;
            p.vx *= Math.pow(frein, dt);
            p.vy *= Math.pow(frein, dt);
            if (p.type === 'feu') p.vy -= 260 * dt;
            if (p.type === 'braise') p.vy -= 40 * dt;
            if (p.type === 'etincelle') p.vy += 500 * dt;
            if (p.type === 'plume') { p.vy += 60 * dt; p.vx += Math.sin(p.vie * 3 + p.phase) * 140 * dt; }
            if (p.type.startsWith('fumee')) p.vy -= 20 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.rot += p.vr * dt;
        }
        for (let i = this.frappes.length - 1; i >= 0; i--) {
            this.frappes[i].vie += dt;
            if (this.frappes[i].vie > this.frappes[i].max) this.frappes.splice(i, 1);
        }
        this.flash.alpha = Math.max(0, this.flash.alpha - dt * 2.2);
    }

    dessiner() {
        const g = this.g, W = this.canvas.width, H = this.canvas.height;
        g.clearRect(0, 0, W, H);

        // vignette sombre (pendant les corbeaux)
        if (this.sombre > 0.01) {
            const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
            v.addColorStop(0, 'rgba(0,0,0,0)');
            v.addColorStop(1, 'rgba(10,0,4,' + this.sombre + ')');
            g.fillStyle = v;
            g.fillRect(0, 0, W, H);
        }

        // fumees et plumes : melange normal
        for (const p of this.liste) {
            const age = p.vie / p.max;
            if (p.type === 'fumee' || p.type === 'fumeeNoire') {
                const t = p.taille * (0.6 + age * 1.8);
                g.globalAlpha = (1 - age) * 0.9;
                g.drawImage(IMAGES[p.type], p.x - t / 2, p.y - t / 2, t, t);
            } else if (p.type === 'plume') {
                g.globalAlpha = Math.min(1, (1 - age) * 2);
                g.save();
                g.translate(p.x, p.y);
                g.rotate(p.rot);
                g.fillStyle = '#0b0b10';
                g.beginPath();
                g.ellipse(0, 0, p.taille * 0.28, p.taille, 0, 0, Math.PI * 2);
                g.fill();
                g.strokeStyle = '#2a2a35';
                g.lineWidth = 1;
                g.beginPath();
                g.moveTo(0, -p.taille);
                g.lineTo(0, p.taille * 1.3);
                g.stroke();
                g.restore();
            }
        }

        // tout ce qui brille : melange additif
        g.globalCompositeOperation = 'lighter';
        for (const p of this.liste) {
            const age = p.vie / p.max;
            if (p.type === 'feu' || p.type === 'braise' || p.type === 'lueur') {
                const t = p.type === 'feu' ? p.taille * (0.5 + age * 1.2) : p.taille * (1 - age * 0.5);
                g.globalAlpha = (1 - age) * (p.type === 'braise' ? (0.6 + Math.random() * 0.4) : 0.85);
                g.drawImage(p.image ? IMAGES[p.image] : IMAGES[p.type], p.x - t / 2, p.y - t / 2, t, t);
            } else if (p.type === 'etincelle') {
                g.globalAlpha = 1 - age;
                g.strokeStyle = 'rgb(' + p.couleur + ')';
                g.lineWidth = 2;
                g.beginPath();
                g.moveTo(p.x, p.y);
                g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
                g.stroke();
            } else if (p.type === 'onde') {
                g.globalAlpha = (1 - age) * 0.8;
                g.strokeStyle = 'rgb(' + p.couleur + ')';
                g.lineWidth = 18 * (1 - age) + 2;
                g.beginPath();
                g.arc(p.x, p.y, 20 + age * p.taille, 0, Math.PI * 2);
                g.stroke();
            }
        }

        // foudre attachee a la main
        const f = this.foudre;
        if (f.actif) {
            g.globalAlpha = 1;
            const r = 220 + Math.random() * 80;
            g.drawImage(IMAGES.bleu, f.x - r / 2, f.y - r / 2, r, r);
            const n = 5 + Math.floor(Math.random() * 4);
            for (let i = 0; i < n; i++) {
                const a = Math.random() * Math.PI * 2, lg = (40 + Math.random() * 150) * f.force;
                dessinerEclair(g, f.x, f.y, f.x + Math.cos(a) * lg, f.y + Math.sin(a) * lg, 0.8);
            }
            // de temps en temps un grand eclair vers le bord de l'ecran
            if (Math.random() < 0.06) {
                const bord = Math.random() < 0.5 ? [Math.random() * W, Math.random() < 0.5 ? 0 : H] : [Math.random() < 0.5 ? 0 : W, Math.random() * H];
                this.frappe(f.x, f.y, bord[0], bord[1]);
                this.flasher('170,200,255', 0.25);
            }
        }
        for (const fr of this.frappes) {
            g.globalAlpha = 1 - fr.vie / fr.max;
            dessinerEclair(g, fr.x1, fr.y1, fr.x2, fr.y2, 1.8);
        }
        g.globalCompositeOperation = 'source-over';

        // flash plein ecran
        if (this.flash.alpha > 0.01) {
            g.globalAlpha = this.flash.alpha;
            g.fillStyle = 'rgb(' + this.flash.couleur + ')';
            g.fillRect(0, 0, W, H);
        }
        g.globalAlpha = 1;
    }
}
