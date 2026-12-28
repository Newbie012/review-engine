# Review engine

A GitHub App that reviews PRs with Claude. This is its code, for any organization.

- [What it does](engine/docs/guide.md)
- [How it works](engine/docs/how-it-works.md)
- [Set it up](engine/docs/set-up.md) for an organization

`engine/` is the reviewer itself. The files around it are the start of a home: the repository where an organization keeps its settings, its memory and its metrics, and where the reviews run. `app.json` has an app that doesn't exist. Keep a home private when it reviews a private repository.
