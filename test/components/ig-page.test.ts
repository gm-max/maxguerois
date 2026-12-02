/**
 * La page bio Instagram, /ig.
 *
 * Ce que ce fichier garde, et pourquoi chaque assertion existe :
 *
 * 1. L'URL du bouton. C'est la SEULE mesure que Max lira dans un mois. Une
 *    faute de frappe dans `utm_source` ou `utm_medium` passe la CI, se deploie,
 *    et l'attribution reste vide sans que rien ne le signale : la page marche,
 *    le bouton marche, seuls les chiffres manquent. Donc l'URL est asserte en
 *    entier, caractere par caractere, et non « contient instagram ».
 * 2. Le second lien. Il pointe sur /ig/quijesuis, la landing re-sluguee le
 *    02/12. L'ancienne adresse repond en 301 : le lien marcherait encore, en
 *    coutant un aller-retour a chaque visiteur.
 * 3. `noindex`. La page est faite pour un lien clique. Indexee, elle entre en
 *    concurrence avec la vraie page d'accueil sur le nom de Max.
 * 4. Les dimensions Open Graph, comparees a l'en-tete du JPEG LUI-MEME et non a
 *    deux nombres recopies ici. Layout applique 1200x630 par defaut ; la page
 *    sert une image 1100x733. Les metas annoncaient donc une taille que le
 *    fichier n'a pas, et la vignette d'un partage en DM se recadrait mal ou ne
 *    se rendait pas. Lire la vraie taille fait que remplacer la photo par une
 *    autre casse ce test au lieu de casser les partages.
 *
 * Methode : la source .astro est lue telle qu'elle est ecrite, comme le fait
 * deja newsletter-submit.test.ts avec les scripts en ligne. Le projet n'a pas
 * de rendu de composants en test — et l'ajouter pour quatre assertions
 * statiques coûterait plus qu'il ne prouverait.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const page = readFileSync(resolve(ROOT, 'src/pages/ig.astro'), 'utf8');

/** Valeur d'un `const X = '...'` en tete de la page. */
function constant(name: string): string {
    const m = page.match(new RegExp(`const ${name} = '([^']*)'`));
    if (!m) throw new Error(`const ${name} introuvable dans src/pages/ig.astro`);
    return m[1];
}

/** Valeur d'un `const X = 123;`. */
function numericConstant(name: string): number {
    const m = page.match(new RegExp(`const ${name} = (\\d+);`));
    if (!m) throw new Error(`const ${name} introuvable dans src/pages/ig.astro`);
    return Number(m[1]);
}

/**
 * La taille d'un JPEG, lue dans ses marqueurs SOF.
 *
 * Ecrite ici plutot qu'importee : la seule alternative etait une dependance de
 * plus pour quinze lignes, sur un projet qui n'en a que quatre.
 */
function jpegSize(path: string): { width: number; height: number } {
    const buf = readFileSync(path);
    if (buf.readUInt16BE(0) !== 0xffd8) throw new Error(`${path} n'est pas un JPEG`);
    let i = 2;
    while (i < buf.length - 9) {
        if (buf[i] !== 0xff) {
            i += 1;
            continue;
        }
        const marker = buf[i + 1];
        // SOF0..SOF15, en sautant DHT (c4), JPG (c8) et DAC (cc) qui ne sont
        // pas des marqueurs de trame malgre leur place dans la plage.
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
            return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
        }
        i += 2 + buf.readUInt16BE(i + 2);
    }
    throw new Error(`aucun marqueur SOF dans ${path}`);
}

