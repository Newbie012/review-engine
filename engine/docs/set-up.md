# Set it up

Each organization has its own home repository, its own app on GitHub and its own server. The home is a copy of this repository, or [a home without the code](#a-home-without-the-code). Keep it private when it reviews a private repository: its logs, its memory and its metrics show code from there.

Reviews always run on GitHub Actions, in the home. The server only needs a place that your people can reach, and GitHub too, unless you use [polling](#when-github-cant-reach-the-server). It runs on Node, for example with Docker, or on Cloudflare.

1. **Copy this repository** into the organization. Delete `memory/`, `metrics/` and `METRICS.md`, and change [`app.json`](#appjson) and `settings.json`.
2. **Create the app.** Sign in with `gh auth login`, then run `pnpm -C engine install` and `pnpm run setup`. It opens a page on `localhost:4870` that creates the app on GitHub. When it stops halfway, run it again: it goes on with the same app. To use the page from another device, put a tunnel in front of it and set `SETUP_URL` to the tunnel's address.
3. **Start the server**, [on Node](#the-server-on-node) or [on Cloudflare](#the-server-on-cloudflare), with the five secrets that setup writes to `secrets.env`. Keep that file private, because anyone who has it can act as the app.
4. **Add the secret `ANTHROPIC_API_KEY`** to the copy. For your own projects, the token that `claude setup-token` prints works too, as `CLAUDE_CODE_OAUTH_TOKEN`.
5. **Install the app** on the repositories to review, on the copy itself, and on private repositories that they use as [submodules](prepare.md#submodules).

## `app.json`

- `repository`: the home, where the reviewer runs.
- `name`: the app's name, in lowercase and without spaces. It is also the tag, the label that starts a review, and the name of the status on a commit. Anyone may be able to see it, so choose one that gives nothing away.
- `site`: the public address of the server, for the dashboard and the buttons.
- `admins`: who can do everything, in every repository.
- `accounts`: other organizations or people on GitHub whose repositories it reviews too, such as `["octocat"]`. The owner of `repository` is always one. It ignores every other account. The app has to be public on GitHub for this, under Advanced in its settings, so that it can be installed there.
- `events`: how the server hears from GitHub. With `webhook`, GitHub calls the server. With [`polling`](#when-github-cant-reach-the-server), the server asks GitHub, which only works on Node. Without it, it's `webhook`.
- `look`: write `rings` for a plain ring with the score and its words, and a plain badge for the severity. Leave it out to use pictures of your own.
- `pictures`: the address of a folder with the pictures for comments on GitHub. With `rings`, you can leave it out.
  - Without an address, comments load the rings from the repository that has the engine, in the version that wrote the comment. That works when everyone who reads the PRs can also open that repository. Emails show the words without the pictures.
  - With an address, it has to be public, because GitHub loads the pictures. An address inside your own network doesn't work. For `rings`, put a copy of `engine/src/dashboard/public/rings/` there, and make [a new copy](#bring-a-new-version-to-an-organization) for every new version. That copy may also be in another private repository on GitHub that everyone who reads the PRs can open.
  - Your own pictures need an address that doesn't redirect, because the dashboard shows them too: `1.png` to `5.png` for the scores, `reading.png` for a review that runs, `major.png`, `moderate.png` and `nitpick.png`, and the buttons `again-light.png`, `again-dark.png`, `continue-light.png` and `continue-dark.png`.
- `logo`: your own logo for the dashboard and its tab, in light and dark. Comments don't use it. Write one of these:
  - The address of a picture that everyone can open and that doesn't redirect.
  - The picture itself, such as `data:image/svg+xml,...`. Then it needs no address. `jq -rR -s '"data:image/svg+xml," + @uri' logo.svg` prints it.
- `remembersPeople`: write `false` when it shouldn't learn about the PRs of single people. What it already remembers stays until an admin deletes it.
- `apps`: `"single"` or `"split"`. Without it, one app does everything. With `"split"`, there are [two apps](#two-apps), and the one on your code can only read it.
- `features`: [more things it can do](features.md), such as `["guests"]`. Without it, none of them is on.

After you change it, restart the server on Node, or run `pnpm run deploy` for Cloudflare.

## The server on Node

Build the image and start it. It has the dashboard and the server, but no settings, memory or metrics, so one image works for every organization:

```sh
docker build -t reviewer engine
docker run -p 3000:3000 -v ./app.json:/app/app.json:ro --env-file secrets.env reviewer
```

Put something in front of it that adds HTTPS and keeps the host of `site`, because the pages answer no other host. GitHub has to reach it too, unless you use [polling](#when-github-cant-reach-the-server).

For a health check, use `/health`, which answers on every host. The image also runs without root and with a read-only disk.

To run it without Docker, build the pages with `pnpm -C engine install` and `pnpm -C engine build`, and run `node --env-file=secrets.env engine/src/server/node.ts`.

The server needs the secrets each time it starts, so keep `secrets.env` with it, or put them where you keep other secrets.

### When GitHub can't reach the server

Write `"events": "polling"` in `app.json`. Then the server asks GitHub every 10 seconds what happened, so it can stay on a private network. It only has to reach `api.github.com`, `codeload.github.com`, and `github.com` when people sign in.

- **Keep the webhook on** in the app's settings, with an address that belongs to you, such as the one in `site`. GitHub can't reach it, but keeps each event for the server.
- **Run one copy of the server**, and stop the old one before a new one starts. Two copies can start the same review twice.
- **After a restart** it catches up on the last hour, which can take a few minutes with many comments. When it was down for longer, take the label off and add it again on the PRs it missed.

## The server on Cloudflare

Put the address in `site` in `wrangler.jsonc` too. Its domain has to be in your Cloudflare account. Then sign in and deploy:

```sh
engine/node_modules/.bin/wrangler login
pnpm run deploy --secrets-file secrets.env
```

Cloudflare keeps the secrets, so delete `secrets.env` after that. Later deploys only need `pnpm run deploy`.

## Create the app by hand

`pnpm run setup` does all of this. To do it yourself, create the app in the settings of the organization on GitHub:

1. The webhook goes to the address in `site`, with a secret. The callback URL is that address with `/signed-in` after it.
2. The app can read and write actions, commit statuses, contents and pull requests, and read issues. GitHub only sends comments on PRs to an app that can read issues.
3. It gets the events `Pull request`, `Issue comment` and `Pull request review comment`.
4. Put `APP_ID`, `WEBHOOK_SECRET`, `APP_CLIENT_ID` and `APP_CLIENT_SECRET` in `secrets.env`, each as `NAME=value` on its own line. Then add the private key from `key.pem`, on one line and in the format that Cloudflare needs:

   ```sh
   openssl pkcs8 -topk8 -nocrypt -in key.pem | awk 'BEGIN { printf "\nAPP_PRIVATE_KEY=" } { printf "%s\\n", $0 } END { print "" }' >> secrets.env
   ```

5. Run `pnpm run setup`. It finds the app in `secrets.env`, checks the key with GitHub, and saves what the workflow needs in the copy: the client ID as the variable `APP_CLIENT_ID`, and the private key as the secret `APP_PRIVATE_KEY`.

## Two apps

The server starts runs and saves settings in the home, so its app needs write access to the code and the actions there. With one app, it has that access in every repository. To keep it in the home, create both apps by hand, and give the first one less:

1. The first app follows [the steps above](#create-the-app-by-hand), but it can only read contents, and has no access to actions.
2. The second app is the internal one. It can read and write actions and contents. It needs no webhook, no events and no callback URL.
3. Install the second app only on the home.
4. Give the server the ID and the key of the second app too, as `INTERNAL_APP_ID` and `INTERNAL_APP_PRIVATE_KEY`. The workflow doesn't need them. Put the ID in `secrets.env`, and then the key from the second app's `internal-key.pem`, on one line:

   ```sh
   openssl pkcs8 -topk8 -nocrypt -in internal-key.pem | awk 'BEGIN { printf "\nINTERNAL_APP_PRIVATE_KEY=" } { printf "%s\\n", $0 } END { print "" }' >> secrets.env
   ```

5. Write `"apps": "split"` in `app.json`. On Cloudflare, deploy it together with the two secrets: `pnpm run deploy --secrets-file secrets.env`.

GitHub only lets an app resolve a conversation when it can change code. So with two apps, the reviewer hides its comment about a fixed finding, as resolved, and the conversation stays open.

## Bring a new version to an organization

`engine/` and the workflows are the same for every organization. So change them in one repository, and bring them to the others from there:

```sh
pnpm run sync owner/name
```

It shows what changes and asks before it opens a PR in that repository. Settings, memory, metrics and workflows of its own stay as they are. When you run it again before the merge, it updates the same PR. Delete the branch `update-reviewer` after the merge, or the next update stops.

- **Another version**: put a commit after the name. It may skip versions, or be an older one.
- **Going back**: revert the PR, or bring the older version.
- **Pictures**: with `rings` and an address in `pictures`, copy `engine/src/dashboard/public/rings/` to a new address, and change `pictures` in the same merge. Leave the old address as it is, because older comments still use it.
- **Blocked names**: put the names that no other organization may see in `~/.config/pr-reviewer/names.txt`, each on its own line. It stops when a version has one of them, or when there is no list. It can't read names in pictures.
- **Changes made there**: it stops when someone changed `engine/` or its workflows in that repository. Make the change in the first repository, and undo it there.

The workflows and the reviews change with the merge. The server changes when you deploy it.

## A home without the code

A home can also use the workflows of a public repository that has the engine, at one fixed version. Then it only has its own files, and an update changes that version. `.github/workflows/review.yml` in the home is only this, with the commit in place of `VERSION`:

```yaml
name: Review
run-name: ${{ inputs.trigger }} ${{ inputs.owner }}/${{ inputs.repository }}#${{ inputs.number }}
on:
  workflow_dispatch:
    inputs:
      owner: { required: true }
      repository: { required: true }
      number: { required: true }
      trigger: { required: true }
      commented-at: { default: "" }
      started-by: { default: "" }
      earlier-tries: { default: "0" }
permissions:
  actions: write
  contents: write
jobs:
  review:
    uses: owner/name/.github/workflows/review.yml@VERSION
    with:
      owner: ${{ inputs.owner }}
      repository: ${{ inputs.repository }}
      number: ${{ inputs.number }}
      trigger: ${{ inputs.trigger }}
      commented-at: ${{ inputs.commented-at }}
      started-by: ${{ inputs.started-by }}
      earlier-tries: ${{ inputs.earlier-tries }}
    secrets:
      APP_PRIVATE_KEY: ${{ secrets.APP_PRIVATE_KEY }}
      CLAUDE_CODE_OAUTH_TOKEN: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
      ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
```

`metrics.yml` can call its counterpart in the same way, with `contents: write`. It needs no inputs or secrets, but its own `schedule`, such as `cron: "0 5 * * *"`, or nothing starts it every day. To deploy the server, get `engine/` in the same version first. On Cloudflare, the home also needs its own `wrangler.jsonc`: copy the one from this repository and change its name and address. Without a `package.json` in the home, run `engine/node_modules/.bin/wrangler deploy` where these docs say `pnpm run deploy`.

Always write a full commit, not a branch. The code at that commit gets the home's secrets, so read what changed before you choose another one.

## Move an app to another server

1. **Make new secrets** in the app's settings on GitHub, because Cloudflare doesn't show the old ones again: a private key, a client secret and a webhook secret. `APP_ID` and `APP_CLIENT_ID` stay the same.
2. **Write `secrets.env` and run `pnpm run setup`**, as in the last two steps of [creating the app by hand](#create-the-app-by-hand). Without that file, setup creates a new app, or stops when there are [two apps](#two-apps). The workflow gets the new key too, so you can delete the old one on GitHub once the new server runs.
3. **Change `site`** in `app.json` when the address changes.
4. **Start the new server** with that file, on Node or on Cloudflare as above.
5. **Change the address of the webhook** and the callback URL in the app's settings.

Delete `key.pem` after that.
