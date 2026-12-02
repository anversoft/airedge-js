import { isIP } from 'node:net'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import mqtt from 'mqtt'

function createDefaultConfiguration(deviceId) {
  const warranty = () => ({
    Attiva: false,
    Stato: false,
    'Scadenza Garanzia': new Date().toISOString(),
  })
  const compressorPlate = () => ({
    Fabbricante: '',
    Modello: '',
    Matricola: '',
    Codice: '',
    'Anno di Costruzione': 2020,
    'Marchio CE': true,
    Garanzia: warranty(),
    'Pressione Nominale': 0,
    'Portata Nominale': 0,
    Alimentazione: {
      Tensione: 400,
      Frequenza: 50,
      Fasi: 3,
      'Potenza Nominale': 0,
    },
  })
  const dryerPlate = () => ({
    Fabbricante: 'Friulair',
    Modello: '',
    Matricola: '',
    Codice: '',
    'Anno di Costruzione': 2020,
    'Marchio CE': true,
    Garanzia: warranty(),
    'Portata Nominale': 0,
    Alimentazione: {
      Tensione: 400,
      Frequenza: 50,
      Fasi: 3,
      IP: '42',
      'Potenza Nominale': 0,
    },
    'Circuito Refrigerante': {
      Volume: 0,
      'Gas Refrigerante': 'R407C',
      'Quantità Gas': 0,
      Pressioni: { 'Alta Pressione': 0, 'Bassa Pressione': 0 },
      Temperature: { Minima: -10, Massima: 120 },
    },
    'Circuito Aria Compressa': {
      Volume: 0,
      'Pressione Nominale': 14,
      Temperature: { Minima: 2, Massima: 70 },
    },
    Unità: {
      'Normativa Pressioni PED': 'PED',
      'Classe Frigo': 1,
      Temperature: { Minima: 1, Massima: 45 },
    },
  })

  const compressor = () => ({
    Enabled: false,
    Controller: 0,
    Name: '',
    Family: 0,
    ModbusID: 0,
    Targa: compressorPlate(),
  })
  const dryer = () => ({
    Name: '',
    Enabled: false,
    Controller: 0,
    Targa: dryerPlate(),
  })

  return {
    Id: deviceId,
    Name: 'Centralina emulata',
    Type: 'AirEdge_rev1',
    EmailSend: [],
    Devices: {
      Compressori: {
        C1: compressor(),
        C2: compressor(),
        C3: compressor(),
        C4: compressor(),
      },
      Essiccatori: {
        'Essiccatore 1': dryer(),
        'Essiccatore 2': dryer(),
      },
      'Fasce Scaldanti': {
        'Fascia 1': { Name: '', Enabled: false },
        'Fascia 2': { Name: '', Enabled: false },
      },
      Flussometro: { Name: 'SF 53', Enabled: false },
      Contatore: { Name: 'ABB', Enabled: false },
      Logik: { Name: 'Controller', Enabled: false, Controller: 0 },
    },
    Version: '1.0.0-emulator',
    VersionFeatures: {
      ErrorGlobalTopic: false,
      ElgiN3Support: false,
      ReadWriteCustomFiles: false,
      SchedulerReturnEmpty: true,
      AlarmsOutput: false,
    },
  }
}

