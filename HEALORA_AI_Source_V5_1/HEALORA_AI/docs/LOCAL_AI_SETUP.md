# HEALORA AI – Local-only AI setup (no API purchase)

This development setup uses **Ollama** for chat and embeddings. No paid gateway is required.

## Install and start

1. Install Ollama from its official distribution, subject to its terms.
2. Run `ollama pull qwen2.5:3b` and `ollama pull nomic-embed-text`. Verify the selected models' individual licenses before redistribution.
3. Run `ollama list` and verify both names exist.
4. For a Backend running **outside Docker**, use `AI_PROVIDER=ollama` and `OLLAMA_URL=http://127.0.0.1:11434` in `back_end/.env`.
5. For Docker Desktop on Windows/macOS, use `OLLAMA_URL_DOCKER=http://host.docker.internal:11434` in the root `.env` and allow Ollama to listen on an interface reachable from containers (e.g. configure `OLLAMA_HOST=0.0.0.0:11434`, restart Ollama). **Do not expose port 11434 publicly; restrict access with your OS firewall.**
6. On Linux, Compose includes `host.docker.internal:host-gateway`; verify connectivity from the Backend container.
7. Set strong credentials in `.env` and `back_end/.env`. Never commit these files.
8. `docker compose config` to validate interpolation; `docker compose up -d --build` to start containers.
9. Check local Ollama with `curl http://127.0.0.1:11434/api/tags` and test a real chat through the web UI.

## Notes

- Docker images may take disk space and network bandwidth but do not require subscription payments.
- Production payment must **not** be enabled for a student demo; use PayPal Sandbox.
- `docker compose config` is a configuration check, not a runtime integration test.
- Medical information is AI-generated, not medical diagnosis.
- Phase 1 fixes do not establish verified RAG citations, reliable emergency triage, or medically validated behavior.