describe('/ig — la page bio Instagram', () => {
    it("envoie vers la communaute avec l'UTM exact, et rien d'autre", () => {
        expect(constant('COMMUNITY_URL')).toBe(
            'https://communaute.ouros.health/?utm_source=instagram&utm_medium=bio',
        );
        // Et c'est bien CETTE constante que porte le bouton, pas une URL ecrite
        // a cote : sans cette ligne, la precedente garderait une valeur morte.
        expect(page).toContain('<a class="ig-cta" href={COMMUNITY_URL}>');
    });

    it('pointe le second lien sur la landing re-sluguee, pas sur la 301', () => {
        expect(page).toContain('<a class="ig-secondary" href="/ig/quijesuis">');
        expect(page).not.toContain('href="/peptides"');
    });

    it('reste hors des moteurs', () => {
        expect(page).toMatch(/\n\s+noindex\n/);
    });

    it("nomme le clic vers la communaute, au lieu de le laisser dans l'autocapture", () => {
        // Un evenement NOMME, parce que c'est le seul chiffre de cette page et
        // que l'alternative — filtrer `$autocapture` sur un selecteur CSS —
        // meurt au premier remaniement du bouton, en emportant la serie.
        expect(page).toContain("track('ig_cta_clicked', { destination: cta.getAttribute('href') })");
        expect(page).toContain("track('ig_secondary_clicked')");
    });

    it('passe par la file de Layout, jamais par posthog en direct', () => {
        // Ce module est differe : un clic tres rapide peut le preceder, et la
        // file est precisement ce qui rattrape ces premieres millisecondes.
        expect(page).toContain('if (window.mgTrack) window.mgTrack(name, props);');
        expect(page).not.toContain('posthog.capture');
    });

    it("borne la carte, au lieu de laisser la photo s'etirer a la fenetre", () => {
        // Sans ce plafond, seul `.ig-body` etait borne a 420px : a 1440px la
        // photo faisait 1440x272 pour une source 1100x733, donc `cover` jetait
        // 75% de la hauteur et coupait la tete. Trouve par Max sur le site en
        // production, pas par un test — d'ou celui-ci.
        expect(page).toContain('max-width: var(--ig-card-w);');
        expect(page).toContain('margin-inline: auto;');
    });

    it('ancre le cadrage sur le visage, pas au centre de la photo', () => {
        // Le visage est vers 22% de la hauteur de l'image. Au centre, la
        // fenetre de `cover` lui rasait le crane des que le hero raccourcit,
        // ce qui arrive sous 740px de haut — donc sur un iPhone SE dans le
        // navigateur d'Instagram, exactement le public de cette page.
        expect(page).toContain('object-position: center 28%;');
    });

    it("garde un ecart entre la liste et le bouton sur un ecran court", () => {
        // Le ressort `.ig-spacer` ne distribue plus rien des que la page
        // deborde. A `min-height: 0` le bouton venait donc se coller sous la
        // derniere ligne de la liste, zero pixel entre les deux, dans le
        // navigateur d'Instagram. Un plancher est ce qui l'en detache.
        expect(page).not.toContain('.ig-spacer { min-height: 0; }');
        expect(page).toContain('.ig-spacer { min-height: var(--sp-4); }');
        // Et ces pixels se paient sur le bandeau sous 620px de haut, sinon le
        // bouton repasse sous le pli sur un iPhone SE.
        expect(page).toContain('@media (max-height: 620px)');
    });

    it("respecte la zone sure en bas de l'ecran", () => {
        expect(page).toContain(
            'padding-bottom: calc(var(--sp-6) + env(safe-area-inset-bottom, 0px));',
        );
    });

    it('annonce en Open Graph la taille reelle de la photo servie', () => {
        const hero = constant('HERO');
        const real = jpegSize(resolve(ROOT, 'public', hero.replace(/^\//, '')));

        expect(numericConstant('HERO_W')).toBe(real.width);
        expect(numericConstant('HERO_H')).toBe(real.height);
        // Les deux props doivent etre passees : sans elles Layout applique ses
        // defauts 1200x630 et les constantes ci-dessus ne servent a rien.
        expect(page).toContain('ogImageWidth={HERO_W}');
        expect(page).toContain('ogImageHeight={HERO_H}');
    });
});