export function createDefaultDeviceData() {
  const now = new Date()
  const flagRecord = (names, value = false) => Object.fromEntries(names.map(name => [name, value]))
  const hourCounters = number => ({
    Abilitazione: 1200 + number * 37,
    Marcia: 900 + number * 23,
    Carico: 420 + number * 12,
    Secondi: { Abilitazione: 1800, Marcia: 1200, Carico: 600 },
  })
  const maintenanceNames = ['A', 'B', 'C']
  const compressorStatus = number => (number === 1 ? 'Carico' : 'Fermo')

  const electricCompressorData = number => ({
    Status: compressorStatus(number),
    Ore: hourCounters(number),
    Manutenzioni: {
      'Abilita Manutenzione A': true,
      'Abilita Manutenzione B': true,
      'Abilita Manutenzione C': true,
      'Ore Lavoro': { A: 240, B: 480, C: 720 },
      'Ore SET': { A: 500, B: 1000, C: 2000 },
    },
    'Disabilita Ingressi': flagRecord(['Tensione', 'Marcia', 'Carico', 'Allarme', 'Blocco']),
    'Invertitori Ingressi': flagRecord(['Tensione', 'Marcia', 'Carico', 'Allarme', 'Blocco']),
    Debug: {
      ...flagRecord(['Tensione', 'Marcia', 'Carico', 'Blocco', 'Allarme', 'Carico ON']),
    },
  })

  const xsSignals = flagRecord([
    'Blocco Incrementale Bronzine Lato Aspirazione C1',
    'Blocco Incrementale Bronzine Lato Giunto C1',
    'Blocco Incrementale Bronzine Lato Aspirazione C2',
    'Blocco Incrementale Bronzine Lato Giunto C2',
    'Blocco Incrementale Olio C1',
    'Blocco Incrementale Olio C2',
    'Esclusione Bassa Temperatura Olio',
    'Arresto di Emergenza',
    'Basso Livello Olio',
    'Sovraccarico Motore',
    'Avaria Inverter',
    'Errata Ventilazione',
    'Filtro Olio Intasato',
    'Filtro Aria Intasato',
    'Allarme Alta Temperatura Olio C1',
    'Blocco Alta Temperatura Olio C1',
    'Allarme Alta Temperatura Olio C2',
    'Blocco Alta Temperatura Olio C2',
    'Alta Temperatura Aria',
    'Alta Temperatura Bronzine Lato Aspirazione C1',
    'Alta Temperatura Bronzine Lato Aspirazione C2',
    'Blackout',
    'Problema di Avviamento',
    'Sovrapressione',
    'Cambio Olio',
    'Cambio Filtro Olio',
    'Cambio Filtro Separatore',
    'Allarme Ghiaccio',
    'Blocco Ghiaccio',
    'Allarme Alto Dew Point',
    'Blocco Alto Dew Point',
    'Allarme Ingresso Programmabile #1',
    'Allarme Ingresso Programmabile #2',
    'Allarme Ingresso Programmabile #3',
    'Allarme Sonda di Pressione Camera',
    'Allarme Sonda di Pressione Linea',
    'Allarme Sonda di Temperatura Olio C1',
    'Allarme Sonda di Temperatura Aria',
    'Allarme Sonda di Temperatura Olio C2',
    'Allarme Sonda di Temperatura Bronzine Lato Aspirazione C1',
    'Allarme Sonda di Temperatura Bronzine Lato Aspirazione C2',
    'Allarme Sonda di Dew Point',
    'Espansione #1 Offline',
    'Espansione #2 Offline',
    'Allarme Modulo Orologio',
    'Allarme Slave',
    'Allarme Temperatura Bronzine Lato Aspirazione C1',
    'Allarme Temperatura Bronzine Lato Aspirazione C2',
    'Blocco Ingresso Programmabile #1',
    'Blocco Ingresso Programmabile #2',
    'Blocco Ingresso Programmabile #3',
    'Allarme Differenziale C1-C2',
    'Blocco Differenziale C1-C2',
    'Allarme Temperatura Bronzine Lato Giunto C1',
    'Blocco Temperatura Bronzine Lato Giunto C1',
    'Allarme Temperatura Bronzine Lato Giunto C2',
    'Blocco Temperatura Bronzine Lato Giunto C2',
    'Allarme Sonda Temperatura Bronzine Lato Giunto C1',
    'Allarme Sonda Temperatura Bronzine Lato Giunto C2',
  ])
  const xsCompressorData = number => ({
    Monitor: {
      Status: compressorStatus(number),
      'Modalità Operativa': number === 1 ? 'Automatico' : 'Stand-by',
      Ore: {
        Abilitazione: hourCounters(number).Abilitazione,
        Marcia: hourCounters(number).Marcia,
        Carico: hourCounters(number).Carico,
      },
      Pressioni: {
        Linea: (7.2 + number * 0.1).toFixed(1),
        Camera: (7.1 + number * 0.1).toFixed(1),
      },
      Temperature: {
        Aria: '24.0',
        'Dew Point': '3.2',
        C1: {
          Olio: '68.0',
          'Bronzine Giunto': '54.0',
          'Bronzine Aspirazione': '52.0',
        },
        C2: {
          Olio: '67.0',
          'Bronzine Giunto': '53.0',
          'Bronzine Aspirazione': '51.0',
        },
        'Temperatura Differenziale C1-C2': '1.0',
      },
      Velocità: { Inverter: 2850, Ventola: 1450 },
    },
    Utente: {
      Configurazione: {
        Automatico: true,
        Continuo: false,
        Modulazione: true,
        'Tipo di Controllo': 'Sonda di Pressione',
      },
      Impostazioni: {
        'Banda di Pressione': '0.5',
        'Pressione Massima': '8.0',
        'Pressione Minima': '6.5',
        'Marcia a Vuoto': 30,
        BP1: { 'Pressione Massima': '8.0', 'Pressione Minima': '6.5' },
        BP2: { 'Pressione Massima': '7.5', 'Pressione Minima': '6.0' },
        BP3: { 'Pressione Massima': '7.0', 'Pressione Minima': '5.5' },
      },
      Service: {
        'Ore SET': {
          'Cambio Olio': 5000,
          'Cambio Filtro Olio': 2500,
          'Cambio Separatore': 8000,
        },
        'Ore Lavoro': {
          'Cambio Olio': 1200,
          'Cambio Filtro Olio': 600,
          'Cambio Separatore': 900,
        },
      },
      Supervisione: true,
    },
    Avanzato: {
      Configurazione: {
        'Unità Pressione': 'Bar',
        'Pressione Nominale': '10 bar',
        'Riavvio dopo Blackout': true,
        'Registra Blackout': true,
        'Messa a Vuoto': 'On',
        'Esclusa Modulazione': 'Disabilitato',
        'Delta Temperatura': '5.0',
        'Tempo di Campionamento': 10,
        'Logica Motore': 'N.O.',
      },
      Abilitazioni: {
        'Espansione 1': false,
        'Espansione 2': false,
        Essiccatore: true,
        Inverter: true,
        'Abilitazione Remota': true,
        Rete: true,
        'Sonda Bronzine C1': true,
        'Sonda Bronzine C2': true,
        'Sonda Olio C2': true,
        'Ingresso Digitale 1': 'Allarme',
        'Ingresso Digitale 2': 'Allarme',
        'Ingresso Digitale 3': 'Blocco',
        'Controllo Pressostato': true,
      },
      Soglie: {
        Pressioni: { Avviamento: '6.0', 'Separatore Intasato': '1.0' },
        Temperature: {
          'Blocco Aria': '90.0',
          'Allarme Olio': '100.0',
          'Blocco Olio': '110.0',
          'Temperatura Minima di Avviamento': '5.0',
          'Bronzina Giunto': { Allarme: '80.0', Blocco: '90.0' },
          'Bronzina Aspirazione': { Allarme: '80.0', Blocco: '90.0' },
          'Differenziale Olio': { Allarme: '10.0', Blocco: '15.0' },
        },
      },
      Timer: {
        'Stella/Triangolo': '2.0',
        'Tempo Minimo di Funzionamento': 120,
        'Ritardo Spegnimento': 30,
        'Ritardo Separatore': 60,
        'Tempo di Controllo': 10,
        'Tempo Variazione': 5,
        'Numero Massimo di Variazioni': 3,
      },
      Debug: {
        'Sonde di Pressione': {
          Linea: { 'Fondo Scala': '10.0', Calibrazione: '0.0' },
          Camera: { 'Fondo Scala': '10.0', Calibrazione: '0.0' },
        },
        'Sonde di Temperatura': {
          Aria: '100.0',
          'Dew Point': '50.0',
          C1: {
            Olio: '150.0',
            'Bronzine Giunto': '120.0',
            'Bronzine Aspirazione': '120.0',
          },
          C2: {
            Olio: '150.0',
            'Bronzine Giunto': '120.0',
            'Bronzine Aspirazione': '120.0',
          },
        },
        Essiccatore: {
          'Modalità Operativa': 'Automatico',
          'Tipo di Allarme': 'Allarme',
          'Ritardo Essiccatore': 30,
          'Ritardo Allarme Essiccatore': 10,
          'Ritardo Alta Temperatura': 10,
          'Ritardo Bassa Temperatura': 10,
          'Soglia Avviamento': '5.0',
          'Soglia di Stop': '3.0',
          'Differenziale Olio': '5.0',
          'Differenziale Stanza': '2.0',
        },
        Inverter: {
          Modalità: { 'Zona Neutrale': false, PID: true },
          Velocità: { Massima: 100, Minima: 20, Vuoto: 30 },
          'Soglia Temperatura Olio': '70.0',
          'Temperatura di Stop': '90.0',
          'K PID': 1,
          'Tempo Derivativo': 5,
          'Ritardo Reazione': 10,
          'Delta PMAX': '0.5',
          'Tempo PMAX': 30,
          'Numero Step': 10,
        },
      },
      Ventilatori: {
        Modalità: { Standart: true, Variabile: false },
        Velocità: {
          Massima: 100,
          Minima: 20,
          KPID: '1.0',
          'Tempo Derivativo': 5,
          'Ritardo Reazione': 10,
        },
        Temperature: {
          Avviamento: '30.0',
          'Soglia Temperatura': '35.0',
          Target: '40.0',
          Differenziale: '5.0',
        },
      },
    },
    Log: { 'Partenze Attuali': 12, 'Partenze Totali': 12345 },
    Info: {
      'Ventola ON': true,
      'Motore ON': number === 1,
      'Massima Velocità Inverter di Sistema': 3000,
    },
    Protetto: {
      'Massima Pressione Differenziale': '2.0',
      'Ritardo Relè Stella/Triangolo': 5,
    },
    Segnali: { ...xsSignals },
  })

  const n3Alarms = [
    'Pressione Differenziale Filtro Aria',
    'Pressione Differenziale Filtro Olio',
    'Avaria Sonda Essiccatore',
    'Basso Dew Point',
    'Alto Dew Point',
    'Alta Pressione Differenziale',
    'Allarme Temperatura Olio',
    'Cambio Filtro Aria',
    'Cambio Filtro Olio',
    'Cambio Filtro Separatore',
    'Cambio Olio',
    'Ingrassaggio Motore',
    'Avviso Essiccatore',
    'Cambio Kit Valvola di Aspirazione',
    'Stop di Emergenza',
  ]
  const n3Blocks = [
    'Alta Pressione',
    'Sovraccarico Radiatore',
    'Sovraccarico Motore',
    'Avaria Inverter',
    'Perdita / Inversione di Fase',
    'Guasto sonda di Pressione',
    'Guasto sonda di Temperatura',
    'Alta Temperatura',
    'Mancato sviluppo pressione Serbatoio',
    'Guasto sonda Serbatoio',
    'Mancata Tensione',
    'Mancato sviluppo pressione di Linea',
    'Avaria Essiccatore',
    'Alta Temperatura Avvolgimenti',
    'Guasto sonda Avvolgimenti',
  ]
  const neuronCompressorData = number => ({
    Monitor: {
      'Pressione di Linea': '7.2',
      'Pressione Serbatoio': '7.5',
      'Pressione Differenziale': '0.3',
      DewPoint: 3.2,
      'Temperatura Olio': 68,
      'Temperatura Avvolgimento': 54,
      'Stato Inverter Raw': 1,
      'Stato Generale Raw': 1,
      'Stato Allarmi Raw': 0,
      'Stato Blocchi Raw': 0,
      Ore: {
        Carico: 42000,
        Vuoto: 32000,
        Marcia: 90000,
        Fermo: 10000,
        Allarme: 0,
        'Stand-By': 1200,
      },
      Contatori: { Partenze: 1234, Carichi: 987, Utilizzo: 75 },
      RTC: {
        Ora: now.getHours(),
        Minuti: now.getMinutes(),
        Secondi: now.getSeconds(),
        Giorno: now.getDate(),
        Mese: now.getMonth() + 1,
        Anno: now.getFullYear(),
        Data: now.toLocaleDateString('it-IT'),
      },
      Inverter: {
        Tensione: 400,
        Corrente: 28.4,
        Frequenza: 50,
        Potenza: 18.4,
        Velocità: '2850.00',
      },
    },
    'Stato Generale': {
      Pronto: true,
      Avviamento: false,
      Marcia: number === 1,
      Carico: number === 1,
      Vuoto: false,
      Spegnimento: false,
      Inativvo: false,
      'Stop di Emergenza': false,
      'Inibizione Avviamento': false,
      'Attesa Riavviamento Automatico': false,
      'Stand-By': number !== 1,
      'Inibizione di Temperatura': false,
    },
    Allarmi: flagRecord(n3Alarms),
    Blocchi: flagRecord(n3Blocks),
    Operatore: {
      Macchina: {
        'Sorgente Carico/Vuoto': 'Remoto',
        Longitudine: 11.3426,
        Latitudine: 44.4949,
        'Lat/Lon Polo': 'NE',
        Abilitazioni: { Inverter: true, DewPoint: true },
        Modalità: {
          Controllo: 'Remoto',
          'Modalità Scarico': false,
          'Riavvio Automatico': true,
          'Unità Pressione': 'Bar',
          'Unità Temperatura': 'C',
        },
        Pressione: { Massima: '8.0', Minima: '6.5', Differenziale: '0.5' },
        Timer: {
          'Attesa Riavvio': 30,
          Stella: 5,
          'Inizio Carico': 10,
          'Ritardo Spegnimento': 30,
          'Stand-By': 60,
          'Start/Stop Orari': 0,
          'ADV Off': 0,
          'ADV On': 0,
          Essiccatore: 30,
        },
        Limiti: {
          'Temperatura Stallo': 5,
          'Temperatura Allarme': 95,
          'Temperatura Ventilatore': 40,
          'Temperatura Avvolgimento': 120,
          'Temperatura Inibizione': 90,
          'Basso Dew Point': 0,
          'Alto Dew Point': 10,
          'Max. UL': '8.0',
          'Alta Pressione Serbatoio': '10.0',
          'St.Sump': '1.0',
        },
        Inverter: {
          'Abilita Velocità Ottimale': true,
          'P-Guadagno': 1,
          'I-Guadagno': 1,
          'I-Tempo': 10,
          'Velocità Minima': '20.00',
          'Velocità Massima': 100,
          'Velocità Ottimale': 80,
          'Minima Referenza': 20,
          'Massima Referenza': 100,
        },
      },
    },
    Service: {
      'Ore Lavoro': {
        'Filtro Aria': 1200,
        'Filtro Olio': 1200,
        'Filtro Separatore': 2400,
        'Cambio Olio': 1200,
        Ingrassaggio: 2400,
        Valvole: 8000,
      },
      'Ore SET': {
        'Filtro Aria': 2500,
        'Filtro Olio': 2500,
        'Filtro Separatore': 5000,
        'Cambio Olio': 5000,
        Ingrassaggio: 10000,
        Valvole: 20000,
      },
      Relè: { 'Relè 1': 'Pronto', 'Relè 2': 'Carico' },
    },
  })
  const dryerAlarms24 = {
    Blocco: {
      'Blocco Attivo': false,
      'ICE: Allarme Ghiaccio': false,
      'LCP: Bassa Temperatura di Condensazione': false,
      'HP: Alta Pressione': false,
      'LP: Bassa Pressione': false,
      'COn: Protezione Compressore': false,
      'FAn: Protezione Ventole': false,
      'Hdt: Alta Temperatura di Scarico Compressore': false,
      'PF4: Allarme Sonda T4': false,
      'PFP: Allarme Sonda HP': false,
      'M : Memoria Service': false,
    },
    Avviso: {
      'Avviso Attivo': false,
      'PF1: Allarme Sonda T1': false,
      'PF2: Allarme Sonda T2': false,
      'PF3: Allarme Sonda T3': false,
      'Hdp: Alta Temperatura Dew Point': false,
      'Ldp: Bassa Temperatura Dew Point': false,
      'dt: Alta Temperatura di Scarico Compressore': false,
      'HCP: Alta Temperatura di Condensazione': false,
      'SrV: Manutenzione Richiesta': false,
      'M: Memoria Service': false,
    },
  }
  const dryerInverterAlarmNames = [
    'Temperatura Scheda di Potenza',
    'Guasto sulla Terra',
    'Timeout Convertitore di Frequenza',
    'Sovracorrente',
    'Termistore Motore',
    'Alta Temperatura Motore',
    'Sovraccarico Inverter',
    'Bassa Tensione DC Bus',
    'Alta Tensione DC Bus',
    'Cortocircuito',
    'Squilibrio Fasi',
    "Errore sull' AMA",
    'Errore sul Live Zero',
    'Errore Interno',
    'Mancanza Fase U',
    'Mancanza Fase V',
    'Mancanza Fase W',
    'Bassa Tensione di Alimentazione',
    'Guasto sulla Terra',
    'Caricamento Dati di Default',
    'Errore di Alimentazione Scheda di Potenza',
    'Nuovo Tipo di Codice',
    'Nuova Parte di Ricambio',
    'Errata Configurazione FC',
    'Cinghia Rotta',
    'Interblocco Esterno',
    'Errore Ventole',
    'Limite Corrente',
  ]
  const dryerInverterWarningNames = [
    'Temperatura Scheda di Potenza',
    'Guasto sulla Terra',
    'Timeout Convertitore di Frequenza',
    'Sovracorrente',
    'Termistore Motore',
    'Alta Temperatura Motore',
    'Sovraccarico Inverter',
    'Bassa Tensione DC Bus',
    'Alta Tensione DC Bus',
    'Squilibrio Fasi',
    'Motore non Collegato',
    'Errore sul Live Zero',
    'Bassa Tensione di Alimentazione',
    'Limite Corrente',
    'Bassa Temperatura Dissipatore',
    'Cinghia Rotta',
    'Auto DC Brake',
    'Errore Ventole',
    'Modulo di Memoria',
    'Alto EMF di ritorno',
  ]
  const dryerAlarmData50 = {
    Blocco: {
      'ANA: Allarme Globale': false,
      'HPS: Alta Pressione': false,
      'LPS: Bassa Pressione': false,
      'FAn: Protezione Ventole': false,
      'Hdt: Alta Temperatura di Scarico Compressore': false,
      'COn: Protezione Compressore': false,
      'ICE: Allarme Ghiaccio': false,
      'PLP: Allarme Sonda LP': false,
      'PHP: Allarme Sonda HP': false,
      'PT1: Allarme Sonda T1': false,
      'PT4: Allarme Sonda T4': false,
      'LDP: Allarme Differenziale HP-LP': false,
      'HEP: Alta Temperatura di Evaporazione': false,
      'LCP: Bassa Temperatura di Condensazione': false,
      ...Object.fromEntries(
        dryerInverterAlarmNames.map((name, index) => [`FC${index + 1}: Inverter - ${name}`, false])
      ),
    },
    Avviso: {
      'Ldp: Bassa Temperatura Dew Point': false,
      'Hdp: Alta Temperatura Dew Point': false,
      'PF2: Allarme Sonda T2': false,
      'PF3: Allarme Sonda T3': false,
      'SrV: Manutenzione Richiesta': false,
      'dt: Alta Temperatura di Scarico Compressore': false,
      'HEP: Alta Temperatura di Evaporazione': false,
      'LCP: Bassa Temperatura di Condensazione': false,
      'HCP: Alta Temperatura di Condensazione': false,
      ...Object.fromEntries(
        dryerInverterWarningNames.map((name, index) => [
          `AC${index + 1}: Inverter - ${name}`,
          false,
        ])
      ),
    },
  }
  const dryerData = (number, revision) => ({
    Abilitato: true,
    Controllore: {
      DMC24: 'DMC 24',
      DMC50: 'DMC 50 < Rev. 0.3',
      'DMC50 Rev3': 'DMC 50 Rev. 0.3',
    }[revision],
    'Controllore Raw': revision === 'DMC24' ? 0 : revision === 'DMC50' ? 1 : 2,
    ...(revision === 'DMC24'
      ? {}
      : {
          Info: { 'Versione Display': '1.3', 'Versione Scheda I/O': '2.1' },
        }),
    Temperature: {
      'T1 - Dew Point': '3.2',
      'T2 - Aria in Entrata': '24.5',
      'T3 - Aspirazione Compressore': '8.1',
      'T4 - Scarico Compressore': '72.4',
    },
    Pressioni:
      revision === 'DMC24'
        ? { 'HP - Pressione di Condensazione': '16.8' }
        : {
            'HP - Pressione di Condensazione': '16.8',
            'LP - Pressione di Evaporazione': '4.2',
            'Bassa Pressione': '4.2',
            'Alta Pressione': '16.8',
          },
    ...(revision === 'DMC24'
      ? {}
      : {
          Velocità: {
            Compressore: 2850,
            'Ventole P': 120,
            'Ventole I': 5,
            'Ventole D': 0,
            'Ventole PID': 125,
          },
        }),
    Ore: {
      Totali: 8420 + number * 315,
      'Prossima Manutenzione': '1580',
    },
    ...(revision === 'DMC24'
      ? {}
      : {
          Inverter: {
            'Velocità Compressore': '2850',
            'Frequenza Compressore': '50.0',
            'Corrente Assorbita Compressore': '4.25',
            'Coppia Motore Compressore': '68',
            'Potenza Assorbita Compressore': '2.350',
          },
        }),
    Input:
      revision === 'DMC24'
        ? {
            'ON/OFF': 'Acceso',
            'Selettore Remoto': 'Remoto',
            'Alta Pressione': true,
            'Bassa Pressione': true,
            'Protezione Compressore': true,
            'Protezione Ventole': true,
            'Controllo Remoto': true,
            'Allarme Scaricatore Condensa': false,
          }
        : {
            Pressostati: true,
            'Valvola di Espansione': true,
            'Protezione Compressore': true,
            'Protezione Ventole': true,
            'Controllo Remoto': true,
            'Allarme Scaricatore Condensa': false,
          },
    Output:
      revision === 'DMC24'
        ? {
            'Prima Velocità Ventole': true,
            'Seconda Velocità Ventole': false,
            Compressore: true,
            Scaricatore: false,
            'Allarme Attivo': false,
          }
        : { 'Status Essiccatore': 'Acceso', 'Selettore Remoto': 'Remoto' },
    Allarmi: revision === 'DMC24' ? dryerAlarms24 : dryerAlarmData50,
  })
  const compressors = {
    Manutenzioni: Object.fromEntries(
      ['A', 'B', 'C'].flatMap(maintenance =>
        [1, 2, 3, 4].map(number => [`Manutenzione ${maintenance} - C${number}`, false])
      )
    ),
  }
  for (let number = 1; number <= 4; number++) {
    compressors[`C${number} Elett`] = electricCompressorData(number)
    compressors[`C${number} XS`] = xsCompressorData(number)
    compressors[`C${number} N3`] = neuronCompressorData(number)
  }

  const pressureTimer = (setPoint, value = '0.0') => ({
    SetPoint: setPoint,
    Valore: value,
    Attivo: false,
  })
  const pressureSwitch = number => ({
    Abilitato: true,
    Ingresso: number === 1,
    'Inverti Ingresso': false,
    Stato: number === 1 ? 'Attivo' : 'Inattivo',
    Timers: {
      Abilitato: true,
      Feedbacks: true,
      'Sicurezza Attiva': false,
      'Ritardo Abilitazione': pressureTimer('2.0'),
      'Ritardo Avvio': pressureTimer('5.0'),
      'Tempo Minimo Funzionamento': pressureTimer('60.0'),
      'Tempo Messa a Vuoto': pressureTimer('30.0'),
      'Ritardo Messa a Carico': pressureTimer('10.0'),
      'Ritardo Messa a Vuoto': pressureTimer('10.0'),
      'Tempo di Sicurezza': pressureTimer('5.0'),
    },
  })
  const customSend = () => ({
    Attivo: false,
    Function: 3,
    Address: 0,
    Lenght: 1,
    'Data 1': 0,
    'Data 2': 0,
  })
  const serialConfiguration = () => ({
    'Station ID': 1,
    Baudrate: 9600,
    DataBit: 8,
    StopBit: 1,
    Parity: 'None',
    'Serial Settings': '9600, 8, 1, None',
  })
  const timeoutCounter = (count, threshold) => ({
    ct: count,
    th: threshold,
    ac: false,
  })
  const systemData = {
    Operation: {
      'Whatchdog Timer': 0,
      'PLC Type': 'LX3V/3-A2',
      'Memory Capacity': '8K Steps',
      'Memory Type': 0,
      'Battery Voltage': 3.2,
      'Low Battery Voltage': 2.8,
    },
    'Clock Devices': {
      'Scan Time': 2.1,
      'Minimum Scan Time': 1.4,
      'Maximum Scan Time': 4.8,
      'RTC Seconds': now.getSeconds(),
      'RTC Minute': now.getMinutes(),
      'RTC Hour': now.getHours(),
      'RTC Day': now.getDate(),
      'RTC Month': now.getMonth() + 1,
      'RTC Year': now.getFullYear() - 2000,
      'RTC WeekDay': now.toLocaleDateString('it-IT', { weekday: 'long' }),
      RTC: now.toLocaleString('it-IT'),
    },
    'Custom Send': Object.fromEntries(
      ['COM3', 'COM4', 'COM5', 'COM6'].map(port => [`Custom Send ${port}`, customSend()])
    ),
    'Communication Settings': {
      COM2: serialConfiguration(),
      COM3: serialConfiguration(),
      COM4: serialConfiguration(),
      COM5: serialConfiguration(),
      COM6: serialConfiguration(),
    },
    Parameters: {
      ...flagRecord(
        maintenanceNames.flatMap(maintenance =>
          [1, 2, 3, 4].map(number => `Attiva Manutenzione ${maintenance} C${number}`)
        ),
        true
      ),
      'Attiva Essiccatore 1': true,
      'Controllore Essiccatore 1': 'DMC24',
      'Attiva Essiccatore 2': true,
      'Controllore Essiccatore 2': 'DMC50',
      'Attiva Flussometro': true,
      'Attiva Contatore': true,
      'Attiva Logik103': true,
      ...Object.fromEntries(
        [1, 2, 3, 4].flatMap(number => [
          [`Attiva C${number} Modbus`, true],
          [`Controllore C${number} Modbus`, number === 1 ? 'Neuron 3' : 'Maestro XS'],
        ])
      ),
    },
    'Timeout Counters': {
      dr1: timeoutCounter(120, 600),
      dr2: timeoutCounter(0, 600),
      flm: timeoutCounter(30, 600),
      ecn: timeoutCounter(2, 600),
      l103: timeoutCounter(15, 600),
      l200: timeoutCounter(4, 600),
      cp1: timeoutCounter(120, 600),
      cp2: timeoutCounter(40, 600),
      cp3: timeoutCounter(0, 600),
      cp4: timeoutCounter(0, 600),
    },
  }
  const flowIndices = {
    Flusso: [
      'm3/h',
      'Nm3/h',
      'm3/min',
      'Nm3/min',
      'ltr/h',
      'Nltr/h',
      'ltr/min',
      'Nltr/min',
      'ltr/s',
      'Nltr/s',
      'cfm',
      'SCFM',
      'kg/h',
      'kg/min',
      'kg/s',
      'kW',
    ],
    Consumo: ['m3', 'Nm3', 'ltr', 'Nltr', 'cf', 'SCF', 'kg', 'kWh'],
    Velocità: ['m/s', 'Nm/s', 'fpm', 'SFPM'],
    Temperatura: ['°C', '°F'],
  }
  const flowUnits = { Flusso: 'Nm3/h', Velocità: 'm/s', Temperatura: '°C' }
  const flowValues = (instantaneous, maximum, minimum, average, unit) => ({
    Istantaneo: `${instantaneous} ${unit}`,
    Max: `${maximum} ${unit}`,
    Min: `${minimum} ${unit}`,
    AV: `${average} ${unit}`,
  })
  const flowMeterData = {
    Abilitato: true,
    Info: {
      'Tensione di Alimentazione': '24.0 V',
      'Temperatura Interna': '26.4 °C',
      'Production Date': '01/01/2024',
      'Calibration Date': '01/01/2025',
      'Next Calibration Date': '01/01/2027',
      'Run Time': '842 h 16 m 30 s',
    },
    Status: flagRecord([
      'Non Calibrato',
      'Bassa Tensione',
      'Errore Temperatura',
      'Errore Heater',
      'Errore Interno',
      'Heater non Calibrato',
      'AMB non Calibrato',
      'TMP fuori scala',
      'Direzione Errata',
      'Bassa Tensione 4-20 mA',
      'Calibrazione Scaduta',
      'Direzione non Calibrata',
    ]),
    Monitor: {
      Flusso: flowValues(125.4, 260, 0, 118.2, flowUnits.Flusso),
      Velocità: flowValues(2.8, 5.2, 0, 2.6, flowUnits.Velocità),
      Temperatura: flowValues(24.6, 42, 10, 23.8, flowUnits.Temperatura),
      Consumo: '84520.7 Nm³',
    },
    Valori: {
      Flusso: Object.fromEntries(
        flowIndices.Flusso.map((unit, index) => [
          unit,
          {
            Istantaneo: 125.4 + index,
            Min: 0,
            Max: 260 + index,
            AV: 118.2 + index,
          },
        ])
      ),
      Consumo: Object.fromEntries(
        flowIndices.Consumo.map((unit, index) => [
          unit,
          { Totale: `${84520 + index}.7`, Medio: 118.2 + index },
        ])
      ),
      Velocità: Object.fromEntries(
        flowIndices.Velocità.map((unit, index) => [
          unit,
          {
            Istantaneo: 2.8 + index,
            Min: 0,
            Max: 5.2 + index,
            AV: 2.6 + index,
          },
        ])
      ),
      Temperatura: Object.fromEntries(
        flowIndices.Temperatura.map((unit, index) => [
          unit,
          {
            Istantaneo: 24.6 + index,
            Min: 10,
            Max: 42 + index,
            AV: 23.8 + index,
          },
        ])
      ),
    },
    Settings: {
      Modbus: {
        ID: 1,
        Baudrate: 9600,
        Parity: 'None',
        StopBits: 1,
        'Word Order': 'ABCD',
      },
      Location: 'AIR EDGE',
      'Gas Sub Type': 'Air',
      'Unità Lunghezza': 'm',
      'Unità Flusso': flowUnits.Flusso,
      'Unità Velocità': flowUnits.Velocità,
      'Unità Consumo': 'Nm³',
      'Unità Temperatura': flowUnits.Temperatura,
      'Unità Pressione': 'bar',
      Diametro: '50.00 mm',
      'Temperatura di Riferimento': '20.00 °C',
      'Pressione di Riferimento': '1.00 bar',
      "Pressione dell' impianto": '7.20 bar',
      'Zero Point Velocità': '0.00 m/s',
      'Velocità Minima': '0.10 m/s',
      'LowPass Filter': '100 ms',
      'AV Time': '10 min',
      'Heat Rating': '1.00',
    },
  }
  const powerPhases = (total, l1, l2, l3) => ({ Totale: total, L1: l1, L2: l2, L3: l3 })
  const meterData = {
    Abilitato: true,
    Info: {
      'Serial Number': 12345678,
      'Modbus Mapping': 'Standard',
      'Firmware Version': '1.2.0',
      Type: 'ABB M4M',
    },
    Istantanei: {
      Contatori: {
        'Importazione Attiva': '12540.32',
        'Esportazione Attiva': '12.45',
        'NET Attiva': '12527.87',
        'Importazione Reattiva': '1520.20',
        'Esportazione Reattiva': '10.10',
        'NET Reattiva': '1510.10',
        'Importazione Apparente': '12632.00',
        'Esportazione Apparente': '15.00',
        'NET Apparente': '12617.00',
      },
      Tensione: {
        'L1-N': '230.1',
        'L2-N': '229.8',
        'L3-N': '230.4',
        'L1-L2': '400.2',
        'L3-L2': '399.8',
        'L1-L3': '401.1',
      },
      Corrente: { L1: '28.40', L2: '27.90', L3: '29.10', N: '1.20' },
      Potenza: {
        Attiva: powerPhases('18.42', '6.12', '6.08', '6.22'),
        Reattiva: powerPhases('2.10', '0.70', '0.68', '0.72'),
        Apparente: powerPhases('18.54', '6.20', '6.14', '6.20'),
      },
      Frequenza: '50.00',
      'Angolo di Sfasamento': {
        Potenza: powerPhases('5.1', '5.0', '5.2', '5.1'),
        Tensione: { L1: '0.0', L2: '-120.0', L3: '120.0' },
        Corrente: { L1: '-18.0', L2: '-17.5', L3: '-18.3' },
      },
      'Fattore di Potenza': {
        Totale: '0.985',
        L1: '0.986',
        L2: '0.984',
        L3: '0.985',
      },
      'Quadrante Corrente': {
        Totale: { Numero: 1, Valore: 'Induttivo' },
        L1: { Numero: 1, Valore: 'Induttivo' },
        L2: { Numero: 1, Valore: 'Induttivo' },
        L3: { Numero: 1, Valore: 'Induttivo' },
      },
    },
    DMTME: {
      Tensione: {
        'L1-N': 230.1,
        'L2-N': 229.8,
        'L3-N': 230.4,
        'L1-L2': 400.2,
        'L3-L2': 399.8,
        'L1-L3': 401.1,
      },
      Corrente: { L1: '28.40', L2: '27.90', L3: '29.10' },
      'Fattore di Potenza': {
        Totale: '0.985',
        L1: '0.986',
        L2: '0.984',
        L3: '0.985',
      },
      Potenza: {
        Attiva: powerPhases('18.42', '6.12', '6.08', '6.22'),
        Reattiva: powerPhases('2.10', '0.70', '0.68', '0.72'),
        Apparente: powerPhases('18.54', '6.20', '6.14', '6.20'),
      },
      'Energia Attiva': '12540.32',
      'Energia Reattiva': '1520.20',
      Frequenza: '50.00',
    },
    Settings: {
      'Primario TA': '100',
      'Secondario TA': '5',
      'Fattore Conversione Valuta': '1.00',
      'Sorgente LED': 'Energia Attiva',
      Elementi: 3,
    },
  }
  const weeklyTimer = range => ({
    LivPressione: range % 2 === 0 ? 2 : 1,
    SetPriority: { Set1: 1, Set2: 2, Set3: 3, Set4: 4 },
    ON: '08:00',
    OFF: '18:00',
  })
  const logikData = {
    Abilitato: true,
    Info: { Modello: 'West Europe', Firmware: '2.4', Interfaccia: 1 },
    Parametri: {
      'Parameter Flag Group 1': 0,
      'Parameter Flag Group 2': 0,
      'Unità Pressione': 'Bar',
      'Compressore di Riserva': { Attivo: false, Compressore: 4 },
      'Start Power ON': 'Automatico',
      'Modalità Operativa': 'Smart',
      'Bilanciamento Ore': { Mode: 'Normale', Allineamento: 0 },
      'Timer Settimanale': true,
      'Secondo Livello di Pressione': true,
      'Ora Legale': true,
      'Logica Relay': 'Contatti NA',
      'Contatori Manutenzione': true,
      EsclusioneCompressori: {
        'Compressore 1': 'Attivo',
        'Compressore 2': 'Attivo',
        'Compressore 3': 'Attivo',
        'Compressore 4': 'Attivo',
      },
      ConsideraPartenzeOrarie: flagRecord([
        'Compressore 1',
        'Compressore 2',
        'Compressore 3',
        'Compressore 4',
      ]),
      'SET Priorità Timer Settimanale': true,
      GSM: false,
      Lingua: 'Italiano',
      'Range Trasduttore': 10,
      'Numero Compressori': 4,
      'Volume Serbatoio': '1000 ltr',
      Flusso: {
        'Compressore 1': '500 ltr/min',
        'Compressore 2': '500 ltr/min',
        'Compressore 3': '500 ltr/min',
        'Compressore 4': '500 ltr/min',
      },
      'Priority SET': Object.fromEntries(
        [1, 2, 3, 4].map(number => [
          `Compressore ${number}`,
          { 'Set 1': 1, 'Set 2': 2, 'Set 3': 3, 'Set 4': 4 },
        ])
      ),
      'Range Pressioni': {
        'Livello 1 Stop': '6.5',
        'Livello 1 Start': '7.0',
        'Livello 2 Stop': '7.0',
        'Livello 2 Start': '7.5',
      },
      'Tempo di Carico': Object.fromEntries(
        [1, 2, 3, 4].map(number => [`Compressore ${number}`, '60 sec'])
      ),
      'Tempo Marcia Vuoto': Object.fromEntries(
        [1, 2, 3, 4].map(number => [`Compressore ${number}`, '30 sec'])
      ),
      'Ritardo Start': '5 sec',
      'Ritardo Stop': '5 sec',
      'Tempo di Sicurezza': Object.fromEntries(
        [1, 2, 3, 4].map(number => [`Compressore ${number}`, '10 sec'])
      ),
      'Tempo di Carico Massimo': Object.fromEntries(
        [1, 2, 3, 4].map(number => [`Compressore ${number}`, '10 min'])
      ),
      'Tempo di StandBy': Object.fromEntries(
        [1, 2, 3, 4].map(number => [`Compressore ${number}`, '5 min'])
      ),
      'Massime Partenze Orarie': Object.fromEntries(
        [1, 2, 3, 4].map(number => [`Compressore ${number}`, 10])
      ),
      'Compressore di PowerON': 1,
      'Tempo di PowerON': '10 sec',
      'Alta Pressione': '8.0',
      'Bassa Pressione': '6.0',
      'Offset Trasduttore': '0.0',
      'Contrasto Display': 50,
      'Indirizzo Modbus': 1,
      'Tempo di ripartenza dopo Blackout': '30 sec',
      ...Object.fromEntries(
        [1, 2, 3, 4].map(number => [
          `Set Manutenzioni Compressore ${number}`,
          {
            'Filtro Aria': 2500,
            'Filtro Olio': 2500,
            Separatore: 5000,
            'Cambio Olio': 5000,
            Controllo: 10000,
          },
        ])
      ),
    },
    Dati: Object.fromEntries(
      [1, 2, 3, 4].map(number => [
        `Compressore ${number}`,
        {
          'Ore Lavoro': number === 1 ? 1200 : 900,
          'Cambio Filtro Aria': 180,
          'Cambio Filtro Olio': 260,
          'Cambio Separatore': 460,
          'Cambio Olio': 160,
          Controllo: 1100,
          'Turno Bilanciamento': number === 1,
          'Bilanciamento Ore': true,
          'Partenze Orarie': number === 1 ? 3 : 1,
        },
      ])
    ),
    Allarmi: {
      'Caricamento dati di Default': false,
      'Alta Pressione': false,
      'Allarme Trasduttore di Pressione': false,
      Blackout: false,
      'Bassa Pressione': false,
      'Errore Modulo RTC': false,
      ...flagRecord([
        ...[1, 2, 3, 4].map(number => `Massime Partenze Orarie Compressore ${number}`),
        ...[1, 2, 3, 4].map(number => `Massimo Tempo di Carico Compressore ${number}`),
      ]),
    },
    Status: {
      'Stato Contoller': 'Automatico',
      'Raw Status Controller': 4,
      'Sub-Stato Controller': 'Normale',
      'Codice Allarme': 0,
      Relè: { RL1: true, RL2: false, RL3: false, RL4: false },
      'Pressione di Linea': '7.2 Bar',
      'Tensione di Alimentazione': '400.0 V',
      'Numero Compressori Attivi': 1,
      'Primo Compressore Attivo': 1,
      'Secondo Compressore Attivo': 0,
      'Terzo Compressore Attivo': 0,
      'Quarto Compressore Attivo': 0,
      'Selezione Compressore Smart': {
        'Compressore 1': true,
        'Compressore 2': false,
        'Compressore 3': false,
        'Compressore 4': false,
      },
      PSTOP: '6.5 Bar',
      PSTART: '7.0 Bar',
      Flusso: '500 ltr/min',
    },
    Timer: Object.fromEntries(
      ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map(day => [
        day,
        {
          Range1: weeklyTimer(1),
          Range2: weeklyTimer(2),
          Range3: weeklyTimer(3),
          Range4: weeklyTimer(4),
        },
      ])
    ),
  }

  return {
    up: now.getTime(),
    Nome: 'PLC',
    System: systemData,
    Pressostato: Object.fromEntries(
      [1, 2, 3, 4].map(number => [`C${number}`, pressureSwitch(number)])
    ),
    Compressori: compressors,
    Essiccatori: {
      'Essiccatore 1 DMC24': dryerData(1, 'DMC24'),
      'Essiccatore 1 DMC50': dryerData(1, 'DMC50'),
      'Essiccatore 1 DMC50 Rev3': dryerData(1, 'DMC50 Rev3'),
      'Essiccatore 2 DMC24': dryerData(2, 'DMC24'),
      'Essiccatore 2 DMC50': dryerData(2, 'DMC50'),
      'Essiccatore 2 DMC50 Rev3': dryerData(2, 'DMC50 Rev3'),
    },
    Flussometro: flowMeterData,
    Contatore: meterData,
    Logik: logikData,
  }
}

