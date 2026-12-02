/**
 * Eccezione base per gli errori relativi all'integrazione AirEdge.
 */
export class AirEdgeError extends Error {}

/**
 * Eccezione generica per problemi di connessione ai servizi AirEdge.
 */
export class AirEdgeConnectionError extends AirEdgeError {}

/**
 * Errore sollevato quando la connessione MQTT non riesce.
 */
export class AirEdgeMqttConnectionError extends AirEdgeConnectionError {}

/**
 * Errore sollevato quando la connessione FTP non riesce.
 */
export class AirEdgeFtpConnectionError extends AirEdgeConnectionError {}

/**
 * Eccezione sollevata quando il dispositivo risulta offline.
 */
export class AirEdgeDeviceOfflineError extends AirEdgeError {}
