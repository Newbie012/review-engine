# Easy to get wrong

What earlier PRs taught about this code. Before a change, or a review of one, read "Decided" and the part about it. The paths here start in `engine/src/`, except `docs/`, `test/`, `.agents/`, `actions/`, `AGENTS.md` and `GLOSSARY.md`, which are in `engine/`. `context/` exists only in a run.

## Decided

These look like mistakes, but are on purpose:

- A PR from a fork gets its first review by itself when its author is an admin or a developer, and either opted in or the repository reviews every PR. Later pushes to a fork need someone to ask, unless the author is a guest.
- Nothing is learned from a merged PR from a fork.
- When someone who can't start reviews added the label, the button gives one review, and later pushes wait for the button too.
- A PR that the reviewer labeled itself after a tag, a click on `Review` or by itself, keeps its reviews when that person loses access later. It ends when someone takes the label off or it pauses.
- Someone who can edit the memory of a repository sees all of it, also a rule that names a repository they can't open.
- A repository that only the text of a memory names may be shown without its owner, also when another one has the same name.
- With `rings`, a 3 and a 4 are both yellow.

## Features and guests

- A feature that isn't in `app.json` must leave no trace: no field in an answer of the API, no route, no text in the dashboard or the guide, no other log line, and no change to `settings.json`. Try it with what was saved while it was on. Only `docs/features.md` describes features.
- The server saves a place in `guest-reviews.json` before it starts a review of a guest, and GitHub refuses the save when another one came in between. That's what keeps the limits when many PRs open at once. Without a place, nothing may start for a guest.
- The place covers every push of the next two minutes, because the run waits that long before it reads the PR. So `QUIET_TIME` in `server/guest-reviews.ts` and `QUIET_SECONDS` in `review.yml` belong together.
- `review/start.ts` takes a run for a guest's own when the author started it. Whether the PR can get a review is checked after the wait, because that can change in the meantime. If it has the label by then, the rules of the label count: with polling, this can be the only run for both. A label that a guest adds must start nothing, or it gets around the limits.

## Homes and versions

- There are two kinds of home: one with a copy of the engine, and one that calls the workflows of another repository. Check each change to a workflow, a script or a doc for both.
- A `schedule` in a called workflow starts nothing in the home. When a workflow gets a new trigger, input or secret, also change the example and the text in `docs/set-up.md` for a home without the code.
- `sync/` must not lose or mix up work in a home. Try an edit on the main branch and in the open PR, with a leftover `update-reviewer` branch, and let each step fail and run it again. Try a file `müller.ts` too: without `-z`, git writes such names as codes.
- `docs/set-up.md` has the steps of `pnpm run setup` by hand, so compare both when either changes. Try setup in a copy with a made-up `gh` and `fetch`: let each step fail and run it again.
- `settings/paths.ts` has the paths of the data, but the workflows, the text that tells Claude where its memory is, and the import in the file that starts the server on Cloudflare spell them out. When a path changes, check all of these.

## Workflows and runs

