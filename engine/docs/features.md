# Features

Not every organization needs these, so each one is off until `features` in [app.json](set-up.md#appjson) names it:

```json
{ "features": ["guests"] }
```

Restart or deploy the server after a change. It doesn't start with a name that it doesn't know.

## `guests`

Reviews by themselves for people from outside whom you choose. They don't get an approval or a role, and don't have to set anything up.

- **Who:** admins add them by their GitHub username. Someone with an approval can't be a guest too.
- **How long:** until the last day an admin chose, with that day included (in UTC). The dashboard suggests 90 days from now, and without a last day it doesn't end. After it, nothing starts for them anymore, and they stay in the list so that you can add them again.
- **What gets a review:** their own PRs from a fork into the default branch, when one opens, stops being a draft (also when a maintainer does that), or gets a push by them. It starts about two minutes later, so several pushes in a row get one review.
- **What they can't do:** start a review in another way, talk to the reviewer, open the dashboard, or teach it anything. You can still ask for a review of their PR yourself, and that doesn't count for the limits.

### Limits

A review counts when it starts, also when it's cancelled or fails. Over a limit, nothing happens on the PR, and the server's log says `limited`. The next push after that tries again.

| Limit         | What it counts                                | First value |
| ------------- | --------------------------------------------- | ----------- |
| `perPull`     | Reviews of one PR, over 90 days               | 3           |
| `perHourEach` | Reviews in the last hour, for one guest       | 3           |
| `perHour`     | Reviews in the last hour, for all of them     | 6           |
| `perDay`      | Reviews in the last 24 hours, for all of them | 10          |

The server saves each start in `guest-reviews.json` in the home repository. The guests and the limits are in `settings.json`:

```json
{
  "guests": {
    "people": [{ "login": "octocat", "id": 583231, "lastDay": "2027-03-31" }],
    "perPull": 3
  }
}
```

`id` is the number of the GitHub account, from `gh api users/octocat --jq .id`. It decides, so someone who takes over a username gets nothing.

### Before you turn it on

The review of a fork reads the memory of the repository and of the organization, and answers on the PR. With guests, nobody looks at the PR first. So don't use it when the memory has something that people outside shouldn't know.

### To turn it off

Remove the guests first. That works at once. Then take `guests` out of `features`.
