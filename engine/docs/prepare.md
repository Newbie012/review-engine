# Get a repository ready for tests

It proves bugs by running tests, so it needs whatever those tests need: the right Go version, installed packages, a database. Put those steps in the repository itself, in `.github/prepare-review/action.yml`. They run before each review, like the steps you would write before Claude in a workflow, and can use any action. The PR's code is in `pr/`.

The file is read from the default branch. So a PR can't change how its own review is prepared, and a change to the file counts after the merge. The steps run on the machine of the review and can read the home, so let only people you trust merge there.

```yaml
# .github/prepare-review/action.yml
name: Prepare the rules
description: Installs Go and builds the PR.
runs:
  using: composite
  steps:
    - uses: actions/setup-go@v6
      with:
        go-version-file: pr/go.mod
        cache-dependency-path: pr/go.sum
    - run: go build ./...
      shell: bash
      working-directory: pr
```

A review waits for these steps. When they take long, start the slow part in the background, so that the review reads the code in the meantime. Write its output to `context/prepare.log`, and its exit code to `context/prepared.txt` at the end:

```yaml
- run: |
    {
      set +e
      pnpm install --frozen-lockfile && pnpm build
      echo "exit code $?" > ../context/prepared.txt
    } > ../context/prepare.log 2>&1 &
  shell: bash
  working-directory: pr
```

A repository without this file works too, but then part of each review goes to finding out how to run its tests.