function parseJsonEnvironment(env, name, fallback) {
  const value = env[name]
  return value === undefined ? fallback : JSON.parse(value)
}

export function createCentralinaHandler({
  deviceId,
  localBroker,
  configuration,
  data,
  schedulers,
}) {
  const requestPrefix = localBroker ? '' : `${deviceId}/`
  let currentConfiguration = configuration
  let lastClientId

  return async (topic, message, publish) => {
    if (!topic.startsWith(requestPrefix)) return

    const request = topic.slice(requestPrefix.length)
    if (
      request === 'RetriveConfiguration' ||
      request === 'RetriveData' ||
      request === 'RetriveScadenze'
    ) {
      const requestClientId = message.toString()
      if (requestClientId) lastClientId = requestClientId
      const clientId = requestClientId || lastClientId
      if (!clientId) throw new Error(`Missing clientId in ${topic} request`)

      const replyTopic = {
        RetriveConfiguration: `${clientId}/Configuration`,
        RetriveData: `${clientId}/DataPLC`,
        RetriveScadenze: `${clientId}/SendScadenze`,
      }[request]
      const payload = {
        RetriveConfiguration: currentConfiguration,
        RetriveData: typeof data === 'function' ? data() : data,
        RetriveScadenze: schedulers,
      }[request]
      await publish(replyTopic, JSON.stringify(payload))
      console.info(`[centralina] ${topic} -> ${replyTopic}`)
      return
    }

    if (request === 'SetConfiguration') {
      const updatedConfiguration = JSON.parse(message.toString())
      const clientId = updatedConfiguration.from ?? updatedConfiguration.From
      if (typeof clientId !== 'string' || clientId.length === 0) {
        throw new Error(`Missing from/From clientId in ${topic} request`)
      }

      delete updatedConfiguration.from
      delete updatedConfiguration.From
      currentConfiguration = updatedConfiguration

      const replyTopic = `${clientId}/Configuration`
      await publish(replyTopic, JSON.stringify(currentConfiguration))
      console.info(`[centralina] ${topic} -> ${replyTopic}`)
    }
  }
}

