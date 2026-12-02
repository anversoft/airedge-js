import pino from 'pino'

/**
 * Utility per creare logger dedicati ai componenti dell'applicazione.
 */
export class Logger {
  /**
   * Restituisce un logger Pino configurato con un prefisso personalizzato.
   * @param name Nome del modulo o del componente che utilizza il logger.
   * @returns Logger configurato per la registrazione dei messaggi.
   */
  static getLogger(name: string): pino.Logger {
    // Define the transport configuration only when the output stream is connected to a TTY
    const transport = process.stdout.isTTY ? { transport: { target: 'pino-pretty' } } : {}

    return pino({
      ...transport,
      msgPrefix: `[${name}] `,
    })
  }
}
