import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createCentralinaHandler,
  createDefaultDeviceData,
} from '../../../scripts/centralina-v1-emulator.mjs'
import { AirEdgeV1 } from '../../../src/airedge/v1'
import { AirEdgeDeviceOfflineError, AirEdgeError } from '../../../src/errors'
import type {
  AirEdgeV1Configuration,
  V1Configuration,
  V1Scheduler,
} from '../../../src/types/airedge/v1'

const { mockFtpClient, mockFtpConstructor, mockMqttClient } = vi.hoisted(() => {
  const mockFtpClient = {
    client: { closed: false },
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn(),
    downloadDirectory: vi.fn().mockResolvedValue(undefined),
    downloadFile: vi.fn(),
  }
  return {
    mockFtpClient,
    mockFtpConstructor: vi.fn(() => mockFtpClient),
    mockMqttClient: {
      client: { options: { clientId: 'test-client' } },
      isConnected: true,
      connect: vi.fn().mockResolvedValue(undefined),
      disconnect: vi.fn().mockResolvedValue(undefined),
      publish: vi.fn().mockResolvedValue(undefined),
      subscribe: vi.fn().mockResolvedValue([]),
      unsubscribe: vi.fn().mockResolvedValue(undefined),
    },
  }
})

vi.mock('../../../src/core/mqtt', () => ({
  AirEdgeMqttClient: vi.fn(() => mockMqttClient),
}))

vi.mock('../../../src/core/ftp', () => ({
  AirEdgeFTPClient: mockFtpConstructor,
}))

