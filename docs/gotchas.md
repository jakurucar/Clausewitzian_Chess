# Gotchas — Clausewitzian Chess Dev

## MongoDB / Docker

**Check before starting:** MongoDB may already be running (e.g. from a prior session). Always verify first:

```bash
# Check if mongo7 container is already running
docker ps --filter name=mongo7 --format "{{.Status}}"
# If output starts with "Up", skip docker start.

# Or check port directly:
# netstat -an | grep 27017
```

Only run `docker start mongo7` if the container is not already running. Running it against an already-running container is harmless but noisy.
