import { readFile } from 'node:fs/promises'
import { isIP } from 'node:net'
import { resolve } from 'node:path'
import { stdin, stdout } from 'node:process'
import { createInterface } from 'node:readline/promises'
import { pathToFileURL } from 'node:url'
import mqtt from 'mqtt'

const requests = {
  configuration: {
    topic: 'RetriveConfiguration',
    responseTopic: 'Configuration',
    description: 'Configurazione',
  },
  data: {
    topic: 'RetriveData',
    responseTopic: 'DataPLC',
    description: 'Dati PLC',
  },
  schedulers: {
    topic: 'RetriveScadenze',
    responseTopic: 'SendScadenze',
    description: 'Scadenze',
  },
}

function printHelp() {
  console.info(`Tester CLI della centralina AirEdge v1

Uso:
  pnpm run test:centralina
  pnpm run test:centralina -- --request data
  pnpm run test:centralina -- --help

Richieste disponibili: configuration, data, schedulers
Comandi interattivi: configuration, data, schedulers, set-config <file.json>, exit

Variabili d'ambiente:
  AIREDGE_MQTT_URL                 Broker MQTT (default: mqtt://127.0.0.1:1883)
  AIREDGE_DEVICE_ID                ID centralina (default: device-1)
  AIREDGE_TEST_CLIENT_ID           ID di questo client (default: centralina-v1-cli)
  AIREDGE_MQTT_USERNAME            Username MQTT facoltativo
  AIREDGE_MQTT_PASSWORD            Password MQTT facoltativa
  AIREDGE_CLI_TIMEOUT_MS           Timeout risposta (default: 5000)`)
}

function createTopics(brokerUrl, deviceId, clientId) {
  const hostname = new URL(brokerUrl).hostname.replace(/^\[|\]$/g, '')
  const requestPrefix = isIP(hostname) === 0 ? `${deviceId}/` : ''

  return {
    requestPrefix,
    responsePrefix: `${clientId}/`,
  }
}

async function requestResponse(client, requestTopic, responseTopic, payload, timeoutMs) {
  await client.subscribeAsync(responseTopic)

  let resolveResponse
  let rejectResponse
  const response = new Promise((resolve, reject) => {
    resolveResponse = resolve
    rejectResponse = reject
  })
  const onMessage = (topic, message) => {
    if (topic === responseTopic) resolveResponse(message)
  }
  client.on('message', onMessage)

  const timeout = setTimeout(() => {
    rejectResponse(new Error(`Timeout in attesa di ${responseTopic} (${timeoutMs} ms)`))
  }, timeoutMs)

  try {
    await client.publishAsync(requestTopic, payload)
    const message = await response
    let result
    try {
      result = JSON.parse(message.toString())
    } catch (error) {
      throw new Error(`Risposta JSON non valida su ${responseTopic}`, { cause: error })
    }

    console.info(`\n${responseTopic}`)
    console.info(JSON.stringify(result, null, 2))
    return result
  } finally {
    clearTimeout(timeout)
    client.off('message', onMessage)
    await client.unsubscribeAsync(responseTopic)
  }
}

async function runCli(args = process.argv.slice(2), env = process.env) {
  if (args.includes('--help') || args.includes('-h')) {
    printHelp()
    return
  }

  let singleRequest
  if (args.length > 0) {
    if (args.length !== 2 || args[0] !== '--request' || !Object.hasOwn(requests, args[1])) {
      throw new Error('Argomenti non validi. Usa --help per visualizzare le opzioni.')
    }
    singleRequest = args[1]
  }

  const brokerUrl = env.AIREDGE_MQTT_URL ?? 'mqtt://127.0.0.1:1883'
  const deviceId = env.AIREDGE_DEVICE_ID ?? 'device-1'
  const clientId = env.AIREDGE_TEST_CLIENT_ID ?? 'centralina-v1-cli'
  const timeoutMs = Number(env.AIREDGE_CLI_TIMEOUT_MS ?? 5000)
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError('AIREDGE_CLI_TIMEOUT_MS deve essere un intero positivo')
  }

  const { requestPrefix, responsePrefix } = createTopics(brokerUrl, deviceId, clientId)
  const client = await mqtt.connectAsync(brokerUrl, {
    clientId,
    username: env.AIREDGE_MQTT_USERNAME,
    password: env.AIREDGE_MQTT_PASSWORD,
  })

  console.info(`Connesso a ${brokerUrl}; centralina ${deviceId}; client ${clientId}`)
  client.on('error', error => console.error('[centralina-v1-cli] MQTT:', error.message))

  const retrieve = async name => {
    const request = requests[name]
    return requestResponse(
      client,
      `${requestPrefix}${request.topic}`,
      `${responsePrefix}${request.responseTopic}`,
      clientId,
      timeoutMs
    )
  }

  try {
    if (singleRequest) {
      await retrieve(singleRequest)
      return
    }

    const terminal = createInterface({ input: stdin, output: stdout })
    try {
      console.info('Comandi: configuration, data, schedulers, set-config <file.json>, help, exit')
      while (true) {
        const command = (await terminal.question('centralina> ')).trim()
        if (command === 'exit' || command === 'quit') break
        if (command === 'help') {
          console.info('Usa configuration, data o schedulers per richiedere un topic.')
          console.info('set-config <file.json> invia una configurazione al dispositivo.')
          continue
        }

        if (Object.hasOwn(requests, command)) {
          try {
            await retrieve(command)
          } catch (error) {
            console.error(`[centralina-v1-cli] ${error.message}`)
          }
          continue
        }

        const [action, filePath, ...extra] = command.split(/\s+/)
        if (action === 'set-config' && filePath && extra.length === 0) {
          try {
            const configuration = JSON.parse(await readFile(filePath, 'utf8'))
            if (
              !configuration ||
              typeof configuration !== 'object' ||
              Array.isArray(configuration)
            ) {
              throw new TypeError('Il file deve contenere un oggetto JSON')
            }
            await requestResponse(
              client,
              `${requestPrefix}SetConfiguration`,
              `${responsePrefix}Configuration`,
              JSON.stringify({ ...configuration, from: clientId }),
              timeoutMs
            )
          } catch (error) {
            console.error(`[centralina-v1-cli] ${error.message}`)
          }
          continue
        }

        console.info('Comando non riconosciuto. Scrivi help per l’elenco dei comandi.')
      }
    } finally {
      terminal.close()
    }
  } finally {
    await client.endAsync()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runCli().catch(error => {
    console.error(`[centralina-v1-cli] ${error.message}`)
    process.exitCode = 1
  })
}
