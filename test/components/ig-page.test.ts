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
const tokens = readFileSync(resolve(ROOT, 'public/styles/global.css'), 'utf8');

/** Luminance relative d'un `#rrggbb`, au sens WCAG. */
function luminance(hex: string): number {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const l = c.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
}

/**
 * Valeur d'un jeton dans global.css, par theme. Le bloc clair est `:root`, le
 * bloc sombre `[data-theme="dark"]` : on coupe au second pour ne pas lire la
 * valeur claire quand on demande la sombre.
 */
function token(name: string, theme: 'light' | 'dark'): string {
    const coupe = tokens.indexOf('[data-theme="dark"]');
    const bloc = theme === 'light' ? tokens.slice(0, coupe) : tokens.slice(coupe);
    const m = bloc.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
    if (!m) throw new Error(`--${name} introuvable dans le theme ${theme}`);
    return m[1];
}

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
    it("envoie vers le scan avec l'UTM exact, et rien d'autre", () => {
        expect(constant('SCAN_URL')).toBe(
            'https://www.ouros.health/?utm_source=instagram&utm_medium=bio&utm_content=scan',
        );
        // Et c'est bien CETTE constante que porte le lien du scan, pas une URL
        // ecrite a cote : sans cette ligne, la precedente garderait une valeur
        // morte. Les quatre liens etant generes depuis `LIENS`, c'est l'entree
        // du tableau qui fait foi, pas une classe dans le markup.
        expect(page).toMatch(/href: SCAN_URL,[\s\S]{0,200}?event: 'ig_scan_clicked'/);
    });

    it("met l'article en premier, avec son slug exact et son UTM", () => {
        // LE SLUG EST LE CONTRAT. Une faute ici n'echoue nulle part et envoie
        // le lien le plus clique de la bio sur un 404 d'ouros.health. Page
        // verifiee le 31/12 dans le sitemap : /ressources/garder-muscle-glp1.
        expect(constant('ARTICLE_URL')).toBe(
            'https://www.ouros.health/ressources/garder-muscle-glp1?utm_source=instagram&utm_medium=bio&utm_content=article-muscle',
        );
        // PREMIER DANS LE TABLEAU, donc premier sur la page. C'est le seul lien
        // gratuit et sans carte bancaire : le mettre apres le scan, c'est
        // demander 39 €/mois a quelqu'un qui vient de decouvrir le compte.
        const ordre = page.slice(page.indexOf('const LIENS'));
        expect(ordre.indexOf('ARTICLE_URL')).toBeLessThan(ordre.indexOf('SCAN_URL'));
    });

    it("ne renvoie plus nulle part vers l'App Store", () => {
        // L'app fait partie d'Ouros depuis le 31/12 : elle n'est plus une
        // destination a part, et c'etait le seul lien qui quittait
        // ouros.health. Si quelqu'un la remet, que ce soit un choix, pas un
        // copier-coller d'une ancienne version.
        expect(page).not.toContain('apps.apple.com');
        expect(page).not.toContain('APP_URL');
    });

    it('donne a la communaute son propre utm_content, malgre la page partagee', () => {
        // DEUX LIENS SUR LA MEME PAGE, faute de page communaute sur
        // ouros.health (sitemap verifie le 31/12). Sans `utm_content`
        // distinct, les deux gestes seraient le meme evenement dans les stats
        // et on ne saurait jamais lequel des deux liens travaille.
        expect(constant('COMMUNAUTE_URL')).toBe(
            'https://www.ouros.health/?utm_source=instagram&utm_medium=bio&utm_content=communaute',
        );
        expect(constant('COMMUNAUTE_URL')).not.toBe(constant('SCAN_URL'));
    });

    it('pointe le dernier lien sur la landing re-sluguee, pas sur la 301', () => {
        expect(constant('QUIJESUIS_URL')).toBe('/ig/quijesuis');
        expect(page).not.toContain('href="/peptides"');
    });

    it('reste hors des moteurs', () => {
        expect(page).toMatch(/\n\s+noindex\n/);
    });

    it("nomme chaque clic, au lieu de les laisser dans l'autocapture", () => {
        // Un evenement NOMME, parce que ce sont les seuls chiffres de cette
        // page et que l'alternative — filtrer `$autocapture` sur un selecteur
        // CSS — meurt au premier remaniement, en emportant la serie.
        for (const nom of [
            'ig_article_clicked',
            'ig_scan_clicked',
            'ig_communaute_clicked',
            'ig_secondary_clicked',
        ]) {
            expect(page).toContain(`event: '${nom}'`);
        }
    });

    it('accroche par attribut, donc un lien ajoute est compte sans rien toucher', () => {
        // LE PIEGE QUE CA FERME. L'ancien script listait un `querySelector` par
        // classe de destination : un lien ajoute sans sa ligne dans le script
        // n'etait simplement jamais compte, en silence — pas une erreur, juste
        // un compteur a zero. Lire `data-ig-event` sur l'element fait qu'il n'y
        // a plus rien a oublier.
        expect(page).toContain("document.querySelectorAll('[data-ig-event]')");
        expect(page).toContain('data-ig-event={lien.event}');
        expect(page).not.toContain("on('.ig-action");
    });

    it('donne un evenement DIFFERENT a chacun des quatre liens', () => {
        // Deux liens qui partagent un nom se confondent dans PostHog, et le
        // copier-coller d'une entree de `LIENS` est exactement la facon dont ca
        // arrive. Le cas est reel ici : scan et communaute pointent sur la meme
        // page, donc seuls le nom et l'utm_content les distinguent.
        const noms = [...page.matchAll(/event: '(\w+)'/g)].map((m) => m[1]);
        expect(noms).toHaveLength(4);
        expect(new Set(noms).size).toBe(4);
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

    it("ne fige aucune couleur de bouton, et ne gagne pas de regle de theme", () => {
        // LE PIEGE DE CETTE PAGE. Le reflexe, devant une maquette, est d'ecrire
        // la couleur vue : `background: #ffffff` pour le bouton, `#f5ece0` pour
        // le bloc de l'icone. En mode sombre la page passe a #0f0e0c, et ces
        // deux valeurs figees y deviendraient des taches claires. Les jetons,
        // eux, se retournent : `--surface-raised` vaut #1a1815 en sombre, et
        // `--accent-light` est une transparence qui se pose sur le fond quel
        // qu'il soit.
        expect(page).toMatch(/\.ig-link \{[^}]*background: var\(--surface-raised\);/);
        expect(page).toMatch(/\.ig-tile \{[^}]*background: var\(--accent-light\);/);
        expect(page).not.toContain('background: #f5ece0');
        expect(page).not.toContain('background: #ffffff');
        // Et la page ne gagne aucune REGLE de theme pour s'en sortir. On vise
        // le selecteur suivi de son accolade, pas la chaine : les commentaires
        // de la page citent le nom du selecteur, et une recherche litterale se
        // declenchait dessus.
        expect(page).not.toMatch(/\[data-theme="dark"\]\s*\{/);
    });

    it('remet la phrase DANS le bloc cliquable, et supprime la legende centree', () => {
        // Le 21/12 la legende etait sortie sous le bouton, centree, parce que
        // le bouton ne portait que son titre. Le 31/12 la phrase remonte dans
        // la surface cliquable : c'est elle qui donne la raison de cliquer,
        // donc elle appartient a ce qu'on touche. Une `ig-action-note` qui
        // reapparait, c'est l'ancienne regle revenue a cote de la nouvelle, et
        // la page porterait les deux sans que rien ne casse.
        expect(page).not.toContain('ig-action-note');
        expect(page).toContain('class="ig-link-sub"');
        // La phrase est bien A L'INTERIEUR de l'ancre, pas posee apres elle.
        const bloc = page.slice(page.indexOf('<a class="ig-link"'));
        expect(bloc.indexOf('ig-link-sub')).toBeLessThan(bloc.indexOf('</a>'));
    });

    it("fait suivre le theme a l'icone et a la fleche, sans regle de theme", () => {
        // Les deux boutons ayant la meme couleur, l'icone et la fleche sont
        // tout ce qui reste pour dire « cliquable ». Un ambre fige reglait le
        // mode clair et tombait a 2,64:1 sur la carte sombre ; la fleche en
        // `--text-tertiary` seul tombait a 2,5:1. Melanges au jeton de texte,
        // les deux se retournent avec le theme : 3,83:1 et 4,55:1 en clair,
        // 7,64:1 et 5,32:1 en sombre, pour un seuil de 3:1.
        expect(page).toMatch(
            /\.ig-icon \{[^}]*color: color-mix\(in srgb, var\(--accent\) 70%, var\(--text\)\);/,
        );
        expect(page).toMatch(
            /\.ig-link-arrow \{[^}]*color: color-mix\(in srgb, var\(--text\) 62%, transparent\);/,
        );
        // Le repli des navigateurs sans color-mix reste DEVANT, sinon la
        // declaration moderne serait ecrasee par l'ancienne.
        expect(page).toMatch(/color: #8a6224;\s*\n\s*color: color-mix/);
    });

    it('pose les cartes SUR la page, dans les deux themes', () => {
        // LE PIEGE QUE CE TEST GARDE. `--bg-subtle` semble etre la surface de
        // carte evidente, et elle se distingue bien du fond — mais PAS DANS LE
        // MEME SENS : plus sombre que la page en clair, plus claire en sombre.
        // Une carte qui l'utilise est donc creusee dans un theme et surelevee
        // dans l'autre. Sur cette page, en clair, ca donnait deux cartes
        // enfoncees sous un bouton « Qui je suis » reste a la couleur de la
        // page, donc plus clair qu'elles : les surfaces disaient le contraire
        // de la hierarchie du contenu.
        expect(page).toMatch(/\.ig-link \{[^}]*background: var\(--surface-raised\);/);
        expect(page).not.toMatch(/\.ig-link \{[^}]*background: var\(--bg-subtle\);/);
    });

    it('garde --surface-raised plus claire que la page dans les deux themes', () => {
        // Le contrat du jeton, et la seule chose qui rend le test precedent
        // utile : s'il virait plus sombre que `--bg` dans un theme, la page
        // pointerait sagement sur un jeton qui ferait exactement le defaut
        // qu'il est cense corriger.
        for (const theme of ['light', 'dark'] as const) {
            expect(
                luminance(token('surface-raised', theme)),
                `--surface-raised doit etre plus claire que --bg en ${theme}`,
            ).toBeGreaterThan(luminance(token('bg', theme)));
        }
        // Et en clair c'est le blanc pur : le seul cran au-dessus du creme.
        expect(token('surface-raised', 'light')).toBe('#ffffff');
    });

    it("marque l'etat presse, et pas seulement le survol", () => {
        // Le bouton blanc ne se detache de la page qu'a 1,05:1, bordure
        // comprise a 1,19:1. Sur un telephone il n'y a pas de survol, et le
        // doigt masque la moitie de la surface : sans `:active`, l'appui ne
        // produit AUCUN retour visuel sur le seul geste que la page attend.
        expect(page).toContain('.ig-link:active');
    });

    it('garde les quatre liens au meme gabarit', () => {
        // L'ARBITRAGE DU 31/12, ECRIT DANS UN TEST PARCE QU'IL SE DEFAIT TOUT
        // SEUL. A chaque fois qu'on voudra « faire ressortir » le scan, le
        // reflexe sera de lui donner une couleur ou une taille a lui. C'est
        // l'ordre de lecture qui hierarchise ici, rien d'autre : une classe de
        // modification par destination est le debut du retour en arriere.
        expect(page).not.toMatch(/\.ig-link--\w/);
        expect(page.match(/class="ig-link"/g)).toHaveLength(1);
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
