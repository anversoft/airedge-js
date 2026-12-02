import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Writable } from 'node:stream'
import { type AccessOptions, Client, type FileInfo, type FTPResponse } from 'basic-ftp'
import { AirEdgeFtpConnectionError } from '../errors'

/**
 * Client FTP per la connessione e l'accesso ai server remoti AirEdge.
 */
export class AirEdgeFTPClient {
  private _client?: Client
  private _options: AccessOptions

  /**
   * Restituisce l'istanza del client FTP attualmente attiva.
   */
  public get client(): Client | undefined {
    return this._client
  }

  /**
   * Crea un client FTP configurato con un host e credenziali oppure con un oggetto completo.
   * @param host Host del server FTP.
   * @param username Nome utente per l'accesso.
   * @param password Password per l'accesso.
   */
  constructor(host: string, username?: string, password?: string)
  constructor(options?: AccessOptions)
  constructor(hostOrOptions?: string | AccessOptions, username?: string, password?: string) {
    if (typeof hostOrOptions === 'string' || hostOrOptions === undefined) {
      this._options = { host: hostOrOptions, user: username, password }
    } else {
      this._options = hostOrOptions
    }
  }

  /**
   * Stabilisce la connessione FTP al server configurato.
   * @returns Risposta del server dopo l'accesso.
   */
  async connect(): Promise<FTPResponse> {
    this.disconnect()
    const client = new Client()

    try {
      const response = await client.access(this._options)
      this._client = client
      return response
    } catch (error) {
      client.close()
      throw new AirEdgeFtpConnectionError('FTP connection failed', {
        cause: error,
      })
    }
  }

  /**
   * Restituisce gli elementi presenti in una directory remota.
   * @param remoteDirectory Percorso remoto da elencare; per impostazione predefinita usa la directory corrente.
   * @returns File e directory presenti nel percorso richiesto.
   * @throws {AirEdgeFtpConnectionError} Se il client FTP non è connesso.
   */
  async list(remoteDirectory?: string): Promise<FileInfo[]> {
    return this._getConnectedClient().list(remoteDirectory)
  }

  /**
   * Scarica un file remoto su un percorso locale o su uno stream Writable.
   * @param remotePath Percorso completo del file sul server FTP.
   * @param destination Percorso locale in cui salvare il file o stream di destinazione.
   * @returns Risposta del server FTP al completamento del trasferimento.
   * @throws {AirEdgeFtpConnectionError} Se il client FTP non è connesso.
   */
  async downloadFile(remotePath: string, destination: string | Writable): Promise<FTPResponse> {
    const client = this._getConnectedClient()
    if (typeof destination === 'string') {
      await mkdir(dirname(destination), { recursive: true })
    }
    return client.downloadTo(destination, remotePath)
  }

  /**
   * Scarica una directory remota usando il supporto nativo di basic-ftp.
   * @param remoteDirectory Directory remota da scaricare.
   * @param localDirectory Directory locale in cui salvare i file.
   * @returns Promise completata quando tutti i file sono stati scaricati.
   * @throws {AirEdgeFtpConnectionError} Se il client FTP non è connesso.
   */
  async downloadDirectory(remoteDirectory: string, localDirectory: string): Promise<void> {
    await this._getConnectedClient().downloadToDir(localDirectory, remoteDirectory)
  }

  /**
   * Chiude la connessione FTP attiva.
   */
  disconnect(): void {
    this._client?.close()
    this._client = undefined
  }

  private _getConnectedClient(): Client {
    if (!this._client || this._client.closed) {
      throw new AirEdgeFtpConnectionError('FTP client is not connected')
    }
    return this._client
  }
}
