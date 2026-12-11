# CLAUDE.md

Read [AGENTS.md](./AGENTS.md) — it holds this project's directory structure, commands, conventions, and off-limits paths. Follow it for all work in this repository.

## Rule: one folder for this website

All website files live in `/home/khuchinque/project/website-pinsin`. Never create, edit, build or run website files directly in `/home/khuchinque/project` (system files such as `/etc/systemd`, `/etc/nginx`, cron/timer units, and Hermes's own configuration are the only exceptions; their locations are documented in `docs/`).
