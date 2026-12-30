# Review engine

A GitHub App that reviews PRs. It looks for real bugs, tries to prove each one, and gives the PR a score. This is its code, for any organization.

## Read the score

|                                                                                                                                                                                                                                  | Score  | What it means                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="engine/src/dashboard/public/rings/5-dark.svg"><img src="engine/src/dashboard/public/rings/5-light.svg" width="200" alt="Good to merge · Score 5 of 5"></picture>   | 5 or 4 | Good to go, with nitpicks at most           |
| <picture><source media="(prefers-color-scheme: dark)" srcset="engine/src/dashboard/public/rings/3-dark.svg"><img src="engine/src/dashboard/public/rings/3-light.svg" width="200" alt="Needs a fix · Score 3 of 5"></picture>     | 3 or 2 | It found something to fix first             |
| <picture><source media="(prefers-color-scheme: dark)" srcset="engine/src/dashboard/public/rings/1-dark.svg"><img src="engine/src/dashboard/public/rings/1-light.svg" width="200" alt="Needs a rethink · Score 1 of 5"></picture> | 1      | The PR is too big, or its approach is wrong |

Do you disagree, or have a question? Reply to the finding, or tag the app.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="engine/docs/pictures/architecture-dark.svg">
  <img src="engine/docs/pictures/architecture-light.svg" alt="The architecture. A PR on GitHub sends a webhook to the server in server/, which also answers the dashboard and commits what people save. The server checks the signature and who asked, and starts review.yml in the home repository with workflow_dispatch. The job start picks what to do, and packs the settings and memory. Then either review runs, where Claude reads the code and runs tests, with read access only and no app keys, or fork, which reads memory/ itself and runs the tests without secrets. The job send puts the main comment, the findings and the status on the PR, and saves metrics/ and, after a merge, memory/.">
</picture>

## More

- [Guide](engine/docs/guide.md): start a review, settings, memory, and who can do what
- [How it works](engine/docs/how-it-works.md): forks, access, and what it saves
- [Get a repository ready for tests](engine/docs/prepare.md)
- [Set it up](engine/docs/set-up.md) for an organization
- [Work on the code](engine/AGENTS.md), and [the words we use](engine/GLOSSARY.md)

## This repository

`engine/` is the reviewer itself. The files around it are the start of a home: the repository where an organization keeps its settings, its memory and its metrics, and where the reviews run. `app.json` has an app that doesn't exist. Keep a home private when it reviews a private repository.

## License

[MIT](LICENSE)
