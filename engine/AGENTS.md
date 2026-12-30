# Agent guidelines

The paths and commands here start in the main folder, one above this one. Links start in this folder.

A GitHub App that reviews PRs. [The guide](docs/guide.md) says what it does for people, and [How it works](docs/how-it-works.md) what happens after a push.

## Commands

```sh
pnpm -C engine install                 # first
pnpm check                             # everything that CI checks, except the Docker image
pnpm -C engine vitest --project server  # one part: server, cloudflare, review, units or dashboard
pnpm format                            # fix the formatting
pnpm dev                               # the dashboard's pages, without the server
actionlint                             # after a change to a workflow
```

Ask before you run `pnpm run deploy` or `pnpm run setup`. The first changes the live app. The second creates another one and gives its key to the workflow, so reviews by the live app stop.

## Where things are

`engine/` is the reviewer itself. It and the workflows are the same for every organization, and an update replaces them. The rest belongs to this one.

| Folder                       | What it has                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| `engine/src/server/`         | The server: it hears from GitHub, starts runs and answers the dashboard               |
| `engine/src/dashboard/`      | The pages, in React                                                                   |
| `engine/src/review/`         | The scripts of a run, and the instructions that Claude follows                        |
| `engine/src/settings/`       | What the server, the reviews and the dashboard share: settings, roles and paths       |
| `engine/src/metrics-report/` | Makes `METRICS.md`                                                                    |
| `engine/src/setup/`          | Creates the app on GitHub and writes its secrets to a file                            |
| `engine/src/sync/`           | Brings a version of the engine to a home repository, as a PR                          |
| `engine/actions/`            | The steps of a run that create the read token and read the PR                         |
| `engine/docs/`               | The docs, for everyone who uses or runs the reviewer                                  |
| `engine/test/`               | The tests, see [Tests](.agents/docs/testing.md)                                       |
| `wrangler.jsonc`             | The server's name and address on Cloudflare                                           |
| `memory/`                    | What the reviewer learned. The reviewer and people change it, not a PR about the code |
| `metrics/`                   | A file for each run, which only the reviewer writes. The same goes for `METRICS.md`   |

## What breaks easily

Before a change, or a review of one, also read "Decided" and its part in [Easy to get wrong](.agents/docs/easy-to-get-wrong.md).

- **Nothing in `engine/` names this organization**, its people, its repositories or its addresses. It reads all of that from the folder it runs in, such as `app.json`.
- **A merge changes the reviews at once, and the server only after a deploy.** Workflows and `engine/src/review/` run from `main`. So the old server has to work with the new workflow: merge a new workflow input before you deploy the server that sends it, and don't make it required.
- **A review only sees the files that its workflow lists.** In `review.yml`, that's `Pack files`, and the `sparse-checkout` under `get-engine` for a home without the code. In `review-fork.yml`, it's both lists under `sparse-checkout`, one for the home and one for the code. Those for forks leave out `engine/src/settings/`. The job that tries the tests of a fork gets even less: `engine/src/review/actions.ts`, `engine/src/review/fork/`, `get-submodules.sh` and the steps that prepare the repository. When a script needs another file, or imports one, add it to both lists of that workflow. Keep the memory of other repositories out, because Claude reads code there that other people wrote.
- **A job that runs code from a fork has no secrets**, and can't read this repository or its cache. Keep it that way. The one that runs code from other PRs can't read this repository either.
- **The server runs on Node and on Cloudflare**, from `node.ts` and `cloudflare.ts` in `engine/src/server/`. Everything else in that folder has to work on both.
- **Facts about one app stay in `app.json`**, such as its name, address and admins. Read them from there. The tests use an app that doesn't exist.
- **The server decides who can do what**, with `can` in `engine/src/settings/roles.ts`. Hiding a button isn't enough. When you change who can do something, also change the sentences about it in `engine/docs/` and the dashboard.
- **`engine/src/setup/` and [the setup page](docs/set-up.md) say the same** about permissions, events and secrets. Change both.

## Code

- Node runs the TypeScript in `engine/src/`, except the dashboard, without a build, so imports end in `.ts`, and there are no enums or parameter properties.
- Use the words of [the glossary](GLOSSARY.md), in names too. Add a new word there first.
- Start the name of a function with a verb. Let names explain the code: there are no comments, except the three that split a test.
- A parameter has no default value. A property that a function takes out of an object may have one.

## PRs

- One change for each PR, with at most 500 changed lines of code. The reviewer rejects a bigger one. Tests, docs and deleted files don't count.
- Write the title like the ones in `git log`, such as `feat: record who started a run`.
- Say what changes for people, in plain words. End with "Tried": what you ran and saw, and what you didn't try.
