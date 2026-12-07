import type ftp from 'basic-ftp'
import type mqtt from 'mqtt'

export enum AirEdgeVersion {
  V1 = 0,
}

/**
 * Configurazione di connessione per un dispositivo AirEdge v1.
 */
export interface AirEdgeV1Configuration {
  /**
   * Identificativo univoco del dispositivo all'interno del sistema AirEdge.
   */
  deviceId: string
  /** Host o URL del broker MQTT. */
  mqttHost: string
  /** Credenziali utilizzate dalla connessione MQTT, se richieste dal broker. */
  mqttUsername?: string
  mqttPassword?: string
  /** Identificativo client utilizzato per la connessione MQTT. */
  mqttClientId?: string
  /** Opzioni MQTT complete; quando presente sostituisce le opzioni standard. */
  mqttOptions?: mqtt.IClientOptions
  /** Host o URL del server FTP. */
  ftpHost: string
  /** Credenziali utilizzate dalla connessione FTP. */
  ftpUsername?: string
  ftpPassword?: string
  /** Porta FTP (default 2121, come nel flow Node-RED). */
  ftpPort?: number
  /** Opzioni FTP complete per il client sottostante. */
  ftpOptions?: ftp.AccessOptions
  /** Intervallo del polling dei dati, in millisecondi. Il valore predefinito è 10 000 ms. */
  dataPollingInterval?: number
}

export * from './configuration'
export * from './ftp'
export * from './schedulers'
