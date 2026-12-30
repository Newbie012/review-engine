# How it works

1. GitHub tells the server in `engine/src/server/` about new PRs, labels, pushes and comments, or [the server asks for them with polling](set-up.md#when-github-cant-reach-the-server).
2. The server checks who asked, and starts the `Review` workflow in this repository.
3. The workflow checks who added the label, runs Claude with [instructions.md](../src/review/instructions.md), and posts the result to the PR.

Claude continues the same session for each review of a PR, so it still knows what it said before. When that session can't go on, the same run starts a new one. After a merge, the workflow runs once more, to learn from the PR. When the memory changed in the meantime, for example because two PRs were merged at once, it learns again from the newest one, in a new session. PRs from forks have neither.

## What it checks

It checks two things: the repository's own guidelines, and whether the code is right. It tries to prove a bug before it reports it, usually with a test. [Get a repository ready](prepare.md) so that it can run them.

## Which PRs start by themselves

- With `reviewEveryPull`, every PR that isn't a draft or from a fork, also those of bots.
- Without it, only the PRs of people who opted in. An approval opts someone in, and they or an admin can change that. It counts in every repository where they are a developer or more. So for a trial with a few people, leave `reviewEveryPull` off and approve only them.

On any other PR, an admin or a developer adds the label, tags the app or presses `Review`, which adds the label. A developer is an approved person with that [role](guide.md#who-can-do-what) or a higher one, which follows from write access unless an admin chose another.

## PRs from forks

Someone from outside wrote that code, so a push never starts a review. Add the label, tag the app or press `Review` in the dashboard, and the PR gets one review. The label is then taken off, so later pushes aren't reviewed until you ask again.

When an admin or a developer opens a PR from their own fork, the first review starts by itself if they opted in or the repository has `reviewEveryPull`.

The review runs on three machines. The first one reads the PR and writes tests, but can't run anything. The second one runs those tests without any secrets, and has no access to this repository or its cache. The third one reads what the tests printed and finishes the review.

## How access is checked

You sign in to the dashboard with GitHub, and only admins and the people they approved get in. `approved` in `settings.json` has these people, and the roles that an admin chose for them. The browser keeps what the dashboard showed last, for a faster start, and deletes it after you sign out.

The server checks approval and access on every request, so taking one away works at the next click. The same goes for tags and replies on GitHub, for the buttons in the main comment, and for a label that someone added by hand. A PR that the reviewer labeled itself, because it started by itself or after a tag or a click on `Review`, keeps its reviews until someone takes the label off or it pauses.

After someone loses access, the dashboard can still show them what it showed last for a few seconds, until the new data arrives.

## What it saves, and where

- What people save in the dashboard becomes a commit in this repository.
- `metrics/` has a file for each run, and `METRICS.md` is made from them once a day, or when you run the `Metrics` workflow. `engine` in such a file is the version that ran: the hash that `git rev-parse <commit>:engine` prints for it. A change to a workflow alone, such as its prompt or its Claude action, doesn't change that hash.
- The log says who signed in, changed something, started a review or was refused. On Node it goes to the output of the process. Cloudflare keeps it for up to 7 days.
