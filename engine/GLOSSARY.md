# Glossary

One word for each thing. The code, the tests, the dashboard and the docs use these words. When you need a new word, add it here first.

## People

| Word            | Meaning                                                                                                                                                     | Don't say              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| **Person**      | Someone with a GitHub account.                                                                                                                              | user                   |
| **Admin**       | A person in `admins` in `app.json`, or with that role. Can do everything.                                                                                   | maintainer, owner      |
| **Approval**    | What lets a person in who isn't an admin. An admin gives it, to the account and not to its name.                                                            | invitation, membership |
| **Role**        | What a person can do in one repository: **viewer**, **developer**, **repo manager** (`manager` in the code) or **admin**.                                   | permission, level      |
| **Opt in**      | Get reviews of your own PRs by themselves. The dashboard calls it **automatic reviews**. An approval turns it on, and the person or an admin can change it. | auto start, subscribe  |
| **Candidate**   | A person with access to a repository that the reviewer works in, whom an admin can approve.                                                                 | collaborator           |
| **Access**      | What GitHub lets a person do in a repository, such as `write`. The role follows from it, unless an admin chose one.                                         |                        |
| **Insider**     | A person who can come in: an admin, or someone with an approval.                                                                                            | visitor, member        |
| **Stranger**    | A person without an approval.                                                                                                                               | visitor, anyone else   |
| **Guest**       | A person from outside whose PRs from forks an admin wants reviewed. Has no approval and no role. Only with the feature `guests`.                            | contributor, visitor   |
| **Limit**       | How many reviews guests can get: for one PR, for one guest, or together. With a **unit** (hour, day, week or month), it's a `Rate` in the code.             | quota, budget          |
| **Last day**    | The last day on which a guest gets reviews. With a limit of their own, it's `GuestTerms` in the code.                                                       | expiration             |
| **Author**      | The person who opened a PR.                                                                                                                                 |                        |
| **Participant** | A person who opened a PR, commented on it or reviewed it. Adding the label or merging it isn't enough.                                                      | commenter              |
| **Contributor** | The author, when it's about the memory.                                                                                                                     |                        |

## The reviewer

| Word                | Meaning                                                                                                                                | Don't say       |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| **Reviewer**        | This app, whatever its name is.                                                                                                        | bot, assistant  |
| **Other reviewer**  | Any other app that comments on PRs.                                                                                                    |                 |
| **Home repository** | Where the reviewer runs and keeps its settings, memory and metrics. `repository` in `app.json`.                                        |                 |
| **Internal app**    | A second app, only for the home, so that the first one can't change code.                                                              |                 |
| **Accounts**        | The organizations and people on GitHub whose repositories it works in: the owner of the home repository, and `accounts` in `app.json`. | customers       |
| **Engine**          | What is the same for every organization: `engine/` and the workflows.                                                                  | core            |
| **Version**         | The engine at one commit.                                                                                                              | release         |
| **Sync**            | Bring a version of the engine to a home repository.                                                                                    | upgrade, deploy |
| **Server**          | What GitHub and the dashboard talk to. It's in `engine/src/server/`.                                                                   | backend, API    |
| **Image**           | The server and the dashboard packed to run with Docker.                                                                                | container       |
| **Dashboard**       | The pages at the address in `site`.                                                                                                    | admin panel, UI |
| **Last dashboard**  | The data that the dashboard showed last. The browser keeps it, and shows it while the new data loads.                                  | cache, snapshot |
| **Feature**         | Something that not every home needs. It's off until `features` in `app.json` names it, and then as if it didn't exist.                 | flag, plugin    |
| **Look**            | What a home's comments and dashboard show for a score and a severity: its own pictures, or plain **rings** and **badges**.             | theme, style    |
| **Logo**            | What the dashboard shows next to its name: the one in `app.json`, or with **rings** a ring in the colours of all scores.               | icon, avatar    |
| **Log**             | One line of the server for each sign-in, change, start and refusal.                                                                    | audit trail     |

## On a PR