- The tests don't run the workflow files or `actions/`. After a change there, follow each input and output through `review.yml`, `review-fork.yml`, `create-token` and `read-pull`, and run changed shell or `jq` lines on `context/`.
- The job `review` runs the PR's code, so it never gets the app's private key. The job `start` gives it a token that can only read, and the key of the PR's saved sessions. It encrypts both, because GitHub drops an output that holds a secret. The token works for one hour. To repeat a run after that, use "Re-run all jobs", because "Re-run failed jobs" keeps the old token.
- `actions/create-token/` finds private submodules with a token for all repositories of the owner, and gives away only one for the submodules of the default branch. Otherwise a PR could name any private repository in `.gitmodules` and read it in its review. Try a submodule in a submodule, one that can't be read next to one that can, and one that `.gitmodules` leaves out.
- `metrics.yml` commits and pulls in the home's own checkout, so a step that changes or replaces tracked files can stop the push. After a change to its steps, run them in a throwaway git repository with the same engine copy, an older one and none, and once with a new commit on the remote.
- `shell: bash` in a workflow or in `.github/prepare-review/` stops at the first command that fails, also inside `{ … } &`, and without `context/prepared.txt` a review keeps waiting. Run such a step with `bash --noprofile --norc -eo pipefail` and let each command fail in turn.
- A job that runs code from a fork must not reach or read anything of the home. Look at the cache, which holds earlier sessions, artifacts and tokens too.
- Outside forks, Claude has Bash, so a file left out of the checkout isn't out of reach. When a change should hide something, also try `git show HEAD:<file>`, and look at what each token can read.
- The server sends a tag as `reply` when the PR has the label, and adds the label when it doesn't. `review/start.ts` finds out if the PR is from a fork. Try each trigger (`review`, `again`, `reply`, `learn`) with and without the label and an earlier review, and from a fork.
- `review/start.ts` also looks at who added the label, and a run that it skips says nothing on the PR. Try a label from each kind of person, and after they lost access.
- A run has several jobs. What the first job reads can be older than what a later job reads. Try a comment or a push between two jobs.
- A run resumes the PR's last session from the cache, and no test covers this. Every run can read the whole cache, so each PR's sessions are encrypted with a key of their own, made from the app's private key. With a new private key, the next review starts a new session. When the session returns nothing, the step `new-session` repeats the same inputs without `--resume`. When a run is repeated or needs newer data, check in `review.yml` what Claude still has from before.
- The job `review` has no access to the home, because the home holds data of other repositories. The job `start` hands it only the files that this review needs, in `Pack files`. A new file that Claude or a script in `review` reads has to be added there.
- `review.yml` writes `://` as `:\/\/` in the result, because GitHub can take an address for a secret, and then drops the whole result.
- `review.yml` gets Claude Code from the action, and `review-fork.yml` from npm. Keep both on the same version.
- `review/instructions.md` is behaviour too. Look for sentences that disagree on one case, or leave out a role.
- `review/file-patterns.ts` reads the patterns of `.gitignore` and `.gitattributes` itself. After a change, compare it with `git check-ignore --no-index` and `git check-attr`. `!` in lists and `[[:alpha:]]` may differ.

## Who can do what

- The README, `docs/` and the texts in `dashboard/components/` say who can start a review and when. Compare them with `server/is-allowed.ts`, `server/trigger.ts` and `review/start.ts` when one changes, for each kind of PR and author.
- A role follows from access on GitHub, unless an admin chose one in `settings.json`, for every repository or for one. So "write access" alone is wrong in a doc or a check. Try a role above and below the access, and no access, on the dashboard, the button, labels, tags, replies and opt-in.
- When a job or Claude gets more or less access, check every sentence about it, for forks too, and in unchanged files, such as the `description` in `actions/*/action.yml`.
- An approval belongs to a GitHub account, so its `id` decides and the saved `login` can be old. Try a renamed person.
- Without approval, an old session gets a 401 under `/api`, but a 302 to the sign-in from the button (`/again`). Try both with a stranger, a lost approval and a viewer.
- What the server sends to someone who isn't an admin must not name a repository they can't open, also not in free text, such as a contributor's memory. The memory of a repository that they can edit is the exception. See `server/filter-memories.ts`.

## The server

