import { describe, expect, it, vi } from 'vitest'
import {
  createCentralinaHandler,
  createDefaultDeviceData,
} from '../scripts/centralina-v1-emulator.mjs'

describe('centralina MQTT emulator', () => {
  const configuration = { Id: 'device-1', Version: 'test' }
  const data = { value: 42 }
  const schedulers = [{ Id: 'scheduler-1' }]
  const expectKeys = (value, keys) => expect(Object.keys(value).sort()).toEqual([...keys].sort())

  it('creates sample telemetry for every PLC device family', () => {
    const data = createDefaultDeviceData()

    expect(data).toMatchObject({
      Nome: 'PLC',
      System: { Operation: expect.any(Object) },
      Pressostato: {
        C1: expect.any(Object),
        C2: expect.any(Object),
        C3: expect.any(Object),
        C4: expect.any(Object),
      },
      Compressori: {
        'C1 Elett': expect.any(Object),
        'C1 XS': expect.any(Object),
        'C1 N3': expect.any(Object),
        'C4 Elett': expect.any(Object),
        'C4 XS': expect.any(Object),
        'C4 N3': expect.any(Object),
      },
      Essiccatori: {
        'Essiccatore 1 DMC24': expect.any(Object),
        'Essiccatore 1 DMC50': expect.any(Object),
        'Essiccatore 1 DMC50 Rev3': expect.any(Object),
        'Essiccatore 2 DMC24': expect.any(Object),
        'Essiccatore 2 DMC50': expect.any(Object),
        'Essiccatore 2 DMC50 Rev3': expect.any(Object),
      },
      Flussometro: { Abilitato: true },
      Contatore: { Abilitato: true },
      Logik: { Abilitato: true },
    })
  })

  it('includes the complete PLC conversion structure in sample telemetry', () => {
    const data = createDefaultDeviceData()

    expectKeys(data, [
      'up',
      'Nome',
      'System',
      'Pressostato',
      'Compressori',
      'Essiccatori',
      'Flussometro',
      'Contatore',
      'Logik',
    ])
    expectKeys(data.System, [
      'Operation',
      'Clock Devices',
      'Custom Send',
      'Communication Settings',
      'Parameters',
      'Timeout Counters',
    ])
    expectKeys(data.Pressostato.C1.Timers, [
      'Abilitato',
      'Feedbacks',
      'Sicurezza Attiva',
      'Ritardo Abilitazione',
      'Ritardo Avvio',
      'Tempo Minimo Funzionamento',
      'Tempo Messa a Vuoto',
      'Ritardo Messa a Carico',
      'Ritardo Messa a Vuoto',
      'Tempo di Sicurezza',
    ])

    expectKeys(data.Compressori['C1 Elett'], [
      'Status',
      'Ore',
      'Manutenzioni',
      'Disabilita Ingressi',
      'Invertitori Ingressi',
      'Debug',
    ])
    expectKeys(data.Compressori['C1 XS'], [
      'Monitor',
      'Utente',
      'Avanzato',
      'Log',
      'Info',
      'Protetto',
      'Segnali',
    ])
    expectKeys(data.Compressori['C1 XS'].Avanzato.Ventilatori.Velocità, [
      'Massima',
      'Minima',
      'KPID',
      'Tempo Derivativo',
      'Ritardo Reazione',
    ])
    expectKeys(data.Compressori['C1 XS'].Avanzato.Ventilatori.Temperature, [
      'Avviamento',
      'Soglia Temperatura',
      'Target',
      'Differenziale',
    ])
    expectKeys(data.Compressori['C1 N3'], [
      'Monitor',
      'Stato Generale',
      'Allarmi',
      'Blocchi',
      'Operatore',
      'Service',
    ])

    const dmc24 = data.Essiccatori['Essiccatore 1 DMC24']
    expectKeys(dmc24, [
      'Abilitato',
      'Controllore',
      'Controllore Raw',
      'Temperature',
      'Pressioni',
      'Ore',
      'Input',
      'Output',
      'Allarmi',
    ])
    expectKeys(dmc24.Allarmi.Blocco, [
      'Blocco Attivo',
      'ICE: Allarme Ghiaccio',
      'LCP: Bassa Temperatura di Condensazione',
      'HP: Alta Pressione',
      'LP: Bassa Pressione',
      'COn: Protezione Compressore',
      'FAn: Protezione Ventole',
      'Hdt: Alta Temperatura di Scarico Compressore',
      'PF4: Allarme Sonda T4',
      'PFP: Allarme Sonda HP',
      'M : Memoria Service',
    ])
    expectKeys(dmc24.Allarmi.Avviso, [
      'Avviso Attivo',
      'PF1: Allarme Sonda T1',
      'PF2: Allarme Sonda T2',
      'PF3: Allarme Sonda T3',
      'Hdp: Alta Temperatura Dew Point',
      'Ldp: Bassa Temperatura Dew Point',
      'dt: Alta Temperatura di Scarico Compressore',
      'HCP: Alta Temperatura di Condensazione',
      'SrV: Manutenzione Richiesta',
      'M: Memoria Service',
    ])

    const dmc50 = data.Essiccatori['Essiccatore 1 DMC50']
    expectKeys(dmc50, [
      'Abilitato',
      'Controllore',
      'Controllore Raw',
      'Info',
      'Temperature',
      'Pressioni',
      'Velocità',
      'Ore',
      'Inverter',
      'Input',
      'Output',
      'Allarmi',
    ])
    expect(dmc50.Controllore).toBe('DMC 50 < Rev. 0.3')
    expect(data.Essiccatori['Essiccatore 1 DMC50 Rev3'].Controllore).toBe('DMC 50 Rev. 0.3')
    expectKeys(dmc50.Allarmi.Blocco, [
      'ANA: Allarme Globale',
      'HPS: Alta Pressione',
      'LPS: Bassa Pressione',
      'FAn: Protezione Ventole',
      'Hdt: Alta Temperatura di Scarico Compressore',
      'COn: Protezione Compressore',
      'ICE: Allarme Ghiaccio',
      'PLP: Allarme Sonda LP',
      'PHP: Allarme Sonda HP',
      'PT1: Allarme Sonda T1',
      'PT4: Allarme Sonda T4',
      'LDP: Allarme Differenziale HP-LP',
      'HEP: Alta Temperatura di Evaporazione',
      'LCP: Bassa Temperatura di Condensazione',
      ...Object.keys(dmc50.Allarmi.Blocco).filter(key => key.startsWith('FC')),
    ])
    expect(Object.keys(dmc50.Allarmi.Blocco).filter(key => key.startsWith('FC'))).toHaveLength(28)
    expect(Object.keys(dmc50.Allarmi.Blocco).filter(key => key.startsWith('AC'))).toHaveLength(0)
    expect(dmc50.Allarmi.Avviso['AC20: Inverter - Alto EMF di ritorno']).toBe(false)
    expect(Object.keys(dmc50.Allarmi.Avviso).filter(key => key.startsWith('AC'))).toHaveLength(20)
    expectKeys(data.Essiccatori['Essiccatore 2 DMC50 Rev3'].Allarmi, ['Blocco', 'Avviso'])

    expectKeys(data.Flussometro, ['Abilitato', 'Info', 'Status', 'Monitor', 'Valori', 'Settings'])
    expectKeys(data.Flussometro.Valori, ['Flusso', 'Consumo', 'Velocità', 'Temperatura'])
    expectKeys(data.Contatore, ['Abilitato', 'Info', 'Istantanei', 'DMTME', 'Settings'])
    expectKeys(data.Logik, ['Abilitato', 'Info', 'Parametri', 'Dati', 'Allarmi', 'Status', 'Timer'])
    expectKeys(data.Logik.Dati, [
      'Compressore 1',
      'Compressore 2',
      'Compressore 3',
      'Compressore 4',
    ])
  })

  it('replies to remote configuration, data, and scheduler requests', async () => {
    const publish = vi.fn()
    const handle = createCentralinaHandler({
      deviceId: 'device-1',
      localBroker: false,
      configuration,
      data,
      schedulers,
    })

    await handle('device-1/RetriveConfiguration', Buffer.from('test-client'), publish)
    await handle('device-1/RetriveData', Buffer.from('test-client'), publish)
    await handle('device-1/RetriveScadenze', Buffer.from('test-client'), publish)

    expect(publish.mock.calls).toEqual([
      ['test-client/Configuration', JSON.stringify(configuration)],
      ['test-client/DataPLC', JSON.stringify(data)],
      ['test-client/SendScadenze', JSON.stringify(schedulers)],
    ])
  })

  it('uses unprefixed request topics with a local broker', async () => {
    const publish = vi.fn()
    const handle = createCentralinaHandler({
      deviceId: 'device-1',
      localBroker: true,
      configuration,
      data: createDefaultDeviceData,
      schedulers,
    })

    await handle('RetriveData', Buffer.from('test-client'), publish)
    await handle('other-device/RetriveData', Buffer.from('test-client'), publish)

    expect(publish).toHaveBeenCalledOnce()
    const [topic, payload] = publish.mock.calls[0]
    expect(topic).toBe('test-client/DataPLC')
    expect(JSON.parse(payload)).toMatchObject({
      Nome: 'PLC',
      Compressori: { 'C1 Elett': expect.any(Object), 'C4 N3': expect.any(Object) },
      Essiccatori: { 'Essiccatore 1 DMC24': expect.any(Object) },
      Flussometro: { Abilitato: true },
      Contatore: { Abilitato: true },
      Logik: { Abilitato: true },
    })
  })

  it.each(['from', 'From'])(
    'updates and confirms configuration using the %s field',
    async fromField => {
      const publish = vi.fn()
      const updatedConfiguration = {
        Id: 'device-1',
        Version: 'updated',
        [fromField]: 'test-client',
      }
      const handle = createCentralinaHandler({
        deviceId: 'device-1',
        localBroker: true,
        configuration,
        data,
        schedulers,
      })

      await handle('SetConfiguration', Buffer.from(JSON.stringify(updatedConfiguration)), publish)
      await handle('RetriveConfiguration', Buffer.from('test-client'), publish)

      const confirmedConfiguration = { Id: 'device-1', Version: 'updated' }
      expect(publish.mock.calls).toEqual([
        ['test-client/Configuration', JSON.stringify(confirmedConfiguration)],
        ['test-client/Configuration', JSON.stringify(confirmedConfiguration)],
      ])
    }
  )
})
