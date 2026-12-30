# Deploying to the server

The server runs the app and its Postgres with Docker Compose, over HTTP on port 8082, reachable only from the home network. A systemd timer runs the fetch job on Mondays and Thursdays at 04:00.

Images are built by `.github/workflows/deploy.yml` after every merge to `main` and published to GitHub Container Registry with two tags:

- `main`: always the latest version
- `sha-<commit>`: one fixed tag per version, e.g. `sha-1a2b3c4`

The app container migrates the database by itself when it starts. The server is not ours, so releases are always by hand: copy what changed with scp, pull the new image, check the health. Nothing updates by itself.

## Files on the server

Everything lives in one folder, here `/opt/kulturbevakaren` (change the systemd unit if you use another):

| File                                                        | From                                                |
| ----------------------------------------------------------- | --------------------------------------------------- |
| `compose.yaml`                                              | `deploy/compose.yaml` in the repo                   |
| `.env`                                                      | `deploy/.env` in the dev environment (never in git) |
| `/etc/systemd/system/kulturbevakaren-fetch.{service,timer}` | `deploy/systemd/` in the repo                       |

`.env` holds the database password and other secrets. The template with every setting is `deploy/.env.example`. Copy the real file from the laptop's checkout of the repo and make it readable only by its owner:

```sh
# on the laptop, from the repo folder
scp deploy/.env <you>@<server>:/opt/kulturbevakaren/.env
# on the server
chmod 600 /opt/kulturbevakaren/.env
```

## First install, or upgrade from the app-only stack

1. Copy `compose.yaml` and `.env` into the folder as above.
2. Start the stack (or let your systemd unit for the stack do it):

   ```sh
   docker compose pull
   docker compose up -d
   ```

3. Check it. `database` must be `ok`:

   ```sh
   curl http://localhost:8082/api/health
   # {"status":"ok","version":"1a2b3c4","database":"ok","sources":{"visit-stockholm":"enabled"}}
   docker compose ps   # app and db should become "healthy"
   ```

4. Run the fetch job once by hand:

   ```sh
   docker compose run --rm fetch-events
   # {"status":"succeeded","inserted":279,"updated":0,"deleted":0,"sources":[...]}
   ```

## Settings and missing secrets

All settings are in `.env`; `deploy/.env.example` lists every one. When a new version needs a new setting, its pull request says so and adds it to `.env.example`. Add it to the server's `.env` before you update.

If `.env` is out of date:

- **A required setting is missing or wrong** (such as `DATABASE_URL`): the app does not start. `docker compose logs app` shows `Invalid configuration: DATABASE_URL is missing`, and the container never becomes healthy.
- **A source's setting is missing** (such as an API key): only that source is switched off. `/api/health` still answers 200 and lists it, for example `"tickster": "disabled: TICKSTER_API_KEY missing"`.
- **The language model's key** (`ANTHROPIC_API_KEY`) is missing: the app reads each person's free text without the model (each phrase between commas becomes an interest), and events get no one-liners. `/api/health` still answers 200 and says `"languageModel": "disabled: ANTHROPIC_API_KEY missing"`. Use a key of its own for the server, and a monthly spend limit on its workspace in the Claude Console.
- **Sign-in settings** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `ALLOWED_EMAILS`) fail closed: if one is missing or wrong, the app runs but nobody can sign in, and `/api/health` says why, for example `"signIn": "disabled: GOOGLE_CLIENT_ID missing"`. Google only accepts `https` addresses, or `http://localhost`, so sign-in on the server waits for HTTPS (step 10). Then add `<BETTER_AUTH_URL>/api/auth/callback/google` as a redirect URI on the OAuth client in Google Cloud Console.

To switch a source off without a new version, for example while it misbehaves, add its id to `.env` and restart:

```sh
DISABLED_SOURCES=visit-stockholm
docker compose up -d
```

## The fetch job

Install the timer once:

```sh
sudo cp kulturbevakaren-fetch.service kulturbevakaren-fetch.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now kulturbevakaren-fetch.timer
systemctl list-timers 'kulturbevakaren*'                       # shows the next run
systemd-analyze calendar 'Mon,Thu *-*-* 04:00:00 Europe/Stockholm'    # checks the time expression
```

When a new release changes the timer, copy it again and run `sudo systemctl daemon-reload`.

Each run gathers events by search criteria (until people exist: every type, from today) from every enabled source, stores the ones that match, and deletes events that ended before today. Sources narrow their own queries where they can; the job filters the rest. A source that can (Fasching) reads only what is new or changed since its last successful run with the same search, and in full once its last full read is six days old: with the timer, Mondays are full reads and Thursdays only new. Only a full read removes events that are no longer listed. Each source's `mode` (`full` or `new`) is recorded in `fetch_runs.sources`. Each source runs on its own: if one is down, the others still run and its events from earlier stay. A temporary error (no answer, 5xx) gets one retry. The run is recorded as `succeeded`, `partial` (some sources failed) or `failed` (none worked); for `partial` and `failed` the job exits with code 1, so systemd shows it as failed. Only one run happens at a time; a run that starts while another is going (for example the fetch button in the app) is skipped.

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

## Update to the latest version (a release)

1. Read the pull requests since the last release. Copy what they changed to the server, from the laptop's checkout of the repo:
   - a new or changed setting: add it to `deploy/.env` first, then `scp deploy/.env <you>@<server>:/opt/kulturbevakaren/.env`
   - `deploy/compose.yaml`: `scp deploy/compose.yaml <you>@<server>:/opt/kulturbevakaren/compose.yaml`
   - `deploy/systemd/`: see [The fetch job](#the-fetch-job)
2. On the server:

```sh
curl http://localhost:8082/api/health   # note the current version, in case you need to roll back
docker compose pull
docker compose up -d
curl http://localhost:8082/api/health   # should show the new version
docker compose ps                       # STATUS should become "healthy" within a minute
```

### If the server cannot download the image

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
