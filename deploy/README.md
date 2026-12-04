# Deploying 1kassa

Production runs on one small server with Docker, behind its nginx, at https://1kassa.uz.

| What | Where |
| --- | --- |
| App | container `1kassa`, `127.0.0.1:3200` |
| Database | container `1kassa-db` (PostgreSQL 18), volume `1kassa_pgdata` |
| Files and secrets | `/opt/apps/1kassa` (`.env` is made on the server) |
| Backups | `/opt/backups/1kassa`, nightly and before each deploy |

## How a change ships

Pull requests run `ci.yml` (migrations, lint, type check, build). A push to `main` runs the same checks, builds the
image on GitHub, pushes it to `ghcr.io/ibroheemov/1kassa` and asks the server to run it. If the new version does not
become healthy, the previous image is started again; database migrations are not undone.

## First-time setup

```bash
deploy/server-setup.sh root@<server>
deploy/setup-github.sh root@<server> <server-address>
```

Point the `1kassa.uz` and `www.1kassa.uz` A records at the server, then:

```bash
deploy/enable-https.sh root@<server>
```

Sign-in only works over HTTPS: the session cookie is marked secure.

## On the server

```bash
cd /opt/apps/1kassa
docker compose --env-file .env --env-file .image.env logs -f app
docker exec -it 1kassa npx tsx scripts/create-platform-admin.ts --login <login> --name "<name>"
docker exec -it 1kassa npx tsx scripts/create-store.ts --name "<store>" --owner-name "<owner>" --owner-phone "+998 ..."
```

To restart after editing `.env`, run `./deploy.sh "$(cat .current-tag)"`.

To turn on the card payment listener, add `COMPOSE_PROFILES=card-listener`, `TELEGRAM_API_ID`,
`TELEGRAM_API_HASH` and `TELEGRAM_SESSION` to `.env`. Use a session that no other server is using.

Restore a backup into an empty database with
`gunzip -c <file> | docker exec -i 1kassa-db psql -U kassa -d kassa`.
Backups are on the same disk as the database, so copy them elsewhere too.
