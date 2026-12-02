# Good TypeScript Library Template

An opinionated production-ready TypeScript library template with automated builds, testing, and releases.

And believe me. **It is good.**

> [!IMPORTANT]
> Looking for a monorepo template tailored for multi-library development, with **nx** and same features as this template?  
> [Check out `good-typescript-libraries-template`!](https://github.com/neg4n/good-typescript-libraries-template)

<img width="380" src="https://github.com/user-attachments/assets/e3ecf54c-13c4-4baa-a253-d2861d4bf4e9" />

## Features

- 📦 **Dual Package Support** - Outputs CommonJS and ESM builds
- 🛡️ **Type Safety** - Extremely strict TypeScript configuration
- 🔐 **Always up-to-date deps** - [Renovate](https://github.com/renovatebot/renovate) bot for CVE-aware automatic dependency updates
- ✅ **Build Validation** - Uses `@arethetypeswrong/cli` to check package exports
- 🧪 **Automated Testing** - Vitest with coverage reporting
- 🎨 **Code Quality** - Biome linting and formatting with pre-commit hooks
- 🚀 **Automated Releases** - Semantic versioning with changelog generation
- ⚙️ **CI/CD Pipeline** - GitHub Actions for testing and publishing
- 🔧 **One-Click Setup** - Automated repository configuration with `init.sh` script
    - 🏛️ **Repository rulesets** - Branch protection with linear history and PR reviews
    - 🚷 **Feature cleanup** - Disable wikis, projects, squash/merge commits
    - 🔄 **Merge restrictions** - Rebase-only workflow at repository and ruleset levels
    - 👑 **Admin bypass** - Repository administrators can bypass protection rules
    - 🔍 **Actions verification** - Ensure GitHub Actions are enabled
    - 🗝️ **Secrets validation** - Check and guide setup of required secrets

## Tech Stack

- **TypeScript** - Strict configuration for type safety
- **Rollup** - Builds both CommonJS and ESM formats
- **Biome** - Fast linting and formatting
- **Vitest** - Testing with coverage reports
- **Husky** - Pre-commit hooks for code quality
- **Semantic Release** - Automated versioning and releases
- **pnpm** - Fast package management with Corepack
- **GitHub Actions** - CI/CD pipeline

## Setup

### 1. Use the template

Run this in your terminal _[GitHub CLI](https://cli.github.com) required_

```bash
gh repo create my-typescript-library --clone --template neg4n/good-typescript-library-template --private && cd my-typescript-library
```

> [!NOTE]
> Replace `my-typescript-library` with your new library name, you can also change the visiblity of the newly created repo by passing `--public` instead of `--private`! Read more about possible options in [GitHub CLI documentation](https://cli.github.com/manual/gh_repo_create)

#### Setup via GitHub web interface

If for some reason you can't run the mentioned commands in your terminal, click the "Use this template ▾" button below (or in the top right corner of the repository page)

<a href="https://github.com/new?template_name=good-typescript-library-template&template_owner=neg4n">
<img src="https://github.com/user-attachments/assets/784be0dd-530f-4135-b042-ab59dc9124a6" width="200" />
</a>


### 2. Minimal Setup

Run the initialization script to automatically configure your repository:

```bash
# One-command setup
./init.sh
```

This script will:
- 🔒 **Create repository rulesets** for branch protection (linear history, PR reviews)
- 🚫 **Disable unnecessary features** (wikis, projects, squash/merge commits)
- ⚙️ **Configure merge settings** (rebase-only workflow at repository and ruleset levels)
- 👤 **Grant admin bypass** permissions for repository administrators
- 🔧 **Verify GitHub Actions** and validate repository configuration
- 🔑 **Check required secrets** and provide setup instructions

### 3. Required Secrets

The script will guide you to set up these secrets if missing:

**NPM_TOKEN** (for publishing):
```bash
# Generate NPM token with OTP for enhanced security
pnpm token create --otp=<YOUR_OTP> --registry=https://registry.npmjs.org/

# Set the token as repository secret
gh secret set NPM_TOKEN --body "your-npm-token-here"
```

**ACTIONS_BRANCH_PROTECTION_BYPASS** (for automated releases):
```bash
# Create Personal Access Token with 'repo' permissions
# Visit: https://github.com/settings/personal-access-tokens/new

# Set the PAT as repository secret
gh secret set ACTIONS_BRANCH_PROTECTION_BYPASS --body "your-pat-token-here"
```

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Watch mode build |
| `pnpm build` | Production build |
| `pnpm build:check` | Build + package validation |
| `pnpm test` | Run tests |
| `pnpm test:watch` | Watch mode testing |
| `pnpm test:coverage` | Generate coverage report |
| `pnpm run emulate:centralina` | Run the MQTT centralina emulator |
| `pnpm run test:centralina` | Interactively test centralina topics from the CLI |
| `pnpm lint` | Check linting and formatting |
| `pnpm lint:fix` | Fix linting and formatting issues |
| `pnpm typecheck` | TypeScript type checking |
| `pnpm release` | Create release (CI only) |

## Emulatore centralina MQTT

Per eseguire test operativi senza Node-RED, avviare prima un broker MQTT e poi
l'emulatore:

```powershell
$env:AIREDGE_MQTT_URL = "mqtt://127.0.0.1:1883"
$env:AIREDGE_DEVICE_ID = "device-1"
$env:AIREDGE_MQTT_CLIENT_ID = "centralina-v1-emulatore"
pnpm run emulate:centralina
```

Il client della libreria deve collegarsi allo stesso broker con
`deviceId: "device-1"` e un proprio `mqttClientId`. L'emulatore risponde alle
richieste di configurazione, dati e scadenze sui topic previsti dal protocollo
AirEdge v1; invia dati PLC fittizi per compressori, essiccatori, pressostati,
flussometro, contatore e Logik, e conferma anche le modifiche di configurazione.
Con un broker raggiunto tramite indirizzo IP usa i topic locali senza prefisso,
mentre con un hostname usa il prefisso `deviceId/`, come fa la libreria.

Variabili facoltative: `AIREDGE_MQTT_USERNAME`,
`AIREDGE_MQTT_PASSWORD`, `AIREDGE_CONFIG_JSON`, `AIREDGE_DATA_JSON` e
`AIREDGE_SCHEDULERS_JSON` (payload JSON; le scadenze devono essere un array).
`AIREDGE_DATA_JSON` sostituisce i dati PLC fittizi predefiniti.

### Tester CLI

Con l'emulatore e il broker MQTT in esecuzione, avviare il client da terminale:

```powershell
$env:AIREDGE_MQTT_URL = "mqtt://127.0.0.1:1883"
$env:AIREDGE_DEVICE_ID = "device-1"
pnpm run test:centralina
```

Il prompt consente di richiedere individualmente `configuration`, `data` e
`schedulers`, oppure inviare una configurazione con
`set-config <file.json>`. `exit` chiude il client. Per una singola richiesta
senza prompt interattivo, usare `pnpm run test:centralina -- --request data`
(sono disponibili anche `configuration` e `schedulers`). Per l'elenco delle
opzioni: `pnpm run test:centralina -- --help`.

Il client CLI usa `AIREDGE_TEST_CLIENT_ID` (default `centralina-v1-cli`),
separato dall'ID dell'emulatore. Timeout e credenziali si configurano con
`AIREDGE_CLI_TIMEOUT_MS`, `AIREDGE_MQTT_USERNAME` e `AIREDGE_MQTT_PASSWORD`.

### Richieste manuali con AirEdge v1

`connect()` continua a recuperare la configurazione e ad avviare il polling dei
dati per impostazione predefinita. Per collegarsi senza polling automatico,
passare `startDataPolling: false`; i dati possono poi essere richiesti una
singola volta con `getDeviceData()`. Configurazione e scadenze possono essere
richieste singolarmente con `getDeviceConfiguration()` e `getScheduler()`.

```ts
await client.connect({ startDataPolling: false });
const data = await client.getDeviceData();
const schedulers = await client.getScheduler();
```

Il polling può essere avviato manualmente in seguito con `startDataPolling()`.

### Download di file e cartelle FTP

`AirEdgeFTPClient` permette di elencare una directory remota e scaricare file
su disco oppure direttamente su uno stream `Writable`. Per raccogliere un file
in memoria, ad esempio:

```ts
import { AirEdgeFTPClient } from "airedge-js";
import { Writable } from "node:stream";

const ftp = new AirEdgeFTPClient({
  host: "ftp.example.com",
  user: "username",
  password: "password",
});

await ftp.connect();
const chunks: Buffer[] = [];
const memoryStream = new Writable({
  write(chunk, _encoding, callback) {
    chunks.push(Buffer.from(chunk));
    callback();
  },
});
await ftp.downloadFile("Logs/data.txt", memoryStream);
const fileContent = Buffer.concat(chunks);

await ftp.downloadDirectory(
  "AirEdge/Sistemi/device-1/Logs",
  "./Logs",
);
ftp.disconnect();
```

`downloadDirectory()` usa il metodo `downloadToDir()` di `basic-ftp` per
scaricare file e sottocartelle mantenendo la struttura. In alternativa, passare
`ftpOptions` della configurazione come argomento al
costruttore, oppure usare `ftpHost`, `ftpUsername` e `ftpPassword` per comporre
le opzioni di connessione. I percorsi remoti vanno scelti in base alla
configurazione del server: il flow Node-RED genera directory per i log sotto
`AirEdge/Sistemi/{Id}/Logs` e `AirEdge/Sistemi/{Id}/Allarmi/...`, ma il nodo FTP
del flow carica i log e non implementa il download. Il nodo MQTT `ReadFile`
legge invece file da `CustomFiles/` sul filesystem locale di Node-RED, non dal
server FTP.

### FTP con AirEdge v1

`AirEdgeV1` apre la connessione FTP al primo uso, senza richiedere una
connessione MQTT. Se non si passano `ftpOptions`, usa la porta `2121` del flow
Node-RED; `ftpPort` permette di sostituirla. `getAlarmData()` e `getLogData()` leggono e interpretano i
record JSON direttamente in memoria; l'indice predefinito `0` seleziona il file
più recente (`data0.txt`). È possibile specificare un altro indice per i file
precedenti:

```ts
const alarm = await client.getAlarmData("C1 XS");
const previousAlarm = await client.getAlarmData("C1 XS", 1);
const latestLog = await client.getLogData();

await client.downloadAlarms("./download/Allarmi");
await client.downloadLogs("./download/Logs");
client.disconnectFTP();
```

Le directory remote utilizzate sono
`./AirEdge/Sistemi/{deviceId}/Allarmi/{nome-dispositivo}/data{indice}.txt` e
`./AirEdge/Sistemi/{deviceId}/Logs/data{indice}.txt`. Per altri file o stream è
disponibile `downloadFTPFile(remotePath, destination)`; per una directory FTP
generica, `downloadFTPDirectory(remoteDirectory, localDirectory)`.

## Renovate

`renovate.json5` already turns onboarding off, so Renovate will start opening update PRs as soon as the GitHub App is installed. Enable it like this:

1. Visit https://github.com/apps/renovate and click **Install**.
2. Choose your personal account or organization, then pick **All repos** or **Only select repos** (include this one).
3. Approve the requested permissions to finish installation. Renovate will run shortly after and open PRs based on `renovate.json5`.

Notes:
- Want to stop it? Uninstall the app or set `"enabled": false` in `renovate.json5`.
- Need custom rules (schedules, groups, automerge)? Extend `renovate.json5` - no extra onboarding PR is required.

## FAQ

#### How do I modify the merging methods?

`good-typescript-library-template` sets **rebase-only** at both repository and main branch levels. Here's how to modify this:

##### **Current Setup**
- **Repository**: Rebase merging only (squash/merge disabled)
- **Main branch ruleset**: Requires rebase merging

##### **To Change Merge Methods**

**For repository-wide changes:**
- **Settings > General > Pull Requests** - toggle merge methods

**For branch-specific changes:**
- **Settings > Rules** - edit the main branch ruleset's "Require merge type"

##### **Precedence Rules**
1. Repository settings define what's **available**
2. Rulesets add **restrictions** on top  
3. **Most restrictive wins** - if repository disallows a method but ruleset requires it, merging is **blocked**

##### **Common Modifications**
- **Allow all methods**: Enable squash/merge in repo settings + remove "Require merge type" from ruleset
- **Squash-only**: Change repo settings to squash-only OR keep current repo settings + change ruleset to require squash
- **Different rules per branch**: Create additional rulesets for other branch patterns

> [!TIP]
> Since `good-typescript-library-template` is rebase-only, you must enable other methods in repository settings before rulesets can use them.

#### How to solve pnpm lockfile error on my CI/CD?

If you're seeing this error in your CI/CD (GitHub Actions) pipeline:

```
[...]

ERR_PNPM_OUTDATED_LOCKFILE  Cannot install with "frozen-lockfile" because pnpm-lock.yaml is not up to date with <ROOT>/package.json

[...]
```

##### **Why This Happens**
This template uses `--frozen-lockfile` flag to ensure consistent installations in CI/CD. The error occurs when your `package.json` has been modified but the `pnpm-lock.yaml` hasn't been updated to match.

##### **Solution**
Run the following command locally:
```bash
pnpm install
```

This will:
1. Update your `pnpm-lock.yaml` to match your `package.json`
2. Install any new dependencies
3. Resolve version conflicts

Then commit the updated lockfile:
```bash
git add pnpm-lock.yaml
git commit -m "chore: update pnpm lockfile"
```

> [!TIP]
> This is expected behavior and ensures your CI/CD uses the exact same dependency versions as your local environment.

#### Why Linear History?

Linear history provides several benefits for library releases:

- **Clean commit history** - Easy to track changes and debug issues
- **Simplified releases** - Semantic release works better with linear commits
- **Clear changelog** - Each commit represents a complete change
- **Better debugging** - `git bisect` works more effectively
- **Consistent workflow** - Forces proper PR review process

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development workflow, commit conventions, and contribution guidelines.

## License

The MIT License
