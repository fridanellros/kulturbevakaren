# Deploying to the server

The server runs the app with Docker Compose over HTTP on port 8082, reachable only from the home network. Images are built by `.github/workflows/deploy.yml` after every merge to `main` and published to GitHub Container Registry with two tags:

- `main`: always the latest version
- `sha-<commit>`: one fixed tag per version, e.g. `sha-1a2b3c4`

Updates are manual for now. Automatic updates with rollback are a later roadmap step.

## First install

1. Create a folder for the stack on the server and copy `deploy/compose.yaml` into it.
2. Start it (or let the systemd unit for the stack do it):

   ```sh
   docker compose up -d
   ```

3. Check it:

   ```sh
   curl http://localhost:8082/api/health
   # {"status":"ok","version":"1a2b3c4"}
   ```

## Update to the latest version

```sh
curl http://localhost:8082/api/health   # note the current version, in case you need to roll back
docker compose pull
docker compose up -d
curl http://localhost:8082/api/health   # should show the new version
docker compose ps                       # STATUS should become "healthy" within a minute
```

## Roll back

Pick the version to go back to (the one you noted, or one from the repo's Packages page on GitHub). In a file named `.env` next to `compose.yaml`:

```sh
IMAGE_TAG=sha-1a2b3c4
```

Then:

```sh
docker compose up -d
curl http://localhost:8082/api/health
```

To follow `main` again, remove the `IMAGE_TAG` line and update as above.

## Clean up old images

Every update leaves the previous image on disk. Remove unused ones now and then:

```sh
docker image prune
```
