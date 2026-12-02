import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Writable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockClient } = vi.hoisted(() => ({
  mockClient: {
    access: vi.fn(),
    close: vi.fn(),
    downloadTo: vi.fn(),
    downloadToDir: vi.fn(),
    list: vi.fn(),
    closed: false,
  },
}))

vi.mock('basic-ftp', async importOriginal => {
  const actual = await importOriginal<typeof import('basic-ftp')>()
  return { ...actual, Client: vi.fn(() => mockClient) }
})

import { AirEdgeFTPClient } from '../../src/core/ftp'
import { AirEdgeFtpConnectionError } from '../../src/errors'

describe('AirEdgeFTPClient', () => {
  let temporaryDirectory: string

  beforeEach(async () => {
    vi.clearAllMocks()
    mockClient.closed = false
    mockClient.access.mockResolvedValue({ code: 230, message: 'Logged in' })
    mockClient.list.mockResolvedValue([])
    mockClient.downloadTo.mockResolvedValue({ code: 226, message: 'Transfer complete' })
    mockClient.downloadToDir.mockResolvedValue(undefined)
    temporaryDirectory = await mkdtemp(join(tmpdir(), 'airedge-ftp-'))
  })

  afterEach(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true })
  })

  it('si connette con le opzioni configurate e restituisce la risposta del server', async () => {
    const options = { host: 'ftp.example.com', user: 'test', password: 'secret' }
    const client = new AirEdgeFTPClient(options)

    await expect(client.connect()).resolves.toEqual({
      code: 230,
      message: 'Logged in',
    })
    expect(mockClient.access).toHaveBeenCalledWith(options)
    expect(client.client).toBe(mockClient)
  })

  it('espone un errore FTP quando la connessione fallisce', async () => {
    mockClient.access.mockRejectedValueOnce(new Error('Connection refused'))
    const client = new AirEdgeFTPClient({ host: 'ftp.example.com' })

    await expect(client.connect()).rejects.toBeInstanceOf(AirEdgeFtpConnectionError)
    expect(mockClient.close).toHaveBeenCalledOnce()
    expect(client.client).toBeUndefined()
  })

  it('elenca i file della directory remota richiesta', async () => {
    const client = new AirEdgeFTPClient({ host: 'ftp.example.com' })
    await client.connect()

    await expect(client.list('AirEdge/Sistemi/device-1/Logs')).resolves.toEqual([])
    expect(mockClient.list).toHaveBeenCalledWith('AirEdge/Sistemi/device-1/Logs')
  })

  it('scarica un file creando prima la directory locale', async () => {
    const client = new AirEdgeFTPClient({ host: 'ftp.example.com' })
    await client.connect()
    const localPath = join(temporaryDirectory, 'logs', 'data.txt')

    await expect(client.downloadFile('Logs/data.txt', localPath)).resolves.toEqual({
      code: 226,
      message: 'Transfer complete',
    })
    expect(mockClient.downloadTo).toHaveBeenCalledWith(localPath, 'Logs/data.txt')
  })

  it('scarica un file direttamente su uno stream', async () => {
    const client = new AirEdgeFTPClient({ host: 'ftp.example.com' })
    await client.connect()
    const stream = new Writable({ write: (_chunk, _encoding, callback) => callback() })

    await client.downloadFile('Logs/data.txt', stream)

    expect(mockClient.downloadTo).toHaveBeenCalledWith(stream, 'Logs/data.txt')
  })

  it('delega il download della directory al metodo nativo di basic-ftp', async () => {
    const client = new AirEdgeFTPClient({ host: 'ftp.example.com' })
    await client.connect()
    const remoteRoot = 'AirEdge/Sistemi/device-1/Logs'
    const localRoot = join(temporaryDirectory, 'logs')

    await client.downloadDirectory(remoteRoot, localRoot)

    expect(mockClient.downloadToDir).toHaveBeenCalledWith(localRoot, remoteRoot)
  })

  it('rifiuta le operazioni se non è connesso', async () => {
    const client = new AirEdgeFTPClient({ host: 'ftp.example.com' })

    await expect(client.list()).rejects.toBeInstanceOf(AirEdgeFtpConnectionError)
    await expect(
      client.downloadFile('Logs/data.txt', join(temporaryDirectory, 'data.txt'))
    ).rejects.toBeInstanceOf(AirEdgeFtpConnectionError)
  })

  it('chiude e rimuove il client alla disconnessione', async () => {
    const client = new AirEdgeFTPClient({ host: 'ftp.example.com' })
    await client.connect()

    client.disconnect()

    expect(mockClient.close).toHaveBeenCalledOnce()
    expect(client.client).toBeUndefined()
  })
})
