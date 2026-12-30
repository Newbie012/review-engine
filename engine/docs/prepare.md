# Get a repository ready for tests

It proves bugs by running tests, so it needs whatever those tests need: the right Go version, installed packages, a database. Put those steps in the repository itself, in `.github/prepare-review/action.yml`. They run before each review, like the steps you would write before Claude in a workflow, and can use any action. The PR's code is in `pr/`.

The file is read from the default branch. So a PR can't change how its own review is prepared, and a change to the file counts after the merge. The steps run on the machine of the review, which has the key for Claude, so let only people you trust merge there.

```yaml
# .github/prepare-review/action.yml
name: Prepare
description: Installs Go and builds the code.
runs:
  using: composite
  steps:
    - name: Set up Go
      uses: actions/setup-go@v6
      with:
        go-version-file: pr/go.mod
        cache-dependency-path: pr/go.sum
    - name: Build
      run: go build ./...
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

## Submodules

It gets the submodules of the repository too, also the ones inside them. For private ones, [install the app](set-up.md) on their repositories as well, or their folders stay empty.

- They have to belong to the same owner on GitHub as the repository.
- A public repository only gets its public submodules, because everyone can read the review.
- A PR can move a submodule to another commit. A private one that the PR adds counts after the merge.
- Findings can show code from a submodule to everyone who can read the PR.

## Without this file

A repository without this file works too, but then part of each review goes to finding out how to run its tests.