| Word                | Meaning                                                                       | Don't say       |
| ------------------- | ----------------------------------------------------------------------------- | --------------- |
| **PR**              | A pull request. `pull` in the code.                                           | MR, ticket      |
| **PR from a fork**  | A PR whose code is in someone else's copy of the repository.                  | external PR     |
| **Submodule**       | Another repository that a repository uses, at a fixed commit.                 |                 |
| **Label**           | The label with the reviewer's name. A PR that has it gets reviews.            |                 |
| **Tag**             | `@name` in a comment.                                                         | mention, ping   |
| **Reply**           | A comment in the thread of a finding.                                         |                 |
| **Button**          | `Continue` or `Review again` in the main comment.                             |                 |
| **Test files**      | Files that count as tests, with their own limit. `testFiles` in the settings. |                 |
| **Uncounted files** | Files that never count for the size of a PR, such as generated ones.          | ignored files   |
| **Main comment**    | The one comment that the reviewer keeps up to date.                           | summary comment |
| **Status**          | The reviewer's line in the checks of a commit.                                | check           |

## Runs and reviews

| Word         | Meaning                                                                                                            | Don't say        |
| ------------ | ------------------------------------------------------------------------------------------------------------------ | ---------------- |
| **Event**    | What GitHub tells the server: someone added a label, pushed, commented or merged. Some events are a trigger.       |                  |
| **Webhook**  | GitHub calls the server for each event.                                                                            | hook             |
| **Polling**  | The server asks GitHub for new events every 10 seconds.                                                            | reading, asking  |
| **Trigger**  | Why a run starts: `review`, `reply`, `again` (the button) or `learn` (a merge).                                    | event, reason    |
| **Starter**  | The person whose label, push, comment, click or merge started a run. The reviewer itself, when it added the label. |                  |
| **Run**      | One run of the workflow.                                                                                           | job, execution   |
| **Mode**     | What a run turns out to do: `review`, `reply`, `learn`, `rejected`, `paused` or `skip`.                            |                  |
| **Review**   | A run that looks at the code and gives a score.                                                                    |                  |
| **Answer**   | What Claude returns at the end of a run. Also a comment that answers a person.                                     | response, output |
| **Draft**    | The first step of a review of a fork: the tests that Claude wants to run. A **draft PR** is something else.        |                  |
| **Score**    | 1 to 5.                                                                                                            | grade, rating    |
| **Verdict**  | The score in words, such as "Good to merge".                                                                       |                  |
| **Rejected** | 1 out of 5: too big, or a wrong approach.                                                                          | blocked          |
| **Paused**   | Had as many reviews as `maxReviews` allows.                                                                        | stopped, limited |

## Findings

| Word         | Meaning                                                                                       | Don't say           |
| ------------ | --------------------------------------------------------------------------------------------- | ------------------- |
| **Finding**  | One problem that a review reports.                                                            | issue, comment, bug |
| **Severity** | **Major**, **moderate** or **nitpick**.                                                       | priority, level     |
| **Badge**    | The picture with the severity above a finding.                                                | tag, pill           |
| **Proof**    | How the reviewer showed that a finding is real.                                               | evidence            |
| **Fixed**    | The author changed the code.                                                                  | closed              |
| **Declined** | A person said no to the finding.                                                              | dismissed, ignored  |
| **Missed**   | A real problem that only other reviewers found.                                               |                     |
| **Resolved** | Fixed or declined, so its thread is closed, or its comment is hidden when there are two apps. | done                |

## What it keeps

| Word            | Meaning                                                                                      | Don't say        |
| --------------- | -------------------------------------------------------------------------------------------- | ---------------- |
| **Settings**    | How it reviews. The **defaults** are for every repository, and a repository can change them. | config, options  |
| **Memory**      | What it learned, in three parts: **organization**, **repository** and **contributor**.       | knowledge        |
| **Rule**        | One line of the memory.                                                                      |                  |
| **Metrics**     | What it saves about each run. Older runs have less: some parts came later.                   | stats, analytics |
| **Usage**       | The time, turns, tokens, cost and Claude models of a run.                                    |                  |
| **Preparation** | The steps in a repository that get it ready for tests, in `.github/prepare-review/`.         | setup            |
