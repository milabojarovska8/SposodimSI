// Helper funkcija za več strani

export function lepDatum(datum) {
  return new Date(datum).toLocaleString('sl-SI', { dateStyle: 'short', timeStyle: 'short' })
}

export const STANJA = {
  zahtevana: 'Zahtevana',
  odobrena: 'Odobrena',
  zavrnjena: 'Zavrnjena',
  preklicana: 'Preklicana',
  izdana: 'Izdana',
  vrnjena: 'Vrnjena',
}

export const OCENE = {
  brez_poskodb: 'Brez poškodb',
  manjse_poskodbe: 'Manjše poškodbe',
  poskodovano: 'Poškodovano',
}
// US-08: v teh stanjih lahko član prekliče svojo izposojo (skrbnik tujo samo odobreno)
export const PREKLICLJIVA_STANJA = ['zahtevana', 'odobrena']

export function lahkoPreklice(izposoja) {
  return PREKLICLJIVA_STANJA.includes(izposoja?.status)
}
