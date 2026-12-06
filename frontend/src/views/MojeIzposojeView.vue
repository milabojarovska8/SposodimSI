<script setup>
import { ref, onMounted } from 'vue'
import { api } from '../api.js'
import { lepDatum, STANJA, lahkoPreklice } from '../oblika.js'

const izposoje = ref([])
const napaka = ref('')
const sporocilo = ref('')

async function nalozi() {
  try {
    izposoje.value = await api('/izposoje/moje')
  } catch (e) {
    napaka.value = e.message
  }
}

// US-08: preklic lastnega zahtevka ali odobrene izposoje
async function preklici(izposoja) {
  napaka.value = ''
  sporocilo.value = ''
  if (!window.confirm(`Res želiš preklicati izposojo opreme ${izposoja.oprema}?`)) return
  try {
    await api(`/izposoje/${izposoja.id}/preklic`, { method: 'POST' })
    sporocilo.value = `Izposoja opreme ${izposoja.oprema} je preklicana, termin je spet prost.`
    await nalozi()
  } catch (e) {
    napaka.value = e.message
  }
}

onMounted(nalozi)
</script>

<template>
  <h1>Moje izposoje</h1>

  <div v-if="napaka" class="alert theme-danger">{{ napaka }}</div>
  <div v-if="sporocilo" class="alert theme-success">{{ sporocilo }}</div>
  <p v-if="!napaka && izposoje.length === 0">Nimaš še nobene izposoje.</p>

  <table v-if="izposoje.length > 0" class="table">
    <thead>
      <tr>
        <th>Oprema</th>
        <th>Termin</th>
        <th>Namen</th>
        <th>Stanje</th>
        <th></th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="i in izposoje" :key="i.id">
        <td>{{ i.oprema }} ({{ i.inventarna_st }})</td>
        <td>{{ lepDatum(i.termin_od) }} – {{ lepDatum(i.termin_do) }}</td>
        <td>{{ i.namen }}</td>
        <td>
          {{ STANJA[i.status] }}
          <div v-if="i.razlog_zavrnitve">Razlog: {{ i.razlog_zavrnitve }}</div>
          <span v-if="i.poskodba" class="badge theme-danger">Vrnjeno s poškodbo</span>
        </td>
        <td class="text-nowrap">
          <button v-if="lahkoPreklice(i)" class="btn-outline theme-danger btn-sm" @click="preklici(i)">
            Prekliči
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
