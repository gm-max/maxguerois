/**
 * La page bio Instagram, /ig.
 *
 * Ce que ce fichier garde, et pourquoi chaque assertion existe :
 *
 * 1. LES DEUX URL d'action. C'est la SEULE mesure que Max lira dans un mois. Une
 *    faute de frappe dans `utm_source` ou `utm_medium` passe la CI, se deploie,
 *    et l'attribution reste vide sans que rien ne le signale : la page marche,
 *    le bouton marche, seuls les chiffres manquent. Donc chaque URL est
 *    assertee en entier, caractere par caractere, et non « contient
 *    instagram ».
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
            'https://communaute.ouros.health/?utm_source=instagram&utm_medium=bio&utm_content=communaute',
        );
        // Et c'est bien CETTE constante que porte le bouton, pas une URL ecrite
        // a cote : sans cette ligne, la precedente garderait une valeur morte.
        expect(page).toContain('class="ig-action ig-action--tinted" href={COMMUNITY_URL}');
    });

    it("envoie vers l'estimation avec le meme UTM exact", () => {
        // L'estimation est devenue LA conversion de la page le 13/12. Son UTM
        // compte donc autant que celui de la communaute, et pour la meme
        // raison : une faute passe la CI et vide l'attribution en silence.
        expect(constant('ESTIMATION_URL')).toBe(
            'https://www.ouros.health/estimation?utm_source=instagram&utm_medium=bio&utm_content=estimation',
        );
        expect(page).toContain('class="ig-action ig-action--primary" href={ESTIMATION_URL}');
    });

    it('pointe le second lien sur la landing re-sluguee, pas sur la 301', () => {
        expect(page).toContain('class="ig-action ig-action--bare" href="/ig/quijesuis"');
        expect(page).not.toContain('href="/peptides"');
    });

    it('reste hors des moteurs', () => {
        expect(page).toMatch(/\n\s+noindex\n/);
    });

    it("nomme les trois clics, au lieu de les laisser dans l'autocapture", () => {
        // Un evenement NOMME, parce que ce sont les seuls chiffres de cette
        // page et que l'alternative — filtrer `$autocapture` sur un selecteur
        // CSS — meurt au premier remaniement, en emportant la serie.
        expect(page).toContain("on('.ig-action--primary', 'ig_estimation_clicked')");
        expect(page).toContain("on('.ig-action--tinted', 'ig_cta_clicked')");
        expect(page).toContain("on('.ig-action--bare', 'ig_secondary_clicked')");
    });

    it("garde a la communaute le nom d'evenement ouvert le 02/12", () => {
        // La communaute n'est plus le bouton principal, mais renommer son
        // evenement casserait la serie : on comparerait un avant et un apres
        // sous deux noms, donc on ne comparerait rien. C'est le seul interet
        // d'un evenement nomme, et il se perd si on le renomme au premier
        // remaniement — celui-ci en est le test.
        expect(page).not.toContain('ig_community_clicked');
        expect(page).toContain('ig_cta_clicked');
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
        expect(page).toContain('object-position: center 24%;');
    });

    it("n'invente pas un bouton principal fige en noir", () => {
        // LE PIEGE DE CETTE PAGE. La maquette montre un bouton noir, et le
        // reflexe est de l'ecrire `background: #1a1a1a`. En mode sombre, la
        // page passe a #0f0e0c : un bouton noir y devient invisible, et un
        // sous-titre ambre dessus tombe a 1,9:1. Le fond doit donc etre le
        // jeton de texte, qui s'inverse avec le theme. Mesure dans les deux
        // themes le 13/12 : 16,5:1 en clair, 15,2:1 en sombre.
        expect(page).toContain('.ig-action--primary {');
        expect(page).toMatch(/\.ig-action--primary \{[^}]*background: var\(--text\);/);
        expect(page).toMatch(/\.ig-action--primary \{[^}]*color: var\(--bg\);/);
        // Et la page ne gagne aucune REGLE de theme pour s'en sortir. On vise
        // le selecteur suivi de son accolade, pas la chaine : les commentaires
        // de la page citent le nom du selecteur, et une recherche litterale se
        // declenchait dessus.
        expect(page).not.toMatch(/\[data-theme="dark"\]\s*\{/);
    });

    it('elargit la colonne au lieu de dessiner une seconde page', () => {
        // W1 : la meme mise en page, 420 -> 600. Une seule hierarchie a
        // maintenir. Si quelqu'un ajoute ici une disposition differente du
        // mobile, ce test ne la verra pas — mais la largeur, elle, est le
        // contrat : au-dela de 600 la ligne depasse 75 caracteres.
        expect(page).toContain('--ig-card-w: 600px;');
        expect(page).toContain('@media (min-width: 480px)');
    });

    it("ne rabote le bandeau que sur un telephone court", () => {
        // Sans `max-width`, un portable en 1280x720 — large mais court —
        // tombait dans ce palier et perdait 80px de bandeau pour rien, la
        // colonne y faisant 600 et defilant de toute facon.
        expect(page).toContain('@media (max-width: 479px) and (max-height: 740px)');
        expect(page).toContain('@media (max-width: 479px) and (max-height: 620px)');
        // Le ressort a disparu avec la mise en page en sections : la page est
        // plus haute qu'un ecran quoi qu'il arrive, il n'avait plus rien a
        // distribuer.
        expect(page).not.toContain('ig-spacer');
    });

    it('reprend le pied de page du site, au lieu den inventer un', () => {
        // La page passait `hideFooter` depuis le 02/12 pour ne pas ajouter de
        // sorties a une page faite pour deux entrees. Max a tranche l'inverse
        // le 13/12 : le vrai pied de page du site plutot qu'un pied de page
        // maison. Ce test garde la decision visible — la reintroduction de
        // `hideFooter` ferait disparaitre, sans bruit, la mention legale que ce
        // pied de page porte, puisque la page n'en a plus en propre.
        expect(page).not.toMatch(/\n\s+hideFooter\n/);
        expect(page).not.toContain('ig-disclaimer');
        expect(page).not.toContain('ig-footer');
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
