/**
 * Record di allarme salvato dalla centralina sul server FTP.
 */
export interface V1AlarmRecord {
  /** Timestamp Unix in secondi. */
  Time: number
  Alarm: string
  Status: string
  Data: Record<string, unknown>
}

/**
 * Record dei dati salvato dalla centralina sul server FTP.
 */
export interface V1LogRecord {
  /** Timestamp Unix in secondi. */
  Time: number
  Data: Record<string, unknown>
}