- `accounts` in `app.json` lets one home review repositories of several owners, so a name without its owner can mean two of them. The server opens the home and the reviewed repository each with its own access. Try the same name twice, an owner that isn't listed, and one that suspended the app.
- Get an installation with `openInstallation`, not with `app.getInstallationOctokit`. That one shares a token that is on its way with other requests, so on Cloudflare a visit that breaks off makes later ones fail.
- Cloudflare does things that the Node server doesn't, such as `cache-control` on the pages. After a change to pages, headers, start or stop, compare `wrangler dev` with `server/node.ts`, and stop the Node server with idle and busy connections open.
- The ids of GitHub's webhook deliveries are longer than a number in JavaScript can hold, so `server/event-poller.ts` reads them as text. A rounded id gives a 404.
- With `polling`, the server remembers what it handled only until it stops. After that, a comment with a reaction by the reviewer counts as handled, so the 👀 comes after the start of the run. For the rest, `hasRun` in `server/home-repository.ts` finds the run by its title, so it breaks when `run-name` in the workflow changes.
- `{}` is a valid change of settings, and removes all settings of a repository. Hono's `validator("json")` passes `{}` on when a request isn't sent as JSON, so a route that reads a body must use `checkBody` in `server/api.ts`. Try another content type.
- A change to `settings.json` that changes nothing still succeeds. Check that an API route that removes something refuses when it isn't there.
- A home's `settings.json` can miss any setting, so read one with `findSettings`.
- An object can carry more than its type says, such as the `aud` and `exp` of a session, and `settings.json` keeps it all. After a save, compare the whole file, because `toMatchObject` hides extra fields.

## Names, comments and pictures

- `name` in `app.json` is also the tag, the label, the status and the start of the main comment, and GitHub keeps the old name of a label in the `labeled` events. After a rename, an open PR needs the new start, and its label taken off and added again.
- Comments load `pictures` from `app.json`, or with `rings` and no address, from the repository that has the engine, which not every reader can open. Without `rings`, the policy in `server/server.ts` blocks a redirect to another host. Try both, with and without `rings` and an address.
- Old comments keep loading their pictures, and a sync brings none to another home's `pictures`. Try new comments with old pictures, and the other way round. Words drawn in a picture must be in its `alt` too.

## Numbers and the dashboard

- Data can look full when nothing is left: a memory whose rules are all hidden still has its headings, and a cleared one has a line break. Try missing and emptied data.
- The server sets `usage` to `null` for a repository whose cost a person can't see, so a sum can be only a part. Try each total with both kinds of repository.
- Not every run with a score is a review: a PR that is too big gets a 1 with the mode `rejected`, and a `reply` saves the score again. `outcome` is added up over all runs, so a repeated run can count it twice. Try each kind of run, also failed and older ones.
- `engine` in a run's metrics is the hash of `engine/` alone, so a new prompt, model or Claude action in a workflow keeps it.
- `dashboard/components/shell.tsx` is around every page, also Settings and Memory. Try each as an admin, a viewer and someone without a repository.
- `listAllPulls` in `dashboard/lib/pulls.ts` feeds the PR page, the overview, the PR sheet and the search. Try a change in all four.
- The dashboard loads all runs, so code that goes through them for each row or name is slow, above all in the search. It should run once per load. A repository can be in only one of `repositories`, `runs` and `activeRuns`.
- The browser keeps the last dashboard and shows it while the new one loads, so what a page reads can be days old (`isOld`). A page where people change something has to wait for the new one, or saving brings old values back. Try each change to it signed out, as another person, and with a server that fails.
- The server starts to read the dashboard's data before it knows if the person can come in, to save time. Try each change to `Insider.readDashboard` with someone whose approval was taken away.

## Tests and words

- The fakes in `test/fakes/` can answer without looking at what they were asked, which hides a wrong path, query or argument. Break each part of a changed request, `gh` call or check of an answer, and see that a test fails.
- The two runs of `test/server/` cover neither `server/node.ts` nor the file that starts the server on Cloudflare.
- `test/dashboard/` opens the pages in jsdom, which has no layout and no security policy. For those, build the pages, start `server/node.ts` and open it in a real browser.
- `GLOSSARY.md` has a "Don't say" column. A new word must be added, also for a type, a function or a file, and an existing word must cover its new use.
- `.agents/docs/testing.md` says where each folder of tests runs, and `AGENTS.md` lists the test projects. Compare both with `vitest.config.ts` when it changes.
