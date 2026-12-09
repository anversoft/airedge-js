import { Writable } from 'node:stream'
import type { FTPResponse } from 'basic-ftp'
import { mqtt_topics } from '../../constants'
import { AirEdgeFTPClient } from '../../core/ftp'
import { Logger } from '../../core/logger'
import { AirEdgeMqttClient } from '../../core/mqtt'
import { AirEdgeDeviceOfflineError, AirEdgeError, AirEdgeMqttConnectionError } from '../../errors'
import type {
  AirEdgeV1Configuration,
  V1AlarmRecord,
  V1LogRecord,
  V1Scheduler,
  V1Schedulers,
} from '../../types/airedge/v1'
import type { V1Configuration } from '../../types/airedge/v1/configuration'
import { buildV1PublishTopic, buildV1SubscribeTopic } from '../../utils/mqtt'

export type { V1AlarmRecord, V1LogRecord } from '../../types/airedge/v1'

/** Client per la gestione di un dispositivo AirEdge tramite MQTT. */
export class AirEdgeV1 {
  private _configuration: AirEdgeV1Configuration
  private _mqttClient?: AirEdgeMqttClient
  private _ftpClient?: AirEdgeFTPClient
  private _ftpConnected = false
  private _ftpConnectPromise?: Promise<void>
  private _deviceConfiguration?: V1Configuration
  private _pendingConfiguration?: V1Configuration
  private _configurationUpdateAvailable = false
  private _configUpdateCallback?: () => void
  private _configSettingResolve?: (config: V1Configuration) => void
  private _deviceData?: unknown
  private _dataPollingTimer?: ReturnType<typeof setInterval>
  private _dataSubscriptionActive = false
  private _pendingDataResolvers = new Set<(data: unknown) => void>()
  private _onDataCallback?: (data: unknown) => void
  private _logger = Logger.getLogger('AirEdgeV1')

  private get _ftpRoot(): string {
    return `./AirEdge/Sistemi/${this.configuration.deviceId}`
  }

  private get _getClientId(): string {
    return this._mqttClient?.client?.options.clientId ?? ''
  }

  /** Configurazione utilizzata dal client per collegarsi al dispositivo. */
  public get configuration(): AirEdgeV1Configuration {
    return this._configuration
  }

  /** Configurazione attiva ricevuta dal dispositivo, disponibile dopo una connessione riuscita. */
  public get deviceConfiguration(): V1Configuration | undefined {
    return this._deviceConfiguration
  }

  /** Ultimi dati ricevuti dal dispositivo tramite polling o richiesta manuale. */
  public get deviceData(): unknown {
    return this._deviceData
  }

  /** `true` se il dispositivo ha pubblicato una nuova configurazione non ancora applicata. */
  public get configurationUpdateAvailable(): boolean {
    return this._configurationUpdateAvailable
  }

  /**
   * Registra un callback invocato quando il dispositivo pubblica una nuova configurazione.
   * L'utente può quindi chiamare {@link applyConfigurationUpdate} per applicarla.
   */
  public onConfigurationUpdateAvailable(callback: () => void): void {
    this._configUpdateCallback = callback
  }

  /**
   * Applica la configurazione in attesa rendendola la configurazione attiva.
   * @returns La nuova configurazione attiva.
   * @throws {AirEdgeError} Se non è disponibile alcun aggiornamento.
   */
  public applyConfigurationUpdate(): V1Configuration {
    if (!this._pendingConfiguration) {
      throw new AirEdgeError('No configuration update available')
    }
    this._deviceConfiguration = this._pendingConfiguration
    this._pendingConfiguration = undefined
    this._configurationUpdateAvailable = false
    this._logger.info('Configuration update applied (v%s)', this._deviceConfiguration.Version)
    return this._deviceConfiguration
  }

  /**
   * Registra un callback invocato ad ogni aggiornamento dei dati.
   * @param callback Funzione chiamata con i nuovi dati ricevuti dal dispositivo.
   */
  public onData(callback: (data: unknown) => void): void {
    this._onDataCallback = callback
  }

