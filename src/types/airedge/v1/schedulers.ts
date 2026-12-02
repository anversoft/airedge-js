/**
 * Indirizzo email associato a una scadenza e relativo stato di attivazione.
 */
export interface V1SchedulerEmail {
  /** Indirizzo email a cui è associata la scadenza. */
  Email: string
  /** Indica se l'invio delle notifiche a questo indirizzo è attivo. */
  Checked: boolean
}

/**
 * Scadenza configurata per un dispositivo AirEdge v1.
 */
export interface V1Scheduler {
  /** Identificativo del dispositivo che ha generato la scadenza. */
  From: string
  /** Identificativo univoco della scadenza. */
  Id: string
  /** Nome descrittivo della scadenza. */
  Nome: string
  /** Data della scadenza in formato ISO 8601. */
  Date: string
  /** Indirizzi email associati alle notifiche della scadenza. */
  Emails: V1SchedulerEmail[]
}

/** Elenco delle scadenze configurate per un dispositivo AirEdge v1. */
export type V1Schedulers = V1Scheduler[]