export function startCentralinaEmulator(env = process.env) {
  const brokerUrl = env.AIREDGE_MQTT_URL ?? 'mqtt://127.0.0.1:1883'
  const deviceId = env.AIREDGE_DEVICE_ID ?? 'emulator-1'
  const clientId = env.AIREDGE_MQTT_CLIENT_ID ?? 'centralina-v1-emulatore'
  const brokerHost = new URL(brokerUrl).hostname.replace(/^\[|\]$/g, '')
  const localBroker = isIP(brokerHost) !== 0
  const configuration = parseJsonEnvironment(
    env,
    'AIREDGE_CONFIG_JSON',
    createDefaultConfiguration(deviceId)
  )
  const data = parseJsonEnvironment(env, 'AIREDGE_DATA_JSON', createDefaultDeviceData)
  const schedulers = parseJsonEnvironment(env, 'AIREDGE_SCHEDULERS_JSON', [])

  if (!configuration || typeof configuration !== 'object') {
    throw new TypeError('AIREDGE_CONFIG_JSON must contain a JSON object')
  }
  if (!Array.isArray(schedulers)) {
    throw new TypeError('AIREDGE_SCHEDULERS_JSON must contain a JSON array')
  }
  configuration.Id = deviceId

  const client = mqtt.connect(brokerUrl, {
    clientId,
    username: env.AIREDGE_MQTT_USERNAME,
    password: env.AIREDGE_MQTT_PASSWORD,
  })
  const topics = ['RetriveConfiguration', 'SetConfiguration', 'RetriveData', 'RetriveScadenze'].map(
    topic => `${localBroker ? '' : `${deviceId}/`}${topic}`
  )
  const handleRequest = createCentralinaHandler({
    deviceId,
    localBroker,
    configuration,
    data,
    schedulers,
  })

  client.on('connect', () => {
    client.subscribe(topics, error => {
      if (error) {
        console.error('[centralina] MQTT subscription failed:', error.message)
        client.end()
        return
      }
      console.info(`[centralina] connected to ${brokerUrl}; listening on ${topics.join(', ')}`)
    })
  })
  client.on('message', (topic, message) => {
    void handleRequest(
      topic,
      message,
      (replyTopic, payload) =>
        new Promise((resolve, reject) => {
          client.publish(replyTopic, payload, error => {
            if (error) reject(error)
            else resolve()
          })
        })
    ).catch(error => {
      console.error(`[centralina] failed to handle ${topic}:`, error)
    })
  })
  client.on('error', error => {
    console.error('[centralina] MQTT connection error:', error.message)
  })

  const shutdown = () => {
    client.end(false, {}, () => process.exit(0))
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
  return client
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  startCentralinaEmulator()
}