  /**
   * Crea un client AirEdge v1 con la configurazione di connessione indicata.
   * @param configuration Configurazione MQTT, FTP e identificativo del dispositivo.
   * @throws {AirEdgeError} Se la configurazione non è fornita.
   */
  constructor(configuration: AirEdgeV1Configuration) {
    if (!configuration) throw new AirEdgeError('configuration is required')
    this._configuration = configuration
  }

  /**
   * Connette il client al broker MQTT, recupera la configurazione del dispositivo
   * e avvia il polling dei dati.
   * Il polling può essere disattivato con `connect({ startDataPolling: false })`
   * e avviato in seguito con {@link startDataPolling}; i dati possono anche
   * essere richiesti singolarmente con {@link getDeviceData}.
   * @param options Opzioni di connessione. Il polling viene avviato per impostazione predefinita.
   * @returns Promise completata quando la connessione e l'avvio del polling sono riusciti.
   */
  async connect(options: { startDataPolling?: boolean } = {}): Promise<void> {
    if (this._mqttClient?.isConnected) return

    // Se le opzioni MQTT sono presenti
    if (this._configuration.mqttOptions) {
      this._mqttClient = new AirEdgeMqttClient(
        this.configuration.mqttHost,
        this.configuration.mqttOptions
      )
    }
    // Altrimenti, utilizza le opzioni di connessione standard (username, password, clientId)
    else {
      this._mqttClient = new AirEdgeMqttClient(
        this.configuration.mqttHost,
        this.configuration.mqttUsername,
        this.configuration.mqttPassword,
        this.configuration.mqttClientId
      )
    }

    this._logger.info('Connecting to MQTT broker at %s', this.configuration.mqttHost)

    // Connessione al broker MQTT
    await this._mqttClient.connect()

    this._logger.info('Connected to MQTT broker, checking device configuration...')

    this._deviceConfiguration = await this.getDeviceConfiguration()

    this._logger.info(
      'Device %s is online (configuration v%s)',
      this.configuration.deviceId,
      this._deviceConfiguration.Version
    )

    if (options.startDataPolling !== false) {
      await this.startDataPolling()
    }
  }

  private async _subscribeToData(): Promise<void> {
    if (this._dataSubscriptionActive) return

    const responseTopic = buildV1SubscribeTopic(mqtt_topics.receive_data, this._getClientId)

    this._logger.info('Subscribing to device data topic: %s', responseTopic)

    await this._mqttClient!.subscribe(responseTopic, (_, message) => {
      let data: unknown
      try {
        data = JSON.parse(message.toString())
      } catch {
        // payload non valido — ignorato
        this._logger.warn('Received invalid JSON data from device %s', this.configuration.deviceId)
        return
      }

      this._deviceData = data
      for (const resolve of this._pendingDataResolvers) {
        resolve(data)
      }
      this._pendingDataResolvers.clear()
      this._onDataCallback?.(data)
    })
    this._dataSubscriptionActive = true
  }

  private async _unsubscribeFromData(): Promise<void> {
    if (!this._dataSubscriptionActive) return

    const responseTopic = buildV1SubscribeTopic(mqtt_topics.receive_data, this._getClientId)

    this._logger.info('Unsubscribing from device data topic: %s', responseTopic)

    await this._mqttClient?.unsubscribe(responseTopic)
    this._dataSubscriptionActive = false
  }

  /**
   * Avvia il polling periodico dei dati dal dispositivo.
   * Si sottoscrive al topic di risposta e pubblica una richiesta ogni
   * {@link AirEdgeV1Configuration.dataPollingInterval} ms (default 10 000 ms).
   * Chiamata automaticamente da {@link connect}; può essere richiamata manualmente
   * dopo uno {@link stopDataPolling}.
   */
  async startDataPolling(): Promise<void> {
    if (this._dataPollingTimer !== undefined) return

    const interval = this.configuration.dataPollingInterval ?? 10_000

    const requestTopic = buildV1PublishTopic(
      this.configuration.mqttHost,
      mqtt_topics.get_data,
      this.configuration.deviceId
    )

    await this._subscribeToData()

    const poll = async () => {
      try {
        await this._mqttClient!.publish(requestTopic, this._getClientId)
      } catch {
        // errore di publish silenzioso (es. disconnessione in corso)
      }
    }

    // Prima richiesta immediata, poi a intervalli regolari
    await poll()
    this._dataPollingTimer = setInterval(poll, interval)

    this._logger.info('Data polling started (interval: %dms) on topic: %s', interval, requestTopic)
  }