describe('AirEdgeV1', () => {
  const configuration: AirEdgeV1Configuration = {
    deviceId: 'device-1',
    mqttHost: 'mqtts://broker.example.com',
    mqttClientId: 'test-client',
    ftpHost: 'ftp.example.com',
  }

  const deviceConfiguration: V1Configuration = {
    Id: 'device-1',
    Name: 'Test device',
    Type: 'compressor',
    EmailSend: [],
    Devices: {} as V1Configuration['Devices'],
    Version: '1.0.0',
    VersionFeatures: {
      ErrorGlobalTopic: false,
      ElgiN3Support: false,
      ReadWriteCustomFiles: false,
      SchedulerReturnEmpty: true,
      AlarmsOutput: false,
    },
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    mockMqttClient.connect.mockResolvedValue(undefined)
    mockMqttClient.disconnect.mockResolvedValue(undefined)
    mockMqttClient.publish.mockReset().mockResolvedValue(undefined)
    mockMqttClient.subscribe.mockReset().mockResolvedValue([])
    mockMqttClient.unsubscribe.mockReset().mockResolvedValue(undefined)
    mockMqttClient.isConnected = true
    mockMqttClient.client.options.clientId = 'test-client'
    mockFtpClient.connect.mockReset().mockResolvedValue(undefined)
    mockFtpConstructor.mockClear()
    mockFtpClient.client.closed = false
    mockFtpClient.disconnect.mockReset()
    mockFtpClient.downloadDirectory.mockReset().mockResolvedValue(undefined)
    mockFtpClient.downloadFile
      .mockReset()
      .mockImplementation(async (_path: string, destination: string | NodeJS.WritableStream) => {
        if (typeof destination !== 'string') {
          destination.end(
            Buffer.from(
              JSON.stringify({
                Time: 1_700_000_000,
                Alarm: 'Cambio Olio',
                Status: 'Attivo',
                Data: { Compressori: {} },
              })
            )
          )
        }
      })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('constructor e proprietà', () => {
    it('dovrebbe conservare la configurazione fornita', () => {
      const client = new AirEdgeV1(configuration)

      expect(client.configuration).toBe(configuration)
      expect(client.deviceConfiguration).toBeUndefined()
      expect(client.deviceData).toBeUndefined()
      expect(client.configurationUpdateAvailable).toBe(false)
    })

    it('dovrebbe rifiutare una configurazione assente', () => {
      expect(() => new AirEdgeV1(undefined as never)).toThrow(AirEdgeError)
    })

    it('dovrebbe applicare un aggiornamento di configurazione in attesa', () => {
      const client = new AirEdgeV1(configuration)
      // @ts-expect-error accesso a campi privati per preparare lo stato del test
      client._pendingConfiguration = deviceConfiguration
      // @ts-expect-error accesso a campi privati per preparare lo stato del test
      client._configurationUpdateAvailable = true

      expect(client.applyConfigurationUpdate()).toBe(deviceConfiguration)
      expect(client.deviceConfiguration).toBe(deviceConfiguration)
      expect(client.configurationUpdateAvailable).toBe(false)
    })

    it('dovrebbe sollevare un errore se non esiste un aggiornamento da applicare', () => {
      const client = new AirEdgeV1(configuration)

      expect(() => client.applyConfigurationUpdate()).toThrow('No configuration update available')
    })
  })

  describe('startDataPolling e stopDataPolling', () => {
    it('dovrebbe pubblicare subito una richiesta e aggiornare i dati ricevuti', async () => {
      const client = new AirEdgeV1({
        ...configuration,
        dataPollingInterval: 1000,
      })
      const onData = vi.fn()
      let onMessage: ((topic: string, message: Buffer) => void) | undefined
      mockMqttClient.subscribe.mockImplementationOnce(
        async (_topic: string, callback: (topic: string, message: Buffer) => void) => {
          onMessage = callback
          return []
        }
      )
      // @ts-expect-error accesso a campo privato per predisporre il client MQTT mockato
      client._mqttClient = mockMqttClient
      client.onData(onData)

      await client.startDataPolling()
      onMessage?.('test-client/DataPLC', Buffer.from('{"pressure": 12}'))

      expect(mockMqttClient.subscribe).toHaveBeenCalledWith(
        'test-client/DataPLC',
        expect.any(Function)
      )
      expect(mockMqttClient.publish).toHaveBeenCalledWith(
        'device-1/RetriveData',
        mockMqttClient.client.options.clientId
      )
      expect(client.deviceData).toEqual({ pressure: 12 })
      expect(onData).toHaveBeenCalledWith({ pressure: 12 })

      await client.stopDataPolling()
      expect(mockMqttClient.unsubscribe).toHaveBeenCalledWith('test-client/DataPLC')
    })

    it('non dovrebbe aggiornare i dati per un payload non valido', async () => {
      const client = new AirEdgeV1(configuration)
      let onMessage: ((topic: string, message: Buffer) => void) | undefined
      mockMqttClient.subscribe.mockImplementationOnce(
        async (_topic: string, callback: (topic: string, message: Buffer) => void) => {
          onMessage = callback
          return []
        }
      )
      // @ts-expect-error accesso a campo privato per predisporre il client MQTT mockato
      client._mqttClient = mockMqttClient

      await client.startDataPolling()
      onMessage?.('test-client/DataPLC', Buffer.from('not-json'))

      expect(client.deviceData).toBeUndefined()
    })
  })

  describe('getDeviceData', () => {
    it('dovrebbe sollevare AirEdgeDeviceOfflineError quando il dispositivo non risponde', async () => {
      const client = new AirEdgeV1(configuration)
      mockMqttClient.subscribe.mockResolvedValue([])
      // @ts-expect-error accesso al client MQTT mockato per predisporre il test
      client._mqttClient = mockMqttClient

      const result = expect(client.getDeviceData(1, 100)).rejects.toBeInstanceOf(
        AirEdgeDeviceOfflineError
      )
      await vi.advanceTimersByTimeAsync(100)

      await result
      expect(mockMqttClient.publish).toHaveBeenCalledWith(
        'device-1/RetriveData',
        mockMqttClient.client.options.clientId
      )
      expect(mockMqttClient.unsubscribe).toHaveBeenCalledWith('test-client/DataPLC')
    })
  })

  describe('integrazione FTP', () => {
    it('chiude le connessioni MQTT e FTP e arresta il polling', async () => {
      const client = new AirEdgeV1({
        ...configuration,
        dataPollingInterval: 1000,
      })
      // @ts-expect-error accesso al client MQTT mockato per predisporre il test
      client._mqttClient = mockMqttClient

      await client.startDataPolling()
      await client.getLogData()
      await client.disconnect()

      expect(mockMqttClient.disconnect).toHaveBeenCalledOnce()
      expect(mockFtpClient.disconnect).toHaveBeenCalledOnce()

      await vi.advanceTimersByTimeAsync(1000)
      expect(mockMqttClient.publish).toHaveBeenCalledOnce()
    })

    it("scarica e interpreta l'allarme più recente nella cartella del dispositivo", async () => {
      const client = new AirEdgeV1(configuration)

      await expect(client.getAlarmData('C1 XS')).resolves.toEqual({
        Time: 1_700_000_000,
        Alarm: 'Cambio Olio',
        Status: 'Attivo',
        Data: { Compressori: {} },
      })

      expect(mockFtpClient.connect).toHaveBeenCalledOnce()
      expect(mockFtpConstructor).toHaveBeenCalledWith({
        host: configuration.ftpHost,
        port: 2121,
        user: undefined,
        password: undefined,
      })
      expect(mockFtpClient.downloadFile).toHaveBeenCalledWith(
        './AirEdge/Sistemi/device-1/Allarmi/C1 XS/data0.txt',
        expect.any(Object)
      )
    })

    it("richiede l'indice selezionato e il percorso Logs", async () => {
      const client = new AirEdgeV1(configuration)

      await client.getLogData(4)

      expect(mockFtpClient.downloadFile).toHaveBeenCalledWith(
        './AirEdge/Sistemi/device-1/Logs/data4.txt',
        expect.any(Object)
      )
    })

    it('delega il download delle directory Allarmi e Logs', async () => {
      const client = new AirEdgeV1(configuration)

      await client.downloadAlarms('./local/alarms')
      await client.downloadLogs('./local/logs')

      expect(mockFtpClient.downloadDirectory).toHaveBeenNthCalledWith(
        1,
        './AirEdge/Sistemi/device-1/Allarmi',
        './local/alarms'
      )
      expect(mockFtpClient.downloadDirectory).toHaveBeenNthCalledWith(
        2,
        './AirEdge/Sistemi/device-1/Logs',
        './local/logs'
      )
    })

    it('rifiuta un indice negativo o un nome dispositivo con separatori', async () => {
      const client = new AirEdgeV1(configuration)

      await expect(client.getLogData(-1)).rejects.toThrow(
        'File index must be a non-negative safe integer'
      )
      await expect(client.getAlarmData('../Logs')).rejects.toThrow(
        'deviceName must be a single directory name'
      )
      expect(mockFtpClient.connect).not.toHaveBeenCalled()
    })

    it('chiude la connessione FTP e la riapre alla richiesta successiva', async () => {
      const client = new AirEdgeV1(configuration)

      await client.getLogData()
      client.disconnectFTP()
      await client.getLogData()

      expect(mockFtpClient.disconnect).toHaveBeenCalledOnce()
      expect(mockFtpClient.connect).toHaveBeenCalledTimes(2)
    })
  })

  describe('integrazione con centralina-v1-emulatore', () => {
    it("gestisce configurazione, dati, scadenze e conferma usando l'emulatore", async () => {
      const client = new AirEdgeV1({
        ...configuration,
        dataPollingInterval: 1000,
      })
      const subscriptions = new Map<string, (topic: string, message: Buffer) => void>()
      const emulator = createCentralinaHandler({
        deviceId: configuration.deviceId,
        localBroker: false,
        configuration: deviceConfiguration,
        data: createDefaultDeviceData,
        schedulers: [],
      })

      mockMqttClient.subscribe.mockImplementation(
        async (topic: string, callback: (topic: string, message: Buffer) => void) => {
          subscriptions.set(topic, callback)
          return []
        }
      )
      mockMqttClient.unsubscribe.mockImplementation(async topic => {
        for (const subscribedTopic of Array.isArray(topic) ? topic : [topic]) {
          subscriptions.delete(subscribedTopic)
        }
      })
      mockMqttClient.publish.mockImplementation(async (topic, message) => {
        await emulator(
          topic,
          Buffer.from(String(message)),
          async (replyTopic: any, payload: any) => {
            const callback = subscriptions.get(replyTopic)
            if (!callback) {
              throw new Error(`No test client subscribed to ${replyTopic}`)
            }
            callback(replyTopic, Buffer.from(payload))
          }
        )
      })

      await client.connect({ startDataPolling: false })

      expect(client.deviceConfiguration).toEqual(deviceConfiguration)
      expect(client.deviceData).toBeUndefined()
      expect(mockMqttClient.publish).toHaveBeenCalledTimes(1)
      const receivedData = await client.getDeviceData(1, 1000)
      expect(receivedData).toMatchObject({
        Nome: 'PLC',
        Pressostato: { C1: expect.any(Object), C4: expect.any(Object) },
        Compressori: {
          'C1 Elett': expect.any(Object),
          'C4 N3': expect.any(Object),
        },
        Essiccatori: { 'Essiccatore 1 DMC24': expect.any(Object) },
        Flussometro: { Abilitato: true },
        Contatore: { Abilitato: true },
        Logik: { Abilitato: true },
      })
      expect(client.deviceData).toEqual(receivedData)

      await expect(client.getScheduler(1, 1000)).resolves.toEqual([])

      const updatedConfiguration = {
        ...deviceConfiguration,
        Version: '1.0.1',
      }
      await expect(client.setDeviceConfiguration(updatedConfiguration)).resolves.toEqual(
        updatedConfiguration
      )

      await client.stopDataPolling()
    })

    it('mantiene il polling automatico per impostazione predefinita', async () => {
      const client = new AirEdgeV1(configuration)
      const subscriptions = new Map<string, (topic: string, message: Buffer) => void>()
      mockMqttClient.subscribe.mockImplementation(
        async (topic: string, callback: (topic: string, message: Buffer) => void) => {
          subscriptions.set(topic, callback)
          return []
        }
      )
      mockMqttClient.publish.mockImplementation(async (topic, message) => {
        const responseTopic =
          topic === 'device-1/RetriveConfiguration'
            ? 'test-client/Configuration'
            : topic === 'device-1/RetriveData'
              ? 'test-client/DataPLC'
              : undefined
        if (responseTopic) {
          subscriptions.get(responseTopic)?.(
            responseTopic,
            Buffer.from(
              JSON.stringify(
                topic === 'device-1/RetriveConfiguration' ? deviceConfiguration : { Nome: 'PLC' }
              )
            )
          )
        }
        return message
      })

      await client.connect()

      expect(client.deviceConfiguration).toEqual(deviceConfiguration)
      expect(client.deviceData).toEqual({ Nome: 'PLC' })
      expect(mockMqttClient.subscribe).toHaveBeenCalledWith(
        'test-client/DataPLC',
        expect.any(Function)
      )

      await client.stopDataPolling()
    })
  })

  describe('getDeviceConfiguration', () => {
    it('dovrebbe restituire la configurazione ricevuta e passare alla modalità di aggiornamento', async () => {
      const client = new AirEdgeV1(configuration)
      let onMessage: ((topic: string, message: Buffer) => void) | undefined
      mockMqttClient.subscribe.mockImplementationOnce(
        async (_topic: string, callback: (topic: string, message: Buffer) => void) => {
          onMessage = callback
          return []
        }
      )
      mockMqttClient.publish.mockImplementationOnce(async () => {
        onMessage?.('test-client/Configuration', Buffer.from(JSON.stringify(deviceConfiguration)))
      })
      // @ts-expect-error accesso a campo privato per predisporre il client MQTT mockato
      client._mqttClient = mockMqttClient

      await expect(client.getDeviceConfiguration(1, 1000)).resolves.toEqual(deviceConfiguration)
      expect(mockMqttClient.publish).toHaveBeenCalledWith(
        'device-1/RetriveConfiguration',
        'test-client'
      )
    })

    it('dovrebbe disconnettere il client e sollevare AirEdgeDeviceOfflineError dopo i tentativi', async () => {
      const client = new AirEdgeV1(configuration)
      // @ts-expect-error accesso a campo privato per predisporre il client MQTT mockato
      client._mqttClient = mockMqttClient

      const result = expect(client.getDeviceConfiguration(1, 100)).rejects.toBeInstanceOf(
        AirEdgeDeviceOfflineError
      )
      await vi.advanceTimersByTimeAsync(100)

      await result
      expect(mockMqttClient.unsubscribe).toHaveBeenCalledWith('test-client/Configuration')
      expect(mockMqttClient.disconnect).toHaveBeenCalledOnce()
    })
  })

  describe('setDeviceConfiguration', () => {
    it('dovrebbe inviare la configurazione con il clientId e restituire la conferma', async () => {
      const client = new AirEdgeV1(configuration)
      mockMqttClient.publish.mockImplementationOnce(async () => {
        // Il resolver viene normalmente invocato dal callback registrato da getDeviceConfiguration.
        // @ts-expect-error accesso a campo privato per simulare la risposta MQTT già sottoscritta
        client._configSettingResolve?.(deviceConfiguration)
      })
      // @ts-expect-error accesso a campo privato per predisporre il client MQTT mockato
      client._mqttClient = mockMqttClient
      const setting = client.setDeviceConfiguration(deviceConfiguration)

      await expect(setting).resolves.toEqual(deviceConfiguration)
      expect(mockMqttClient.publish).toHaveBeenCalledWith(
        'device-1/SetConfiguration',
        JSON.stringify({ ...deviceConfiguration, from: 'test-client' })
      )
      expect(client.deviceConfiguration).toBe(deviceConfiguration)
    })
  })

  describe('getScheduler', () => {
    const schedulers: V1Scheduler[] = [
      {
        From: 'device-1',
        Id: 'scheduler-1',
        Nome: 'Manutenzione',
        Date: '2026-01-01T00:00:00',
        Emails: [{ Email: 'test@example.com', Checked: true }],
      },
    ]

    it('dovrebbe restituire le scadenze ricevute e disiscriversi dal topic', async () => {
      const client = new AirEdgeV1(configuration)
      let onMessage: ((topic: string, message: Buffer) => void) | undefined
      mockMqttClient.subscribe.mockImplementationOnce(
        async (_topic: string, callback: (topic: string, message: Buffer) => void) => {
          onMessage = callback
          return []
        }
      )
      mockMqttClient.publish.mockImplementationOnce(async () => {
        onMessage?.('test-client/SendScadenze', Buffer.from(JSON.stringify(schedulers)))
      })
      // @ts-expect-error accesso a campo privato per predisporre il client MQTT mockato
      client._mqttClient = mockMqttClient

      await expect(client.getScheduler(1, 1000)).resolves.toEqual(schedulers)
      expect(mockMqttClient.unsubscribe).toHaveBeenCalledWith('test-client/SendScadenze')
    })

    it('dovrebbe ignorare un payload non-array e restituire un array vuoto dopo il timeout', async () => {
      const client = new AirEdgeV1(configuration)
      let onMessage: ((topic: string, message: Buffer) => void) | undefined
      mockMqttClient.subscribe.mockImplementationOnce(
        async (_topic: string, callback: (topic: string, message: Buffer) => void) => {
          onMessage = callback
          return []
        }
      )
      mockMqttClient.publish.mockImplementationOnce(async () => {
        onMessage?.('test-client/SendScadenze', Buffer.from(JSON.stringify({ invalid: true })))
      })
      // @ts-expect-error accesso a campo privato per predisporre il client MQTT mockato
      client._mqttClient = mockMqttClient

      const result = expect(client.getScheduler(1, 1000)).resolves.toEqual([])
      await vi.advanceTimersByTimeAsync(1000)

      await result
      expect(mockMqttClient.unsubscribe).toHaveBeenCalledWith('test-client/SendScadenze')
    })
  })
})
