/**
 * Les redirections sont declarees DEUX FOIS, et c'est voulu.
 *
 * `vercel.json` porte les 301 du bord : c'est lui qui repond en production,
 * avant qu'Astro ne soit sollicite. `astro.config.mjs` porte les memes, parce
 * que `astro dev` et `astro preview` ne lisent pas `vercel.json` : sans elles,
 * une redirection « marche » en production et tombe sur un 404 en local, ou
 * l'inverse, et on la teste donc dans un monde qui n'est pas celui des
 * visiteurs.
 *
 * Deux listes tenues a la main derivent. Ce test est ce qui les tient
 * ensemble : il a ete ecrit le 02/12 apres que `/fr/ig` ait rendu un 404 a
 * Max lui-meme, le jour de la mise en ligne de la page.
 *
 * EXCEPTION ASSUMEE : une entree Vercel portant `has` (une condition d'hote,
 * d'en-tete ou de cookie) n'a pas d'equivalent Astro — `redirects` ne connait
 * que des chemins. C'est le cas de la canonicalisation www vers l'apex. Ces
 * entrees-la sont legitimement absentes d'`astro.config.mjs`.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');

type VercelRedirect = { source: string; destination: string; has?: unknown[] };

/** Les redirections de `vercel.json` qui ne dependent que du chemin. */
function vercelRedirects(): Record<string, string> {
    const config = JSON.parse(readFileSync(resolve(ROOT, 'vercel.json'), 'utf8')) as {
        redirects?: VercelRedirect[];
    };
    const out: Record<string, string> = {};
    for (const r of config.redirects ?? []) {
        if (r.has) continue; // conditionnelle : inexprimable cote Astro, cf. en-tete.
        out[r.source] = r.destination;
    }
    return out;
}

/**
 * Les redirections d'`astro.config.mjs`, lues dans la SOURCE.
 *
 * Importer le module l'executerait, avec son adaptateur Vercel et ses effets de
 * bord ; la source suffit a comparer deux listes de chaines litterales.
 */
function astroRedirects(): Record<string, string> {
    const source = readFileSync(resolve(ROOT, 'astro.config.mjs'), 'utf8');
    const open = source.indexOf('redirects: {');
    if (open === -1) throw new Error("bloc `redirects` introuvable dans astro.config.mjs");
    const block = source.slice(open, source.indexOf('\n  },', open));
    const out: Record<string, string> = {};
    for (const [, from, to] of block.matchAll(/'([^']+)':\s*'([^']+)'/g)) out[from] = to;
    if (Object.keys(out).length === 0) throw new Error('aucune redirection lue dans astro.config.mjs');
    return out;
}

describe('les deux declarations de redirections', () => {
    it('couvrent exactement les memes chemins', () => {
        const vercel = vercelRedirects();
        const astro = astroRedirects();

        // `sort()` des deux cotes : l'ordre des entrees n'a aucun sens ici, et
        // un echec doit nommer le chemin manquant, pas un diff de 24 lignes.
        expect(Object.keys(astro).sort()).toEqual(Object.keys(vercel).sort());
    });

    it('envoient au meme endroit', () => {
        const vercel = vercelRedirects();
        const astro = astroRedirects();

        for (const [from, to] of Object.entries(vercel)) {
            expect(astro[from], `${from} diverge entre vercel.json et astro.config.mjs`).toBe(to);
        }
    });

    it('rattrapent le reflexe /fr sur la page bio', () => {
        // /ig est en francais mais hors du miroir FR/EN : le prefixe /fr est le
        // reflexe de quiconque connait le reste du site, et il rendait un 404.
        expect(vercelRedirects()['/fr/ig']).toBe('/ig');
    });

    it('gardent la canonicalisation www, qui elle est conditionnelle', () => {
        // Entree volontairement absente d'Astro : elle depend de l'hote. Ce test
        // existe pour qu'on ne la « nettoie » pas en croyant a un oubli.
        const config = JSON.parse(readFileSync(resolve(ROOT, 'vercel.json'), 'utf8')) as {
            redirects?: VercelRedirect[];
        };
        const www = (config.redirects ?? []).find((r) => r.has);
        expect(www?.destination).toBe('https://maxguerois.com/:path*');
    });
});
