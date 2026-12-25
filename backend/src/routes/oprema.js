import { Router } from 'express';
import { query, param, body, matchedData } from 'express-validator';
import {
  katalog, seznamKategorij, podrobnosti, spremeniStatus, NASTAVLJIVI_STATUSI,
} from '../services/oprema.js';
import { preveriVnos } from '../middleware/validacija.js';
import { zahtevajPrijavo, zahtevajVlogo } from '../middleware/avtentikacija.js';

const router = Router();

// GET /api/oprema?iskanje=&kategorija=&od=&do=&samoProsto=true&stran=1
router.get(
  '/',
  zahtevajPrijavo,
  query('iskanje').optional({ values: 'falsy' }).trim().isLength({ min: 3 }).withMessage('Vnesi vsaj 3 znake'),
  query('kategorija').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('od')
    .optional({ values: 'falsy' })
    .isISO8601().withMessage('Neveljaven čas Od')
    .custom((od, { req }) => Boolean(req.query.do)).withMessage('Vnesi tudi čas Do'),
  query('do')
    .optional({ values: 'falsy' })
    .isISO8601().withMessage('Neveljaven čas Do')
    .custom((doCas, { req }) => req.query.od && new Date(doCas) > new Date(req.query.od))
    .withMessage('Čas Do mora biti za časom Od'),
  query('samoProsto').optional().isBoolean().toBoolean(),
  query('stran').optional().isInt({ min: 1 }).toInt(),
  preveriVnos,
  async (req, res) => {
    // matchedData vrne že preverjene in pretvorjene vrednosti (npr. stran kot število)
    const { iskanje, kategorija, od, do: doCas, samoProsto, stran } = matchedData(req);
    res.json(await katalog({
      iskanje,
      kategorija,
      od,
      do: doCas,
      samoProsto: samoProsto || false,
      stran: stran || 1,
    }));
  }
);

// GET /api/oprema/kategorije
router.get('/kategorije', zahtevajPrijavo, async (req, res) => {
  res.json(await seznamKategorij());
});

// GET /api/oprema/:id
router.get(
  '/:id',
  zahtevajPrijavo,
  param('id').isInt({ min: 1 }).toInt().withMessage('Neveljaven id'),
  preveriVnos,
  async (req, res) => {
    res.json(await podrobnosti(matchedData(req).id));
  }
);

// POST /api/oprema/:id/status  { status } – US-11, samo skrbnik in admin
// Ločena pot namesto splošnega PATCH (ADR 0009)
router.post(
  '/:id/status',
  zahtevajVlogo('skrbnik', 'admin'),
  param('id').isInt({ min: 1 }).toInt().withMessage('Neveljaven id'),
  body('status').isIn(NASTAVLJIVI_STATUSI).withMessage('Status mora biti na_voljo, v_popravilu ali izgubljena'),
  preveriVnos,
  async (req, res) => {
    const { id, status } = matchedData(req);
    res.json(await spremeniStatus(id, status));
  }
);

export default router;