  /**
   * Ferma il polling periodico e si disottoscrive dal topic dei dati.
   * I dati già ricevuti rimangono disponibili in {@link deviceData}.
   */
  async stopDataPolling(): Promise<void> {
    if (this._dataPollingTimer === undefined) return

    clearInterval(this._dataPollingTimer)
    this._dataPollingTimer = undefined

    if (this._pendingDataResolvers.size === 0) {
      await this._unsubscribeFromData()
    }

    this._logger.info('Data polling stopped')
  }

  /**
   * Richiede una singola lettura dei dati senza avviare il polling periodico.
   * Se il polling è già attivo, riutilizza la sottoscrizione esistente.
   * @param max_attempts Numero massimo di richieste da eseguire. Il valore predefinito è 3.
   * @param retry_delay_ms Intervallo di attesa tra i tentativi, in millisecondi. Il valore predefinito è 2 000 ms.
   * @returns I dati ricevuti dal dispositivo.
   * @throws {AirEdgeDeviceOfflineError} Se il dispositivo non risponde entro i tentativi previsti.
   */
  async getDeviceData(max_attempts?: number, retry_delay_ms?: number): Promise<unknown> {
    if (!this._mqttClient?.isConnected) {
      throw new AirEdgeMqttConnectionError('MQTT client is not connected')
    }

    const MAX_ATTEMPTS = max_attempts ?? 3
    const RETRY_DELAY_MS = retry_delay_ms ?? 2000
    const requestTopic = buildV1PublishTopic(
      this.configuration.mqttHost,
      mqtt_topics.get_data,
      this.configuration.deviceId
    )

    await this._subscribeToData()

    let resolveData!: (data: unknown) => void
    const dataReceived = new Promise<unknown>(resolve => {
      resolveData = resolve
    })
    this._pendingDataResolvers.add(resolveData)

    try {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        this._logger.info(
          'Data request attempt %d/%d on topic: %s',
          attempt,
          MAX_ATTEMPTS,
          requestTopic
        )
        await this._mqttClient!.publish(requestTopic, this._getClientId)

        const timeout = Symbol('timeout')
        let timeoutId: ReturnType<typeof setTimeout> | undefined
        const timeoutPromise = new Promise<typeof timeout>(resolve => {
          timeoutId = setTimeout(() => resolve(timeout), RETRY_DELAY_MS)
        })
        const result = await Promise.race([dataReceived, timeoutPromise])
        if (timeoutId !== undefined) clearTimeout(timeoutId)
        if (result !== timeout) return result
      }

      throw new AirEdgeDeviceOfflineError(
        `Device ${this.configuration.deviceId} did not respond after ${MAX_ATTEMPTS} data requests`
      )
    } finally {
      this._pendingDataResolvers.delete(resolveData)
      if (this._dataPollingTimer === undefined && this._pendingDataResolvers.size === 0) {
        await this._unsubscribeFromData()
      }
    }
  }

  /**
   * Scarica un file remoto usando la connessione FTP configurata.
   * La connessione FTP viene aperta al primo utilizzo, indipendentemente da MQTT.
   * @param remotePath Percorso remoto del file.
   * @param destination Percorso locale o stream Writable di destinazione.
   * @returns Risposta del server FTP al completamento del trasferimento.
   */
  async downloadFTPFile(remotePath: string, destination: string | Writable): Promise<FTPResponse> {
    const ftpClient = await this._getFTPClient()
    return ftpClient.downloadFile(remotePath, destination)
  }

  /**
   * Scarica una directory remota usando la connessione FTP configurata.
   * @param remoteDirectory Percorso remoto della directory.
   * @param localDirectory Directory locale di destinazione.
   */
  async downloadFTPDirectory(remoteDirectory: string, localDirectory: string): Promise<void> {
    const ftpClient = await this._getFTPClient()
    await ftpClient.downloadDirectory(remoteDirectory, localDirectory)
  }

  /**
   * Recupera e interpreta un file di allarme dal gruppo indicato.
   * L'indice 0 identifica il file più recente.
   * @param deviceName Nome della cartella del dispositivo, ad esempio "C1 XS" o "Logik".
   * @param index Indice numerico del file `data{index}.txt`; predefinito 0.
   * @returns Record di allarme letto dal server FTP.
   */
  async getAlarmData(deviceName: string, index = 0): Promise<V1AlarmRecord> {
    this._validateFileIndex(index)
    if (!deviceName || deviceName === '.' || deviceName === '..' || /[\\/]/.test(deviceName)) {
      throw new AirEdgeError('deviceName must be a single directory name')
    }

    const remotePath = `${this._ftpRoot}/Allarmi/${deviceName}/data${index}.txt`
    return this._downloadJsonFile(remotePath, value => this._isAlarmRecord(value))
  }

  /**
   * Recupera e interpreta un file di log della centralina.
   * L'indice 0 identifica il file più recente.
   * @param index Indice numerico del file `data{index}.txt`; predefinito 0.
   * @returns Record di log letto dal server FTP.
   */
  async getLogData(index = 0): Promise<V1LogRecord> {
    this._validateFileIndex(index)
    const remotePath = `${this._ftpRoot}/Logs/data${index}.txt`
    return this._downloadJsonFile(remotePath, value => this._isLogRecord(value))
  }

  /**
   * Scarica tutte le cartelle di allarme del dispositivo sul percorso locale indicato.
   * @param localDirectory Directory locale di destinazione.
   */
  async downloadAlarms(localDirectory: string): Promise<void> {
    await this.downloadFTPDirectory(`${this._ftpRoot}/Allarmi`, localDirectory)
  }

  /**
   * Scarica tutti i file di log sul percorso locale indicato.
   * @param localDirectory Directory locale di destinazione.
   */
  async downloadLogs(localDirectory: string): Promise<void> {
    await this.downloadFTPDirectory(`${this._ftpRoot}/Logs`, localDirectory)
  }

  /**
   * Ferma il polling e chiude le connessioni MQTT e FTP.
   */
  async disconnect(): Promise<void> {
    if (this._dataPollingTimer !== undefined) {
      clearInterval(this._dataPollingTimer)
      this._dataPollingTimer = undefined
    }
    this._dataSubscriptionActive = false
    this.disconnectFTP()
    await this._mqttClient?.disconnect()
  }

  /**
   * Chiude la connessione FTP aperta da questo client.
   */
  disconnectFTP(): void {
    this._ftpClient?.disconnect()
    this._ftpConnected = false
  }

  private async _getFTPClient(): Promise<AirEdgeFTPClient> {
    if (!this._ftpClient) {
      this._ftpClient = new AirEdgeFTPClient(
        this.configuration.ftpOptions ?? {
          host: this.configuration.ftpHost,
          port: this.configuration.ftpPort ?? 2121,
          user: this.configuration.ftpUsername,
          password: this.configuration.ftpPassword,
        }
      )
    }

    if (this._ftpConnected && (!this._ftpClient.client || this._ftpClient.client.closed)) {
      this._ftpConnected = false
    }

    if (!this._ftpConnected) {
      if (!this._ftpConnectPromise) {
        this._ftpConnectPromise = this._ftpClient
          .connect()
          .then(() => {
            this._ftpConnected = true
          })
          .finally(() => {
            this._ftpConnectPromise = undefined
          })
      }
      await this._ftpConnectPromise
    }

    return this._ftpClient
  }

  private async _downloadJsonFile<T>(
    remotePath: string,
    isExpectedRecord: (value: unknown) => value is T
  ): Promise<T> {
    const chunks: Buffer[] = []
    const stream = new Writable({
      write(chunk: Buffer | string, encoding, callback) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding))
        callback()
      },
    })

    await this.downloadFTPFile(remotePath, stream)

    let payload: unknown
    try {
      payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch (error) {
      throw new AirEdgeError(`Invalid JSON in FTP file ${remotePath}`, {
        cause: error,
      })
    }
    if (!isExpectedRecord(payload)) {
      throw new AirEdgeError(`Unexpected data format in FTP file ${remotePath}`)
    }
    return payload
  }

  private _validateFileIndex(index: number): void {
    if (!Number.isSafeInteger(index) || index < 0) {
      throw new AirEdgeError('File index must be a non-negative safe integer')
    }
  }

  private _isObjectRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  }

  private _isAlarmRecord(value: unknown): value is V1AlarmRecord {
    if (!this._isObjectRecord(value)) return false
    const time = Reflect.get(value, 'Time')
    const alarm = Reflect.get(value, 'Alarm')
    const status = Reflect.get(value, 'Status')
    const data = Reflect.get(value, 'Data')
    return (
      typeof time === 'number' &&
      typeof alarm === 'string' &&
      typeof status === 'string' &&
      this._isObjectRecord(data)
    )
  }

  private _isLogRecord(value: unknown): value is V1LogRecord {
    if (!this._isObjectRecord(value)) return false
    return (
      typeof Reflect.get(value, 'Time') === 'number' &&
      this._isObjectRecord(Reflect.get(value, 'Data'))
    )
  }

  /**
   * Invia la nuova configurazione al dispositivo e attende la conferma.
   * Aggiunge automaticamente `from` con il `mqttClientId` così il dispositivo
   * può restituire la configurazione aggiornata come conferma.
   * Durante l'operazione le notifiche di aggiornamento da altri utenti
   * sono soppresse: la prima risposta sul topic di configurazione è trattata
   * come conferma dell'invio.
   * @param config Nuova configurazione da applicare al dispositivo.
   * @returns La configurazione confermata dal dispositivo.
   * @throws {AirEdgeError} Se il dispositivo non risponde entro 10 secondi.
   */
  async setDeviceConfiguration(config: V1Configuration): Promise<V1Configuration> {
    this._logger.debug(
      'Sending configuration to device %s: %O',
      this.configuration.deviceId,
      config
    )

    const TIMEOUT_MS = 10_000

    const clientId = this.configuration.mqttClientId ?? ''

    const requestTopic = buildV1PublishTopic(
      this.configuration.mqttHost,
      mqtt_topics.set_device_configuration,
      this.configuration.deviceId
    )

    // Promise che si risolve quando il dispositivo risponde con la conferma
    const confirmation = new Promise<V1Configuration>((resolve, reject) => {
      this._configSettingResolve = resolve

      setTimeout(() => {
        if (this._configSettingResolve) {
          this._configSettingResolve = undefined
          reject(new AirEdgeError(`Configuration set timed out after ${TIMEOUT_MS}ms`))
        }
      }, TIMEOUT_MS)
    })

    await this._mqttClient!.publish(requestTopic, JSON.stringify({ ...config, from: clientId }))

    this._logger.info(
      'Configuration sent to device %s, awaiting confirmation...',
      this.configuration.deviceId
    )

    const confirmed = await confirmation
    this._deviceConfiguration = confirmed

    this._logger.info('Configuration confirmed by device (v%s)', confirmed.Version)

    return confirmed
  }

  /**
   * Richiede la configurazione del dispositivo con più tentativi in caso di mancata risposta.
   * @param max_attempts Numero massimo di richieste da eseguire. Il valore predefinito è 3.
   * @param retry_delay_ms Intervallo di attesa tra i tentativi, in millisecondi. Il valore predefinito è 2 000 ms.
   * @returns La configurazione ricevuta dal dispositivo.
   * @throws {AirEdgeDeviceOfflineError} Se il dispositivo non risponde entro i tentativi previsti.
   */
  async getDeviceConfiguration(
    max_attempts?: number,
    retry_delay_ms?: number
  ): Promise<V1Configuration> {
    const MAX_ATTEMPTS = max_attempts ?? 3
    const RETRY_DELAY_MS = retry_delay_ms ?? 2000

    const requestTopic = buildV1PublishTopic(
      this.configuration.mqttHost,
      mqtt_topics.get_device_configuration,
      this.configuration.deviceId
    )

    const responseTopic = buildV1SubscribeTopic(
      mqtt_topics.receive_device_configuration,
      this._getClientId
    )

    // Flag locale: falso durante la fase iniziale, vero dopo aver ricevuto la prima config.
    // Usato per distinguere la risposta iniziale dagli aggiornamenti successivi.
    let initialResolved = false

    let resolveConfig!: (config: V1Configuration) => void
    const configReceived = new Promise<V1Configuration>(resolve => {
      resolveConfig = resolve
    })

    await this._mqttClient!.subscribe(responseTopic, (_, message) => {
      try {
        const config = JSON.parse(message.toString()) as V1Configuration
        if (!initialResolved) {
          // Prima risposta: risolve la Promise della fase di connessione
          resolveConfig(config)
        } else if (this._configSettingResolve) {
          // Conferma di setDeviceConfiguration: intercetta e risolve, ignora update esterni
          const resolve = this._configSettingResolve
          this._configSettingResolve = undefined
          resolve(config)
        } else {
          // Aggiornamento successivo da un altro utente: notifica senza applicare automaticamente
          this._pendingConfiguration = config
          this._configurationUpdateAvailable = true
          this._configUpdateCallback?.()
          this._logger.info('Device configuration update available (v%s)', config.Version)
        }
      } catch {
        // payload non valido — si ignora, il tentativo andrà in timeout
      }
    })

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      this._logger.info(
        'Configuration request attempt %d/%d on topic: %s',
        attempt,
        MAX_ATTEMPTS,
        requestTopic
      )

      await this._mqttClient!.publish(requestTopic, this._getClientId)

      const result = await Promise.race([
        configReceived,
        new Promise<null>(resolve => setTimeout(() => resolve(null), RETRY_DELAY_MS)),
      ])

      if (result !== null) {
        // Attiva la modalità watch: i messaggi successivi sono aggiornamenti
        initialResolved = true
        return result
      }
    }

    // Tutti i tentativi falliti: pulizia e errore
    await this._mqttClient!.unsubscribe(responseTopic)
    await this._mqttClient!.disconnect()

    throw new AirEdgeDeviceOfflineError(
      `Device ${this.configuration.deviceId} did not respond after ${MAX_ATTEMPTS} attempts`
    )
  }

  /**
   * Recupera le scadenze configurate sul dispositivo con più tentativi in caso
   * di mancata risposta.
   * @param max_attempts Numero massimo di richieste da eseguire. Il valore predefinito è 3.
   * @param retry_delay_ms Intervallo di attesa tra i tentativi, in millisecondi. Il valore predefinito è 2 000 ms.
   * @returns Le scadenze ricevute oppure un array vuoto se il dispositivo non risponde.
   */
  async getScheduler(max_attempts?: number, retry_delay_ms?: number): Promise<V1Schedulers> {
    const MAX_ATTEMPTS = max_attempts ?? 3
    const RETRY_DELAY_MS = retry_delay_ms ?? 2000

    const requestTopic = buildV1PublishTopic(
      this.configuration.mqttHost,
      mqtt_topics.get_schedulers,
      this.configuration.deviceId
    )

    const responseTopic = buildV1SubscribeTopic(mqtt_topics.receive_schedulers, this._getClientId)

    let resolveSchedulers!: (schedulers: V1Scheduler[]) => void
    const schedulersReceived = new Promise<V1Scheduler[]>(resolve => {
      resolveSchedulers = resolve
    })

    await this._mqttClient!.subscribe(responseTopic, (_, message) => {
      try {
        const payload: unknown = JSON.parse(message.toString())
        if (Array.isArray(payload)) {
          resolveSchedulers(payload as V1Scheduler[])
        }
      } catch {
        // payload non valido — si ignora, il tentativo andrà in timeout
      }
    })

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      this._logger.info(
        'Scheduler request attempt %d/%d on topic: %s',
        attempt,
        MAX_ATTEMPTS,
        requestTopic
      )
      await this._mqttClient!.publish(requestTopic, this._getClientId)

      const result = await Promise.race([
        schedulersReceived,
        new Promise<null>(resolve => setTimeout(() => resolve(null), RETRY_DELAY_MS)),
      ])

      if (result !== null) {
        await this._mqttClient!.unsubscribe(responseTopic)
        return result
      }
    }

    await this._mqttClient!.unsubscribe(responseTopic)
    return [] // Nessuna risposta ricevuta dopo tutti i tentativi
  }
}
