# Deploying to the server

The server runs the app and its Postgres with Docker Compose. The app listens on port 8082; the server owner's nginx serves it over HTTPS with our own domain. A systemd timer runs the fetch job on Mondays and Thursdays at 04:00.

Images are built by `.github/workflows/deploy.yml` after every merge to `main` and published to GitHub Container Registry with two tags:

- `main`: always the latest version
- `sha-<commit>`: one fixed tag per version, e.g. `sha-1a2b3c4`

The server is not ours, so releases are always by hand: copy what changed with scp, pull the new image, check the health. Nothing updates by itself.

There are two procedures: the [first installation](#first-installation), done once, and an [update](#update-every-release) for every release after that.

## Files on the server

Everything lives in one folder, here `/opt/kulturbevakaren` (`docker compose ls` on the server shows where the stack is). Commands below are run in that folder unless they say "on the laptop".

| File                                                        | From                                                | Copied                       |
| ----------------------------------------------------------- | --------------------------------------------------- | ---------------------------- |
| `.env`                                                      | `deploy/.env` in the dev environment (never in git) | first time, and when changed |
| `compose.yaml`                                              | `deploy/compose.yaml` in the repo                   | first time, and when changed |
| `/etc/systemd/system/kulturbevakaren-fetch.{service,timer}` | `deploy/systemd/` in the repo                       | first time, and when changed |

Copy from the laptop's checkout of the repo (a terminal on the laptop, not the dev container). If the folder on the server is owned by root, copy to your home folder and move the files with `sudo mv`.

## What stays between releases

- **The database.** Its data is in the Docker volume `kulturbevakaren_db-data`, which `docker compose up`, `pull`, `restart` and `down` all keep. The app migrates it by itself when it starts. Only `docker compose down -v` (or `docker volume rm`) deletes it: never use `-v` on the server. See [Back up the database](#back-up-the-database).
- **`.env` and `compose.yaml`** stay in the folder until you copy new ones.
- **The timer** stays installed and enabled, also across reboots. Install it again only when a release changes `deploy/systemd/`.

## First installation

Done once. (It is also the way from the first, app-only version, which had no database.) Three places are involved: the **laptop** (a terminal there, not the dev container: it copies the files), the **server** (logged in with ssh: it runs them), and a **browser** (for Google and Claude's consoles). `<server>` below is the server's ssh name, `<you>` your user there, and `<BETTER_AUTH_URL>` the app's `https://` address.

### 1. Find the folder on the server

On the server:

```sh
docker compose ls
```

This lists the running stacks with the path to their `compose.yaml`. Use that folder; the steps below say `/opt/kulturbevakaren`. On a server without the app yet, create it: `sudo mkdir -p /opt/kulturbevakaren && sudo chown <you> /opt/kulturbevakaren`.

### 2. Create the Google sign-in client

In a browser:

1. Open https://console.cloud.google.com/auth/clients (the older page https://console.cloud.google.com/apis/credentials, under "OAuth 2.0 Client IDs", lists the same clients). In the menu: ☰ → "APIs & Services" or "Google Auth Platform" → "Clients" (older menu: "Credentials").
2. Check the project in the picker at the top left, next to the Google Cloud logo: the project of the dev client. An empty list usually means the wrong project.
3. Create a client for the server: "+ Create client" → application type "Web application", a name such as "Kulturbevakaren server". (Reusing the dev client also works, but then the dev container and the server share its secret.)
4. Under "Authorised redirect URIs", "+ Add URI": `<BETTER_AUTH_URL>/api/auth/callback/google`, exactly, with `https` and no `/` at the end. (On the dev client, keep `http://localhost:3000/api/auth/callback/google`.)
5. Save, and copy the client ID and secret into `deploy/.env` (next step). It can take a few minutes before Google uses a change.
6. While the app is in "Testing" mode (under "Audience" in the same menu), only its test users can sign in: add the Google accounts that should be allowed there too.

### 3. Fill in the settings on the laptop

In `deploy/.env` (copy `deploy/.env.example` if there is none). It is ignored by git and never committed:

- `POSTGRES_*` and `DATABASE_URL`: a database password of its own (`openssl rand -base64 24`, letters and digits only is easiest in a URL).
- `BETTER_AUTH_URL`: the app's `https://` address.
- `BETTER_AUTH_SECRET`: a new random secret for the server, not the dev one: run `openssl rand -base64 32` and paste the output. It signs the sign-in sessions; changing it later only signs everyone out.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: from step 2.
- `ALLOWED_EMAILS`: the Google accounts that may sign in, comma-separated.
- `ANTHROPIC_API_KEY`: a key of its own for the server, created in the Claude Console (https://platform.claude.com → API keys), with a monthly spend limit on its workspace. Without it the app runs without the language model.

### 4. Copy the files

On the laptop, in the repo folder, on `main` after `git pull`:

```sh
scp deploy/.env <you>@<server>:/opt/kulturbevakaren/.env
scp deploy/compose.yaml deploy/systemd/kulturbevakaren-fetch.service deploy/systemd/kulturbevakaren-fetch.timer <you>@<server>:/opt/kulturbevakaren/
```

If the folder is owned by root and scp is refused, copy to your home folder instead (`<you>@<server>:~/`) and move the files on the server: `sudo mv ~/.env ~/compose.yaml ~/kulturbevakaren-fetch.* /opt/kulturbevakaren/`.

### 5. Start the stack

On the server (or let the server's systemd unit for the stack do the `up`):

```sh
cd /opt/kulturbevakaren
chmod 600 .env                          # only its owner may read the secrets
docker compose pull                     # the app image and Postgres
docker compose up -d                    # starts the database and the app; the app migrates the database
docker compose ps                       # app and db should become "healthy" within a minute
curl http://localhost:8082/api/health
# {"status":"ok","version":"1a2b3c4","database":"ok","sources":{...},"signIn":"enabled","languageModel":"enabled"}
```

Check that `database` is `ok`, `signIn` and `languageModel` are `enabled`, and every source is `enabled`. If not, the answer says what is missing: see [Settings and missing secrets](#settings-and-missing-secrets). `docker compose logs app` shows why an app does not become healthy.

### 6. Fetch once by hand

On the server (about half a minute):

```sh
docker compose run --rm fetch-events
# {"status":"succeeded","inserted":279,"updated":0,"deleted":0,"sources":[...]}
```

`partial` means a source failed: its `error` is in the line. Until people are added, the job fetches for the default profile.

### 7. Install the timer

On the server, in the folder. If the folder is not `/opt/kulturbevakaren`, first change `WorkingDirectory` in `kulturbevakaren-fetch.service`.

```sh
sudo cp kulturbevakaren-fetch.service kulturbevakaren-fetch.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now kulturbevakaren-fetch.timer
systemctl list-timers 'kulturbevakaren*'          # NEXT should be the coming Monday or Thursday at 04:00
```

This is done once: the timer stays enabled, also across reboots.

### 8. Sign in

In a browser, open `<BETTER_AUTH_URL>` and sign in with an allowed Google account. If Google answers:

- `redirect_uri_mismatch`: the redirect URI in step 2 is missing or differs from `<BETTER_AUTH_URL>/api/auth/callback/google`.
- "Access blocked" or "app not verified": add the account as a test user (step 2.6).
- If Google lets you in but you land on the sign-in page again: the account is not in `ALLOWED_EMAILS`. Add it (case does not matter), copy `.env` again and run `docker compose up -d`.

Then add a person. Saving starts a fetch for them; the one-liners appear within a minute or two.

## Update (every release)

The database, the timer and the files already on the server stay. Only copy what the release changed.

1. **Read the pull requests since the last release** (the health check's `version` is the last one). Each says if it changes a setting, and the diff shows changes to `deploy/`.
2. **Copy what changed**, on the laptop, from the repo folder after `git pull`:
   - a new or changed setting: add it to `deploy/.env` first, then `scp deploy/.env <you>@<server>:/opt/kulturbevakaren/.env`
   - `deploy/compose.yaml`: `scp deploy/compose.yaml <you>@<server>:/opt/kulturbevakaren/`
   - `deploy/systemd/`: copy both files, then on the server `sudo cp` them to `/etc/systemd/system/` and `sudo systemctl daemon-reload` (as in step 7 of the first installation; `enable` is not needed again)
   - nothing changed in `deploy/`: copy nothing
3. **Start the new version**, on the server:

   ```sh
   cd /opt/kulturbevakaren
   curl http://localhost:8082/api/health   # note the current version, in case you need to roll back
   docker compose pull
   docker compose up -d                    # the app migrates the database as it starts
   docker compose ps                       # STATUS should become "healthy" within a minute
   curl http://localhost:8082/api/health   # should show the new version
   ```

If the new version misbehaves, [roll back](#roll-back).

## Settings and missing secrets

All settings are in `.env`; `deploy/.env.example` lists every one. When a new version needs a new setting, its pull request says so and adds it to `.env.example`. Add it to the server's `.env` before you update.

If `.env` is out of date:

- **A required setting is missing or wrong** (such as `DATABASE_URL`): the app does not start. `docker compose logs app` shows `Invalid configuration: DATABASE_URL is missing`, and the container never becomes healthy.
- **A source's setting is missing** (such as an API key): only that source is switched off. `/api/health` still answers 200 and lists it, for example `"tickster": "disabled: TICKSTER_API_KEY missing"`.
- **The language model's key** (`ANTHROPIC_API_KEY`) is missing: the app reads each person's free text without the model (each phrase between commas becomes an interest), and events get no one-liners. `/api/health` still answers 200 and says `"languageModel": "disabled: ANTHROPIC_API_KEY missing"`. Use a key of its own for the server, and a monthly spend limit on its workspace in the Claude Console.
- **Sign-in settings** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ALLOWED_EMAILS`) fail closed: if one is missing or wrong, the app runs but nobody can sign in, and `/api/health` says why, for example `"signIn": "disabled: GOOGLE_CLIENT_ID missing"`. Google only accepts `https` addresses, or `http://localhost`, and the OAuth client must list `<BETTER_AUTH_URL>/api/auth/callback/google` as a redirect URI; otherwise Google answers `redirect_uri_mismatch`.

To switch a source off without a new version, for example while it misbehaves, add its id to `.env` and restart:

```sh
DISABLED_SOURCES=visit-stockholm
docker compose up -d
```

## The fetch job

The timer is installed in the [first installation](#first-installation). To check its time expression:

```sh
systemd-analyze calendar 'Mon,Thu *-*-* 04:00:00 Europe/Stockholm'
```

Each run gathers events by search criteria (until people exist: every type, from today) from every enabled source, stores the ones that match, and deletes events that ended before today. Sources narrow their own queries where they can; the job filters the rest. A source that can (Fasching) reads only what is new or changed since its last successful run with the same search, and in full once its last full read is six days old: with the timer, Mondays are full reads and Thursdays only new. Only a full read removes events that are no longer listed. Each source's `mode` (`full` or `new`) is recorded in `fetch_runs.sources`. Each source runs on its own: if one is down, the others still run and its events from earlier stay. A temporary error (no answer, 5xx) gets one retry. The run is recorded as `succeeded`, `partial` (some sources failed) or `failed` (none worked); for `partial` and `failed` the job exits with code 1, so systemd shows it as failed. With `ANTHROPIC_API_KEY` set, it then writes a one-liner for each matched event that has none from its current text (at most 200 a run); the job's output counts them in `oneLiners`. Only one run happens at a time; a run that starts while another is going (for example the fetch button in the app) is skipped.

See how it went:

```sh
journalctl -u kulturbevakaren-fetch.service -n 20
docker compose exec db psql -U kulturbevakaren -c \
  "SELECT id, started_at, status, inserted, updated, deleted, error, sources FROM fetch_runs ORDER BY id DESC LIMIT 5"
```

Run it right away, outside the timer: press **Hämta evenemang nu** on the app's home page, which also shows the last run per source, or:

```sh
sudo systemctl start kulturbevakaren-fetch.service
```

## If the server cannot download the image

The server normally pulls the image from GitHub Container Registry. If that fails (the registry is down, or the server may not reach it), copy the image instead. On a machine that can download it and runs Docker (not the dev container), pick the version's tag and:

```sh
docker pull --platform linux/arm64 ghcr.io/fridanellros/kulturbevakaren:sha-1a2b3c4
docker save ghcr.io/fridanellros/kulturbevakaren:sha-1a2b3c4 | gzip > kulturbevakaren.tar.gz
scp kulturbevakaren.tar.gz <you>@<server>:/opt/kulturbevakaren/
```

On the server, load it, set `IMAGE_TAG=sha-1a2b3c4` in `.env`, and start it without pulling:

```sh
gunzip -c kulturbevakaren.tar.gz | docker load
docker compose up -d --pull never
curl http://localhost:8082/api/health
rm kulturbevakaren.tar.gz
```

## Roll back

Pick the version to go back to (the one you noted, or one from the repo's Packages page on GitHub). In `.env`:

```sh
IMAGE_TAG=sha-1a2b3c4
```

Then:

```sh
docker compose up -d
curl http://localhost:8082/api/health
```

To follow `main` again, remove the `IMAGE_TAG` line and update as above.

Migrations only go forward. Rolling back to a version older than a migration leaves the newer tables and columns in place; that is fine as long as migrations only add things, which is how we write them.

## Back up the database

Nothing backs it up by itself. Before a release with a migration, or now and then, save a copy on the server and keep it somewhere else too:

```sh
docker compose exec -T db pg_dump -U kulturbevakaren kulturbevakaren | gzip > backup-$(date +%F).sql.gz
```

Use the `POSTGRES_USER` and `POSTGRES_DB` from `.env` if they differ.

## Clean up old images

Every update leaves the previous image on disk. Remove unused ones now and then:

```sh
docker image prune
```

## Try the stack on the laptop

The same `compose.yaml` runs on the laptop (x86-64), but the image on GHCR is built for arm64 only, so build one locally first. In a terminal on the laptop (not in the dev container), from the repo folder:

```sh
docker build -t ghcr.io/fridanellros/kulturbevakaren:local .
cd deploy                                  # deploy/.env is already here
IMAGE_TAG=local docker compose up -d
curl http://localhost:8082/api/health
IMAGE_TAG=local docker compose run --rm fetch-events
IMAGE_TAG=local docker compose down        # add -v to delete the database too
```

This tests the Dockerfile, the compose file and the job, but not the Pi's architecture, systemd timer or network.
