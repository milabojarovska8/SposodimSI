import { describe, expect, test } from 'vitest'
import {
  lahkoPreklice, lepDatum, NASTAVLJIVI_STATUSI, OCENE, PREKLICLJIVA_STANJA, STANJA, STATUSI_OPREME,
} from '../src/oblika.js'

describe('oblika', () => {
  test('lepDatum vrne datum in uro v slovenski obliki', () => {
    const besedilo = lepDatum('2026-11-08T10:30:00')
    expect(besedilo).toContain('8. 11.')
    expect(besedilo).toContain('10:30')
  })

  test('STANJA vsebuje berljivo oznako za vsako stanje izposoje', () => {
    expect(Object.keys(STANJA)).toEqual(['zahtevana', 'odobrena', 'zavrnjena', 'preklicana', 'izdana', 'vrnjena'])
    expect(STANJA.izdana).toBe('Izdana')
  })

  test('OCENE so razvrščene od najboljše do najslabše', () => {
    expect(Object.keys(OCENE)).toEqual(['brez_poskodb', 'manjse_poskodbe', 'poskodovano'])
  })

  test('lahkoPreklice dovoli preklic samo zahtevane in odobrene izposoje', () => {
    expect(PREKLICLJIVA_STANJA).toEqual(['zahtevana', 'odobrena'])
    expect(lahkoPreklice({ status: 'zahtevana' })).toBe(true)
    expect(lahkoPreklice({ status: 'odobrena' })).toBe(true)
    for (const status of ['zavrnjena', 'preklicana', 'izdana', 'vrnjena']) {
      expect(lahkoPreklice({ status })).toBe(false)
    }
  })

  test('lahkoPreklice brez izposoje vrne false', () => {
    expect(lahkoPreklice(undefined)).toBe(false)
  })

  test('STATUSI_OPREME ima oznako za vse štiri statuse iz baze', () => {
    expect(Object.keys(STATUSI_OPREME)).toEqual(['na_voljo', 'v_popravilu', 'izgubljena', 'arhivirana'])
    expect(STATUSI_OPREME.v_popravilu).toBe('V popravilu')
  })

  test('skrbnik lahko nastavi samo tri statuse, arhivirana ni med njimi', () => {
    expect(NASTAVLJIVI_STATUSI).toEqual(['na_voljo', 'v_popravilu', 'izgubljena'])
    expect(NASTAVLJIVI_STATUSI).not.toContain('arhivirana')
    for (const status of NASTAVLJIVI_STATUSI) expect(STATUSI_OPREME[status]).toBeTruthy()
  })
})
