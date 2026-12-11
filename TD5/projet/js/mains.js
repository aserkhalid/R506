// ------------------------------------------------------------------
// mains.js : reconnaissance des poses de main, des sceaux et des combos
// ------------------------------------------------------------------

// pose d'UNE main -> icone affichee
export const ICONES_POSE = {
    ouverte: '🖐️', poing: '✊', index: '☝️', victoire: '✌️', corne: '🤘', trois: '🤟', autre: '❔'
};

// un sceau = une pose pour chaque main (l'ordre gauche/droite ne compte pas)
export const SCEAUX = [
    { id: 'tigre',   nom: 'Tigre',   poses: ['victoire', 'victoire'], kanji: '寅' },
    { id: 'serpent', nom: 'Serpent', poses: ['poing', 'poing'],       kanji: '巳' },
    { id: 'belier',  nom: 'Bélier',  poses: ['index', 'index'],       kanji: '未' },
    { id: 'oiseau',  nom: 'Oiseau',  poses: ['ouverte', 'ouverte'],   kanji: '酉' },
    { id: 'dragon',  nom: 'Dragon',  poses: ['corne', 'corne'],       kanji: '辰' },
    { id: 'chien',   nom: 'Chien',   poses: ['poing', 'ouverte'],     kanji: '戌' }
];
export const SCEAU = Object.fromEntries(SCEAUX.map(function (s) { return [s.id, s]; }));
SCEAUX.forEach(function (s) { s.icone = s.poses.map(function (p) { return ICONES_POSE[p]; }).join(''); });

// une technique = une suite de sceaux (mode normal) ou un seul sceau (mode facile)
export const TECHNIQUES = [
    { id: 'corbeaux', nom: 'Dispersion des corbeaux', kanji: '烏', couleur: '#ff3355',
      sequence: ['belier', 'serpent', 'tigre'], facile: 'tigre',
      aide: 'Disparaître dans une nuée de corbeaux. Refaire pour réapparaître.' },
    { id: 'feu', nom: 'Grande boule de feu', kanji: '火', couleur: '#ff8a1f',
      sequence: ['serpent', 'tigre'], facile: 'serpent',
      aide: 'Souffle de flammes puis boule de feu vers l\'écran.' },
    { id: 'foudre', nom: 'Lame de foudre', kanji: '雷', couleur: '#5ab4ff',
      sequence: ['dragon', 'chien'], facile: 'dragon',
      aide: 'La foudre crépite dans la main ouverte. Fermez le poing pour frapper.' },
    { id: 'clones', nom: 'Clones d\'ombre', kanji: '影', couleur: '#b388ff',
      sequence: ['tigre', 'belier'], facile: 'belier',
      aide: '4 clones apparaissent et vous imitent avec un léger retard.' },
    { id: 'sphere', nom: 'Sphère tourbillon', kanji: '渦', couleur: '#4fe3ff',
      sequence: ['oiseau', 'chien'], facile: 'oiseau',
      aide: 'Une sphère d\'énergie 3D dans la main. Fermez le poing pour la lancer.' },
    { id: 'teleport', nom: 'Téléportation', kanji: '転', couleur: '#7ee787',
      sequence: ['chien', 'oiseau', 'tigre'], facile: 'chien',
      aide: 'Vous emmène devant un lieu célèbre du monde (carte + distance depuis chez vous).' }
];

function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

// pose d'une main a partir des 21 points (ml5 handPose)
export function poseMain(k) {
    const poignet = k[0];
    // un doigt est leve si son bout est plus loin du poignet que son articulation du milieu
    const leve = function (bout, milieu) { return distance(k[bout], poignet) > distance(k[milieu], poignet) * 1.12; };
    const i = leve(8, 6), m = leve(12, 10), a = leve(16, 14), p = leve(20, 18);
    if (i && m && a && p) return 'ouverte';
    if (!i && !m && !a && !p) return 'poing';
    if (i && !m && !a && p) return 'corne';
    if (i && m && a && !p) return 'trois';
    if (i && m && !a && !p) return 'victoire';
    if (i && !m && !a && !p) return 'index';
    return 'autre';
}

export function sceauDe(poseA, poseB) {
    return SCEAUX.find(function (s) {
        return (s.poses[0] === poseA && s.poses[1] === poseB) || (s.poses[0] === poseB && s.poses[1] === poseA);
    }) || null;
}

const DUREE_STABLE = 300;  // ms : un sceau doit etre tenu ce temps pour compter
const OUBLI = 4000;        // ms : la suite de sceaux est oubliee apres ce temps sans nouveau sceau

// lit les sceaux image apres image et declenche les techniques
export class Lecteur {
    constructor() {
        this.sequence = [];
        this.candidat = null;
        this.depuis = 0;
        this.consomme = false;
        this.dernierAjout = 0;
        this.stabilite = 0;
        this.facile = false;
        this.onSceau = function () {};
        this.onTechnique = function () {};
    }

    maj(poses, t) {
        const sceau = poses.length >= 2 ? sceauDe(poses[0], poses[1]) : null;
        const id = sceau ? sceau.id : null;
        if (id !== this.candidat) {
            this.candidat = id;
            this.depuis = t;
            this.consomme = false;
        }
        this.stabilite = id ? Math.min(1, (t - this.depuis) / DUREE_STABLE) : 0;
        if (this.sequence.length && t - this.dernierAjout > OUBLI) this.sequence = [];
        if (id && this.stabilite >= 1 && !this.consomme) {
            this.consomme = true;
            this.ajouter(id, t);
        }
    }

    ajouter(id, t) {
        this.sequence.push(id);
        this.dernierAjout = t;
        this.onSceau(SCEAU[id]);
        if (this.facile) {
            const tech = TECHNIQUES.find(function (x) { return x.facile === id; });
            this.sequence = [];
            if (tech) this.onTechnique(tech);
            return;
        }
        // la fin de la suite correspond-elle a une technique ? (la plus longue gagne)
        let meilleure = null;
        for (const tech of TECHNIQUES) {
            const n = tech.sequence.length;
            if (this.sequence.length < n) continue;
            const fin = this.sequence.slice(-n);
            if (fin.every(function (s, i) { return s === tech.sequence[i]; }) && (!meilleure || n > meilleure.sequence.length)) meilleure = tech;
        }
        if (meilleure) {
            this.sequence = [];
            this.onTechnique(meilleure);
        }
        if (this.sequence.length > 6) this.sequence.shift();
    }

    // pour chaque technique : combien de sceaux de sa suite sont deja faits
    progression(tech) {
        if (this.facile) return 0;
        for (let n = Math.min(tech.sequence.length - 1, this.sequence.length); n > 0; n--) {
            const fin = this.sequence.slice(-n);
            if (fin.every(function (s, i) { return s === tech.sequence[i]; })) return n;
        }
        return 0;
    }
}
